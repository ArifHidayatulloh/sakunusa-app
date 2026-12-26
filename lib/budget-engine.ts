import type {
  BudgetAlert,
  BudgetItem,
  BudgetKind,
  BudgetMonthlyPlan,
  DebtRatioLevel,
  ExpenseByCategory,
  Installment,
  InstallmentCustomSchedule,
  MonthlyCashflowSummary,
  MonthlyIncome,
  MonthlyTrackerSummary,
  PaymentLog,
  PaymentStatus,
  PlanningMonth,
  PlanVsActualMonth,
  RecurringTemplate,
  SavingsGoal,
  SavingsGoalWithProgress,
  TrackerRow,
  TwelveMonthProjection,
  Wallet,
  WalletWithBalance,
} from "../types/budget";

/**
 * Helper: normalize item kind with 'expense' fallback for backward compatibility.
 */
export function getBudgetItemKind(item: BudgetItem): BudgetKind {
  if (item.kind === "income" || item.source_type === "auto_income") {
    return "income";
  }
  return "expense";
}

/**
 * Derive saving-phase month keys from monthly plans where is_saving_phase === true.
 */
export function deriveSavingPhaseKeys(
  plans: readonly BudgetMonthlyPlan[]
): string[] {
  const keys = new Set<string>();
  for (const p of plans) {
    if (p.is_saving_phase) {
      keys.add(p.month_key);
    }
  }
  return Array.from(keys).sort();
}

/**
 * Single source of truth for dynamic 12-month planning window.
 */
export function resolvePlanningMonths(
  startMonthKey: string,
  plans: readonly BudgetMonthlyPlan[],
  count = 12
): PlanningMonth[] {
  const savingKeys = deriveSavingPhaseKeys(plans);
  return generateRollingMonths(startMonthKey, count, savingKeys);
}

const ID_MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

/**
 * Generate a dynamic rolling sequence of planning months starting from `startMonthKey` ('YYYY-MM').
 */
export function generateRollingMonths(
  startMonthKey: string,
  count = 12,
  savingPhaseKeys?: readonly string[]
): PlanningMonth[] {
  const [startYear, startMonth] = startMonthKey.split("-").map(Number);
  const savingSet = savingPhaseKeys ? new Set(savingPhaseKeys) : null;
  const result: PlanningMonth[] = [];

  for (let i = 0; i < count; i++) {
    const totalMonths = startYear * 12 + (startMonth - 1) + i;
    const year = Math.floor(totalMonths / 12);
    const monthZeroBased = totalMonths % 12;
    const monthNum = monthZeroBased + 1;
    const key = `${year}-${String(monthNum).padStart(2, "0")}`;
    const label = `${ID_MONTH_SHORT[monthZeroBased]} ${year}`;
    const phase = savingSet ? (savingSet.has(key) ? "hemat" : "normal") : "normal";

    result.push({
      key,
      label,
      index: i + 1,
      phase,
    });
  }

  return result;
}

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

  const manualExpenseItemIds = new Set(
    budgetItems
      .filter(
        (item) =>
          item.source_type === "manual_plan" &&
          getBudgetItemKind(item) === "expense"
      )
      .map((item) => item.id)
  );

  const manualIncomeItemIds = new Set(
    budgetItems
      .filter(
        (item) =>
          item.source_type === "manual_plan" &&
          getBudgetItemKind(item) === "income"
      )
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

    let customPlannedIncome = 0;
    let totalRoutine = 0;
    for (const plan of monthlyPlans) {
      if (plan.month_key !== m.key) continue;
      const amt = Math.round(Number(plan.planned_amount) || 0);
      if (manualExpenseItemIds.has(plan.budget_item_id)) {
        totalRoutine += amt;
      } else if (manualIncomeItemIds.has(plan.budget_item_id)) {
        customPlannedIncome += amt;
      }
    }

    const totalIncome = baseSalary + extraIncome + customPlannedIncome;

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
  incomes?: readonly MonthlyIncome[];
}

