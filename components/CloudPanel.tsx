"use client";

import { useEffect, useState } from "react";
import {
  currentUser,
  pullAgents,
  sendMagicLink,
  signOut,
  supabaseConfigured,
  syncAgents,
  type CloudStatus
} from "@/lib/supabase";
import { createAgent, useApp } from "@/lib/store";
import { Btn } from "./ui";

export default function CloudPanel() {
  const s = useApp();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<CloudStatus>({
    configured: supabaseConfigured,
    signedIn: false,
    email: null
  });
  const [log, setLog] = useState("");

  useEffect(() => {
    void currentUser().then((u) =>
      setStatus({ configured: supabaseConfigured, signedIn: Boolean(u), email: u?.email ?? null })
    );
  }, []);

  if (!supabaseConfigured) {
    return (
      <div className="rounded-xl border border-line bg-panel p-3 text-[11px] leading-relaxed text-muted">
        <div className="mb-1 font-semibold text-slate-200">Облако выключено</div>
        <p>
          Приложение полностью рабочее без облака: агенты, сессии и память живут в IndexedDB
          браузера. Чтобы включить синхронизацию между устройствами, добавь переменные окружения
          NEXT_PUBLIC_SUPABASE_URL и NEXT_PUBLIC_SUPABASE_ANON_KEY, выполни supabase/schema.sql и
          перезадеплой.
        </p>
      </div>
    );
  }

  const signIn = async () => {
    const res = await sendMagicLink(email.trim());
    setLog(res.message);
  };

  const doSync = async () => {
    const res = await syncAgents(s.agents);
    const remote = await pullAgents();
    let added = 0;
    for (const a of remote) {
      if (!s.agents.some((x) => x.id === a.id)) {
        await createAgent(a);
        added += 1;
      }
    }
    setLog(res.message + (added ? " — добавлено из облака: " + added : ""));
  };

  return (
    <div className="rounded-xl border border-line bg-panel p-3 text-[11px] leading-relaxed">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-semibold text-slate-200">Облако (Supabase)</span>
        <span className="chip">{status.signedIn ? status.email ?? "вход" : "не войден"}</span>
      </div>

      {!status.signedIn ? (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              className="field"
              type="email"
              placeholder="твоя почта"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Btn variant="accent" onClick={signIn} disabled={!email.trim()}>
              Войти
            </Btn>
          </div>
          <div className="text-muted">Пришлём magic-link — без пароля.</div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Btn variant="accent" onClick={doSync}>
              Синхронизировать
            </Btn>
            <Btn
              onClick={async () => {
                await signOut();
                setStatus({ configured: true, signedIn: false, email: null });
                setLog("Вышел из аккаунта");
              }}
            >
              Выйти
            </Btn>
          </div>
        </div>
      )}

      {log && <div className="mt-2 text-accent">{log}</div>}
    </div>
  );
}
