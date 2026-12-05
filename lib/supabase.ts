"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Agent } from "./types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(url && anonKey);

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient | null {
  if (!supabaseConfigured) return null;
  if (!client) {
    client = createClient(url as string, anonKey as string, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
  }
  return client;
}

export interface CloudStatus {
  configured: boolean;
  signedIn: boolean;
  email: string | null;
}

export async function currentUser(): Promise<{ id: string; email: string | null } | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data, error } = await sb.auth.getUser();
  if (error || !data?.user) return null;
  return { id: data.user.id, email: data.user.email ?? null };
}

export async function sendMagicLink(email: string): Promise<{ ok: boolean; message: string }> {
  const sb = supabase();
  if (!sb) return { ok: false, message: "Supabase не настроен" };
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: typeof window !== "undefined" ? window.location.origin : undefined }
  });
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Письмо со ссылкой для входа отправлено на " + email };
}

export async function signOut(): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  await sb.auth.signOut();
}

export interface SyncReport {
  ok: boolean;
  message: string;
  pushed: number;
  pulled: number;
}

export async function syncAgents(agents: Agent[]): Promise<SyncReport> {
  const sb = supabase();
  if (!sb) return { ok: false, message: "Supabase не настроен", pushed: 0, pulled: 0 };

  const user = await currentUser();
  if (!user) return { ok: false, message: "Сначала войди по ссылке из письма", pushed: 0, pulled: 0 };

  let pushed = 0;
  for (const agent of agents) {
    const row = {
      id: agent.id,
      owner_id: user.id,
      name: agent.name,
      emoji: agent.emoji,
      tagline: agent.tagline,
      provider: agent.provider,
      model: agent.model,
      base_url: agent.baseUrl || null,
      temperature: agent.temperature,
      max_tokens: agent.maxTokens,
      skills: agent.skills,
      system_prompt: agent.systemPrompt,
      config: { apiKeyHint: agent.apiKey ? "set" : "none" },
      updated_at: new Date().toISOString()
    };
    const { error } = await sb.from("agents").upsert(row as never, { onConflict: "id" });
    if (!error) pushed += 1;
  }

  const { data, error: pullError } = await sb
    .from("agents")
    .select("id,name,emoji,tagline,provider,model,base_url,temperature,max_tokens,skills,system_prompt,updated_at")
    .order("updated_at", { ascending: false })
    .limit(100);

  const pulled = Array.isArray(data) ? data.length : 0;
  return {
    ok: !pullError,
    message: pullError
      ? "Загрузил " + pushed + ", но чтение не удалось: " + pullError.message
      : "Загрузил " + pushed + " агентов, в облаке найдено " + pulled,
    pushed,
    pulled
  };
}

export async function pullAgents(): Promise<Agent[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data } = await sb.from("agents").select("*").order("updated_at", { ascending: false }).limit(100);
  if (!Array.isArray(data)) return [];
  return data.map((row: any) => ({
    id: row.id,
    name: row.name,
    emoji: row.emoji ?? "🤖",
    tagline: row.tagline ?? "",
    provider: row.provider ?? "pollinations",
    model: row.model ?? "openai-fast",
    apiKey: "",
    baseUrl: row.base_url ?? "",
    systemPrompt: row.system_prompt ?? "",
    skills: Array.isArray(row.skills) ? row.skills : [],
    temperature: typeof row.temperature === "number" ? row.temperature : 0.7,
    maxTokens: typeof row.max_tokens === "number" ? row.max_tokens : 1200,
    useMemory: true,
    color: "#a3e635",
    createdAt: Date.now(),
    updatedAt: Date.now()
  }));
}
