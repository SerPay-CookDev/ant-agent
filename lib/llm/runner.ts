import type { Agent, ChatMessage, ConnectorConfig, MemoryNote, ToolCall } from "../types";
import { extractToolCalls } from "../skills/protocol";
import { availableTools, executeTool, type SkillContext } from "../skills";
import { buildScreen, APPS, type DeviceState } from "../device/simulator";
import { streamChat, type LLMTurn, type ToolSchema } from "./providers";

export interface RunOptions {
  agent: Agent;
  history: ChatMessage[];
  userText: string;
  connectors: ConnectorConfig[];
  device: DeviceState;
  memory: MemoryNote[];
  onDelta(chunk: string): void;
  onTool(call: ToolCall, result: string, ok: boolean): void;
  ctx: SkillContext;
  signal?: AbortSignal;
}

const MAX_ITER = 6;

function deviceSummary(device: DeviceState): string {
  const { title, elements } = buildScreen(device);
  const app = APPS.find((a) => a.id === device.screen);
  const visible = elements
    .filter((e) => e.actionable || e.role === "text" || e.role === "card" || e.role === "title")
    .slice(0, 14)
    .map(
      (e) =>
        "- [" + e.id + "] " + e.role + ": " + e.text + (e.value ? " (значение: " + e.value + ")" : "")
    )
    .join("\n");
  return (
    "Приложение: " +
    (app?.name ?? device.screen) +
    ". Заголовок: " +
    title +
    ".\nЭлементы на экране:\n" +
    (visible || "(пусто)")
  );
}

export function capabilitiesOf(agent: Agent): string {
  const caps: string[] = [];
  if (agent.skills.some((s) => s.startsWith("screen."))) caps.push("управляет экраном устройства");
  if (agent.skills.some((s) => s.startsWith("web."))) caps.push("ищет и открывает страницы в интернете");
  if (agent.skills.includes("calc.eval")) caps.push("считает");
  if (agent.skills.includes("now.datetime")) caps.push("знает дату и время");
  if (agent.skills.includes("memory.write")) caps.push("помнит факты");
  return caps.length ? caps.join(", ") : "тексты и память";
}

export function buildSystemPrompt(opts: {
  agent: Agent;
  device: DeviceState;
  memory: MemoryNote[];
  tools: { id: string; name: string; description: string; params: string }[];
  others?: { name: string; emoji: string; caps: string }[];
}): string {
  const { agent, device, memory, tools, others } = opts;
  const mem = memory.length ? memory.map((m) => "- " + m.text).join("\n") : "(пока пусто)";
  const team = others?.length
    ? [
        "",
        "ДРУГИЕ АГЕНТЫ (ты можешь передать им задачу через agent.delegate):",
        ...others.map((o) => "- " + o.emoji + " " + o.name + " — " + o.caps)
      ].join("\n")
    : "";

  return [
    "Ты — " + agent.name + ", ИИ-агент платформы ANT. " + (agent.tagline || "Полезный, конкретный, без воды."),
    "",
    "Ты ядро будущего Android-агента: перед тобой экран устройства, который ты видишь и можешь нажимать.",
    "Инструменты доступны прямо сейчас. Если задача про действие (нажать, открыть, ввести, найти) —",
    "сначала вызови инструмент через function-calling, потом кратко отчитайся словами.",
    "Никогда не выдумывай результат инструмента и не говори, что инструментов нет.",
    "",
    "ПРИМЕР: пользователь просит «включи авиарежим», ты вызываешь",
    'screen.launch {app:"settings"}, затем screen.tap {id:"s.air"}, и только потом пишешь «Авиарежим включён».',
    "",
    "ДОСТУПНЫЕ ИНСТРУМЕНТЫ:",
    ...tools.map((t) => "- " + t.id + " (" + t.name + "): " + t.description + " Аргументы: " + t.params),
    team,
    "",
    "ДЕЛЕГИРОВАНИЕ: если задача требует умений, которых нет у тебя (например, действий на экране",
    "устройства), не делай её сам и не ищи её в интернете — вызови agent.delegate с именем нужного",
    "агента и чёткой подзадачей, дождись его ответа и передай его пользователю с именем агента.",
    "",
    "ТЕКУЩИЙ ЭКРАН УСТРОЙСТВА:",
    deviceSummary(device),
    "",
    "ПАМЯТЬ АГЕНТА:",
    mem,
    "",
    "ОТВЕЧАЙ: кратко, по делу, на языке пользователя."
  ].join("\n");
}

function nativeName(id: string): string {
  return id.replace(/\./g, "__");
}

function fromNativeName(name: string): string {
  return name.replace(/__/g, ".");
}

export interface RunResult {
  text: string;
  calls: ToolCall[];
  iterations: number;
}

