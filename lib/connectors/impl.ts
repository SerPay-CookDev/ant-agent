import type { ConnectorConfig } from "../types";

export interface ConnectorToolDef {
  id: string;
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  run(args: Record<string, unknown>, cfg: ConnectorConfig): Promise<string>;
}

const UA = "Mozilla/5.0 (compatible; AntAgent/0.1)";

async function j(url: string, init?: RequestInit): Promise<any> {
  const res = await fetch(url, { ...init, headers: { "User-Agent": UA, ...(init?.headers ?? {}) } });
  if (!res.ok) throw new Error("HTTP " + res.status + " " + res.statusText);
  return res.json();
}

const WMO: Record<number, string> = {
  0: "ясно",
  1: "малооблачно",
  2: "переменная облачность",
  3: "пасмурно",
  45: "туман",
  48: "изморозь",
  51: "морось",
  53: "морось",
  55: "сильный дождь",
  61: "дождь",
  63: "дождь",
  65: "ливень",
  71: "снег",
  73: "снег",
  75: "снегопад",
  80: "ливень",
  81: "ливень",
  82: "сильный ливень",
  95: "гроза",
  96: "гроза с градом",
  99: "сильная гроза"
};

const DOW = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];

export const weatherTool: ConnectorToolDef = {
  id: "weather.get",
  name: "Погода",
  description: "Текущая погода и прогноз на 5 дней по городу (Open-Meteo, бесплатно, без ключа).",
  parameters: {
    type: "object",
    properties: { city: { type: "string", description: "Название города, например Москва" } },
    required: ["city"]
  },
  async run(args) {
    const city = String(args.city ?? "").trim() || "Москва";
    const geo = await j(
      "https://geocoding-api.open-meteo.com/v1/search?name=" +
        encodeURIComponent(city) +
        "&count=1&language=ru&format=json"
    );
    const place = geo?.results?.[0];
    if (!place) return "Город «" + city + "» не найден.";
    const fc = await j(
      "https://api.open-meteo.com/v1/forecast?latitude=" +
        place.latitude +
        "&longitude=" +
        place.longitude +
        "&current=temperature_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max&timezone=auto&forecast_days=5"
    );
    const cur = fc.current;
    const days = (fc.daily?.time ?? []).map((t: string, i: number) => {
      const d = new Date(t);
      const code = fc.daily.weather_code?.[i] ?? 0;
      return {
        d: d.getDate() + " " + DOW[d.getDay()],
        t: Math.round(fc.daily.temperature_2m_max?.[i] ?? 0),
        desc: WMO[code] ?? "н/д"
      };
    });
    return JSON.stringify({
      city: place.name,
      country: place.country ?? "",
      temp: Math.round(cur.temperature_2m),
      desc: WMO[cur.weather_code] ?? "н/д",
      wind: cur.wind_speed_10m,
      days
    });
  }
};

export const wikiTool: ConnectorToolDef = {
  id: "wiki.search",
  name: "Википедия",
  description: "Поиск по статьям Википедии (бесплатно, без ключа).",
  parameters: {
    type: "object",
    properties: {
      query: { type: "string", description: "Поисковый запрос" },
      lang: { type: "string", description: "Код языка: ru (по умолчанию) или en" }
    },
    required: ["query"]
  },
  async run(args) {
    const q = String(args.query ?? "").trim();
    const lang = String(args.lang ?? "ru");
    if (!q) return "Пустой запрос.";
    const url =
      "https://" +
      lang +
      ".wikipedia.org/w/api.php?action=query&list=search&srsearch=" +
      encodeURIComponent(q) +
      "&format=json&origin=*&srlimit=5";
    const data = await j(url);
    const hits = (data?.query?.search ?? []).map((h: any) => ({
      title: h.title,
      snippet: String(h.snippet ?? "").replace(/<[^>]+>/g, "")
    }));
    if (!hits.length) return "По запросу «" + q + "» ничего не найдено.";
    return JSON.stringify(hits);
  }
};

