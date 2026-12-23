import { describe, expect, it } from "vitest";
import { detectIntentAndSentiment, generateCrmAiSuggestion } from "@/lib/crm-ai";
import {
  acquireCrmLock,
  addCrmReply,
  computeCrmStaffAccountability,
  ingestInboundMessage,
  releaseCrmLock,
  updateCrmConversationMeta,
} from "@/lib/crm-store";
import { canMutateOrderStatus } from "@/lib/rbac";

describe("KC Workspace 2.0 Phase 1 — Unified CRM Tests", () => {
  it("auto-reopens a resolved conversation when a customer sends a new message", () => {
    const phone = `999${Math.floor(1000000 + Math.random() * 8999999)}`;
    const conv = ingestInboundMessage({
      channel: "whatsapp",
      customer_name: "Meena K",
      customer_phone: phone,
      text: "Is partial COD available?",
    });

    updateCrmConversationMeta({
      conversation_id: conv.id,
      staff_id: "staff-iswarya",
      staff_name: "Iswarya",
      status: "resolved",
    });

    const reopened = ingestInboundMessage({
      channel: "whatsapp",
      customer_name: "Meena K",
      customer_phone: phone,
      text: "Also need blouse stitching",
    });
    expect(reopened.id).toBe(conv.id);
    expect(reopened.status).toBe("new");
    expect(reopened.unread_count).toBeGreaterThanOrEqual(1);
  });

  it("prevents concurrent staff replies via conversation locks", () => {
    const conv = ingestInboundMessage({
      channel: "instagram_dm",
      customer_name: "Anitha",
      customer_handle: `@anitha_${Date.now()}`,
      text: "Soft silk saree price?",
    });

    const l1 = acquireCrmLock({
      conversation_id: conv.id,
      staff_id: "staff-nithiya",
      staff_name: "Nithiya",
    });
    expect(l1.ok).toBe(true);

    const l2 = acquireCrmLock({
      conversation_id: conv.id,
      staff_id: "staff-sasi",
      staff_name: "Sasi",
    });
    expect(l2.ok).toBe(false);
    expect(l2.message).toBe("Currently being replied to by Nithiya.");

    expect(releaseCrmLock(conv.id, "staff-nithiya")).toBe(true);
  });

  it("tracks first response time and prevents duplicate replies", () => {
    const conv = ingestInboundMessage({
      channel: "whatsapp",
      customer_name: "Deepa",
      customer_phone: `888${Math.floor(1000000 + Math.random() * 8999999)}`,
      text: "Tracking number please",
    });

    const updated = addCrmReply({
      conversation_id: conv.id,
      text: "Your India Post tracking is shared on WhatsApp.",
      actor_type: "staff",
      actor_id: "staff-kumutha",
      actor_name: "Kumutha",
    });
    expect(typeof updated.first_response_ms).toBe("number");
    expect(updated.status).toBe("awaiting_customer");

    expect(() =>
      addCrmReply({
        conversation_id: conv.id,
        text: "Your India Post tracking is shared on WhatsApp.",
        actor_type: "staff",
        actor_id: "staff-kumutha",
        actor_name: "Kumutha",
      })
    ).toThrow(/Duplicate reply blocked/);
  });

  it("flags complaints, refunds and urgent sentiment for mandatory human approval", () => {
    const r = detectIntentAndSentiment("My saree is damaged, I want a refund now!");
    expect(r.intent).toBe("return_refund");
    expect(r.sentiment).toBe("urgent");
    expect(r.requiresHumanApproval).toBe(true);
  });

  it("generates KB-grounded Tamil/English AI reply suggestions without inventing prices", async () => {
    const suggestion = await generateCrmAiSuggestion({
      messages: [
        {
          id: "m1",
          direction: "inbound",
          sender_type: "customer",
          sender_id: "c1",
          sender_name: "Lakshmi",
          text: "Partial COD available ah? evlo advance?",
          channel: "whatsapp",
          created_at: new Date().toISOString(),
          timestamp_ist: "10:00 AM",
        },
      ],
    });
    expect(suggestion.intent).toBe("partial_cod");
    expect(suggestion.suggested_reply).toContain("₹199");
  });

  it("separates AI actions from human staff accountability metrics", () => {
    const stats = computeCrmStaffAccountability();
    expect(stats.rows.map((r) => r.staff_name)).toEqual([
      "Iswarya",
      "Nithiya",
      "Sasi",
      "Kumutha",
    ]);
    expect(typeof stats.ai_actions_count).toBe("number");
  });

  it("keeps Managing Director strictly read-only", () => {
    expect(canMutateOrderStatus("managing_director")).toBe(false);
  });
});
