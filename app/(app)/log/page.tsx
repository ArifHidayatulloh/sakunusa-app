import { redirect } from "next/navigation";
import { fetchUserBudgetDataset } from "@/lib/supabase/queries";
import { LogPembayaranClient } from "@/components/log/log-pembayaran-client";

interface LogPageProps {
  searchParams: Promise<{ action?: string }>;
}

export default async function LogPembayaranPage({
  searchParams,
}: LogPageProps) {
  const [dataset, params] = await Promise.all([
    fetchUserBudgetDataset(),
    searchParams,
  ]);

  if (!dataset) {
    redirect("/login");
  }

  return (
    <LogPembayaranClient
      userId={dataset.userId}
      budgetItems={dataset.budgetItems}
      initialLogs={dataset.paymentLogs}
      openNewOnMount={params.action === "new"}
    />
  );
}
