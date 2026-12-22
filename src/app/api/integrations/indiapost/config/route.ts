import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { clearIndiaPostTokenCache } from "@/lib/integrations/indiapost";
import {
  getMaskedIndiaPostConfig,
  saveIndiaPostConfig,
} from "@/lib/integrations/indiapost-store";

export async function GET() {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager", "managing_director"]);
  if (!auth.ok) return auth.response;

  return NextResponse.json({ config: getMaskedIndiaPostConfig() });
}

export async function PATCH(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager", "managing_director"]);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return jsonError("Invalid India Post configuration payload", 400);
  }

  try {
    const senderRaw =
      body.sender && typeof body.sender === "object"
        ? (body.sender as Record<string, unknown>)
        : undefined;

    const config = saveIndiaPostConfig({
      environment:
        body.environment === "production" || body.environment === "sandbox"
          ? body.environment
          : undefined,
      base_url: typeof body.base_url === "string" ? body.base_url : undefined,
      username: typeof body.username === "string" ? body.username : undefined,
      password: typeof body.password === "string" ? body.password : undefined,
      custom_id: typeof body.custom_id === "string" ? body.custom_id : undefined,
      contract_id: typeof body.contract_id === "string" ? body.contract_id : undefined,
      default_article_type:
        typeof body.default_article_type === "string"
          ? body.default_article_type
          : undefined,
      default_weight_grams:
        body.default_weight_grams != null ? Number(body.default_weight_grams) : undefined,
      default_length_cm:
        body.default_length_cm != null ? Number(body.default_length_cm) : undefined,
      default_breadth_cm:
        body.default_breadth_cm != null ? Number(body.default_breadth_cm) : undefined,
      default_height_cm:
        body.default_height_cm != null ? Number(body.default_height_cm) : undefined,
      sender: senderRaw
        ? {
            sender_name:
              typeof senderRaw.sender_name === "string"
                ? senderRaw.sender_name
                : undefined,
            sender_mobile_no:
              typeof senderRaw.sender_mobile_no === "string"
                ? senderRaw.sender_mobile_no
                : undefined,
            sender_add_line_1:
              typeof senderRaw.sender_add_line_1 === "string"
                ? senderRaw.sender_add_line_1
                : undefined,
            sender_add_line_2:
              typeof senderRaw.sender_add_line_2 === "string"
                ? senderRaw.sender_add_line_2
                : undefined,
            sender_city:
              typeof senderRaw.sender_city === "string"
                ? senderRaw.sender_city
                : undefined,
            sender_state:
              typeof senderRaw.sender_state === "string"
                ? senderRaw.sender_state
                : undefined,
            sender_pincode:
              typeof senderRaw.sender_pincode === "string"
                ? senderRaw.sender_pincode
                : undefined,
            source_office_id:
              typeof senderRaw.source_office_id === "string"
                ? senderRaw.source_office_id
                : undefined,
            drop_off_pincode:
              typeof senderRaw.drop_off_pincode === "string"
                ? senderRaw.drop_off_pincode
                : undefined,
            pickup_or_dropoff:
              senderRaw.pickup_or_dropoff === "PICKUP" ||
              senderRaw.pickup_or_dropoff === "DROPOFF"
                ? senderRaw.pickup_or_dropoff
                : undefined,
          }
        : undefined,
    });

    clearIndiaPostTokenCache();
    return NextResponse.json({ config });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to save India Post configuration",
      400
    );
  }
}
