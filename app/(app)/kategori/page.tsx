import { redirect } from "next/navigation";
import { fetchUserBudgetDataset } from "@/lib/supabase/queries";
import { CategoriesClient } from "@/components/kategori/categories-client";

export default async function KategoriPage() {
  const dataset = await fetchUserBudgetDataset();
  if (!dataset) {
    redirect("/login");
  }

  return (
    <CategoriesClient
      userId={dataset.userId}
      initialItems={dataset.budgetItems}
    />
  );
}
