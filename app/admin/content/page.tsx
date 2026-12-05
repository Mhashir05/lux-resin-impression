import SiteContentEditor from "@/components/SiteContentEditor";
import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/lib/require-admin-page";

export const dynamic = "force-dynamic";

export default async function AdminContentPage() {
  await requireAdminPage();

  const rows = await prisma.siteContent.findMany();
  const initialContent = Object.fromEntries(rows.map((row) => [row.key, row.value]));

  return <SiteContentEditor initialContent={initialContent} />;
}
