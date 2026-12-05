import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import type { Session } from "next-auth";

export type RequireAdminResult =
  | { ok: true; session: Session }
  | { ok: false; response: NextResponse };

// Use at the top of an admin-only route handler:
//   const adminAuth = await requireAdmin();
//   if (!adminAuth.ok) return adminAuth.response;
export async function requireAdmin(): Promise<RequireAdminResult> {
  const session = await auth();
  if (!session) {
    return { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (session.user.role !== "admin") {
    return { ok: false, response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { ok: true, session };
}
