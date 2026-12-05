// Виртуальный Android: дерево элементов (как AccessibilityNodeInfo) + жесты.
// Тот же интерфейс DeviceBridge, который потом подключится к нативному модулю Android.

export type ElementRole =
  | "icon"
  | "text"
  | "title"
  | "button"
  | "switch"
  | "listitem"
  | "input"
  | "card";

export interface UIElement {
  id: string;
  role: ElementRole;
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  actionable?: boolean;
  value?: string;
  checked?: boolean;
}

export interface ThreadMessage {
  from: "me" | "them";
  text: string;
}

export interface Thread {
  id: string;
  title: string;
  msgs: ThreadMessage[];
}

export interface WeatherState {
  city: string;
  temp: number;
  desc: string;
  wind: number;
  days: { d: string; t: number; desc: string }[];
}

export interface DeviceState {
  screen: string;
  stack: string[];
  scrollY: number;
  focus: string | null;
  draft: string;
  wifi: boolean;
  bluetooth: boolean;
  airplane: boolean;
  brightness: number;
  notes: string[];
  threads: Thread[];
  currentThread: string | null;
  weather: WeatherState | null;
  lastAction: string;
}

export const SCREEN_W = 360;
export const SCREEN_H = 720;

export const APPS = [
  { id: "messages", name: "Сообщения", emoji: "💬", color: "#3b82f6" },
  { id: "weather", name: "Погода", emoji: "🌤", color: "#0ea5e9" },
  { id: "settings", name: "Настройки", emoji: "⚙️", color: "#8b5cf6" },
  { id: "notes", name: "Заметки", emoji: "📝", color: "#f59e0b" },
  { id: "browser", name: "Браузер", emoji: "🌐", color: "#10b981" },
  { id: "camera", name: "Камера", emoji: "📷", color: "#64748b" },
  { id: "music", name: "Музыка", emoji: "🎵", color: "#ec4899" },
  { id: "maps", name: "Карты", emoji: "🗺", color: "#f97316" }
];

export function defaultDevice(): DeviceState {
  return {
    screen: "home",
    stack: [],
    scrollY: 0,
    focus: null,
    draft: "",
    wifi: true,
    bluetooth: true,
    airplane: false,
    brightness: 80,
    notes: ["Купить молоко", "Позвонить Саше в 18:00"],
    threads: [
      {
        id: "t1",
        title: "Мама",
        msgs: [
          { from: "them", text: "Привет! Ты как?" },
          { from: "me", text: "Привет! Нормально, готовлюсь к запуску" }
        ]
      },
      { id: "t2", title: "Рабочий чат", msgs: [{ from: "them", text: "Скинь смету до вечера" }] },
      { id: "t3", title: "Сергей", msgs: [{ from: "them", text: "Погнали деплой 🚀" }] }
    ],
    currentThread: null,
    weather: null,
    lastAction: "boot"
  };
}

function row(y: number, id: string, text: string, role: ElementRole, extra: Partial<UIElement> = {}): UIElement {
  return { id, role, text, x: 16, y, w: SCREEN_W - 32, h: 44, ...extra };
}

