import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/data-repository";
import type { SessionContext, UserRole } from "@/lib/types";

export async function requireApiSession(
  allowedRoles?: UserRole[]
): Promise<
  | { ok: true; session: SessionContext }
  | { ok: false; response: NextResponse }
> {
  const session = await getCurrentSession();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }
  if (allowedRoles && !allowedRoles.includes(session.user.role_id)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Insufficient permissions" }, { status: 403 }),
    };
  }
  return { ok: true, session };
}

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}
