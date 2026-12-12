import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-helpers";
import { getPublicStorefrontData, isDevFixtureMode } from "@/lib/data-repository";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const refresh = url.searchParams.get("refresh") === "1";

  try {
    const data = await getPublicStorefrontData(isDevFixtureMode(), refresh);
    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "no-store, must-revalidate",
      },
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to fetch catalog",
      500
    );
  }
}
