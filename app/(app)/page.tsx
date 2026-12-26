import { redirect } from "next/navigation";
import { fetchUserBudgetDataset } from "@/lib/supabase/queries";
import {
  calculateBudgetAlerts,
  calculateMonthlyTracker,
  calculatePlanVsActual,
  calculateTwelveMonthProjection,
  getPendingRecurringTemplates,
} from "@/lib/budget-engine";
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
    months: dataset.months,
  });

  const planVsActual = calculatePlanVsActual(
    projection,
    dataset.paymentLogs,
    dataset.budgetItems
  );

  const currentMonthKey = dataset.months[0]?.key ?? "2026-12";
  const currentMonthTracker = calculateMonthlyTracker({
    selectedMonth: currentMonthKey,
    budgetItems: dataset.budgetItems,
    monthlyPlans: dataset.monthlyPlans,
    installments: dataset.installments,
    customSchedules: dataset.customSchedules,
    paymentLogs: dataset.paymentLogs,
    savingsAllocationForMonth: projection.months[0]?.savingsAllocation ?? 0,
    incomes: dataset.incomes,
  });

  const alerts = calculateBudgetAlerts(currentMonthTracker);
  const pendingRecurringCount = getPendingRecurringTemplates(
    dataset.recurringTemplates,
    currentMonthKey
  ).length;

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

  const installmentItemIds = new Set(
    dataset.budgetItems
      .filter((item) => item.source_type === "auto_installment")
      .map((item) => item.id)
  );
  const totalInstallmentPaid = dataset.paymentLogs.reduce((acc, log) => {
    if (log.budget_item_id && installmentItemIds.has(log.budget_item_id)) {
      return acc + Math.round(Number(log.amount) || 0);
    }
    return acc;
  }, 0);

  return (
    <DashboardClient
      projection={projection}
      planVsActual={planVsActual}
      months={dataset.months}
      paymentLogs={dataset.paymentLogs}
      budgetItems={dataset.budgetItems}
      alerts={alerts}
      pendingRecurringCount={pendingRecurringCount}
      hematRoutineSavings={hematRoutineSavings}
      totalInstallmentPaid={totalInstallmentPaid}
    />
  );
}
