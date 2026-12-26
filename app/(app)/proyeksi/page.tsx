import { redirect } from "next/navigation";
import { fetchUserBudgetDataset } from "@/lib/supabase/queries";
import { ProyeksiClient } from "@/components/proyeksi/proyeksi-client";

export default async function ProyeksiPage() {
  const dataset = await fetchUserBudgetDataset();
  if (!dataset) {
    redirect("/login");
  }

  return (
    <ProyeksiClient
      userId={dataset.userId}
      tier={dataset.tier}
      months={dataset.months}
      initialIncomes={dataset.incomes}
      installments={dataset.installments}
      customSchedules={dataset.customSchedules}
      budgetItems={dataset.budgetItems}
      initialMonthlyPlans={dataset.monthlyPlans}
    />
  );
}
