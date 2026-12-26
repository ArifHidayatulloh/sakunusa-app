import { redirect } from "next/navigation";
import { fetchUserBudgetDataset } from "@/lib/supabase/queries";
import { TrackerClient } from "@/components/tracker/tracker-client";

export default async function TrackerPage() {
  const dataset = await fetchUserBudgetDataset();
  if (!dataset) {
    redirect("/login");
  }

  return (
    <TrackerClient
      userId={dataset.userId}
      months={dataset.months}
      wallets={dataset.wallets}
      savingsGoals={dataset.savingsGoals}
      incomes={dataset.incomes}
      installments={dataset.installments}
      customSchedules={dataset.customSchedules}
      budgetItems={dataset.budgetItems}
      monthlyPlans={dataset.monthlyPlans}
      initialPaymentLogs={dataset.paymentLogs}
    />
  );
}
