import type {
  BudgetItem,
  BudgetMonthlyPlan,
  DebtRatioLevel,
  Installment,
  InstallmentCustomSchedule,
  MonthlyCashflowSummary,
  MonthlyIncome,
  MonthlyTrackerSummary,
  PaymentLog,
  PaymentStatus,
  PlanningMonth,
  TrackerRow,
  TwelveMonthProjection,
} from "../types/budget";

export const PLANNING_MONTHS: readonly PlanningMonth[] = [
  { key: "2026-12", label: "Des 2026", index: 1, phase: "hemat" },
  { key: "2027-01", label: "Jan 2027", index: 2, phase: "hemat" },
  { key: "2027-02", label: "Feb 2027", index: 3, phase: "hemat" },
  { key: "2027-03", label: "Mar 2027", index: 4, phase: "hemat" },
  { key: "2027-04", label: "Apr 2027", index: 5, phase: "normal" },
  { key: "2027-05", label: "Mei 2027", index: 6, phase: "normal" },
  { key: "2027-06", label: "Jun 2027", index: 7, phase: "normal" },
  { key: "2027-07", label: "Jul 2027", index: 8, phase: "normal" },
  { key: "2027-08", label: "Agu 2027", index: 9, phase: "normal" },
  { key: "2027-09", label: "Sep 2027", index: 10, phase: "normal" },
  { key: "2027-10", label: "Okt 2027", index: 11, phase: "normal" },
  { key: "2027-11", label: "Nov 2027", index: 12, phase: "normal" },
] as const;

/**
 * Compute whole-month difference between two 'YYYY-MM' strings.
 * Example: monthDiff('2026-12', '2027-01') === 1.
 */
export function monthDiff(startMonthKey: string, targetMonthKey: string): number {
  const [startYear, startMonth] = startMonthKey.split("-").map(Number);
  const [targetYear, targetMonth] = targetMonthKey.split("-").map(Number);
  return (targetYear - startYear) * 12 + (targetMonth - startMonth);
}

/**
 * Compute installment amount for a single installment in a given monthKey.
 */
export function getInstallmentAmount(
  installment: Installment,
  monthKey: string,
  customSchedules: readonly InstallmentCustomSchedule[] = []
): number {
  if (installment.status === "paid_off") {
    return 0;
  }

  if (installment.schedule_type === "variable") {
    const match = customSchedules.find(
      (s) =>
        s.installment_id === installment.id && s.month_key === monthKey
    );
    return match ? Math.round(Number(match.amount) || 0) : 0;
  }

  // schedule_type === 'fixed'
  const offset = monthDiff(installment.start_month, monthKey) + 1;
  if (offset >= 1 && offset <= installment.tenor_months) {
    return Math.round(Number(installment.monthly_amount) || 0);
  }

  return 0;
}

/**
 * Compute total installment amount for a specific platform in a given monthKey.
 */
export function getPlatformInstallmentTotal(
  installments: readonly Installment[],
  customSchedules: readonly InstallmentCustomSchedule[],
  platform: string,
  monthKey: string
): number {
  let sum = 0;
  for (const inst of installments) {
    if (inst.platform === platform) {
      sum += getInstallmentAmount(inst, monthKey, customSchedules);
    }
  }
  return sum;
}

/**
 * Compute total remaining debt of a single installment across the planning horizon.
 */
export function getInstallmentTotalAcrossMonths(
  installment: Installment,
  customSchedules: readonly InstallmentCustomSchedule[] = [],
  months: readonly PlanningMonth[] = PLANNING_MONTHS
): number {
  let total = 0;
  for (const m of months) {
    total += getInstallmentAmount(installment, m.key, customSchedules);
  }
  return total;
}

/**
 * Debt ratio severity level:
 * - > 40%  -> danger (red)
 * - > 30%  -> warning (amber)
 * - <= 30% -> healthy (emerald)
 */
export function getDebtRatioLevel(debtRatio: number): DebtRatioLevel {
  if (debtRatio > 0.4) return "danger";
  if (debtRatio > 0.3) return "warning";
  return "healthy";
}