/**
 * Calculate Tracker Aktual Bulanan rows (expense & income), uncategorized alerts, and summary.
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
    incomes = [],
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

  const incomeForMonth = incomes.find((i) => i.month_key === selectedMonth);

  const actualExpenseByItemId = new Map<string, number>();
  const actualIncomeByItemId = new Map<string, number>();
  const uncategorizedLogs: PaymentLog[] = [];

  for (const log of paymentLogs) {
    if (log.month_key !== selectedMonth) continue;
    const txType = log.tx_type ?? "expense";
    if (txType === "transfer") continue;

    const amt = Math.round(Number(log.amount) || 0);
    if (!log.budget_item_id) {
      uncategorizedLogs.push(log);
      continue;
    }

    if (txType === "expense") {
      actualExpenseByItemId.set(
        log.budget_item_id,
        (actualExpenseByItemId.get(log.budget_item_id) ?? 0) + amt
      );
    } else if (txType === "income") {
      actualIncomeByItemId.set(
        log.budget_item_id,
        (actualIncomeByItemId.get(log.budget_item_id) ?? 0) + amt
      );
    }
  }

  const rows: TrackerRow[] = [];
  const incomeRows: TrackerRow[] = [];

  for (const item of sortedItems) {
    const kind = getBudgetItemKind(item);
    let plannedAmount = 0;

    if (kind === "income") {
      if (item.source_type === "auto_income") {
        if (item.code === "gaji") {
          plannedAmount = Math.round(Number(incomeForMonth?.base_salary ?? 0));
        } else if (item.code === "pemasukan_tambahan") {
          plannedAmount = Math.round(Number(incomeForMonth?.extra_income ?? 0));
        }
      } else {
        plannedAmount = planByItemId.get(item.id) ?? 0;
      }

      const actualPaid = actualIncomeByItemId.get(item.id) ?? 0;
      const difference = plannedAmount - actualPaid;
      const status = getPaymentStatus(plannedAmount, actualPaid);

      incomeRows.push({
        budgetItem: item,
        kind: "income",
        plannedAmount,
        actualPaid,
        difference,
        status,
      });
    } else {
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

      const actualPaid = actualExpenseByItemId.get(item.id) ?? 0;
      const difference = plannedAmount - actualPaid;
      const status = getPaymentStatus(plannedAmount, actualPaid);

      rows.push({
        budgetItem: item,
        kind: "expense",
        plannedAmount,
        actualPaid,
        difference,
        status,
      });
    }
  }

  const totalPlanned = rows.reduce((acc, r) => acc + r.plannedAmount, 0);
  const totalActual = rows.reduce((acc, r) => acc + r.actualPaid, 0);
  const totalDifference = totalPlanned - totalActual;
  const billableRows = rows.filter((r) => r.plannedAmount > 0);
  const paidCount = billableRows.filter((r) => r.status === "Lunas").length;
  const billableCount = billableRows.length;
  const completionRate = billableCount > 0 ? paidCount / billableCount : 1;

  const incTotalPlanned = incomeRows.reduce(
    (acc, r) => acc + r.plannedAmount,
    0
  );
  const incTotalActual = incomeRows.reduce((acc, r) => acc + r.actualPaid, 0);
  const expectedInc = incomeRows.filter((r) => r.plannedAmount > 0);
  const receivedCount = expectedInc.filter((r) => r.status === "Lunas").length;

  const uncategorizedTotal = uncategorizedLogs.reduce(
    (acc, l) => acc + Math.round(Number(l.amount) || 0),
    0
  );

  return {
    monthKey: selectedMonth,
    rows,
    incomeRows,
    incomeSummary: {
      totalPlanned: incTotalPlanned,
      totalActual: incTotalActual,
      totalDifference: incTotalPlanned - incTotalActual,
      receivedCount,
      expectedCount: expectedInc.length,
    },
    uncategorized: {
      count: uncategorizedLogs.length,
      totalAmount: uncategorizedTotal,
      logs: uncategorizedLogs,
    },
    totalPlanned,
    totalActual,
    totalDifference,
    paidCount,
    billableCount,
    completionRate,
  };
}

/**
 * Calculate Plan vs Actual per month across the planning window.
 * Savings item (auto_savings) is excluded from consumption actualExpense, and transfers are ignored.
 */
