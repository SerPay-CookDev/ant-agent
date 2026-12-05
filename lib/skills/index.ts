import type { Agent, ConnectorConfig, MemoryNote } from "../types";
import type { DeviceAction, DeviceResult, DeviceState, WeatherState } from "../device/simulator";
import { connectorForTool, toolsForConnectors, toolParamsSummary } from "../connectors";
import type { ConnectorToolDef } from "../connectors/impl";

export interface SkillContext {
  device: DeviceState;
  applyDevice(action: DeviceAction): DeviceResult;
  setWeather(w: WeatherState): void;
  memory: MemoryNote[];
  writeMemory(text: string): Promise<void>;
  connectors: ConnectorConfig[];
  agents: Agent[];
  delegate(agentId: string, task: string): Promise<string>;
  proxy(url: string, init?: RequestInit): Promise<Response>;
}

export interface SkillDef {
  id: string;
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  scope: "core" | "connector";
  run(args: Record<string, unknown>, ctx: SkillContext): Promise<string>;
}

const json = (v: unknown): string => JSON.stringify(v);

export const CORE_SKILLS: SkillDef[] = [
  {
    id: "screen.read",
    name: "Чтение экрана",
    description: "Считать текущий экран устройства: список элементов с id, координатами и текстом.",
    parameters: { type: "object", properties: {} },
    scope: "core",
    async run(_args, ctx) {
      return ctx.applyDevice({ type: "read" } as DeviceAction).message;
    }
  },
  {
    id: "screen.tap",
    name: "Нажатие",
    description: "Нажать на элемент экрана по его id (предпочтительно) или по координатам x/y.",
    parameters: {
      type: "object",
      properties: {
        id: { type: "string", description: "id элемента, например app.settings или s.wifi" },
        x: { type: "number", description: "координата X" },
        y: { type: "number", description: "координата Y" }
      }
    },
    scope: "core",
    async run(args, ctx) {
      const res = ctx.applyDevice({
        type: "tap",
        id: args.id ? String(args.id) : undefined,
        x: typeof args.x === "number" ? args.x : undefined,
        y: typeof args.y === "number" ? args.y : undefined
      });
      return (res.ok ? "OK: " : "Ошибка: ") + res.message;
    }
  },
  {
    id: "screen.swipe",
    name: "Свайп",
    description: "Провести пальцем по экрану: свайп вверх/вниз прокручивает списки.",
    parameters: {
      type: "object",
      properties: {
        from: { type: "string", description: "id элемента, от которого начинаем жест" },
        direction: { type: "string", description: "up или down (когда нет координат)" }
      }
    },
    scope: "core",
    async run(args, ctx) {
      const dir = String(args.direction ?? "up");
      return ctx.applyDevice({ type: "scroll", direction: dir === "down" ? "down" : "up" }).message;
    }
  },
  {
    id: "screen.scroll",
    name: "Прокрутка",
    description: "Прокрутить экран вверх или вниз.",
    parameters: {
      type: "object",
      properties: { direction: { type: "string", description: "up или down" } },
      required: ["direction"]
    },
    scope: "core",
    async run(args, ctx) {
      const dir = String(args.direction ?? "down") === "up" ? "up" : "down";
      return ctx.applyDevice({ type: "scroll", direction: dir }).message;
    }
  },
  {
    id: "screen.type",
    name: "Ввод текста",
    description: "Ввести текст в активное поле (сначала нажми на поле ввода).",
    parameters: {
      type: "object",
      properties: { text: { type: "string", description: "Текст для ввода" } },
      required: ["text"]
    },
    scope: "core",
    async run(args, ctx) {
      const res = ctx.applyDevice({ type: "type", text: String(args.text ?? "") });
      return (res.ok ? "OK: " : "Ошибка: ") + res.message;
    }
  },
  {
    id: "screen.back",
    name: "Назад",
    description: "Нажать системную кнопку «Назад».",
    parameters: { type: "object", properties: {} },
    scope: "core",
    async run(_args, ctx) {
      return ctx.applyDevice({ type: "back" }).message;
    }
  },
  {
    id: "screen.launch",
    name: "Запуск приложения",
    description:
      "Открыть приложение по id: messages, weather, settings, notes, browser, camera, music, maps.",
    parameters: {
      type: "object",
      properties: { app: { type: "string", description: "id приложения" } },
      required: ["app"]
    },
    scope: "core",
    async run(args, ctx) {
      const res = ctx.applyDevice({ type: "launch", appId: String(args.app ?? "") });
      return (res.ok ? "OK: " : "Ошибка: ") + res.message;
    }
  },
  {
    id: "web.search",
    name: "Поиск в интернете",
    description: "Найти информацию в интернете (Википедия + DuckDuckGo).",
    parameters: {
      type: "object",
      properties: { query: { type: "string", description: "Поисковый запрос" } },
      required: ["query"]
    },
    scope: "core",
    async run(args) {
      const q = String(args.query ?? "").trim();
      if (!q) return "Пустой запрос.";
      const out: Record<string, unknown> = {};

      // DuckDuckGo Instant Answer — часто без CORS, поэтому в отдельном try
      try {
        const res = await fetch(
          "https://api.duckduckgo.com/?q=" + encodeURIComponent(q) + "&format=json&no_html=1&skip_disambig=1",
          { headers: { Accept: "application/json" } }
        );
        if (res.ok) {
          const data = await res.json();
          if (data?.AbstractText) {
            out.abstract = data.AbstractText;
            out.source = data.AbstractSource;
          }
          if (Array.isArray(data?.RelatedTopics)) {
            const rel = data.RelatedTopics.slice(0, 6).map((t: any) => t.Text ?? t.FirstURL).filter(Boolean);
            if (rel.length) out.related = rel;
          }
        }
      } catch {
        /* CORS или сеть — не критично, идём в Википедию */
      }

      // Википедия — стабильный CORS
      try {
        const wiki = await fetch(
          "https://ru.wikipedia.org/w/api.php?action=query&list=search&srsearch=" +
            encodeURIComponent(q) +
            "&format=json&origin=*&srlimit=4",
          { headers: { Accept: "application/json" } }
        );
        if (wiki.ok) {
          const wdata = await wiki.json();
          const hits = (wdata?.query?.search ?? []).map((h: any) => ({
            title: h.title,
            snippet: String(h.snippet ?? "").replace(/<[^>]+>/g, "")
          }));
          if (hits.length) out.wikipedia = hits;
        }
      } catch {
        /* не критично */
      }

      if (!Object.keys(out).length) {
        return "Ничего не найдено по запросу «" + q + "». Поиск в интернете недоступен из браузера.";
      }
      return json(out);
    }
  },
  {
    id: "web.open",
    name: "Открыть страницу",
    description: "Загрузить URL и вернуть текст страницы (через прокси, обходит CORS).",
    parameters: {
      type: "object",
      properties: { url: { type: "string", description: "Адрес страницы" } },
      required: ["url"]
    },
    scope: "core",
    async run(args, ctx) {
      const url = String(args.url ?? "").trim();
      if (!/^https?:\/\//i.test(url)) return "Некорректный URL.";
      const res = await ctx.proxy(url);
      const text = await res.text();
      const stripped = text
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      return stripped.slice(0, 3000) || "Пустая страница.";
    }
  },
  {
    id: "calc.eval",
    name: "Калькулятор",
    description: "Посчитать арифметическое выражение.",
    parameters: {
      type: "object",
      properties: { expression: { type: "string", description: "Например: (120*3)/4 + 15" } },
      required: ["expression"]
    },
    scope: "core",
    async run(args) {
      const expr = String(args.expression ?? "");
      try {
        const sanitized = expr.replace(/[^0-9+\-*/().,%^ ]/g, "");
        // eslint-disable-next-line no-new-func
        const value = Function('"use strict"; return (' + sanitized.replace(/\^/g, "**") + ")")();
        return expr + " = " + value;
      } catch (e) {
        return "Не удалось посчитать: " + (e as Error).message;
      }
    }
  },
  {
    id: "now.datetime",
    name: "Дата и время",
    description: "Текущие дата и время (опционально в таймзоне).",
    parameters: {
      type: "object",
      properties: { timezone: { type: "string", description: "IANA таймзона, например Europe/Moscow" } }
    },
    scope: "core",
    async run(args) {
      const tz = args.timezone ? String(args.timezone) : undefined;
      const now = new Date();
      try {
        return new Intl.DateTimeFormat("ru-RU", {
          dateStyle: "full",
          timeStyle: "medium",
          timeZone: tz
        }).format(now);
      } catch {
        return now.toISOString();
      }
    }
  },
  {
    id: "memory.write",
    name: "Запомнить",
    description: "Сохранить факт в долговременную память агента.",
    parameters: {
      type: "object",
      properties: { text: { type: "string", description: "Что запомнить" } },
      required: ["text"]
    },
    scope: "core",
    async run(args, ctx) {
      const text = String(args.text ?? "").trim();
      if (!text) return "Пустая заметка.";
      await ctx.writeMemory(text);
      return "Запомнил: " + text;
    }
  },
  {
    id: "memory.read",
    name: "Вспомнить",
    description: "Прочитать память агента.",
    parameters: { type: "object", properties: {} },
    scope: "core",
    async run(_args, ctx) {
      if (!ctx.memory.length) return "Память пуста.";
      return json(ctx.memory.map((m) => m.text));
    }
  },
  {
    id: "agent.delegate",
    name: "Делегировать",
    description: "Передать подзадачу другому агенту и получить его ответ (мультиагентность).",
    parameters: {
      type: "object",
      properties: {
        agent: { type: "string", description: "id или имя другого агента" },
        task: { type: "string", description: "Что поручить" }
      },
      required: ["agent", "task"]
    },
    scope: "core",
    async run(args, ctx) {
      const wanted = String(args.agent ?? "").toLowerCase();
      const target = ctx.agents.find(
        (a) => a.id.toLowerCase() === wanted || a.name.toLowerCase() === wanted
      );
      if (!target) {
        return "Агент «" + args.agent + "» не найден. Доступны: " + ctx.agents.map((a) => a.name).join(", ");
      }
      const answer = await ctx.delegate(target.id, String(args.task ?? ""));
      return target.name + ": " + answer;
    }
  }
];

export function skillById(id: string): SkillDef | undefined {
  return CORE_SKILLS.find((s) => s.id === id);
}

export interface ToolSummary {
  id: string;
  name: string;
  description: string;
  params: string;
  parameters: Record<string, unknown>;
}

export function availableTools(agent: Agent, connectorConfigs: ConnectorConfig[]): ToolSummary[] {
  const core = CORE_SKILLS.filter((s) => agent.skills.includes(s.id));
  const conn = toolsForConnectors(connectorConfigs);
  return [
    ...core.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      params: toolParamsSummary(s),
      parameters: s.parameters
    })),
    ...conn.map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      params: toolParamsSummary(t),
      parameters: t.parameters
    }))
  ];
}

export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  ctx: SkillContext
): Promise<{ ok: boolean; result: string }> {
  try {
    const core = skillById(name);
    if (core) {
      const res = await core.run(args, ctx);
      return { ok: true, result: res };
    }
    const connTools = toolsForConnectors(ctx.connectors);
    const ct = connTools.find((t) => t.id === name);
    if (ct) {
      const def = connectorForTool(name);
      const cfg = ctx.connectors.find((c) => c.id === def?.id) ?? { id: def?.id ?? name, connectedAt: 0 };
      const res = await ct.run(args, cfg);
      return { ok: true, result: res };
    }
    return {
      ok: false,
      result:
        "Инструмент «" + name + "» не найден. Доступны: " + CORE_SKILLS.map((s) => s.id).join(", ")
    };
  } catch (e) {
    return { ok: false, result: "Ошибка инструмента " + name + ": " + (e as Error).message };
  }
}
