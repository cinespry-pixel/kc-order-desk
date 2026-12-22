import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  getIndiaPostShipmentByBarcode,
  listIndiaPostShipments,
} from "@/lib/integrations/indiapost-store";

export async function GET(request: Request) {
  const auth = await requireApiSession([
    "team_lead",
    "ecommerce_manager",
    "managing_director",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const barcode = searchParams.get("barcode");
  const download = searchParams.get("download");

  if (barcode && download === "pdf") {
    const shipment = getIndiaPostShipmentByBarcode(barcode);
    if (!shipment || !shipment.label_base64) {
      return jsonError("PDF label not found for this barcode.", 404);
    }
    const cleanB64 = shipment.label_base64.replace(/^data:application\/pdf;base64,/, "");
    const buffer = Buffer.from(cleanB64, "base64");
    const fileName = shipment.label_file_name || `${shipment.barcode_no}.pdf`;
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json({ shipments: listIndiaPostShipments() });
}
