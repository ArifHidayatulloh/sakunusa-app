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
      initialInstallments={dataset.installments}
      initialCustomSchedules={dataset.customSchedules}
    />
  );
}
