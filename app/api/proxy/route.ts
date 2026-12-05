import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

function blocked(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (host === "169.254.169.254" || host === "metadata.google.internal") return true;
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  if (host === "::1" || host === "[::1]") return true;
  return false;
}

async function handler(req: Request): Promise<Response> {
  const requestUrl = new URL(req.url);
  let target = requestUrl.searchParams.get("url") ?? "";
  let method = req.headers.get("X-Proxy-Method") ?? "GET";
  let headers: Record<string, string> = {};
  let body: string | undefined;

  if (req.method === "POST") {
    const payload = await req.json().catch(() => null);
    if (payload && typeof payload === "object") {
      target = String(payload.url ?? target);
      method = String(payload.method ?? method);
      headers = (payload.headers as Record<string, string>) ?? {};
      body = payload.body != null ? String(payload.body) : undefined;
    }
  }

  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return NextResponse.json({ error: "Некорректный URL" }, { status: 400 });
  }
  if (!/^https?:$/.test(url.protocol)) {
    return NextResponse.json({ error: "Поддерживаются только http/https" }, { status: 400 });
  }
  if (blocked(url)) {
    return NextResponse.json({ error: "Запросы к внутренним адресам запрещены" }, { status: 400 });
  }

  try {
    const res = await fetch(url.toString(), {
      method,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; AntAgent/0.1)", ...headers },
      body: method === "GET" || method === "HEAD" ? undefined : body,
      redirect: "follow"
    });
    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: {
        "Content-Type": res.headers.get("content-type") ?? "text/plain; charset=utf-8",
        "Access-Control-Allow-Origin": "*"
      }
    });
  } catch (e) {
    return NextResponse.json(
      { error: "Прокси не смог выполнить запрос: " + (e as Error).message },
      { status: 502 }
    );
  }
}

export const GET = handler;
export const POST = handler;