export function getDebtRatioBadgeClass(debtRatio: number): string {
  const level = getDebtRatioLevel(debtRatio);
  if (level === "danger") return "bg-red-50 text-red-700 border-red-200";
  if (level === "warning") return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-emerald-50 text-emerald-700 border-emerald-200";
}

/**
 * Automatic payment status for Tracker Aktual Bulanan.
 */
export function getPaymentStatus(planned: number, actual: number): PaymentStatus {
  if (planned === 0) {
    return actual === 0 ? "Tidak Ada Tagihan" : "Lunas";
  }
  if (actual === 0) return "Belum Bayar";
  if (actual >= planned) return "Lunas";
  return "Sebagian";
}

export interface ProjectionInput {
  incomes: readonly MonthlyIncome[];
  installments: readonly Installment[];
  customSchedules: readonly InstallmentCustomSchedule[];
  budgetItems: readonly BudgetItem[];
  monthlyPlans: readonly BudgetMonthlyPlan[];
  months?: readonly PlanningMonth[];
}

/**
 * Calculate full 12-month cashflow projection, savings accumulation, and totals.
 */
export function calculateTwelveMonthProjection(
  input: ProjectionInput
): TwelveMonthProjection {
  const {
    incomes,
    installments,
    customSchedules,
    budgetItems,
    monthlyPlans,
    months = PLANNING_MONTHS,
  } = input;

  const manualItemIds = new Set(
    budgetItems
      .filter((item) => item.source_type === "manual_plan")
      .map((item) => item.id)
  );

  const incomeByMonth = new Map<string, MonthlyIncome>();
  for (const inc of incomes) {
    incomeByMonth.set(inc.month_key, inc);
  }

  const summaries: MonthlyCashflowSummary[] = [];
  let runningCumulativeSavings = 0;
  let month1Installments = 0;

  for (let i = 0; i < months.length; i++) {
    const m = months[i];
    const incomeRow = incomeByMonth.get(m.key);
    const baseSalary = Math.round(Number(incomeRow?.base_salary ?? 0));
    const extraIncome = Math.round(Number(incomeRow?.extra_income ?? 0));
    const totalIncome = baseSalary + extraIncome;

    let totalInstallments = 0;
    let activeInstallmentCount = 0;
    const installmentsByPlatform: Record<string, number> = {};

    for (const inst of installments) {
      const amt = getInstallmentAmount(inst, m.key, customSchedules);
      if (amt > 0) {
        totalInstallments += amt;
        activeInstallmentCount += 1;
        installmentsByPlatform[inst.platform] =
          (installmentsByPlatform[inst.platform] ?? 0) + amt;
      }
    }

    if (i === 0) {
      month1Installments = totalInstallments;
    }

    let totalRoutine = 0;
    for (const plan of monthlyPlans) {
      if (plan.month_key === m.key && manualItemIds.has(plan.budget_item_id)) {
        totalRoutine += Math.round(Number(plan.planned_amount) || 0);
      }
    }

    const totalExpenses = totalInstallments + totalRoutine;
    const netCashflow = totalIncome - totalExpenses;
    const savingsAllocation = Math.max(0, netCashflow);
    runningCumulativeSavings += savingsAllocation;

    const debtRatio = totalIncome > 0 ? totalInstallments / totalIncome : 0;
    const savingsRatio = totalIncome > 0 ? savingsAllocation / totalIncome : 0;
    const freedCashflowVsMonth1 = Math.max(
      0,
      month1Installments - totalInstallments
    );

    summaries.push({
      monthKey: m.key,
      label: m.label,
      index: m.index,
      phase: m.phase,
      baseSalary,
      extraIncome,
      totalIncome,
      totalInstallments,
      activeInstallmentCount,
      installmentsByPlatform,
      totalRoutine,
      totalExpenses,
      netCashflow,
      savingsAllocation,
      cumulativeSavings: runningCumulativeSavings,
      debtRatio,
      savingsRatio,
      freedCashflowVsMonth1,
    });
  }

  const totalIncome = summaries.reduce((acc, s) => acc + s.totalIncome, 0);
  const totalInstallments = summaries.reduce(
    (acc, s) => acc + s.totalInstallments,
    0
  );
  const totalRoutine = summaries.reduce((acc, s) => acc + s.totalRoutine, 0);
  const totalExpenses = totalInstallments + totalRoutine;
  const totalNetCashflow = totalIncome - totalExpenses;
  const totalSavings = summaries.reduce(
    (acc, s) => acc + s.savingsAllocation,
    0
  );

  return {
    months: summaries,
    totals: {
      totalIncome,
      totalInstallments,
      totalRoutine,
      totalExpenses,
      totalNetCashflow,
      totalSavings,
      finalCumulativeSavings: runningCumulativeSavings,
      overallDebtRatio: totalIncome > 0 ? totalInstallments / totalIncome : 0,
      overallSavingsRatio: totalIncome > 0 ? totalSavings / totalIncome : 0,
    },
  };
}

