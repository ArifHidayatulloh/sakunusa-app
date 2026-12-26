import { redirect } from "next/navigation";
import { fetchUserBudgetDataset } from "@/lib/supabase/queries";
import { WalletsClient } from "@/components/dompet/wallets-client";

export default async function DompetPage() {
  const dataset = await fetchUserBudgetDataset();
  if (!dataset) {
    redirect("/login");
  }

  return (
    <WalletsClient
      userId={dataset.userId}
      tier={dataset.tier}
      initialWallets={dataset.wallets}
      initialTransactions={dataset.paymentLogs}
    />
  );
}
