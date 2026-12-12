import { NextResponse } from "next/server";
import { isDevFixtureMode } from "@/lib/data-repository";
import { isSupabaseServerConfigured } from "@/lib/supabase/server";
import { getIstBusinessDate } from "@/lib/timezone";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "kc-order-desk",
    company: "K. Chinnadurai & Co.",
    timezone: "Asia/Kolkata",
    business_date_ist: getIstBusinessDate(),
    supabase_configured: isSupabaseServerConfigured(),
    dev_fixture_mode: isDevFixtureMode(),
    timestamp_utc: new Date().toISOString(),
  });
}
