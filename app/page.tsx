"use client";

import { useEffect, useState } from "react";
import { AgentList } from "@/components/AgentsPanel";
import ChatPanel from "@/components/ChatPanel";
import ConnectorsPanel from "@/components/ConnectorsPanel";
import PhonePanel from "@/components/PhonePanel";
import SettingsPanel from "@/components/SettingsPanel";
import { Btn } from "@/components/ui";
import {
  deleteSession,
  initStore,
  newSession,
  selectSession,
  setActiveAgent,
  setSwarmMode,
  useApp
} from "@/lib/store";

type Tab = "device" | "connectors" | "settings";
type Pane = "agents" | "chat" | "device";

export default function Page() {
  const s = useApp();
  const [tab, setTab] = useState<Tab>("device");
  const [pane, setPane] = useState<Pane>("chat");

  useEffect(() => {
    void initStore();
    const onPick = (ev: Event) => {
      const id = (ev as CustomEvent<string>).detail;
      if (id) setActiveAgent(id);
    };
    window.addEventListener("ant:pick-agent", onPick);
    return () => window.removeEventListener("ant:pick-agent", onPick);
  }, []);

  if (!s.ready) {
    return (
      <div className="flex h-screen items-center justify-center text-sm text-muted">
        <span className="mr-2 dot" /> Загружаю муравейник…
      </div>
    );
  }

  const activeAgent = s.agents.find((a) => a.id === s.activeAgentId);

  return (
    <div className="flex h-screen flex-col overflow-hidden" data-running={s.running ? "1" : "0"}>
      <header className="flex items-center gap-3 border-b border-line bg-panel/60 px-4 py-2.5 backdrop-blur">
        <div className="flex items-center gap-2">
          <span className="text-lg">🐜</span>
          <span className="text-[15px] font-semibold tracking-tight text-slate-100">ANT</span>
        </div>
        <span className="hidden text-[11px] text-muted sm:block">
          бесплатные ИИ-агенты · свои коннекторы · рой агентов
        </span>

        <div className="flex items-center gap-1 rounded-lg border border-line bg-panel2 p-0.5 lg:hidden">
          {(
            [
              ["agents", "Агенты"],
              ["chat", "Чат"],
              ["device", "Устройство"]
            ] as [Pane, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setPane(id)}
              className={
                "rounded-md px-2.5 py-1 text-[12px] transition " +
                (pane === id ? "bg-accent/15 text-accent" : "text-muted")
              }
            >
              {label}
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => setSwarmMode(!s.swarmMode)}
            className={"btn " + (s.swarmMode ? "btn-accent" : "")}
            title="Все отмеченные агенты отвечают параллельно"
          >
            🐝 Рой {s.swarmMode ? "вкл" : "выкл"}
            {s.swarmMode && s.swarmAgentIds.length ? " (" + s.swarmAgentIds.length + ")" : ""}
          </button>
          <Btn onClick={() => void newSession()} title="Новая сессия">
            + сессия
          </Btn>
          <span className="chip hidden md:inline-flex">
            {activeAgent ? activeAgent.emoji + " " + activeAgent.name : "—"}
          </span>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[210px_minmax(0,1fr)_330px] xl:grid-cols-[240px_minmax(0,1fr)_400px]">
        <aside
          className={
            "min-h-0 flex-col overflow-y-auto border-r border-line bg-panel/40 p-3 lg:flex " +
            (pane === "agents" ? "flex" : "hidden")
          }
        >
          <AgentList />

          <div className="mt-5">
            <div className="px-1 text-[11px] uppercase tracking-wide text-muted">Сессии</div>
            <div className="mt-2 space-y-1">
              {s.sessions.map((sess) => (
                <div
                  key={sess.id}
                  className={
                    "group flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-[12px] " +
                    (sess.id === s.activeSessionId ? "bg-panel2 text-slate-100" : "text-muted hover:bg-panel")
                  }
                  onClick={() => void selectSession(sess.id)}
                >
                  <span className="truncate">{sess.title}</span>
                  <button
                    className="opacity-0 transition group-hover:opacity-100"
                    onClick={(e) => {
                      e.stopPropagation();
                      void deleteSession(sess.id);
                    }}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-line bg-panel p-3 text-[10px] leading-relaxed text-muted">
            <div className="mb-1 font-semibold text-slate-300">Как это работает</div>
            <ol className="list-decimal space-y-1 pl-3">
              <li>Выбери агента слева или кликни пример в чате — агент подставится сам.</li>
              <li>Напиши задачу. Агент сам вызовет нужные инструменты (погода, поиск, экран).</li>
              <li>Устройство справа — то, чем агент управляет. Там видно его действия.</li>
              <li>Отметь нескольких галочкой и включи «Рой» — ответят параллельно.</li>
            </ol>
          </div>
        </aside>

        <main
          className={
            "min-h-0 flex-col bg-ink/40 lg:flex " + (pane === "chat" ? "flex" : "hidden")
          }
        >
          <ChatPanel />
        </main>

        <aside
          className={
            "min-h-0 flex-col border-l border-line bg-panel/40 lg:flex " +
            (pane === "device" ? "flex" : "hidden")
          }
        >
          <div className="flex gap-1 border-b border-line p-2">
            {(
              [
                ["device", "Устройство"],
                ["connectors", "Коннекторы"],
                ["settings", "Настройки"]
              ] as [Tab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={
                  "flex-1 rounded-lg px-2 py-1.5 text-[12px] transition " +
                  (tab === id ? "bg-panel2 text-slate-100" : "text-muted hover:text-slate-300")
                }
              >
                {label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {tab === "device" && <PhonePanel />}
            {tab === "connectors" && <ConnectorsPanel />}
            {tab === "settings" && <SettingsPanel />}
          </div>
        </aside>
      </div>

      {!!s.toasts.length && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2 space-y-2">
          {s.toasts.map((t) => (
            <div
              key={t.id}
              className={
                "pop rounded-xl border px-3 py-2 text-[12px] shadow-xl " +
                (t.kind === "err"
                  ? "border-rose-500/40 bg-rose-950/80 text-rose-200"
                  : "border-line bg-panel2 text-slate-200")
              }
            >
              {t.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
