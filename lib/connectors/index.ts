import type { ConnectorConfig } from "../types";
import {
  weatherTool,
  wikiTool,
  githubTool,
  telegramTool,
  openrouterModelsTool,
  httpTool,
  type ConnectorToolDef
} from "./impl";

export interface ConnectorField {
  key: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  secret?: boolean;
}

export interface ConnectorDef {
  id: string;
  name: string;
  emoji: string;
  description: string;
  auth: "none" | "token" | "apikey";
  fields: ConnectorField[];
  tools: ConnectorToolDef[];
}

export const CONNECTORS: ConnectorDef[] = [
  {
    id: "weather",
    name: "Погода",
    emoji: "🌤",
    description: "Open-Meteo: текущая погода и прогноз. Бесплатно, ключ не нужен.",
    auth: "none",
    fields: [],
    tools: [weatherTool]
  },
  {
    id: "wikipedia",
    name: "Википедия",
    emoji: "📚",
    description: "Поиск статей Википедии на 30+ языках.",
    auth: "none",
    fields: [],
    tools: [wikiTool]
  },
  {
    id: "github",
    name: "GitHub",
    emoji: "🐙",
    description: "Репозитории и метаданные. Без токена — только публичные данные.",
    auth: "apikey",
    fields: [{ key: "apiKey", label: "GitHub PAT (необязательно)", placeholder: "ghp_...", secret: true }],
    tools: [githubTool]
  },
  {
    id: "telegram",
    name: "Telegram",
    emoji: "✈️",
    description: "Отправка сообщений через вашего бота.",
    auth: "token",
    fields: [
      { key: "apiKey", label: "Токен бота", placeholder: "123456:ABC-DEF...", secret: true, required: true },
      { key: "chatId", label: "Chat ID", placeholder: "-1001234567890", required: true }
    ],
    tools: [telegramTool]
  },
  {
    id: "openrouter",
    name: "Модели OpenRouter",
    emoji: "🧠",
    description: "Список моделей (в т.ч. бесплатных) для выбора провайдера.",
    auth: "apikey",
    fields: [{ key: "apiKey", label: "OpenRouter API key", placeholder: "sk-or-v1-...", secret: true }],
    tools: [openrouterModelsTool]
  },
  {
    id: "http",
    name: "Произвольный HTTP",
    emoji: "🌐",
    description: "Свой коннектор к любому API: GET/POST, заголовки, тело.",
    auth: "none",
    fields: [],
    tools: [httpTool]
  }
];

export function connectorById(id: string): ConnectorDef | undefined {
  return CONNECTORS.find((c) => c.id === id);
}

export function toolsForConnectors(configs: ConnectorConfig[]): ConnectorToolDef[] {
  return configs
    .map((c) => connectorById(c.id))
    .filter((c): c is ConnectorDef => Boolean(c))
    .flatMap((c) => c.tools);
}

export function connectorForTool(toolId: string): ConnectorDef | undefined {
  return CONNECTORS.find((c) => c.tools.some((t) => t.id === toolId));
}

export function toolParamsSummary(tool: {
  id: string;
  description: string;
  parameters: Record<string, unknown>;
}): string {
  const params = (tool.parameters ?? {}) as { properties?: Record<string, { type?: string; description?: string }> };
  const props = Object.entries(params.properties ?? {});
  if (!props.length) return "без аргументов";
  return props
    .map(([k, v]) => k + (v.type ? ":" + v.type : "") + (v.description ? " (" + v.description + ")" : ""))
    .join(", ");
}
