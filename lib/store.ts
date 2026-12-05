"use client";

import { useSyncExternalStore } from "react";
import type {
  Agent,
  ChatMessage,
  ConnectorConfig,
  MemoryNote,
  Session,
  Settings,
  Toast,
  ToolCall
} from "./types";
import { idbAll, idbBySession, idbDelete, idbPut, kvGet, kvSet } from "./idb";
import {
  applyDeviceAction,
  defaultDevice,
  type DeviceAction,
  type DeviceResult,
  type DeviceState,
  type WeatherState
} from "./device/simulator";
import { CORE_SKILLS, type SkillContext } from "./skills";
import { runAgentTurn } from "./llm/runner";

export interface AppState {
  ready: boolean;
  agents: Agent[];
  sessions: Session[];
  messages: ChatMessage[];
  activeSessionId: string;
  activeAgentId: string;
  swarmAgentIds: string[];
  swarmMode: boolean;
  connectors: ConnectorConfig[];
  memory: MemoryNote[];
  device: DeviceState;
  running: boolean;
  toasts: Toast[];
  provider: "pollinations" | "openrouter" | "custom";
}

const listeners = new Set<() => void>();

const initialState: AppState = {
  ready: false,
  agents: [],
  sessions: [],
  messages: [],
  activeSessionId: "",
  activeAgentId: "",
  swarmAgentIds: [],
  swarmMode: false,
  connectors: [],
  memory: [],
  device: defaultDevice(),
  running: false,
  toasts: [],
  provider: "pollinations"
};

let state: AppState = initialState;

function setState(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  const next = typeof patch === "function" ? patch(state) : patch;
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function getState(): AppState {
  return state;
}

export function useApp(): AppState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export const uid = (): string =>
  (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36));

export function toast(text: string, kind: Toast["kind"] = "info") {
  const t: Toast = { id: uid(), text, kind };
  setState((s) => ({ toasts: [...s.toasts, t] }));
  setTimeout(() => setState((s) => ({ toasts: s.toasts.filter((x) => x.id !== t.id) })), 4200);
}

const ALL_SKILL_IDS = CORE_SKILLS.map((s) => s.id);

export function makeAgent(partial: Partial<Agent> & { name: string }): Agent {
  const now = Date.now();
  return {
    id: uid(),
    emoji: "🤖",
    tagline: "Полезный, конкретный, без воды.",
    provider: "pollinations",
    model: "openai-fast",
    apiKey: "",
    baseUrl: "",
    systemPrompt: "",
    skills: [...ALL_SKILL_IDS],
    temperature: 0.7,
    maxTokens: 1200,
    useMemory: true,
    color: "#84cc16",
    createdAt: now,
    updatedAt: now,
    ...partial
  };
}

function seedAgents(): Agent[] {
  return [
    makeAgent({
      name: "Скаут",
      emoji: "🛰",
      tagline: "Ищет факты по интернету и не выдумывает.",
      color: "#38bdf8",
      skills: [
        "web.search",
        "web.open",
        "calc.eval",
        "now.datetime",
        "memory.write",
        "memory.read",
        "agent.delegate"
      ]
    }),
    makeAgent({
      name: "Пилот",
      emoji: "🛠",
      tagline: "Управляет экраном устройства жестами.",
      color: "#a78bfa",
      skills: [
        "screen.read",
        "screen.tap",
        "screen.swipe",
        "screen.scroll",
        "screen.type",
        "screen.back",
        "screen.launch",
        "now.datetime",
        "memory.write",
        "memory.read",
        "agent.delegate"
      ]
    }),
    makeAgent({
      name: "Редактор",
      emoji: "✍️",
      tagline: "Пишет тексты, письма и код.",
      color: "#fbbf24",
      skills: ["web.open", "web.search", "calc.eval", "memory.write", "memory.read", "agent.delegate"]
    })
  ];
}

async function persistAll() {
  await Promise.all([
    ...state.agents.map((a) => idbPut("agents", { ...a } as unknown as { id: string })),
    ...state.sessions.map((s) => idbPut("sessions", { ...s } as unknown as { id: string })),
    ...state.connectors.map((c) => idbPut("connectors", { ...c } as unknown as { id: string })),
    ...state.memory.map((m) => idbPut("memory", { ...m } as unknown as { id: string }))
  ]);
}

