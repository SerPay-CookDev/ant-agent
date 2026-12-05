"use client";

import { useEffect, useRef, useState } from "react";
import { sendMessage, useApp } from "@/lib/store";

export default function ChatPanel() {
  const s = useApp();
  const [text, setText] = useState("");
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [s.messages.length, s.messages[s.messages.length - 1]?.content]);

  const agentName = (id: string) => s.agents.find((a) => a.id === id)?.name ?? "Агент";
  const agentEmoji = (id: string) => s.agents.find((a) => a.id === id)?.emoji ?? "🤖";

  const submit = async () => {
    const t = text;
    setText("");
    await sendMessage(t);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {!s.messages.length && (
          <div className="mx-auto max-w-lg pt-10 text-center text-sm text-muted">
            <div className="mb-3 text-4xl">🐜</div>
            <div className="text-slate-200">ANT — агентная платформа</div>
            <p className="mt-2 leading-relaxed">
              Спроси агента что угодно. Он умеет искать в интернете, звать коннекторы и управлять
              экраном устройства жестами. Попробуй: «включи авиарежим» или «какая погода в Москве».
            </p>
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
                <div className="mt-2 space-y-1">
                  {m.toolResults.map((r, i) => (
                    <details key={i} className="rounded-lg border border-line bg-black/30 px-2 py-1 text-[11px]">
                      <summary className="cursor-pointer text-muted">
                        <span className={r.ok ? "text-accent" : "text-rose-400"}>●</span> {r.name}
                      </summary>
                      <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words text-[10px] text-slate-400">
                        {r.result}
                      </pre>
                    </details>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={bottom} />
      </div>

      <div className="border-t border-line p-3">
        <div className="flex items-end gap-2">
          <textarea
            className="field min-h-[42px] flex-1 resize-none"
            rows={1}
            placeholder={
              s.swarmMode && s.swarmAgentIds.length
                ? "Спросить весь рой (" + s.swarmAgentIds.length + " агента)..."
                : "Написать агенту..."
            }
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
