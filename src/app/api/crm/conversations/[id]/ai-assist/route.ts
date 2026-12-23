import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { listOrdersForSession } from "@/lib/data-repository";
import { generateCrmAiSuggestion } from "@/lib/crm-ai";
import { getCrmConversation, updateCrmConversationMeta } from "@/lib/crm-store";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession([
    "managing_director",
    "team_lead",
    "ecommerce_manager",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { conversation } = getCrmConversation(id);
  if (!conversation) return jsonError("Conversation not found.", 404);

  // Pull verified Shopify order context when matched by phone/email
  const orders = await listOrdersForSession(auth.session).catch(() => []);
  const phoneDigits = (conversation.customer_phone || "").replace(/\D/g, "").slice(-10);
  const matched = orders.find(
    (o) =>
      phoneDigits.length === 10 &&
      (o.customer_phone || "").replace(/\D/g, "").slice(-10) === phoneDigits
  );
  const orderContext = matched
    ? `Order ${matched.shopify_order_number}: Total ₹${matched.total_amount}, Payment: ${matched.shopify_payment_status}, Fulfillment: ${matched.shopify_fulfillment_status}, Tracking: ${matched.tracking_number || "Pending"}`
    : undefined;

  const suggestion = await generateCrmAiSuggestion({
    messages: conversation.messages,
    orderContext,
  });

  if (auth.session.user.role_id !== "managing_director") {
    updateCrmConversationMeta({
      conversation_id: id,
      staff_id: "ai-assistant",
      staff_name: `KC AI (${suggestion.provider})`,
      summary: suggestion.summary,
      intent: suggestion.intent,
      sentiment: suggestion.sentiment,
      requires_human_approval: suggestion.requires_human_approval,
    });
  }

  return NextResponse.json({ suggestion });
}