export function buildScreen(d: DeviceState): { title: string; elements: UIElement[] } {
  const els: UIElement[] = [];

  // Статус-бар виден на любом экране: агент должен понимать состояние Wi-Fi/авиарежима.
  els.push({ id: "status.time", role: "text", text: "9:41", x: 16, y: 12, w: 60, h: 20 });
  els.push({
    id: "status.wifi",
    role: "text",
    text: d.airplane ? "✈️" : d.wifi ? "Wi-Fi" : "LTE",
    x: SCREEN_W - 110,
    y: 12,
    w: 94,
    h: 20
  });

  if (d.screen === "home") {
    const cols = 4;
    const cell = 80;
    APPS.forEach((app, i) => {
      const col = i % cols;
      const rowIdx = Math.floor(i / cols);
      els.push({
        id: `app.${app.id}`,
        role: "icon",
        text: app.name,
        x: 16 + col * cell,
        y: 72 + rowIdx * 108,
        w: 64,
        h: 64,
        actionable: true
      });
    });
    els.push({
      id: "home.hint",
      role: "text",
      text: "Агент видит этот экран и может нажимать элементы",
      x: 16,
      y: SCREEN_H - 120,
      w: SCREEN_W - 32,
      h: 24
    });
    return { title: "Домой", elements: els };
  }

  if (d.screen === "weather") {
    els.push(row(48, "w.title", d.weather ? `${d.weather.city}` : "Погода", "title"));
    if (!d.weather) {
      els.push(row(110, "w.empty", "Данных пока нет — попроси агента включить погоду", "text"));
    } else {
      els.push(row(110, "w.temp", `${d.weather.temp}° · ${d.weather.desc}`, "card"));
      els.push(row(168, "w.wind", `Ветер ${d.weather.wind} м/с`, "text"));
      d.weather.days.forEach((day, i) => {
        els.push({
          id: `w.day.${i}`,
          role: "listitem",
          text: `${day.d}  ${day.t}°  ${day.desc}`,
          x: 16,
          y: 210 + i * 46,
          w: SCREEN_W - 32,
          h: 40
        });
      });
    }
    return { title: "Погода", elements: els };
  }

  if (d.screen === "settings") {
    els.push(row(48, "s.title", "Настройки", "title"));
    els.push(row(104, "s.wifi", "Wi-Fi", "switch", { actionable: true, checked: d.wifi, value: d.wifi ? "вкл" : "выкл" }));
    els.push(row(152, "s.bt", "Bluetooth", "switch", { actionable: true, checked: d.bluetooth, value: d.bluetooth ? "вкл" : "выкл" }));
    els.push(row(200, "s.air", "Авиарежим", "switch", { actionable: true, checked: d.airplane, value: d.airplane ? "вкл" : "выкл" }));
    els.push(row(248, "s.bright", `Яркость: ${d.brightness}%`, "listitem", { actionable: true }));
    els.push(row(296, "s.about", "О системе", "listitem", { actionable: true }));
    els.push(row(344, "s.storage", "Хранилище: 12.4 ГБ свободно", "listitem"));
    return { title: "Настройки", elements: els };
  }

  if (d.screen === "notes") {
    els.push(row(48, "n.title", `Заметки (${d.notes.length})`, "title"));
    if (d.notes.length === 0) {
      els.push(row(100, "n.empty", "Заметок нет", "text"));
    }
    d.notes.forEach((note, i) => {
      els.push({ id: `n.item.${i}`, role: "listitem", text: note, x: 16, y: 100 + i * 48, w: SCREEN_W - 32, h: 42 });
    });
    els.push({
      id: "n.input",
      role: "input",
      text: d.focus === "n.input" ? d.draft : "Новая заметка...",
      value: d.draft,
      x: 16,
      y: SCREEN_H - 110,
      w: SCREEN_W - 120,
      h: 44,
      actionable: true
    });
    els.push({
      id: "n.save",
      role: "button",
      text: "Сохранить",
      x: SCREEN_W - 92,
      y: SCREEN_H - 110,
      w: 76,
      h: 44,
      actionable: true
    });
    return { title: "Заметки", elements: els };
  }

  if (d.screen === "messages") {
    if (d.currentThread) {
      const t = d.threads.find((x) => x.id === d.currentThread);
      els.push(row(48, "m.title", t?.title ?? "Чат", "title"));
      t?.msgs.forEach((m, i) => {
        els.push({
          id: `m.msg.${i}`,
          role: "text",
          text: `${m.from === "me" ? "Я" : "Он"}: ${m.text}`,
          x: 16,
          y: 100 + i * 40,
          w: SCREEN_W - 32,
          h: 36
        });
      });
      els.push({
        id: "m.input",
        role: "input",
        text: d.focus === "m.input" ? d.draft : "Сообщение...",
        value: d.draft,
        x: 16,
        y: SCREEN_H - 110,
        w: SCREEN_W - 120,
        h: 44,
        actionable: true
      });
      els.push({
        id: "m.send",
        role: "button",
        text: "Отправить",
        x: SCREEN_W - 92,
        y: SCREEN_H - 110,
        w: 76,
        h: 44,
        actionable: true
      });
    } else {
      els.push(row(48, "m.title", "Сообщения", "title"));
      d.threads.forEach((t, i) => {
        els.push({
          id: `m.thread.${t.id}`,
          role: "listitem",
          text: t.title,
          x: 16,
          y: 100 + i * 48,
          w: SCREEN_W - 32,
          h: 42,
          actionable: true
        });
      });
    }
    return { title: "Сообщения", elements: els };
  }

  if (d.screen === "browser") {
    els.push(row(48, "b.title", "ant.press — главная", "title"));
    els.push(row(96, "b.h1", "Агентные платформы", "card"));
    els.push(row(150, "b.p1", "Свободные модели, коннекторы и скиллы — из любой точки мира.", "text"));
    els.push(row(200, "b.h2", "Что доступно", "card"));
    els.push(row(250, "b.p2", "• Pollinations — бесплатно, без ключа\n• OpenRouter — свои ключи\n• Коннекторы: погода, GitHub, Telegram", "text"));
    els.push(row(330, "b.reload", "Обновить страницу", "button", { actionable: true }));
    return { title: "Браузер", elements: els };
  }

  if (d.screen === "camera") {
    els.push(row(48, "c.title", "Камера", "title"));
    els.push(row(120, "c.msg", "Камера доступна только в нативном Android-приложении.", "text"));
    els.push(row(180, "c.shot", "Сделать снимок", "button", { actionable: true }));
    return { title: "Камера", elements: els };
  }

  if (d.screen === "music") {
    els.push(row(48, "mu.title", "Сейчас играет", "title"));
    els.push(row(110, "mu.track", "Anthill Theme — Йегрес", "card"));
    els.push(row(170, "mu.next", "Далее: Агентские будни", "text"));
    return { title: "Музыка", elements: els };
  }

  if (d.screen === "maps") {
    els.push(row(48, "mp.title", "Карты", "title"));
    els.push(row(110, "mp.you", "Вы здесь: Москва, Тверская 12", "card"));
    els.push(row(170, "mp.route", "Маршрут до офиса: 24 мин", "text"));
    return { title: "Карты", elements: els };
  }

  return { title: "Экран", elements: els };
}

