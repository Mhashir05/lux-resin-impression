import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";

// Defense in depth alongside proxy.ts's /admin/:path* matcher. Call this at
// the top of every admin page except /admin/login itself (calling it there
// too would redirect-loop). Layouts don't re-run this check on client-side
// navigation between sibling admin pages, so it belongs in each page, not
// app/admin/layout.tsx.
export async function requireAdminPage() {
  const session = await auth();
  if (!session || session.user.role !== "admin") {
    redirect("/admin/login");
  }
}
