import type { ToolCall } from "../types";

// Универсальный протокол вызова инструментов, который работает с ЛЮБОЙ моделью
// (в том числе с самыми дешёвыми free-моделями, где function calling ненадёжен).
//
// Поддерживаемые форматы в тексте ответа:
//   <tool>{"name":"screen.tap","args":{"id":"wifi.switch"}}</tool>
//   <tool name="screen.tap">{"id":"wifi.switch"}</tool>
//   ```tool\n{"name":"screen.tap","args":{"id":"wifi.switch"}}\n```
//   {"tool":"screen.tap","args":{"id":"wifi.switch"}}
export const TOOL_BLOCK = /<tool(?:\s+name=["']([^"']+)["'])?\s*>([\s\S]*?)<\/tool>/gi;
export const FENCED_TOOL = /```tool\s*([\s\S]*?)```/gi;
export const BARE_TOOL_JSON = /\{\s*["']tool["']\s*:/gi;

function parseLoose(raw: string): { name?: string; args?: Record<string, unknown> } | null {
  let text = raw.trim();
  if (!text) return null;
  // Снимаем возможные markdown-заглушки
  text = text.replace(/^```(?:json|tool)?\s*/i, "").replace(/```$/, "").trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start === -1 || end === -1) return null;
    try {
      parsed = JSON.parse(text.slice(start, end + 1));
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object") return null;
  const obj = parsed as Record<string, unknown>;
  const name = (obj.name ?? obj.tool ?? obj.function) as string | undefined;
  const rawArgs = obj.args ?? obj.arguments ?? obj.input ?? obj.parameters ?? obj;
  let args: Record<string, unknown> = {};
  if (typeof rawArgs === "string") {
    try {
      args = JSON.parse(rawArgs) as Record<string, unknown>;
    } catch {
      args = {};
    }
  } else if (rawArgs && typeof rawArgs === "object") {
    args = rawArgs as Record<string, unknown>;
  }
  if (name) return { name, args };
  return null;
}

export function extractToolCalls(text: string): { calls: ToolCall[]; clean: string } {
  const calls: ToolCall[] = [];
  let clean = text;

  clean = clean.replace(TOOL_BLOCK, (_m, maybeName: string | undefined, body: string) => {
    const parsed = parseLoose(body);
    if (!parsed) return _m;
    const name = parsed.name ?? maybeName;
    if (!name) return _m;
    calls.push({ name, args: parsed.args ?? {} });
    return "";
  });

  clean = clean.replace(FENCED_TOOL, (_m, body: string) => {
    const parsed = parseLoose(body);
    if (!parsed?.name) return _m;
    calls.push({ name: parsed.name, args: parsed.args ?? {} });
    return "";
  });

  // Одиночные JSON-объекты вида {"tool": "...", ...}
  let guard = 0;
  while (guard++ < 10) {
    const match = BARE_TOOL_JSON.exec(clean);
    if (!match) break;
    const start = match.index;
    let depth = 0;
    let end = -1;
    for (let i = start; i < clean.length; i++) {
      const ch = clean[i];
      if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end === -1) break;
    const parsed = parseLoose(clean.slice(start, end + 1));
    if (!parsed?.name) {
      BARE_TOOL_JSON.lastIndex = match.index + match[0].length;
      continue;
    }
    calls.push({ name: parsed.name, args: parsed.args ?? {} });
    clean = clean.slice(0, start) + clean.slice(end + 1);
    BARE_TOOL_JSON.lastIndex = 0;
  }

  return { calls, clean: clean.trim() };
}
