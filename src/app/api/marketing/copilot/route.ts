import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { runMarketingCopilotQuery } from "@/lib/marketing/store";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const rl = checkRateLimit(`mkt_copilot:${auth.session.user.id}`, 30, 60_000);
  if (!rl.allowed) return jsonError("Copilot rate limit exceeded", 429);

  const body = (await request.json().catch(() => null)) as { prompt?: string } | null;
  if (!body?.prompt || !body.prompt.trim()) {
    return jsonError("Enter a question or instruction for Marketing Copilot", 400);
  }
  try {
    const res = await runMarketingCopilotQuery(auth.session, body.prompt);
    return NextResponse.json(res);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Copilot query failed", 500);
  }
}
