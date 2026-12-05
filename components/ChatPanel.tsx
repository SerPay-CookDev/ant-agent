"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { sendMessage, useApp } from "@/lib/store";

const DEVICE_WORDS =
  /авиарежим|wi-?fi|блютуз|bluetooth|экран|заметк|сообщени|приложени|настройк|телефон|устройств|камер|звонок/i;

const EXAMPLES = [
  { text: "Какая сейчас погода в Москве?", agent: "web" },
  { text: "Включи авиарежим в настройках", agent: "screen" },
  { text: "Открой заметки и сохрани «Купить хлеб»", agent: "screen" },
  { text: "Найди в интернете, что такое AccessibilityNodeInfo", agent: "web" }
];

export default function ChatPanel() {
  const s = useApp();
  const [text, setText] = useState("");
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [s.messages.length, s.messages[s.messages.length - 1]?.content]);

  const agentName = (id: string) => s.agents.find((a) => a.id === id)?.name ?? "Агент";
  const agentEmoji = (id: string) => s.agents.find((a) => a.id === id)?.emoji ?? "🤖";

  const active = s.agents.find((a) => a.id === s.activeAgentId);
  const canScreen = !!active?.skills.some((x) => x.startsWith("screen."));
  const canWeb = !!active?.skills.some((x) => x.startsWith("web."));

  const pickExample = (ex: (typeof EXAMPLES)[number]) => {
    const target = s.agents.find((a) =>
      ex.agent === "screen" ? a.skills.some((x) => x.startsWith("screen.")) : a.skills.some((x) => x.startsWith("web."))
    );
    if (target && target.id !== s.activeAgentId) {
      // переключаем активного агента
      const ev = new CustomEvent("ant:pick-agent", { detail: target.id });
      window.dispatchEvent(ev);
    }
    setText(ex.text);
  };

  const submit = async () => {
    const t = text;
    setText("");
    await sendMessage(t);
  };

  const hint = useMemo(() => {
    if (DEVICE_WORDS.test(text) && !canScreen) {
      return "Задача про устройство — лучше отдать её агенту «Пилот» (он управляет экраном).";
    }
    return null;
  }, [text, canScreen]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {!s.messages.length && (
          <div className="mx-auto max-w-xl pt-8 text-center">
            <div className="mb-2 text-4xl">🐜</div>
            <div className="text-slate-100">ANT — агентная платформа</div>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              Выбери агента слева, напиши задачу — он ответит и может вызвать инструменты
              (погода, поиск, управление экраном). Нажми пример, чтобы попробовать:
            </p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex.text}
                  onClick={() => pickExample(ex)}
                  className="rounded-xl border border-line bg-panel px-3 py-2 text-left text-[12px] text-slate-300 transition hover:border-accent/40 hover:bg-panel2"
                >
                  <span className="mr-1.5 text-[10px] uppercase tracking-wide text-accent2">
                    {ex.agent === "screen" ? "устройство" : "интернет"}
                  </span>
                  {ex.text}
                </button>
              ))}
            </div>
          </div>
        )}
        {s.messages.map((m) => (
          <div key={m.id} className={"flex gap-2.5 " + (m.role === "user" ? "justify-end" : "")}>
            {m.role !== "user" && (
              <div
                className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm"
                style={{ background: "#131a23", border: "1px solid #1d2733" }}
              >
                {agentEmoji(m.agentId)}
              </div>
            )}
            <div
              className={
                "max-w-[78%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed " +
                (m.role === "user"
                  ? "bg-accent/90 text-[#0b1206]"
                  : "border border-line bg-panel2 text-slate-200")
              }
            >
              {m.role === "assistant" && (
                <div className="mb-1 flex items-center gap-2 text-[11px] text-muted">
                  <span style={{ color: "#a3e635" }}>{agentName(m.agentId)}</span>
                  {s.swarmMode && <span className="chip">рой</span>}
                </div>
              )}

              {m.content ? (
                <div className="whitespace-pre-wrap break-words">{m.content}</div>
              ) : (
                m.role === "assistant" && <span className="dot" />
              )}

              {!!m.toolResults?.length && (
                <details className="mt-2 rounded-lg border border-line bg-black/25 px-2 py-1 text-[11px]">
                  <summary className="cursor-pointer text-muted">
                    Инструменты: {m.toolResults.map((r) => r.name).join(", ")}
                  </summary>
                  <div className="mt-1 space-y-1">
                    {m.toolResults.map((r, i) => (
                      <div key={i}>
                        <span className={r.ok ? "text-accent" : "text-rose-400"}>●</span>{" "}
                        <span className="text-slate-300">{r.name}</span>
                        <pre className="mt-0.5 max-h-40 overflow-auto whitespace-pre-wrap break-words text-[10px] text-slate-400">
                          {r.result}
                        </pre>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
          </div>
        ))}
        <div ref={bottom} />
      </div>

      <div className="border-t border-line p-3">
        {active && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-muted">отвечает:</span>
            <span className="chip border-accent/40 text-accent">
              {active.emoji} {active.name}
            </span>
            {canScreen && <span className="chip">управляет экраном</span>}
            {canWeb && <span className="chip">ищет в интернете</span>}
            {!canScreen && !canWeb && <span className="chip">только текст и память</span>}
            {s.swarmMode && s.swarmAgentIds.length ? (
              <span className="chip border-accent2/40 text-accent2">
                рой: {s.swarmAgentIds.length} агента
              </span>
            ) : null}
          </div>
        )}

        {hint && (
          <div className="mb-2 rounded-lg border border-amber-500/25 bg-amber-500/5 px-2.5 py-1.5 text-[11px] text-amber-200">
            {hint}
          </div>
        )}

        <div className="flex items-end gap-2">
          <textarea
            className="field min-h-[42px] flex-1 resize-none"
            rows={1}
            placeholder="Написать агенту..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void submit();
              }
            }}
          />
          <button className="btn btn-accent h-[42px]" onClick={submit} disabled={s.running || !text.trim()}>
            {s.running ? "…" : "Отправить"}
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted">
          <span>Enter — отправить, Shift+Enter — новая строка</span>
          <span className="glow-line mx-1 hidden w-16 sm:block" />
          <span>Ключи хранятся только в этом браузере</span>
        </div>
      </div>
    </div>
  );
}
