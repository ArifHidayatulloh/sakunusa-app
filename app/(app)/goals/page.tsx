import { redirect } from "next/navigation";
import { fetchUserBudgetDataset } from "@/lib/supabase/queries";
import { GoalsClient } from "@/components/goals/goals-client";

export default async function GoalsPage() {
  const dataset = await fetchUserBudgetDataset();
  if (!dataset) {
    redirect("/login");
  }

  const savingsBudgetItem = dataset.budgetItems.find(
    (i) => i.source_type === "auto_savings"
  );

  return (
    <GoalsClient
      userId={dataset.userId}
      months={dataset.months}
      wallets={dataset.wallets}
      savingsBudgetItemId={savingsBudgetItem?.id ?? null}
      initialGoals={dataset.savingsGoals}
      initialPaymentLogs={dataset.paymentLogs}
    />
  );
}
