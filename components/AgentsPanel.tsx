"use client";

import { useEffect, useState } from "react";
import type { Agent } from "@/lib/types";
import { CORE_SKILLS } from "@/lib/skills";
import { createAgent, deleteAgent, setActiveAgent, toggleSwarmAgent, updateAgent, useApp } from "@/lib/store";
import { Btn, Field, Modal } from "./ui";

const POLLINATION_HINTS = ["openai-fast"];
const OPENROUTER_HINTS = [
  "deepseek/deepseek-chat-v3-0324:free",
  "google/gemini-2.0-flash-exp:free",
  "meta-llama/llama-3.3-70b-instruct:free",
  "qwen/qwen-2.5-72b-instruct:free",
  "mistralai/mistral-small-3.1-24b-instruct:free"
];

const EMOJIS = ["🤖", "🛰", "🛠", "✍️", "🧠", "🔍", "🧪", "📊", "🧭", "⚡", "🎯", "🗂"];

export function AgentList() {
  const s = useApp();
  const [editing, setEditing] = useState<Agent | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <span className="text-[11px] uppercase tracking-wide text-muted">Агенты</span>
        <Btn variant="ghost" onClick={() => setCreating(true)}>
          + новый
        </Btn>
      </div>

      {s.agents.map((a) => {
        const active = a.id === s.activeAgentId;
        const inSwarm = s.swarmAgentIds.includes(a.id);
        return (
          <div
            key={a.id}
            className={
              "group flex cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-2 transition " +
              (active ? "border-line bg-panel2" : "border-transparent hover:bg-panel")
            }
            onClick={() => setActiveAgent(a.id)}
          >
            <button
              className={
                "flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[9px] " +
                (inSwarm ? "border-accent bg-accent text-[#0b1206]" : "border-line")
              }
              title="Добавить в рой (параллельный запуск)"
              onClick={(e) => {
                e.stopPropagation();
                toggleSwarmAgent(a.id);
              }}
            >
              {inSwarm ? "✓" : ""}
            </button>
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-base"
              style={{ background: a.color + "22", border: "1px solid " + a.color + "55" }}
            >
              {a.emoji}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] text-slate-200">{a.name}</div>
              <div className="flex items-center gap-1">
                <span className="truncate text-[10px] text-muted">
                  {a.provider} · {a.model}
                </span>
                {a.skills.some((x) => x.startsWith("screen.")) && (
                  <span className="chip flex-none border-accent/30 text-[9px] text-accent">экран</span>
                )}
                {a.skills.some((x) => x.startsWith("web.")) && (
                  <span className="chip flex-none border-accent2/30 text-[9px] text-accent2">веб</span>
                )}
              </div>
            </div>
            <button
              className="opacity-0 text-muted transition group-hover:opacity-100 hover:text-slate-200"
              onClick={(e) => {
                e.stopPropagation();
                setEditing(a);
              }}
            >
              ✎
            </button>
          </div>
        );
      })}

      {(creating || editing) && (
        <AgentEditor
          agent={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function AgentEditor({ agent, onClose }: { agent: Agent | null; onClose: () => void }) {
  const s = useApp();
  const blank: Agent = {
    id: "",
    name: "Новый агент",
    emoji: "🤖",
    tagline: "Опиши, что он делает.",
    provider: "pollinations",
    model: "openai-fast",
    apiKey: "",
    baseUrl: "",
    systemPrompt: "",
    skills: CORE_SKILLS.map((x) => x.id),
    temperature: 0.7,
    maxTokens: 1200,
    useMemory: true,
    color: "#a3e635",
    createdAt: 0,
    updatedAt: 0
  };
  const [draft, setDraft] = useState<Agent>(agent ?? blank);
  const [models, setModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);

  useEffect(() => {
    if (agent) setDraft(agent);
  }, [agent?.id]);

  const loadModels = async () => {
    setLoadingModels(true);
    try {
      const res = await fetch("https://openrouter.ai/api/v1/models");
      const data = await res.json();
      const free = (data?.data ?? [])
        .filter((m: any) => m.id.endsWith(":free"))
        .slice(0, 40)
        .map((m: any) => m.id);
      setModels(free.length ? free : OPENROUTER_HINTS);
    } catch {
      setModels(OPENROUTER_HINTS);
    } finally {
      setLoadingModels(false);
    }
  };

  const save = async () => {
    if (!draft.name.trim()) return;
    if (agent) await updateAgent(agent.id, draft);
    else await createAgent(draft);
    onClose();
  };

  const toggleSkill = (id: string) => {
    setDraft((d) => ({
      ...d,
      skills: d.skills.includes(id) ? d.skills.filter((x) => x !== id) : [...d.skills, id]
    }));
  };

  const hints = draft.provider === "pollinations" ? POLLINATION_HINTS : OPENROUTER_HINTS;

  return (
    <Modal title={agent ? "Настройка агента" : "Новый агент"} onClose={onClose} wide>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Field label="Имя">
              <input
                className="field"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </Field>
            <Field label="Эмодзи">
              <div className="flex flex-wrap gap-1">
                {EMOJIS.map((e) => (
                  <button
                    key={e}
                    className={
                      "h-8 w-8 rounded-lg border text-base " +
                      (draft.emoji === e ? "border-accent bg-accent/10" : "border-line bg-panel2")
                    }
                    onClick={() => setDraft({ ...draft, emoji: e })}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </Field>
          </div>

          <Field label="Короткое описание (влияет на характер)">
            <input
              className="field"
              value={draft.tagline}
              onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
            />
          </Field>

          <div className="grid grid-cols-2 gap-2">
            <Field label="Провайдер">
              <select
                className="field"
                value={draft.provider}
                onChange={(e) => setDraft({ ...draft, provider: e.target.value as Agent["provider"] })}
              >
                <option value="pollinations">Pollinations (без ключа)</option>
                <option value="openrouter">OpenRouter (свой ключ)</option>
                <option value="custom">Свой OpenAI-совместимый</option>
              </select>
            </Field>
            <Field label="Модель">
              <input
                className="field"
                list="model-list"
                value={draft.model}
                onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              />
            </Field>
          </div>
          <datalist id="model-list">
            {[...hints, ...models].map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <Btn onClick={loadModels} disabled={loadingModels}>
            {loadingModels ? "Загрузка…" : "Подтянуть бесплатные модели OpenRouter"}
          </Btn>

          {draft.provider === "pollinations" && (
            <Field label="Pollinations API key (необязательно)" hint="Без ключа — 1 ответ в 45 секунд на IP. Ключ с enter.pollinations.ai снимает лимит.">
              <input
                className="field"
                type="password"
                placeholder="необязательно"
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
              />
            </Field>
          )}
          {draft.provider !== "pollinations" && (
            <Field label={draft.provider === "openrouter" ? "OpenRouter API key" : "API key (если нужен)"}>
              <input
                className="field"
                type="password"
                placeholder={draft.provider === "openrouter" ? "sk-or-v1-..." : "sk-..."}
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
              />
            </Field>
          )}
          {draft.provider === "custom" && (
            <Field label="Base URL (OpenAI-совместимый)">
              <input
                className="field"
                placeholder="http://localhost:11434/v1"
                value={draft.baseUrl}
                onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
              />
            </Field>
          )}

          <div className="grid grid-cols-2 gap-2">
            <Field label={"Температура " + draft.temperature.toFixed(2)}>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={draft.temperature}
                onChange={(e) => setDraft({ ...draft, temperature: Number(e.target.value) })}
              />
            </Field>
            <Field label={"Макс. токенов " + draft.maxTokens}>
              <input
                type="range"
                min={200}
                max={4000}
                step={100}
                value={draft.maxTokens}
                onChange={(e) => setDraft({ ...draft, maxTokens: Number(e.target.value) })}
              />
            </Field>
          </div>

          <Field label="Доп. системный промпт (необязательно)">
            <textarea
              className="field h-20 resize-none"
              value={draft.systemPrompt}
              onChange={(e) => setDraft({ ...draft, systemPrompt: e.target.value })}
            />
          </Field>

          {agent && (
            <Btn
              variant="ghost"
              onClick={async () => {
                await deleteAgent(agent.id);
                onClose();
              }}
            >
              🗑 Удалить агента
            </Btn>
          )}
        </div>

        <div className="space-y-2">
          <div className="text-[11px] uppercase tracking-wide text-muted">
            Скиллы ({draft.skills.length} включено)
          </div>
          <div className="max-h-[520px] space-y-1 overflow-y-auto pr-1">
            {CORE_SKILLS.map((sk) => (
              <button
                key={sk.id}
                onClick={() => toggleSkill(sk.id)}
                className={
                  "flex w-full items-start gap-2 rounded-lg border px-2.5 py-1.5 text-left transition " +
                  (draft.skills.includes(sk.id) ? "border-accent/40 bg-accent/5" : "border-line bg-panel2")
                }
              >
                <span
                  className={
                    "mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border text-[9px] " +
                    (draft.skills.includes(sk.id)
                      ? "border-accent bg-accent text-[#0b1206]"
                      : "border-line")
                  }
                >
                  {draft.skills.includes(sk.id) ? "✓" : ""}
                </span>
                <span className="min-w-0">
                  <span className="block text-[12px] text-slate-200">
                    {sk.id} <span className="text-muted">· {sk.name}</span>
                  </span>
                  <span className="block text-[10px] leading-snug text-muted">{sk.description}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="text-[10px] text-muted">
            Коннекторные инструменты ({s.connectors.length} подключено) добавляются автоматически.
          </div>
        </div>
      </div>

      <div className="mt-4 flex justify-end gap-2">
        <Btn variant="ghost" onClick={onClose}>
          Отмена
        </Btn>
        <Btn variant="accent" onClick={save}>
          Сохранить
        </Btn>
      </div>
    </Modal>
  );
}
