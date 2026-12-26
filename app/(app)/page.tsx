import { redirect } from "next/navigation";
import { fetchUserBudgetDataset } from "@/lib/supabase/queries";
import { calculateTwelveMonthProjection } from "@/lib/budget-engine";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export default async function DashboardPage() {
  const dataset = await fetchUserBudgetDataset();
  if (!dataset) {
    redirect("/login");
  }

  const projection = calculateTwelveMonthProjection({
    incomes: dataset.incomes,
    installments: dataset.installments,
    customSchedules: dataset.customSchedules,
    budgetItems: dataset.budgetItems,
    monthlyPlans: dataset.monthlyPlans,
  });

  // Hitung penghematan rutin selama Fase Hemat (Des 2026 - Mar 2027) dibanding rata-rata Fase Normal
  const hematMonths = projection.months.filter((m) => m.phase === "hemat");
  const normalMonths = projection.months.filter((m) => m.phase === "normal");
  const avgNormalRoutine =
    normalMonths.length > 0
      ? normalMonths.reduce((acc, m) => acc + m.totalRoutine, 0) /
        normalMonths.length
      : 0;
  const hematRoutineSavings = Math.max(
    0,
    Math.round(
      hematMonths.reduce(
        (acc, m) => acc + Math.max(0, avgNormalRoutine - m.totalRoutine),
        0
      )
    )
  );

  return (
    <DashboardClient
      projection={projection}
      hematRoutineSavings={hematRoutineSavings}
    />
  );
}
