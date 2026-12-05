import { buildSystemPrompt } from "../lib/llm/runner";
import type { Agent } from "../lib/types";
import { defaultDevice } from "../lib/device/simulator";

const agent: Agent = {
  id: "a1", name: "Пилот", emoji: "🛠",
  tagline: "Управляет экраном устройства жестами.",
  provider: "pollinations", model: "openai-fast", apiKey: "", baseUrl: "", systemPrompt: "",
  skills: ["screen.read", "screen.tap", "screen.launch", "screen.type", "screen.scroll"],
  temperature: 0.3, maxTokens: 900, useMemory: true, color: "#a78bfa", createdAt: 0, updatedAt: 0
};

const tools = [
  { id: "screen.read", name: "Чтение экрана", description: "Считать текущий экран устройства.", params: "без аргументов" },
  { id: "screen.tap", name: "Нажатие", description: "Нажать на элемент экрана по его id.", params: "id: string" },
  { id: "screen.launch", name: "Запуск приложения", description: "Открыть приложение по id.", params: "app: string" },
  { id: "screen.type", name: "Ввод текста", description: "Ввести текст в активное поле.", params: "text: string" },
  { id: "screen.scroll", name: "Прокрутка", description: "Прокрутить экран вверх или вниз.", params: "direction: string" }
];

const system = buildSystemPrompt({ agent, device: defaultDevice(), memory: [], tools });
const user = "Включи авиарежим в настройках. Потом открой приложение Заметки, напиши заметку «Купить хлеб» и сохрани её.";

const res = await fetch("https://text.pollinations.ai/openai/chat/completions", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    model: "openai-fast",
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    stream: false,
    temperature: 0.3,
    max_tokens: 900,
    tools: tools.map((t) => ({
      type: "function",
      function: {
        name: t.id.replace(/\./g, "__"),
        description: t.description + " Аргументы: " + t.params,
        parameters: { type: "object", properties: {}, additionalProperties: true }
      }
    }))
  })
});
const text = await res.text();
console.log("status:", res.status);
try {
  const data = JSON.parse(text);
  const msg = data?.choices?.[0]?.message ?? {};
  console.log("content:", JSON.stringify(msg.content ?? "").slice(0, 400));
  console.log("tool_calls:", JSON.stringify(msg.tool_calls ?? [], null, 1).slice(0, 1200));
} catch {
  console.log(text.slice(0, 700));
}