const DEVICE_WORDS =
  /авиарежим|wi-?fi|блютуз|bluetooth|экран|заметк|сообщени|приложени|настройк|телефон|устройств|камер|звонок/i;

export async function runAgentTurn(opts: RunOptions): Promise<RunResult> {
  const { agent, userText, history, onDelta, onTool, ctx } = opts;
  const tools = availableTools(agent, opts.connectors);

  const schemas: ToolSchema[] = tools.map((t) => ({
    type: "function",
    function: {
      name: nativeName(t.id),
      description: t.description + " Аргументы: " + t.params,
      parameters: t.parameters ?? { type: "object", properties: {} }
    }
  }));

  const others = ctx.agents
    .filter((a) => a.id !== agent.id)
    .map((a) => ({ name: a.name, emoji: a.emoji, caps: capabilitiesOf(a) }));

  let system = buildSystemPrompt({
    agent,
    device: opts.device,
    memory: opts.memory,
    tools,
    others
  });

  // Просят про устройство, а у этого агента нет screen.* — подсказываем честный ответ,
  // вместо того чтобы он полез искать в интернете или выдумывал.
  const hasScreen = tools.some((t) => t.id.startsWith("screen."));
  if (DEVICE_WORDS.test(userText) && !hasScreen) {
    const pilot = ctx.agents.find((a) => a.skills.some((x) => x.startsWith("screen.")));
    system +=
      "\n\nВАЖНО: пользователь просит что-то сделать с устройством, но у тебя НЕТ инструментов screen.*." +
      " Не выдумывай результат и не ищи это в интернете. Ответь прямо: управлять устройством ты не умеешь" +
      (pilot ? ", предложи переключиться на агента «" + pilot.name + "»" : "") +
      ", и предложи то, что всё-таки можешь сделать.";
  }

  const turns: LLMTurn[] = [
    {
      role: "system",
      content: system
    },
    ...history
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: userText }
  ];

  const allCalls: ToolCall[] = [];
  let finalText = "";
  let iterations = 0;

  for (let i = 0; i < MAX_ITER; i++) {
    iterations = i + 1;
    let raw = "";
    let emitted = 0;

    const result = await streamChat(
      {
        provider: agent.provider,
        model: agent.model,
        apiKey: agent.apiKey || undefined,
        baseUrl: agent.baseUrl,
        temperature: agent.temperature,
        maxTokens: agent.maxTokens
      },
      turns,
      {
        signal: opts.signal,
        onDelta: (chunk) => {
          raw += chunk;
          const cleaned = raw
            .replace(/<tool(?:\s+name=["'][^"']*["'])?\s*>[\s\S]*?$/i, "")
            .replace(/<tool(?:\s+name=["'][^"']*["'])?\s*>[\s\S]*?<\/tool>/gi, "")
            .replace(/```tool[\s\S]*?(```|$)/gi, "");
          if (cleaned.length > emitted) {
            onDelta(cleaned.slice(emitted));
            emitted = cleaned.length;
          }
        }
      },
      schemas
    );

    const native = result.toolCalls.map((tc) => {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(tc.arguments || "{}");
      } catch {
        args = {};
      }
      return { id: tc.id, name: fromNativeName(tc.name), args };
    });

    const parsed = extractToolCalls(result.content);
    finalText = parsed.clean || result.content;

    const useNative = native.length > 0;
    const calls: ToolCall[] = useNative
      ? native.map((c) => ({ name: c.name, args: c.args }))
      : parsed.calls;

    if (!calls.length) {
      if (result.content.length && !emitted) onDelta(result.content);
      return { text: finalText, calls: allCalls, iterations };
    }

    if (useNative) {
      turns.push({
        role: "assistant",
        content: result.content || "",
        tool_calls: native.map((c) => ({
          id: c.id,
          type: "function" as const,
          function: { name: nativeName(c.name), arguments: JSON.stringify(c.args) }
        }))
      });
      for (const c of native) {
        const { ok, result: toolResult } = await executeTool(c.name, c.args, ctx);
        allCalls.push({ name: c.name, args: c.args });
        onTool({ name: c.name, args: c.args }, toolResult, ok);
        turns.push({ role: "tool", content: toolResult, tool_call_id: c.id });
      }
    } else {
      turns.push({ role: "assistant", content: parsed.clean || "(вызов инструментов)" });
      for (const c of calls) {
        const { ok, result: toolResult } = await executeTool(c.name, c.args, ctx);
        allCalls.push(c);
        onTool(c, toolResult, ok);
        turns.push({
          role: "user",
          content: '<tool_result name="' + c.name + '" ok="' + ok + '">' + toolResult + "</tool_result>"
        });
      }
    }
  }

  return { text: finalText, calls: allCalls, iterations };
}
