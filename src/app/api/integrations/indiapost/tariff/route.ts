import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  calculateBusinessParcelTariff,
  calculateSpeedPostTariff,
} from "@/lib/integrations/indiapost";
import { getIndiaPostConfig } from "@/lib/integrations/indiapost-store";

export async function GET(request: Request) {
  const auth = await requireApiSession([
    "team_lead",
    "ecommerce_manager",
    "managing_director",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const config = getIndiaPostConfig();

  const sourcePincode =
    searchParams.get("source_pincode") || config.sender.sender_pincode;
  const destinationPincode = searchParams.get("destination_pincode") || "";
  const weight = Number(searchParams.get("weight") || config.default_weight_grams || 500);
  const length = Number(searchParams.get("length") || config.default_length_cm || 30);
  const width = Number(searchParams.get("width") || config.default_breadth_cm || 24);
  const height = Number(searchParams.get("height") || config.default_height_cm || 5);
  const ins = Number(searchParams.get("ins") || 0);
  const codAmount = Number(searchParams.get("cod_amount") || 0);
  const isCod = codAmount > 0;

  if (!/^\d{6}$/.test(destinationPincode.trim())) {
    return jsonError("Destination PIN code must be 6 digits.", 400);
  }
  if (!Number.isFinite(weight) || weight <= 0) {
    return jsonError("Weight must be a positive number in grams.", 400);
  }

  const [speedPostRes, businessParcelRes] = await Promise.allSettled([
    calculateSpeedPostTariff(config, {
      productCode: "SP",
      weight,
      sourcePincode,
      destinationPincode,
      length,
      width,
      height,
      ins: ins > 0 ? ins : undefined,
    }),
    calculateBusinessParcelTariff(config, {
      productCode: "BP",
      weight,
      sourcePincode,
      destinationPincode,
      length,
      width,
      height,
      ins: ins > 0 ? ins : undefined,
      cod: isCod,
      codAmount: isCod ? codAmount : undefined,
    }),
  ]);

  return NextResponse.json({
    source_pincode: sourcePincode,
    destination_pincode: destinationPincode,
    weight,
    speed_post:
      speedPostRes.status === "fulfilled"
        ? { ok: true, data: speedPostRes.value }
        : { ok: false, error: speedPostRes.reason?.message || "Unavailable" },
    business_parcel:
      businessParcelRes.status === "fulfilled"
        ? { ok: true, data: businessParcelRes.value }
        : { ok: false, error: businessParcelRes.reason?.message || "Unavailable" },
  });
}
