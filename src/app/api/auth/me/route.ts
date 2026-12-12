import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/data-repository";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  }
  return NextResponse.json(session);
}
