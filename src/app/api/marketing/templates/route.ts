import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { createMarketingTemplate, listMarketingTemplates } from "@/lib/marketing/store";
import { templateCreateSchema } from "@/lib/marketing/validation";

export async function GET(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  const { searchParams } = new URL(request.url);
  try {
    const templates = await listMarketingTemplates(
      auth.session,
      searchParams.get("channel") || undefined
    );
    return NextResponse.json({ templates });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load templates", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager", "creative_staff"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = templateCreateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid template", 400);
  }
  try {
    const template = await createMarketingTemplate(auth.session, {
      ...parsed.data,
      dlt_template_id: parsed.data.dlt_template_id || null,
      subject: parsed.data.subject || null,
      header_text: parsed.data.header_text || null,
      footer_text: parsed.data.footer_text || null,
    });
    return NextResponse.json({ template }, { status: 201 });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to create template", 400);
  }
}
