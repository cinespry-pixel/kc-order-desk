import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { searchIndiaPostPincode } from "@/lib/integrations/indiapost";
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
  const pincode = searchParams.get("pincode") || "";
  const officeType = searchParams.get("office_type") || undefined;
  const limitRaw = searchParams.get("limit");
  const limit = limitRaw ? Number(limitRaw) : 25;

  if (!/^\d{6}$/.test(pincode.trim())) {
    return jsonError("Please provide a valid 6-digit PIN code.", 400);
  }

  try {
    const config = getIndiaPostConfig();
    const result = await searchIndiaPostPincode(config, pincode, {
      limit,
      officeType,
    });
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "PIN code lookup failed",
      400
    );
  }
}
