import { NextResponse } from "next/server";
import { z } from "zod";
import { isDevFixtureMode } from "@/lib/data-repository";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const resetSchema = z.object({
  email: z.string().email(),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = resetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid email required" }, { status: 400 });
  }

  if (isDevFixtureMode()) {
    return NextResponse.json({
      ok: true,
      message:
        "If an active account matches this email, a password reset instruction has been logged (Dev Fixture Mode).",
    });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 500 });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${appUrl}/auth/reset-password`,
  });

  return NextResponse.json({
    ok: true,
    message: "If an active account matches this email, a password reset link has been sent.",
  });
}
