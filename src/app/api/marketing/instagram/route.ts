import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  listInstagramAutomation,
  runInstagramEventDebugger,
  saveInstagramRule,
} from "@/lib/marketing/store";
import {
  instagramRuleSchema,
  instagramSimulateEventSchema,
} from "@/lib/marketing/validation";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  try {
    const data = await listInstagramAutomation(auth.session);
    return NextResponse.json(data);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load IG automation", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager", "creative_staff"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  if (body && typeof body === "object" && (body as { action?: unknown }).action === "debug_simulate") {
    const parsedEvt = instagramSimulateEventSchema.safeParse(body);
    if (!parsedEvt.success) {
      return jsonError(parsedEvt.error.issues[0]?.message || "Invalid simulation event", 400);
    }
    const log = await runInstagramEventDebugger(auth.session, parsedEvt.data);
    return NextResponse.json({ log });
  }

  const parsed = instagramRuleSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid Instagram rule", 400);
  }
  try {
    const rule = await saveInstagramRule(auth.session, {
      ...parsed.data,
      media_id: parsed.data.media_id || null,
      media_thumbnail_url: null,
      media_caption: parsed.data.media_caption || null,
      public_reply_text: parsed.data.public_reply_text || null,
      product_id: parsed.data.product_id || null,
    });
    return NextResponse.json({ rule }, { status: 201 });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to save rule", 400);
  }
}
