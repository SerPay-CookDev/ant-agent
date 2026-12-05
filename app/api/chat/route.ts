import { NextResponse } from "next/server";
import {
  endpointFor,
  headersFor,
  upstreamBody,
  type ChatRequestBody,
  type LLMConfig
} from "@/lib/llm/providers";

// Node-рантайм + явный лимит: на edge-функциях Vercel режет долгие стримы,
// а Node на Hobby даёт до 60 секунд — этого хватает на рассуждающую модель.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function hintFor(status: number, detail: string): string {
  if (detail.includes("FREE_LIMIT")) {
    return (
      "Pollinations: на бесплатном тарифе 1 ответ в 45 секунд на IP. " +
      "Подожди или возьми ключ на enter.pollinations.ai (кнопка «Ключ» в настройках агента)."
    );
  }
  if (detail.includes("Turnstile")) {
    return "Pollinations требует Turnstile-токен для этого запроса. Попробуй OpenRouter или свой endpoint.";
  }
  if (status === 401 || status === 403) {
    return "Провайдер отклонил ключ (" + status + "). Проверь API key.";
  }
  return "";
}

export async function POST(req: Request): Promise<Response> {
  let body: ChatRequestBody;
  try {
    body = (await req.json()) as ChatRequestBody;
  } catch {
    return NextResponse.json({ error: "Некорректный JSON" }, { status: 400 });
  }

  if (!body?.provider || !body?.model) {
    return NextResponse.json({ error: "Не указан провайдер или модель" }, { status: 400 });
  }
  if (body.provider === "custom" && !body.baseUrl) {
    return NextResponse.json({ error: "Для custom-провайдера нужен base URL" }, { status: 400 });
  }
  if (!Array.isArray(body.messages) || !body.messages.length) {
    return NextResponse.json({ error: "Пустой список сообщений" }, { status: 400 });
  }

  const cfg: LLMConfig = {
    provider: body.provider,
    model: body.model,
    apiKey: body.apiKey,
    baseUrl: body.baseUrl,
    temperature: body.temperature ?? 0.7,
    maxTokens: body.maxTokens ?? 1200
  };

  let url: string;
  try {
    url = endpointFor(cfg);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }

  const send = async (withTools: boolean) => {
    return fetch(url, {
      method: "POST",
      headers: headersFor(cfg),
      body: JSON.stringify(
        upstreamBody(cfg, body.messages, withTools ? body.tools : undefined)
      )
    });
  };

  try {
    let upstream = await send(Boolean(body.tools?.length));

    if (!upstream.ok && body.tools?.length && upstream.status === 400) {
      const detail = await upstream.text().catch(() => "");
      if (/tool|function/i.test(detail)) {
        upstream = await send(false);
      } else {
        return NextResponse.json(
          { error: "Провайдер отклонил запрос: " + detail.slice(0, 250) },
          { status: 502 }
        );
      }
    }

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      let msg = body.provider + " вернул HTTP " + upstream.status;
      try {
        const parsed = JSON.parse(detail);
        msg = parsed?.error?.message ?? parsed?.error ?? parsed?.message ?? msg;
        if (typeof msg !== "string") msg = body.provider + " вернул HTTP " + upstream.status;
      } catch {
        if (detail) msg += ": " + detail.slice(0, 200);
      }
      const hint = hintFor(upstream.status, detail + " " + msg);
      const retryMatch = (detail + " " + msg).match(/Retry after (\d+)s/i);
      const retryAfter = retryMatch ? Number(retryMatch[1]) : undefined;
      return NextResponse.json(
        {
          error: hint ? msg + " — " + hint : msg,
          retryAfter,
          rateLimited: /FREE_LIMIT|rate limit|429/i.test(detail + " " + msg)
        },
        { status: 502 }
      );
    }

    const contentType = upstream.headers.get("content-type") ?? "text/event-stream";
    if (!contentType.includes("text/event-stream")) {
      const text = await upstream.text();
      return new NextResponse(text, {
        status: 200,
        headers: { "Content-Type": contentType, "Cache-Control": "no-store" }
      });
    }

    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no"
      }
    });
  } catch (e) {
    return NextResponse.json(
      { error: "Не удалось связаться с провайдером: " + (e as Error).message },
      { status: 502 }
    );
  }
}
