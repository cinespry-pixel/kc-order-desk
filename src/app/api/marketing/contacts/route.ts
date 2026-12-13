import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  listMarketingContactsAndSegments,
  syncContactsFromShopifyOrders,
  upsertMarketingContact,
} from "@/lib/marketing/store";
import { contactUpsertSchema } from "@/lib/marketing/validation";

export async function GET(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  if (auth.session.user.role_id === "creative_staff") {
    return jsonError("Creative team cannot access customer PII CRM records", 403);
  }

  const { searchParams } = new URL(request.url);
  try {
    const data = await listMarketingContactsAndSegments(auth.session);
    if (searchParams.get("format") === "csv") {
      const rows = [
        [
          "Full Name",
          "Email",
          "Phone",
          "Branch",
          "Language",
          "Lifecycle",
          "Total Orders",
          "Total Spent (INR)",
          "WhatsApp Opt-In",
          "Email Opt-In",
          "SMS Opt-In",
          "Tags",
        ],
        ...data.contacts.map((c) => [
          c.full_name,
          c.email || "",
          c.phone_e164 || "",
          c.branch,
          c.preferred_language,
          c.lifecycle_stage,
          String(c.total_orders),
          String(c.total_spent),
          c.whatsapp_opt_in ? "yes" : "no",
          c.email_opt_in ? "yes" : "no",
          c.sms_opt_in ? "yes" : "no",
          c.tags.join("|"),
        ]),
      ];
      const csv = rows
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
        .join("\n");
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="kc-marketing-contacts.csv"',
        },
      });
    }
    return NextResponse.json(data);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load CRM contacts", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager", "staff"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  if (body && typeof body === "object" && (body as { action?: unknown }).action === "sync_shopify") {
    try {
      const res = await syncContactsFromShopifyOrders(auth.session);
      const refreshed = await listMarketingContactsAndSegments(auth.session);
      return NextResponse.json({ ...res, ...refreshed });
    } catch (err) {
      return jsonError(err instanceof Error ? err.message : "Shopify CRM sync failed", 400);
    }
  }

  const parsed = contactUpsertSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid contact fields", 400);
  }
  try {
    const contact = await upsertMarketingContact(auth.session, {
      ...parsed.data,
      email: parsed.data.email || null,
      phone_e164: parsed.data.phone_e164 || null,
      instagram_handle: parsed.data.instagram_handle || null,
    });
    return NextResponse.json({ contact }, { status: 201 });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to save contact", 400);
  }
}
