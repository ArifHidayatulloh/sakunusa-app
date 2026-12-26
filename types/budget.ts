export type PlanningPhase = "hemat" | "normal";

export interface PlanningMonth {
  readonly key: string;
  readonly label: string;
  readonly index: number;
  readonly phase: PlanningPhase;
}

export interface MonthlyIncome {
  id?: string;
  user_id?: string;
  month_key: string;
  base_salary: number;
  extra_income: number;
}

export type InstallmentScheduleType = "fixed" | "variable";
export type InstallmentStatus = "active" | "paid_off";

export interface Installment {
  id: string;
  user_id?: string;
  platform: string;
  name: string;
  schedule_type: InstallmentScheduleType;
  monthly_amount: number;
  tenor_months: number;
  start_month: string;
  status: InstallmentStatus;
  paid_off_month?: string | null;
  sort_order: number;
}

export interface InstallmentCustomSchedule {
  id?: string;
  user_id?: string;
  installment_id: string;
  month_key: string;
  amount: number;
}

export type BudgetItemSourceType =
  | "auto_installment"
  | "manual_plan"
  | "auto_savings";

export interface BudgetItem {
  id: string;
  user_id?: string;
  code: string;
  category: string;
  name: string;
  due_hint: string;
  source_type: BudgetItemSourceType;
  linked_platform: string | null;
  sort_order: number;
}

export interface BudgetMonthlyPlan {
  id?: string;
  user_id?: string;
  budget_item_id: string;
  month_key: string;
  planned_amount: number;
  is_saving_phase: boolean;
}

export interface PaymentLog {
  id: string;
  user_id?: string;
  payment_date: string;
  month_key: string;
  budget_item_id: string;
  amount: number;
  note?: string | null;
  created_at?: string;
}

export type PaymentStatus =
  | "Tidak Ada Tagihan"
  | "Belum Bayar"
  | "Sebagian"
  | "Lunas";

export type DebtRatioLevel = "danger" | "warning" | "healthy";

export interface MonthlyCashflowSummary {
  monthKey: string;
  label: string;
  index: number;
  phase: PlanningPhase;
  baseSalary: number;
  extraIncome: number;
  totalIncome: number;
  totalInstallments: number;
  activeInstallmentCount: number;
  installmentsByPlatform: Record<string, number>;
  totalRoutine: number;
  totalExpenses: number;
  netCashflow: number;
  savingsAllocation: number;
  cumulativeSavings: number;
  debtRatio: number;
  savingsRatio: number;
  freedCashflowVsMonth1: number;
}

export interface TwelveMonthTotals {
  totalIncome: number;
  totalInstallments: number;
  totalRoutine: number;
  totalExpenses: number;
  totalNetCashflow: number;
  totalSavings: number;
  finalCumulativeSavings: number;
  overallDebtRatio: number;
  overallSavingsRatio: number;
}

export interface TwelveMonthProjection {
  months: MonthlyCashflowSummary[];
  totals: TwelveMonthTotals;
}

export interface TrackerRow {
  budgetItem: BudgetItem;
  plannedAmount: number;
  actualPaid: number;
  difference: number;
  status: PaymentStatus;
}

export interface MonthlyTrackerSummary {
  monthKey: string;
  rows: TrackerRow[];
  totalPlanned: number;
  totalActual: number;
  totalDifference: number;
  paidCount: number;
  billableCount: number;
  completionRate: number;
}