export const githubTool: ConnectorToolDef = {
  id: "github.search",
  name: "GitHub",
  description: "Поиск публичных репозиториев и чтение метаданных на GitHub.",
  parameters: {
    type: "object",
    properties: {
      query: { type: "string", description: "Поисковый запрос GitHub" },
      owner: { type: "string", description: "Владелец репозитория" },
      repo: { type: "string", description: "Имя репозитория" }
    }
  },
  async run(args, cfg) {
    const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
    if (cfg.apiKey) headers.Authorization = "Bearer " + cfg.apiKey;
    if (args.owner && args.repo) {
      const data = await j("https://api.github.com/repos/" + args.owner + "/" + args.repo, { headers });
      return JSON.stringify({
        full_name: data.full_name,
        stars: data.stargazers_count,
        language: data.language,
        description: data.description,
        pushed_at: data.pushed_at,
        open_issues: data.open_issues_count
      });
    }
    const q = String(args.query ?? "").trim();
    if (!q) return "Нужен query либо owner+repo.";
    const data = await j(
      "https://api.github.com/search/repositories?q=" + encodeURIComponent(q) + "&per_page=5",
      { headers }
    );
    return JSON.stringify(
      (data?.items ?? []).map((r: any) => ({
        full_name: r.full_name,
        stars: r.stargazers_count,
        language: r.language,
        description: r.description
      }))
    );
  }
};

export const telegramTool: ConnectorToolDef = {
  id: "telegram.send",
  name: "Telegram",
  description: "Отправить сообщение в Telegram через бота (нужен токен бота и chat id).",
  parameters: {
    type: "object",
    properties: { text: { type: "string", description: "Текст сообщения" } },
    required: ["text"]
  },
  async run(args, cfg) {
    const token = cfg.apiKey;
    const chat = cfg.chatId;
    const text = String(args.text ?? "").trim();
    if (!token || !chat) return "Telegram не подключён: нужен токен бота и chat id.";
    if (!text) return "Пустое сообщение.";
    const res = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text })
    });
    const data = await res.json();
    return data?.ok ? "Сообщение отправлено в " + chat : "Ошибка Telegram: " + (data?.description ?? res.status);
  }
};

export const openrouterModelsTool: ConnectorToolDef = {
  id: "openrouter.models",
  name: "Модели OpenRouter",
  description: "Список доступных моделей OpenRouter (с ключом — включая приватные и бесплатные).",
  parameters: {
    type: "object",
    properties: { onlyFree: { type: "boolean", description: "Только бесплатные модели" } },
    required: []
  },
  async run(args, cfg) {
    const headers: Record<string, string> = {};
    if (cfg.apiKey) headers.Authorization = "Bearer " + cfg.apiKey;
    const res = await fetch("https://openrouter.ai/api/v1/models", { headers });
    if (!res.ok) return "OpenRouter вернул HTTP " + res.status;
    const data = await res.json();
    let models = (data?.data ?? []).map((m: any) => ({ id: m.id, name: m.name, ctx: m.context_length }));
    if (args.onlyFree !== false) {
      models = models.filter((m: any) => m.id.endsWith(":free") || /free/i.test(m.name));
    }
    if (!models.length) {
      models = (data?.data ?? []).slice(0, 25).map((m: any) => ({ id: m.id, name: m.name, ctx: m.context_length }));
    }
    return JSON.stringify(models.slice(0, 40));
  }
};

export const httpTool: ConnectorToolDef = {
  id: "http.request",
  name: "HTTP-запрос",
  description: "Произвольный HTTP-запрос к любому API/сайту (через прокси, обходит CORS).",
  parameters: {
    type: "object",
    properties: {
      url: { type: "string", description: "Полный URL" },
      method: { type: "string", description: "GET или POST" },
      headers: { type: "object", description: "Заголовки" },
      body: { type: "string", description: "Тело запроса (для POST)" }
    },
    required: ["url"]
  },
  async run(args) {
    const url = String(args.url ?? "");
    if (!/^https?:\/\//i.test(url)) return "Некорректный URL.";
    const method = String(args.method ?? "GET").toUpperCase();
    const headers = (args.headers as Record<string, string>) ?? {};
    const res = await fetch("/api/proxy?url=" + encodeURIComponent(url), {
      method: method === "GET" ? "GET" : "POST",
      headers: { "Content-Type": "application/json", ...headers, "X-Proxy-Method": method },
      body: method === "GET" ? undefined : JSON.stringify({ url, headers, body: args.body ?? null })
    });
    const text = await res.text();
    return text.slice(0, 4000);
  }
};