export function calculatePlanVsActual(
  projection: TwelveMonthProjection,
  paymentLogs: readonly PaymentLog[],
  budgetItems: readonly BudgetItem[]
): PlanVsActualMonth[] {
  const savingsItemIds = new Set(
    budgetItems
      .filter((i) => i.source_type === "auto_savings")
      .map((i) => i.id)
  );

  const actualIncomeByMonth = new Map<string, number>();
  const actualExpenseByMonth = new Map<string, number>();

  for (const log of paymentLogs) {
    const txType = log.tx_type ?? "expense";
    if (txType === "transfer") continue;
    const amt = Math.round(Number(log.amount) || 0);
    if (amt <= 0) continue;

    if (txType === "income") {
      actualIncomeByMonth.set(
        log.month_key,
        (actualIncomeByMonth.get(log.month_key) ?? 0) + amt
      );
    } else if (txType === "expense") {
      if (log.budget_item_id && savingsItemIds.has(log.budget_item_id)) {
        continue;
      }
      actualExpenseByMonth.set(
        log.month_key,
        (actualExpenseByMonth.get(log.month_key) ?? 0) + amt
      );
    }
  }

  return projection.months.map((m) => {
    const actualIncome = actualIncomeByMonth.get(m.monthKey) ?? 0;
    const actualExpense = actualExpenseByMonth.get(m.monthKey) ?? 0;
    const actualSavings = actualIncome - actualExpense;

    return {
      monthKey: m.monthKey,
      label: m.label,
      plannedIncome: m.totalIncome,
      actualIncome,
      plannedExpense: m.totalExpenses,
      actualExpense,
      plannedSavings: m.savingsAllocation,
      actualSavings,
      savingsVariance: actualSavings - m.savingsAllocation,
    };
  });
}

/**
 * Aggregate actual expenses by category group for a specific month (for Dashboard Donut Chart).
 * Ignores transfers and auto_savings; uncategorized expenses appear under "Tidak Terkategori".
 */
