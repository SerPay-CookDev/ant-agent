import type { ProviderId, Role } from "../types";

export interface LLMConfig {
  provider: ProviderId;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  temperature: number;
  maxTokens: number;
}

export interface ToolSchema {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface NativeToolCall {
  id: string;
  name: string;
  arguments: string;
}

export interface LLMTurn {
  role: Role;
  content: string;
  tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
}

export interface ChatRequestBody {
  provider: ProviderId;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  messages: LLMTurn[];
  temperature: number;
  maxTokens: number;
  tools?: ToolSchema[];
}

const ENDPOINTS: Record<ProviderId, string> = {
  pollinations: "https://text.pollinations.ai/openai",
  openrouter: "https://openrouter.ai/api/v1",
  custom: ""
};

export function endpointFor(cfg: LLMConfig): string {
  if (cfg.provider === "custom") {
    const base = (cfg.baseUrl ?? "").trim().replace(/\/+$/, "");
    if (!base) throw new Error("Не указан base URL для custom-провайдера");
    return base.endsWith("/chat/completions") ? base : base + "/chat/completions";
  }
  return ENDPOINTS[cfg.provider] + "/chat/completions";
}

export function headersFor(cfg: LLMConfig): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (cfg.provider === "openrouter") {
    if (cfg.apiKey) h.Authorization = "Bearer " + cfg.apiKey;
    h["HTTP-Referer"] = "https://ant-agent.vercel.app";
    h["X-Title"] = "ANT — бесплатные ИИ-агенты";
  }
  if (cfg.provider === "custom" && cfg.apiKey) h.Authorization = "Bearer " + cfg.apiKey;
  if (cfg.provider === "pollinations" && cfg.apiKey) h.Authorization = "Bearer " + cfg.apiKey;
  return h;
}

export function upstreamBody(cfg: LLMConfig, turns: LLMTurn[], tools?: ToolSchema[]) {
  const body: Record<string, unknown> = {
    model: cfg.model || "openai-fast",
    messages: turns.map((t) => {
      const m: Record<string, unknown> = { role: t.role, content: t.content };
      if (t.tool_calls?.length) m.tool_calls = t.tool_calls;
      if (t.tool_call_id) m.tool_call_id = t.tool_call_id;
      return m;
    }),
    stream: true,
    temperature: cfg.temperature ?? 0.7,
    max_tokens: cfg.maxTokens ?? 1200
  };
  if (tools?.length) body.tools = tools;
  return body;
}

function notify(text: string): void {
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("ant:notice", { detail: text }));
    }
  } catch {
    /* не критично */
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      resolve();
    });
  });
}

export interface StreamHandlers {
  onDelta(chunk: string): void;
  signal?: AbortSignal;
}

export interface StreamResult {
  content: string;
  toolCalls: NativeToolCall[];
}

/**
 * Клиент ходит в свой серверный роут /api/chat: так работают и Pollinations
 * (он режет прямые браузерные запросы по Turnstile), и любые OpenAI-совместимые
 * провайдеры без проблем с CORS.
 */