export interface TrackerInput {
  selectedMonth: string;
  budgetItems: readonly BudgetItem[];
  monthlyPlans: readonly BudgetMonthlyPlan[];
  installments: readonly Installment[];
  customSchedules: readonly InstallmentCustomSchedule[];
  paymentLogs: readonly PaymentLog[];
  savingsAllocationForMonth: number;
}

/**
 * Calculate Tracker Aktual Bulanan rows and summary for a selected month.
 */
export function calculateMonthlyTracker(
  input: TrackerInput
): MonthlyTrackerSummary {
  const {
    selectedMonth,
    budgetItems,
    monthlyPlans,
    installments,
    customSchedules,
    paymentLogs,
    savingsAllocationForMonth,
  } = input;

  const sortedItems = [...budgetItems].sort(
    (a, b) => a.sort_order - b.sort_order
  );

  const planByItemId = new Map<string, number>();
  for (const plan of monthlyPlans) {
    if (plan.month_key === selectedMonth) {
      planByItemId.set(
        plan.budget_item_id,
        Math.round(Number(plan.planned_amount) || 0)
      );
    }
  }

  const actualByItemId = new Map<string, number>();
  for (const log of paymentLogs) {
    if (log.month_key === selectedMonth) {
      const prev = actualByItemId.get(log.budget_item_id) ?? 0;
      actualByItemId.set(
        log.budget_item_id,
        prev + Math.round(Number(log.amount) || 0)
      );
    }
  }

  const rows: TrackerRow[] = sortedItems.map((item) => {
    let plannedAmount = 0;

    if (item.source_type === "auto_installment" && item.linked_platform) {
      plannedAmount = getPlatformInstallmentTotal(
        installments,
        customSchedules,
        item.linked_platform,
        selectedMonth
      );
    } else if (item.source_type === "manual_plan") {
      plannedAmount = planByItemId.get(item.id) ?? 0;
    } else if (item.source_type === "auto_savings") {
      plannedAmount = Math.round(Number(savingsAllocationForMonth) || 0);
    }

    const actualPaid = actualByItemId.get(item.id) ?? 0;
    const difference = plannedAmount - actualPaid;
    const status = getPaymentStatus(plannedAmount, actualPaid);

    return {
      budgetItem: item,
      plannedAmount,
      actualPaid,
      difference,
      status,
    };
  });

  const totalPlanned = rows.reduce((acc, r) => acc + r.plannedAmount, 0);
  const totalActual = rows.reduce((acc, r) => acc + r.actualPaid, 0);
  const totalDifference = totalPlanned - totalActual;
  const billableRows = rows.filter((r) => r.plannedAmount > 0);
  const paidCount = billableRows.filter((r) => r.status === "Lunas").length;
  const billableCount = billableRows.length;
  const completionRate =
    billableCount > 0 ? paidCount / billableCount : 1;

  return {
    monthKey: selectedMonth,
    rows,
    totalPlanned,
    totalActual,
    totalDifference,
    paidCount,
    billableCount,
    completionRate,
  };
}