export function calculateExpenseByCategory(
  monthKey: string,
  paymentLogs: readonly PaymentLog[],
  budgetItems: readonly BudgetItem[]
): ExpenseByCategory[] {
  const itemById = new Map<string, BudgetItem>();
  for (const item of budgetItems) {
    itemById.set(item.id, item);
  }

  const byCategory = new Map<string, number>();
  let grandTotal = 0;

  for (const log of paymentLogs) {
    if (log.month_key !== monthKey) continue;
    const txType = log.tx_type ?? "expense";
    if (txType !== "expense") continue;

    const amt = Math.round(Number(log.amount) || 0);
    if (amt <= 0) continue;

    const item = log.budget_item_id
      ? itemById.get(log.budget_item_id)
      : undefined;
    if (item?.source_type === "auto_savings") continue;

    const cat = item?.category ?? "Tidak Terkategori";
    byCategory.set(cat, (byCategory.get(cat) ?? 0) + amt);
    grandTotal += amt;
  }

  if (grandTotal === 0) return [];

  return Array.from(byCategory.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      percentage: (amount / grandTotal) * 100,
    }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * Calculate live wallet balances from initial_balance + all transactions (expense, income, transfer).
 */
export function calculateWalletBalances(
  wallets: readonly Wallet[],
  transactions: readonly PaymentLog[]
): WalletWithBalance[] {
  const inflowMap = new Map<string, number>();
  const outflowMap = new Map<string, number>();

  for (const tx of transactions) {
    const amt = Math.round(Number(tx.amount) || 0);
    if (amt <= 0) continue;
    const txType = tx.tx_type ?? "expense";

    if (txType === "expense" && tx.wallet_id) {
      outflowMap.set(tx.wallet_id, (outflowMap.get(tx.wallet_id) ?? 0) + amt);
    } else if (txType === "income" && tx.wallet_id) {
      inflowMap.set(tx.wallet_id, (inflowMap.get(tx.wallet_id) ?? 0) + amt);
    } else if (txType === "transfer") {
      if (tx.wallet_id) {
        outflowMap.set(tx.wallet_id, (outflowMap.get(tx.wallet_id) ?? 0) + amt);
      }
      if (tx.to_wallet_id) {
        inflowMap.set(
          tx.to_wallet_id,
          (inflowMap.get(tx.to_wallet_id) ?? 0) + amt
        );
      }
    }
  }

  return wallets.map((w) => {
    const initial = Math.round(Number(w.initial_balance) || 0);
    const total_inflow = inflowMap.get(w.id) ?? 0;
    const total_outflow = outflowMap.get(w.id) ?? 0;
    return {
      ...w,
      total_inflow,
      total_outflow,
      current_balance: initial + total_inflow - total_outflow,
    };
  });
}

/**
 * Calculate live progress of each Savings Goal from linked payment_logs (goal_id).
 */
export function calculateGoalProgress(
  goals: readonly SavingsGoal[],
  paymentLogs: readonly PaymentLog[]
): SavingsGoalWithProgress[] {
  const savedByGoalId = new Map<string, number>();

  for (const log of paymentLogs) {
    if (!log.goal_id) continue;
    const amt = Math.round(Number(log.amount) || 0);
    if (amt <= 0) continue;
    savedByGoalId.set(log.goal_id, (savedByGoalId.get(log.goal_id) ?? 0) + amt);
  }

  return goals.map((goal) => {
    const target = Math.max(1, Math.round(Number(goal.target_amount) || 1));
    const saved_amount = savedByGoalId.get(goal.id) ?? 0;
    const remaining_amount = Math.max(0, target - saved_amount);
    const progress_pct = Math.min(100, Math.round((saved_amount / target) * 100));

    return {
      ...goal,
      saved_amount,
      remaining_amount,
      progress_pct,
    };
  });
}

/**
 * Return active recurring templates that have not yet been confirmed for `monthKey`.
 */
export function getPendingRecurringTemplates(
  templates: readonly RecurringTemplate[],
  monthKey: string
): RecurringTemplate[] {
  return templates
    .filter((t) => t.is_active && t.last_confirmed_month !== monthKey)
    .sort((a, b) => a.day_of_month - b.day_of_month);
}

/**
 * Generate in-app alerts for budget thresholds (80% / 100%) and unpaid installments.
 */
export function calculateBudgetAlerts(
  tracker: MonthlyTrackerSummary
): BudgetAlert[] {
  const alerts: BudgetAlert[] = [];

  for (const row of tracker.rows) {
    if (row.plannedAmount <= 0) continue;

    if (row.budgetItem.source_type === "manual_plan") {
      const ratio = row.actualPaid / row.plannedAmount;
      if (ratio >= 1) {
        alerts.push({
          id: `exceeded-${row.budgetItem.id}`,
          type: "budget_exceeded",
          severity: "rose",
          title: `${row.budgetItem.name} mencapai ${Math.round(ratio * 100)}% budget`,
          message: `Realisasi melebihi atau tepat di batas anggaran bulan ini.`,
          href: "/tracker",
        });
      } else if (ratio >= 0.8) {
        alerts.push({
          id: `warning-${row.budgetItem.id}`,
          type: "budget_warning",
          severity: "amber",
          title: `${row.budgetItem.name} sudah ${Math.round(ratio * 100)}% budget`,
          message: `Mendekati batas anggaran bulanan.`,
          href: "/tracker",
        });
      }
    } else if (
      row.budgetItem.source_type === "auto_installment" &&
      row.status !== "Lunas"
    ) {
      alerts.push({
        id: `due-${row.budgetItem.id}`,
        type: "installment_due",
        severity: "amber",
        title: `${row.budgetItem.name} belum lunas`,
        message: `Jatuh tempo ${row.budgetItem.due_hint}. Segera catat pembayaran.`,
        href: "/cicilan",
      });
    }
  }

  return alerts;
}
