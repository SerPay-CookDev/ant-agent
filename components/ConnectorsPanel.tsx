"use client";

import { useState } from "react";
import { CONNECTORS, connectorById } from "@/lib/connectors";
import { connectConnector, disconnectConnector, useApp } from "@/lib/store";
import { Btn } from "./ui";

export default function ConnectorsPanel() {
  const s = useApp();
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});

  const connected = (id: string) => s.connectors.some((c) => c.id === id);

  const toggle = async (id: string) => {
    if (connected(id)) {
      await disconnectConnector(id);
      return;
    }
    const def = connectorById(id);
    const values = drafts[id] ?? {};
    const missing = (def?.fields ?? []).filter((f) => f.required && !values[f.key]);
    if (missing.length) {
      window.alert("Заполни обязательные поля: " + missing.map((f) => f.label).join(", "));
      return;
    }
    await connectConnector(id, values);
  };

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-slate-100">Коннекторы</h3>
        <p className="mt-1 text-[11px] leading-relaxed text-muted">
          Подключённые коннекторы дают всем агентам дополнительные инструменты. Ключи хранятся
          локально в браузере.
        </p>
      </div>

      {CONNECTORS.map((c) => {
        const isOn = connected(c.id);
        const cfg = s.connectors.find((x) => x.id === c.id);
        return (
          <div key={c.id} className="rounded-xl border border-line bg-panel p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[13px] text-slate-200">
                  <span>{c.emoji}</span>
                  <span>{c.name}</span>
                  {isOn && <span className="chip border-accent/40 text-accent">подключён</span>}
                </div>
                <div className="mt-1 text-[11px] leading-snug text-muted">{c.description}</div>
                <div className="mt-1 text-[10px] text-muted/70">
                  инструменты: {c.tools.map((t) => t.id).join(", ")}
                </div>
              </div>
              <Btn variant={isOn ? "default" : "accent"} onClick={() => toggle(c.id)}>
                {isOn ? "Отключить" : "Подключить"}
              </Btn>
            </div>

            {!!c.fields.length && (
              <div className="mt-3 space-y-2">
                {c.fields.map((f) => (
                  <label key={f.key} className="block">
                    <span className="mb-1 block text-[10px] uppercase tracking-wide text-muted">
                      {f.label}
                      {f.required ? " *" : ""}
                    </span>
                    <input
                      className="field"
                      type={f.secret ? "password" : "text"}
                      placeholder={f.placeholder}
                      value={
                        isOn
                          ? ((cfg as Record<string, string> | undefined)?.[f.key] ?? "")
                          : (drafts[c.id]?.[f.key] ?? "")
                      }
                      onChange={(e) =>
                        setDrafts({
                          ...drafts,
                          [c.id]: { ...(drafts[c.id] ?? {}), [f.key]: e.target.value }
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
