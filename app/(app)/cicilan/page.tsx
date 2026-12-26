import { redirect } from "next/navigation";
import { fetchUserBudgetDataset } from "@/lib/supabase/queries";
import { MasterCicilanClient } from "@/components/cicilan/master-cicilan-client";

export default async function CicilanPage() {
  const dataset = await fetchUserBudgetDataset();
  if (!dataset) {
    redirect("/login");
  }

  return (
    <MasterCicilanClient
      userId={dataset.userId}
      months={dataset.months}
      wallets={dataset.wallets}
      initialInstallments={dataset.installments}
      initialCustomSchedules={dataset.customSchedules}
    />
  );
}
