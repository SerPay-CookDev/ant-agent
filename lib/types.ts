export type ProviderId = "pollinations" | "openrouter" | "custom";

export interface Agent {
  id: string;
  name: string;
  emoji: string;
  tagline: string;
  provider: ProviderId;
  model: string;
  apiKey: string;          // ключ хранится только в этом браузере
  baseUrl: string;         // для custom: OpenAI-совместимый endpoint
  systemPrompt: string;
  skills: string[];        // id включённых скиллов
  temperature: number;
  maxTokens: number;
  useMemory: boolean;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export type Role = "user" | "assistant" | "tool" | "system";

export interface ToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  agentId: string;
  role: Role;
  content: string;
  toolCalls?: ToolCall[];
  toolResults?: { name: string; result: string; ok: boolean }[];
  swarm?: string[];
  ts: number;
}

export interface Session {
  id: string;
  title: string;
  agentIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface MemoryNote {
  id: string;
  agentId: string;
  text: string;
  ts: number;
}

export interface ConnectorConfig {
  id: string;
  apiKey?: string;
  chatId?: string;
  baseUrl?: string;
  extra?: Record<string, string>;
  connectedAt: number;
}

export interface Settings {
  provider: ProviderId;
  openrouterKey: string;
  activeAgentId: string;
  swarmMode: boolean;
  autoApprove: boolean;   // авто-выполнение опасных действий
  supabaseEmail?: string;
}

export interface Toast {
  id: string;
  text: string;
  kind: "info" | "ok" | "err";
}