const byTs = (a: { ts: number }, b: { ts: number }): number => a.ts - b.ts;
const byCreated = (a: { createdAt: number }, b: { createdAt: number }): number => a.createdAt - b.createdAt;
const byUpdatedDesc = (a: { updatedAt: number }, b: { updatedAt: number }): number => b.updatedAt - a.updatedAt;

const SCHEMA_VERSION = 2;

export async function initStore(): Promise<void> {
  if (typeof window !== "undefined") {
    window.addEventListener("ant:notice", (ev) => {
      const detail = (ev as CustomEvent<string>).detail;
      if (detail) toast(detail, "info");
    });
  }
  const [agents, sessions, connectors, memory] = await Promise.all([
    idbAll<Agent>("agents"),
    idbAll<Session>("sessions"),
    idbAll<ConnectorConfig>("connectors"),
    idbAll<MemoryNote>("memory")
  ]);

  // Миграция: делегирование появилось во второй версии схемы — добавляем скилл
  // всем уже созданным агентам, иначе старые агенты не смогут передавать задачи.
  let storedAgents = agents;
  const schema = await kvGet<number>("schemaVersion");
  if ((schema ?? 1) < SCHEMA_VERSION) {
    storedAgents = storedAgents.map((a) =>
      a.skills.includes("agent.delegate")
        ? a
        : { ...a, skills: [...a.skills, "agent.delegate"], updatedAt: Date.now() }
    );
    await kvSet("schemaVersion", SCHEMA_VERSION);
  }

  const finalAgents = (storedAgents.length ? storedAgents : seedAgents()).slice().sort(byCreated);
  let finalSessions = sessions.slice().sort(byUpdatedDesc);
  if (!finalSessions.length) {
    const s: Session = {
      id: uid(),
      title: "Новая сессия",
      agentIds: finalAgents.map((a) => a.id),
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    finalSessions = [s];
  }
  const active = finalSessions[0];
  const messages = (await idbBySession(active.id)).slice().sort(byTs);

  const finalConnectors = connectors.length
    ? connectors
    : (["weather", "wikipedia", "http"] as const).map((id) => ({ id, connectedAt: Date.now() }));

  setState({
    ready: true,
    agents: finalAgents,
    sessions: finalSessions,
    activeSessionId: active.id,
    activeAgentId: finalAgents[0]?.id ?? "",
    connectors: finalConnectors,
    memory: memory.slice().sort(byTs).reverse(),
    messages
  });
  await persistAll();
}

export async function createAgent(partial: Partial<Agent> & { name: string }): Promise<Agent> {
  const agent = makeAgent(partial);
  setState((s) => ({ agents: [...s.agents, agent] }));
  await idbPut("agents", { ...agent } as unknown as { id: string });
  return agent;
}

export async function updateAgent(id: string, patch: Partial<Agent>): Promise<void> {
  setState((s) => ({
    agents: s.agents.map((a) => (a.id === id ? { ...a, ...patch, updatedAt: Date.now() } : a))
  }));
  const a = getState().agents.find((x) => x.id === id);
  if (a) await idbPut("agents", { ...a } as unknown as { id: string });
}

export async function deleteAgent(id: string): Promise<void> {
  setState((s) => ({
    agents: s.agents.filter((a) => a.id !== id),
    activeAgentId: s.activeAgentId === id ? s.agents.find((a) => a.id !== id)?.id ?? "" : s.activeAgentId,
    swarmAgentIds: s.swarmAgentIds.filter((x) => x !== id)
  }));
  await idbDelete("agents", id);
}

export function setActiveAgent(id: string) {
  setState((s) => ({
    activeAgentId: id,
    swarmMode: s.swarmMode ? s.swarmAgentIds.includes(id) : s.swarmMode
  }));
}

export function toggleSwarmAgent(id: string) {
  setState((s) => ({
    swarmAgentIds: s.swarmAgentIds.includes(id)
      ? s.swarmAgentIds.filter((x) => x !== id)
      : [...s.swarmAgentIds, id]
  }));
}

export function setSwarmMode(on: boolean) {
  setState((s) => ({
    swarmMode: on,
    swarmAgentIds: on
      ? s.swarmAgentIds.length
        ? s.swarmAgentIds
        : s.agents.slice(0, 2).map((a) => a.id)
      : []
  }));
}

export async function newSession(title = "Новая сессия"): Promise<string> {
  const s: Session = {
    id: uid(),
    title,
    agentIds: getState().agents.map((a) => a.id),
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  setState((st) => ({
    sessions: [s, ...st.sessions],
    activeSessionId: s.id,
    messages: []
  }));
  await idbPut("sessions", { ...s } as unknown as { id: string });
  return s.id;
}

export async function selectSession(id: string): Promise<void> {
  const messages = (await idbBySession(id)).slice().sort(byTs);
  setState({ activeSessionId: id, messages });
}

export async function deleteSession(id: string): Promise<void> {
  const sessions = getState().sessions.filter((s) => s.id !== id);
  const fallback = sessions[0];
  await idbDelete("sessions", id);
  setState((s) => ({
    sessions,
    activeSessionId: s.activeSessionId === id ? (fallback?.id ?? "") : s.activeSessionId
  }));
  if (fallback) await selectSession(fallback.id);
}

async function saveMessage(msg: ChatMessage) {
  await idbPut("messages", { ...msg } as unknown as { id: string });
}

export function addMessage(msg: ChatMessage) {
  setState((s) => ({ messages: [...s.messages, msg] }));
  void saveMessage(msg);
}

export function updateMessage(id: string, patch: Partial<ChatMessage>) {
  setState((s) => ({
    messages: s.messages.map((m) => (m.id === id ? { ...m, ...patch } : m))
  }));
  const m = getState().messages.find((x) => x.id === id);
  if (m) void saveMessage(m);
}

export function applyDeviceActionNow(action: DeviceAction): DeviceResult {
  const res = applyDeviceAction(getState().device, action);
  setState({ device: res.state });
  return res;
}

export function setWeatherState(w: WeatherState) {
  setState((s) => ({ device: { ...s.device, weather: w } }));
}

export async function connectConnector(id: string, fields: Record<string, string>): Promise<void> {
  const cfg: ConnectorConfig = { id, connectedAt: Date.now(), ...fields } as ConnectorConfig;
  setState((s) => ({
    connectors: [...s.connectors.filter((c) => c.id !== id), cfg]
  }));
  await idbPut("connectors", { ...cfg } as unknown as { id: string });
  toast("Коннектор подключён", "ok");
}

export async function disconnectConnector(id: string): Promise<void> {
  setState((s) => ({ connectors: s.connectors.filter((c) => c.id !== id) }));
  await idbDelete("connectors", id);
}

export async function writeMemory(agentId: string, text: string): Promise<void> {
  const note: MemoryNote = { id: uid(), agentId, text, ts: Date.now() };
  setState((s) => ({ memory: [note, ...s.memory].slice(0, 200) }));
  await idbPut("memory", { ...note } as unknown as { id: string });
}

let delegateDepth = 0;

function buildCtx(
  agent: Agent,
  onDelegateTool?: (call: ToolCall, result: string, ok: boolean) => void
): SkillContext {
  return {
    get device() {
      return getState().device;
    },
    applyDevice: (action: DeviceAction) => applyDeviceActionNow(action),
    setWeather: (w: WeatherState) => setWeatherState(w),
    get memory() {
      return getState().memory.filter((m) => m.agentId === agent.id);
    },
    writeMemory: (text: string) => writeMemory(agent.id, text),
    get connectors() {
      return getState().connectors;
    },
    get agents() {
      return getState().agents;
    },
    delegate: async (agentId: string, task: string) => {
      if (delegateDepth >= 2) return "Глубина делегирования исчерпана.";
      const target = getState().agents.find((a) => a.id === agentId);
      if (!target) return "Агент не найден.";
      delegateDepth += 1;
      try {
        const history = getState().messages
          .filter((m) => m.agentId === target.id && (m.role === "user" || m.role === "assistant"))
          .slice(-6);
        const res = await runAgentTurn({
          agent: target,
          history,
          userText: task,
          connectors: getState().connectors,
          device: getState().device,
          memory: getState().memory.filter((m) => m.agentId === target.id),
          ctx: buildCtx(target),
          onDelta: () => undefined,
          onTool: (call, result, ok) => {
            // показываем действия делегированного агента: «Пилот → screen.tap»
            onDelegateTool?.({ name: target.name + " → " + call.name, args: call.args }, result, ok);
          }
        });
        return res.text || "(агент не ответил)";
      } finally {
        delegateDepth -= 1;
      }
    },
    proxy: async (url: string, init?: RequestInit) => {
      try {
        const res = await fetch("/api/proxy?url=" + encodeURIComponent(url), init);
        if (res.ok) return res;
      } catch {
        /* fallback ниже */
      }
      return fetch(url, init);
    }
  };
}

const DEVICE_WORDS =
  /авиарежим|wi-?fi|блютуз|bluetooth|экран|заметк|сообщени|приложени|настройк|телефон|устройств|камер|звонок/i;

export function agentCanControlScreen(agent: Agent | undefined): boolean {
  if (!agent) return false;
  return agent.skills.some((s) => s.startsWith("screen."));
}

export async function sendMessage(text: string): Promise<void> {
  const clean = text.trim();
  if (!clean || getState().running) return;

  const st = getState();
  const targets =
    st.swarmMode && st.swarmAgentIds.length
      ? st.agents.filter((a) => st.swarmAgentIds.includes(a.id))
      : st.agents.filter((a) => a.id === st.activeAgentId);
  if (!targets.length) return;

  const sessionId = st.activeSessionId;
  const userMsg: ChatMessage = {
    id: uid(),
    sessionId,
    agentId: targets.length > 1 ? "user" : targets[0].id,
    role: "user",
    content: clean,
    swarm: targets.length > 1 ? targets.map((t) => t.id) : undefined,
    ts: Date.now()
  };
  addMessage(userMsg);

  const placeholders = targets.map((agent) => {
    const msg: ChatMessage = {
      id: uid(),
      sessionId,
      agentId: agent.id,
      role: "assistant",
      content: "",
      toolCalls: [] as ToolCall[],
      toolResults: [],
      ts: Date.now() + Math.random()
    };
    addMessage(msg);
    return msg;
  });

  setState({ running: true });

  try {
    await Promise.all(
      targets.map(async (agent, i) => {
        const msg = placeholders[i];
        const history = getState().messages
          .filter(
            (m) =>
              m.agentId === agent.id &&
              m.id !== msg.id &&
              m.id !== userMsg.id &&
              (m.role === "user" || m.role === "assistant") &&
              m.content.trim()
          )
          .slice(-12);

        try {
          const res = await runAgentTurn({
            agent,
            history,
            userText: clean,
            connectors: getState().connectors,
            device: getState().device,
            memory: getState().memory.filter((m) => m.agentId === agent.id),
            ctx: buildCtx(agent, (call, result, ok) => {
              const cur = getState().messages.find((m) => m.id === msg.id);
              updateMessage(msg.id, {
                toolCalls: [...(cur?.toolCalls ?? []), call],
                toolResults: [...(cur?.toolResults ?? []), { name: call.name, result, ok }]
              });
            }),
            onDelta: (chunk) => {
              const cur = getState().messages.find((m) => m.id === msg.id);
              updateMessage(msg.id, { content: (cur?.content ?? "") + chunk });
            },
            onTool: (call, result, ok) => {
              const cur = getState().messages.find((m) => m.id === msg.id);
              updateMessage(msg.id, {
                toolCalls: [...(cur?.toolCalls ?? []), call],
                toolResults: [...(cur?.toolResults ?? []), { name: call.name, result, ok }]
              });
            }
          });
          updateMessage(msg.id, { content: res.text });
        } catch (e) {
          updateMessage(msg.id, { content: "Ошибка: " + (e as Error).message });
          toast("Агент " + agent.name + ": " + (e as Error).message, "err");
        }
      })
    );
  } finally {
    setState({ running: false });
  }
}

export function resetEverything(): void {
  setState({
    agents: seedAgents(),
    sessions: [],
    messages: [],
    connectors: [],
    memory: [],
    device: defaultDevice(),
    activeAgentId: "",
    activeSessionId: "",
    swarmAgentIds: []
  });
  void persistAll();
}