export type DeviceAction =
  | { type: "read" }
  | { type: "tap"; id?: string; x?: number; y?: number }
  | { type: "swipe"; x1: number; y1: number; x2: number; y2: number }
  | { type: "scroll"; direction: "up" | "down" }
  | { type: "type"; text: string }
  | { type: "back" }
  | { type: "launch"; appId: string }
  | { type: "press"; id: string };

export interface DeviceResult {
  ok: boolean;
  message: string;
  state: DeviceState;
  focusId?: string;
}

function findElement(d: DeviceState, id?: string, x?: number, y?: number): UIElement | undefined {
  const { elements } = buildScreen(d);
  if (id) return elements.find((e) => e.id === id);
  if (typeof x === "number" && typeof y === "number") {
    return elements.find(
      (e) => x >= e.x && x <= e.x + e.w && y >= e.y - d.scrollY && y <= e.y - d.scrollY + e.h
    );
  }
  return undefined;
}

export function applyDeviceAction(d: DeviceState, a: DeviceAction): DeviceResult {
  const res = applyDeviceActionInner(d, a);
  const kind = a.type + (("id" in a && a.id) ? ":" + a.id : "");
  res.state.lastAction = kind + " → " + res.message;
  return res;
}

function applyDeviceActionInner(d: DeviceState, a: DeviceAction): DeviceResult {
  const state: DeviceState = { ...d, threads: d.threads.map((t) => ({ ...t, msgs: [...t.msgs] })), notes: [...d.notes] };

  if (a.type === "read") {
    return { ok: true, message: JSON.stringify(buildScreen(state)), state };
  }

  if (a.type === "tap" || a.type === "press") {
    const id = a.id;
    const ax = a.type === "tap" ? a.x : undefined;
    const ay = a.type === "tap" ? a.y : undefined;
    const el = findElement(state, id, ax, ay);
    if (!el) return { ok: false, message: "Элемент не найден", state };

    if (el.id.startsWith("app.")) {
      const appId = el.id.slice(4);
      state.stack = [...state.stack, state.screen];
      state.screen = appId;
      state.scrollY = 0;
      state.focus = null;
      state.draft = "";
      return { ok: true, message: `Открыто приложение ${el.text}`, state };
    }
    if (el.id === "s.wifi") {
      state.wifi = !state.wifi;
      return { ok: true, message: `Wi-Fi ${state.wifi ? "включён" : "выключен"}`, state };
    }
    if (el.id === "s.bt") {
      state.bluetooth = !state.bluetooth;
      return { ok: true, message: `Bluetooth ${state.bluetooth ? "включён" : "выключен"}`, state };
    }
    if (el.id === "s.air") {
      state.airplane = !state.airplane;
      return { ok: true, message: `Авиарежим ${state.airplane ? "включён" : "выключен"}`, state };
    }
    if (el.id === "s.bright") {
      state.brightness = (state.brightness + 20) % 100 + 5;
      return { ok: true, message: `Яркость: ${state.brightness}%`, state };
    }
    if (el.id === "n.input" || el.id === "m.input") {
      state.focus = el.id;
      return { ok: true, message: `Фокус на поле ввода ${el.id}`, state, focusId: el.id };
    }
    if (el.id === "n.save") {
      const text = state.draft.trim();
      if (!text) return { ok: false, message: "Поле заметки пустое", state };
      state.notes = [text, ...state.notes];
      state.draft = "";
      state.focus = null;
      return { ok: true, message: `Заметка сохранена: "${text}"`, state };
    }
    if (el.id === "m.send") {
      const text = state.draft.trim();
      if (!text) return { ok: false, message: "Поле сообщения пустое", state };
      const tid = state.currentThread;
      state.threads = state.threads.map((t) =>
        t.id === tid ? { ...t, msgs: [...t.msgs, { from: "me", text }] } : t
      );
      state.draft = "";
      state.focus = null;
      return { ok: true, message: `Сообщение отправлено: "${text}"`, state };
    }
    if (el.id.startsWith("m.thread.")) {
      state.currentThread = el.id.slice("m.thread.".length);
      state.scrollY = 0;
      return { ok: true, message: `Открыт чат: ${el.text}`, state };
    }
    if (el.id === "b.reload") {
      return { ok: true, message: "Страница обновлена", state };
    }
    if (el.id === "c.shot") {
      return { ok: false, message: "В веб-версии камера недоступна — нужен нативный модуль Android", state };
    }
    if (el.id === "s.about") {
      return { ok: true, message: "ANT 0.1.0 — веб-ядро агентной платформы", state };
    }
    return { ok: true, message: `Нажато: ${el.text}`, state };
  }

  if (a.type === "swipe") {
    const delta = a.y2 - a.y1;
    const max = 260;
    state.scrollY = Math.max(0, Math.min(max, state.scrollY + delta));
    return { ok: true, message: `Скролл: ${state.scrollY}`, state };
  }

  if (a.type === "scroll") {
    const delta = a.direction === "up" ? -120 : 120;
    state.scrollY = Math.max(0, Math.min(320, state.scrollY + delta));
    return { ok: true, message: `Прокрутка ${a.direction} (позиция ${state.scrollY})`, state };
  }

  if (a.type === "type") {
    if (!state.focus) {
      state.focus = state.screen === "notes" ? "n.input" : state.screen === "messages" ? "m.input" : null;
    }
    if (!state.focus) return { ok: false, message: "Нет активного поля ввода — сначала нажми на него", state };
    state.draft += a.text;
    return { ok: true, message: `Введено: ${a.text}`, state };
  }

  if (a.type === "back") {
    const prev = state.stack.pop();
    state.screen = prev ?? "home";
    state.focus = null;
    state.draft = "";
    return { ok: true, message: `Назад → ${state.screen}`, state };
  }

  if (a.type === "launch") {
    const app = APPS.find((x) => x.id === a.appId);
    if (!app) return { ok: false, message: `Нет приложения ${a.appId}`, state };
    state.stack = [...state.stack, state.screen];
    state.screen = app.id;
    state.scrollY = 0;
    state.focus = null;
    state.draft = "";
    return { ok: true, message: `Открыто приложение ${app.name}`, state };
  }

  return { ok: false, message: "Неизвестное действие", state };
}
