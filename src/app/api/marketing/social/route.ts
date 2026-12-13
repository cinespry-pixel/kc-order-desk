import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { listSocialPosts, upsertSocialPost } from "@/lib/marketing/store";
import { socialPostSchema } from "@/lib/marketing/validation";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  try {
    const posts = await listSocialPosts(auth.session);
    return NextResponse.json({ posts });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load social posts", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession([
    "team_lead",
    "ecommerce_manager",
    "creative_staff",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = socialPostSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid social post", 400);
  }
  try {
    const post = await upsertSocialPost(auth.session, {
      ...parsed.data,
      campaign_name: parsed.data.campaign_name || null,
      media_url: parsed.data.media_url || null,
      thumbnail_url: parsed.data.thumbnail_url || null,
      tracking_url: parsed.data.tracking_url || null,
      scheduled_for: parsed.data.scheduled_for || null,
      assigned_to: parsed.data.assigned_to || null,
    });
    return NextResponse.json({ post }, { status: 201 });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to save social post", 400);
  }
}

export async function PATCH(request: Request) {
  return POST(request);
}
