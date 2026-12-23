import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  getChannelHealth,
  ingestInboundMessage,
  listCrmConversations,
  type CrmChannel,
  type CrmConversationStatus,
} from "@/lib/crm-store";

export async function GET(request: Request) {
  const auth = await requireApiSession([
    "managing_director",
    "team_lead",
    "ecommerce_manager",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const data = listCrmConversations({
    channel: (searchParams.get("channel") as CrmChannel) || undefined,
    status: (searchParams.get("status") as CrmConversationStatus) || undefined,
    search: searchParams.get("search") || undefined,
  });

  return NextResponse.json({
    ...data,
    channels: getChannelHealth(),
  });
}

export async function POST(request: Request) {
  // Managing Director is strictly read-only
  const auth = await requireApiSession(["team_lead", "ecommerce_manager", "staff"]);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as {
    channel?: CrmChannel;
    customer_name?: string;
    customer_phone?: string;
    customer_email?: string;
    customer_handle?: string;
    text?: string;
    is_missed_call?: boolean;
  } | null;

  if (!body?.channel || !body.customer_name || !body.text) {
    return jsonError("channel, customer_name, and text are required.", 400);
  }

  const conversation = ingestInboundMessage({
    channel: body.channel,
    customer_name: body.customer_name,
    customer_phone: body.customer_phone,
    customer_email: body.customer_email,
    customer_handle: body.customer_handle,
    text: body.text,
    is_missed_call: body.is_missed_call,
  });

  return NextResponse.json({ conversation }, { status: 201 });
}
