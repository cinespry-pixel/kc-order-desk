import crypto from "crypto";
import { describe, expect, it } from "vitest";
import { verifyShopifyWebhookSignature } from "@/lib/integrations/shopify";
import { verifyWhatsAppWebhookSignature } from "@/lib/integrations/whatsapp";
import { evaluateEscalationRules } from "@/lib/operations/escalations";
import { buildUnitTestOrders, readDevState } from "@/lib/dev-fixtures";

describe("Webhook HMAC signature verification", () => {
  it("verifies Shopify X-Shopify-Hmac-Sha256 accurately", () => {
    const secret = "shpss_test_secret_123";
    const body = JSON.stringify({ id: 9991, name: "#KC-9991" });
    const sig = crypto.createHmac("sha256", secret).update(body).digest("base64");

    expect(verifyShopifyWebhookSignature(body, sig, secret)).toBe(true);
    expect(verifyShopifyWebhookSignature(body, "invalid_hmac", secret)).toBe(false);
    expect(verifyShopifyWebhookSignature(body, null, secret)).toBe(false);
  });

  it("verifies Meta WhatsApp X-Hub-Signature-256 accurately", () => {
    const secret = "meta_app_secret_abc";
    const body = JSON.stringify({ object: "whatsapp_business_account" });
    const sig =
      "sha256=" + crypto.createHmac("sha256", secret).update(body).digest("hex");

    expect(verifyWhatsAppWebhookSignature(body, sig, secret)).toBe(true);
    expect(verifyWhatsAppWebhookSignature(body, "sha256=deadbeef", secret)).toBe(false);
  });
});

describe("Smart Escalation Rule Evaluator", () => {
  it("evaluates 24h/48h/72h rules while excluding cancelled & fulfilled orders and respecting cooldowns", () => {
    const state = readDevState();
    const testOrders = buildUnitTestOrders(state.staffMembers);
    const candidates = evaluateEscalationRules({
      orders: testOrders,
      staff: state.staffMembers,
      rules: state.escalationRules,
      recentHistory: [],
    });

    // Should trigger for #KC-4081 (78h) and never for cancelled #KC-4097 or fulfilled #KC-4087
    expect(candidates.some((c) => c.order_number === "#KC-4081")).toBe(true);
    expect(candidates.some((c) => c.order_number === "#KC-4097")).toBe(false);
    expect(candidates.some((c) => c.order_number === "#KC-4087")).toBe(false);

    // Re-running with recent history inside cooldown must suppress duplicates
    const suppressed = evaluateEscalationRules({
      orders: testOrders,
      staff: state.staffMembers,
      rules: state.escalationRules,
      recentHistory: candidates.map((c, i) => ({
        id: `h-${i}`,
        idempotency_key: c.idempotency_key,
        rule_id: c.rule_id,
        order_id: c.order_id,
        staff_id: c.staff_id,
        notified_roles: c.notified_roles,
        summary: c.summary,
        triggered_at: new Date().toISOString(),
        resolved_at: null,
      })),
    });
    expect(suppressed).toHaveLength(0);
  });
});
