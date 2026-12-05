"use client";

import { useState } from "react";
import { resetEverything, useApp } from "@/lib/store";
import CloudPanel from "./CloudPanel";
import { Btn } from "./ui";

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-lg border border-line bg-panel px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide text-muted">{label}</div>
      <div className="text-lg text-slate-100">{value}</div>
    </div>
  );
}

export default function SettingsPanel() {
  const s = useApp();
  const [copied, setCopied] = useState("");

  const exportJson = async () => {
    const payload = {
      agents: s.agents,
      sessions: s.sessions.map((x) => ({ id: x.id, title: x.title })),
      connectors: s.connectors.map((c) => ({ id: c.id, connectedAt: c.connectedAt })),
      memory: s.memory
    };
    const text = JSON.stringify(payload, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      setCopied("Скопировано " + text.length + " символов");
    } catch {
      setCopied("Скопирование недоступно — JSON выведен в консоль");
      console.log(text);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-slate-100">Настройки</h3>
        <p className="mt-1 text-[11px] leading-relaxed text-muted">
          Всё хранится в IndexedDB этого браузера. На сервер уходят только запросы к выбранной
          модели — так устроен BYOK.
        </p>
      </div>

      <CloudPanel />

      <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-[11px] leading-relaxed text-muted">
        <div className="mb-1 font-semibold text-amber-300">Про бесплатные тарифы</div>
        Pollinations без ключа — 1 ответ в 45 секунд на IP, клиент ждёт и повторяет сам.
        OpenRouter даёт много бесплатных моделей (":free") без такого лимита и нужен для
        параллельной работы роя агентов.
      </div>

      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <Stat label="Агентов" value={s.agents.length} />
        <Stat label="Сессий" value={s.sessions.length} />
        <Stat label="Коннекторов" value={s.connectors.length} />
        <Stat label="Заметок в памяти" value={s.memory.length} />
      </div>

      <div className="space-y-2">
        <Btn onClick={exportJson}>Экспорт конфигурации (JSON)</Btn>
        {copied && <div className="text-[11px] text-accent">{copied}</div>}
      </div>

      <div className="rounded-xl border border-line bg-panel p-3 text-[11px] leading-relaxed text-muted">
        <div className="mb-1 font-semibold text-slate-200">Supabase (по желанию)</div>
        <p className="mb-2">
          Задай NEXT_PUBLIC_SUPABASE_URL и NEXT_PUBLIC_SUPABASE_ANON_KEY, выполни SQL из файла
          supabase/schema.sql — и агенты будут синхронизироваться в облако между устройствами.
        </p>
        <p>
          RLS включён: каждый видит только свои агенты, общая библиотека скиллов — публичная на
          чтение и закрыта на запись для чужих.
        </p>
      </div>

      <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-[11px] text-muted">
        <div className="mb-1 font-semibold text-rose-300">Сброс</div>
        <p className="mb-2">Удалит агентов, сессии и память из этого браузера и заново создаст демо-агентов.</p>
        <Btn
          onClick={() => {
            if (window.confirm("Сбросить всё?")) resetEverything();
          }}
        >
          Сбросить локальные данные
        </Btn>
      </div>
    </div>
  );
}
