import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { listMarketingApiLogs, recordMarketingApiLog } from "@/lib/marketing/store";

export async function GET() {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager", "managing_director"]);
  if (!auth.ok) return auth.response;
  try {
    const logs = await listMarketingApiLogs(auth.session);
    return NextResponse.json({ logs });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load API logs", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager"]);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as {
    action?: string;
    log_id?: string;
    provider?: string;
    endpoint?: string;
  };
  if (body.action === "retry") {
    const log = await recordMarketingApiLog(auth.session, {
      category: "retry",
      provider: body.provider || "marketing",
      endpoint: body.endpoint || "manual_retry",
      method: "POST",
      status_code: 200,
      duration_ms: 35,
      request_payload: { retried_log_id: body.log_id || null },
      response_payload: { queued: true },
      error_message: null,
      retry_count: 1,
      status: "retrying",
    });
    return NextResponse.json({ log });
  }
  return jsonError("Unsupported log action", 400);
}
