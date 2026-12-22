import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  createDomesticAddressLabel,
  type IndiaPostDomesticLabelPayload,
} from "@/lib/integrations/indiapost";
import {
  attachIndiaPostShipmentLabel,
  getIndiaPostConfig,
} from "@/lib/integrations/indiapost-store";

export async function POST(request: Request) {
  const auth = await requireApiSession([
    "team_lead",
    "ecommerce_manager",
    "managing_director",
  ]);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as
    | Partial<IndiaPostDomesticLabelPayload>
    | null;

  if (!body?.barcode_no || !body.recipient_name || !body.recipient_addressl1) {
    return jsonError(
      "barcode_no, recipient_name, and recipient_addressl1 are required.",
      400
    );
  }

  try {
    const config = getIndiaPostConfig();
    const label = await createDomesticAddressLabel(config, {
      barcode_no: body.barcode_no,
      service_type: body.service_type || "SP_INLAND_PARCEL",
      article_length: String(body.article_length || config.default_length_cm || 30),
      article_breadth: String(body.article_breadth || config.default_breadth_cm || 24),
      article_height: String(body.article_height || config.default_height_cm || 5),
      physical_weight: body.physical_weight || config.default_weight_grams || 500,
      recipient_name: body.recipient_name,
      recipient_mobile: body.recipient_mobile || "",
      recipient_addressl1: body.recipient_addressl1,
      recipient_addressl2: body.recipient_addressl2 || body.recipient_city || "",
      recipient_city: body.recipient_city || "",
      recipient_state: body.recipient_state || "",
      recipient_pin: body.recipient_pin || "",
      sender_name: config.sender.sender_name,
      sender_mobile: config.sender.sender_mobile_no,
      sender_addressl1: config.sender.sender_add_line_1,
      sender_addressl2: config.sender.sender_add_line_2,
      sender_city: config.sender.sender_city,
      sender_state: config.sender.sender_state,
      sender_pin: config.sender.sender_pincode,
      booking_office_pin: config.sender.sender_pincode,
      customer_id: config.custom_id ? Number(config.custom_id) : undefined,
      user_id: config.custom_id ? Number(config.custom_id) : undefined,
      size: body.size || "A7",
    });

    attachIndiaPostShipmentLabel(body.barcode_no, label.data, label.file_name);

    return NextResponse.json({
      success: true,
      file_name: label.file_name,
      download_url: `/api/integrations/indiapost/shipments?barcode=${encodeURIComponent(
        body.barcode_no
      )}&download=pdf`,
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to regenerate India Post label",
      400
    );
  }
}
