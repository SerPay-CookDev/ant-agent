"use client";

import { APPS, buildScreen } from "@/lib/device/simulator";
import { applyDeviceActionNow, useApp } from "@/lib/store";

export default function PhonePanel() {
  const s = useApp();
  const { title, elements } = buildScreen(s.device);
  const app = APPS.find((a) => a.id === s.device.screen);

  const onTap = (id: string) => {
    applyDeviceActionNow({ type: "tap", id });
  };

  return (
    <div className="flex flex-col items-center gap-3 origin-top scale-[0.8] xl:scale-100">
      <div className="phone">
        <div className="phone-screen">
          <div className="absolute left-0 right-0 top-0 flex h-9 items-center justify-between px-5 text-[11px] text-slate-400">
            <span>9:41</span>
            <span className="flex items-center gap-2">
              <span>{s.device.airplane ? "✈️" : s.device.wifi ? "📶" : "LTE"}</span>
              <span className="h-2.5 w-5 rounded-sm border border-slate-500" />
            </span>
          </div>

          <div className="absolute inset-x-0 bottom-0 top-9 overflow-hidden">
            {elements.map((e) => {
              if (e.id === "status.time" || e.id === "status.wifi") return null;
              const top = e.y - s.device.scrollY;
              if (top > 740 || top + e.h < -20) return null;

              const base =
                "elem elem-" +
                e.role +
                (e.actionable ? " elem-actionable" : "") +
                (e.id === "n.input" || e.id === "m.input" ? " elem-input" : "");

              const style = {
                left: e.x,
                top,
                width: e.w,
                height: e.h
              };

              if (e.role === "icon") {
                const a = APPS.find((x) => x.id === e.id.slice(4));
                return (
                  <div
                    key={e.id}
                    className={base}
                    style={style}
                    onClick={() => onTap(e.id)}
                    title={e.text}
                  >
                    <span
                      className="flex h-11 w-11 items-center justify-center rounded-2xl text-xl"
                      style={{ background: (a?.color ?? "#334155") + "22", border: "1px solid " + (a?.color ?? "#334155") + "55" }}
                    >
                      {a?.emoji ?? "📦"}
                    </span>
                    <span>{e.text}</span>
                  </div>
                );
              }

              if (e.role === "switch") {
                return (
                  <div key={e.id} className={base + " elem-switch"} style={style} onClick={() => onTap(e.id)}>
                    <span>{e.text}</span>
                    <span className={"sw" + (e.checked ? " on" : "")}>
                      <i />
                    </span>
                  </div>
                );
              }

              if (e.role === "input") {
                return (
                  <div key={e.id} className={base} style={style} onClick={() => onTap(e.id)}>
                    <span style={{ color: e.value ? "#dbe4ee" : "#5b6b7f" }}>{e.text}</span>
                  </div>
                );
              }

              return (
                <div key={e.id} className={base} style={style} onClick={e.actionable ? () => onTap(e.id) : undefined}>
                  <span>{e.text}</span>
                </div>
              );
            })}
          </div>

          <div className="absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-black/80 to-transparent" />
        </div>
      </div>

      <div className="w-[360px] space-y-1 text-[11px] text-muted">
        <div className="flex items-center justify-between">
          <span>
            Экран: <span className="text-slate-200">{app?.name ?? s.device.screen}</span> · {title}
          </span>
          <span>scroll {s.device.scrollY}</span>
        </div>
        <div className="truncate">Последнее действие: {s.device.lastAction}</div>
      </div>
    </div>
  );
}
