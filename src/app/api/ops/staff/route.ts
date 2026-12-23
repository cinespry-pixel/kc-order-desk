import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  createOpsStaff,
  listOpsStaff,
  updateOpsStaff,
} from "@/lib/ops-store";

export async function GET() {
  const auth = await requireApiSession([
    "managing_director",
    "team_lead",
    "ecommerce_manager",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  return NextResponse.json({ staff: listOpsStaff() });
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["managing_director", "team_lead"]);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as {
    name?: string;
    email?: string;
    role?: "admin" | "staff";
    title?: string;
    password?: string;
  } | null;

  if (!body?.name || !body.email) {
    return jsonError("Name and email are required.", 400);
  }

  try {
    const account = createOpsStaff({
      name: body.name,
      email: body.email,
      role: body.role === "admin" ? "admin" : "staff",
      title: body.title,
      password: body.password,
    });
    return NextResponse.json({ account });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to create staff", 400);
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiSession(["managing_director", "team_lead"]);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    name?: string;
    title?: string;
    role?: "admin" | "staff";
    is_active?: boolean;
    password?: string;
  } | null;

  if (!body?.id) return jsonError("Staff account id is required.", 400);

  try {
    const account = updateOpsStaff(body.id, {
      name: body.name,
      title: body.title,
      role: body.role,
      is_active: body.is_active,
      password: body.password,
    });
    return NextResponse.json({ account });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to update staff", 400);
  }
}