export async function streamChat(
  cfg: LLMConfig,
  turns: LLMTurn[],
  handlers: StreamHandlers,
  tools?: ToolSchema[]
): Promise<StreamResult> {
  const payload: ChatRequestBody = {
    provider: cfg.provider,
    model: cfg.model,
    apiKey: cfg.apiKey,
    baseUrl: cfg.baseUrl,
    messages: turns,
    temperature: cfg.temperature,
    maxTokens: cfg.maxTokens,
    tools
  };

  const attempt = async (): Promise<Response> =>
    fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: handlers.signal
    });

  let res = await attempt();

  if (!res.ok && res.status === 502) {
    const detail = await res.text().catch(() => "");
    let parsed: any = {};
    try {
      parsed = JSON.parse(detail);
    } catch {
      parsed = { error: detail };
    }
    const retryAfter = Number(parsed.retryAfter ?? 0);
    if (parsed.rateLimited && retryAfter > 0 && retryAfter <= 120) {
      const waitSec = Math.min(retryAfter + 3, 125);
      notify("⏳ Лимит бесплатного тарифа: жду " + waitSec + " с до следующего запроса");
      await sleep(waitSec * 1000, handlers.signal);
      res = await attempt();
    }
  }

  // Платформа могла оборвать стрим по таймауту функции — одна попытка вслепую.
  if (!res.ok && (res.status === 504 || res.status === 500 || res.status === 502)) {
    const detail = await res.text().catch(() => "");
    if (/TIMEOUT|timeout|FUNCTION_INVOCATION/i.test(detail)) {
      notify("⏳ Платформа обрезала долгий ответ, пробую ещё раз");
      await sleep(4000, handlers.signal);
      res = await attempt();
    }
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    let msg = detail.slice(0, 400);
    try {
      const parsed = JSON.parse(detail);
      msg = parsed.error ?? msg;
    } catch {
      /* оставляем как есть */
    }
    throw new Error(msg || "HTTP " + res.status);
  }

  const contentType = res.headers.get("content-type") ?? "";
  let acc = "";
  const toolMap = new Map<number, { id: string; name: string; args: string }>();

  const absorb = (json: any, emit: boolean) => {
    const delta = json?.choices?.[0]?.delta;
    let piece = "";
    if (typeof delta?.content === "string") piece = delta.content;
    else if (typeof json?.choices?.[0]?.text === "string") piece = json.choices[0].text;
    if (piece) {
      acc += piece;
      if (emit) handlers.onDelta(piece);
    }
    const calls = delta?.tool_calls;
    if (Array.isArray(calls)) {
      for (const c of calls) {
        const idx = typeof c.index === "number" ? c.index : 0;
        const prev = toolMap.get(idx) ?? { id: "", name: "", args: "" };
        toolMap.set(idx, {
          id: c.id ?? prev.id,
          name: (c.function?.name ?? prev.name) || "",
          args: prev.args + (c.function?.arguments ?? "")
        });
      }
    }
    const legacy = json?.choices?.[0]?.message?.tool_calls;
    if (Array.isArray(legacy)) {
      for (const c of legacy) {
        const idx = toolMap.size;
        toolMap.set(idx, {
          id: c.id ?? "call_" + idx,
          name: c.function?.name ?? "",
          args: c.function?.arguments ?? ""
        });
      }
    }
  };

  if (!contentType.includes("text/event-stream")) {
    const data = await res.json();
    const content =
      data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? data?.content ?? "";
    acc = typeof content === "string" ? content : JSON.stringify(content);
    absorb(data, false);
    handlers.onDelta(acc);
    return { content: acc, toolCalls: finalTools(toolMap) };
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error("Пустой поток ответа");
  const decoder = new TextDecoder();
  let buffer = "";

  const consume = (block: string) => {
    for (const line of block.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payloadLine = trimmed.slice(5).trim();
      if (!payloadLine || payloadLine === "[DONE]") continue;
      try {
        absorb(JSON.parse(payloadLine), true);
      } catch {
        /* игнорируем мусор в потоке */
      }
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split(/\r?\n\r?\n/);
    buffer = parts.pop() ?? "";
    for (const part of parts) consume(part);
  }
  if (buffer.trim()) consume(buffer);

  const toolCalls = finalTools(toolMap);
  return { content: acc, toolCalls };
}

function finalTools(
  toolMap: Map<number, { id: string; name: string; args: string }>
): NativeToolCall[] {
  return [...toolMap.values()]
    .filter((t) => t.name)
    .map((t, i) => ({
      id: t.id || "call_" + i,
      name: t.name,
      arguments: t.args || "{}"
    }));
}

export async function listOpenRouterModels(
  apiKey?: string
): Promise<{ id: string; name: string; ctx: number }[]> {
  const headers: Record<string, string> = {};
  if (apiKey) headers.Authorization = "Bearer " + apiKey;
  const res = await fetch("https://openrouter.ai/api/v1/models", { headers });
  if (!res.ok) throw new Error("HTTP " + res.status);
  const data = await res.json();
  return (data?.data ?? []).map((m: any) => ({
    id: m.id,
    name: m.name,
    ctx: m.context_length ?? 0
  }));
}

export async function listPollinationsModels(): Promise<{ id: string; name: string; tools: boolean }[]> {
  const res = await fetch("https://text.pollinations.ai/models");
  if (!res.ok) throw new Error("HTTP " + res.status);
  const data = await res.json();
  return (data ?? []).map((m: any) => ({
    id: m.name ?? m.id,
    name: m.description ?? m.name ?? m.id,
    tools: Boolean(m.tools)
  }));
}
