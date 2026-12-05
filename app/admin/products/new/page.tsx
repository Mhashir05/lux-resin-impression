import ProductForm from "@/components/ProductForm";
import { requireAdminPage } from "@/lib/require-admin-page";

export default async function NewProductPage() {
  await requireAdminPage();

  return <ProductForm mode="create" />;
}