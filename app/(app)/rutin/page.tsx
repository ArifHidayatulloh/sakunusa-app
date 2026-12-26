import { redirect } from "next/navigation";
import { fetchUserBudgetDataset } from "@/lib/supabase/queries";
import { RecurringClient } from "@/components/rutin/recurring-client";

export default async function RutinPage() {
  const dataset = await fetchUserBudgetDataset();
  if (!dataset) {
    redirect("/login");
  }

  return (
    <RecurringClient
      userId={dataset.userId}
      currentMonthKey={dataset.months[0]?.key ?? "2026-12"}
      currentMonthLabel={dataset.months[0]?.label ?? "Bulan Ini"}
      wallets={dataset.wallets}
      budgetItems={dataset.budgetItems}
      initialTemplates={dataset.recurringTemplates}
    />
  );
}
