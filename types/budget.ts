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
  | "auto_savings"
  | "auto_income";

export type BudgetKind = "income" | "expense";
export type RolloverMode = "reset" | "carry" | "to_savings";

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
  kind?: BudgetKind;
  rollover_mode?: RolloverMode;
  is_active?: boolean;
}

export interface BudgetMonthlyPlan {
  id?: string;
  user_id?: string;
  budget_item_id: string;
  month_key: string;
  planned_amount: number;
  is_saving_phase: boolean;
}

export type TransactionType = "expense" | "income" | "transfer";

export interface PaymentLog {
  id: string;
  user_id?: string;
  payment_date: string;
  month_key: string;
  budget_item_id: string | null;
  amount: number;
  note?: string | null;
  tx_type?: TransactionType;
  wallet_id?: string | null;
  to_wallet_id?: string | null;
  installment_id?: string | null;
  goal_id?: string | null;
  receipt_url?: string | null;
  created_at?: string;
}

export type SubscriptionTier = "free" | "pro";
export type SubscriptionStatus = "active" | "canceled";

export interface UserSubscription {
  user_id: string;
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  onboarding_completed: boolean;
  default_start_month: string;
  updated_at?: string;
}

export type WalletType = "bank" | "ewallet" | "cash" | "investment";

export interface Wallet {
  id: string;
  user_id?: string;
  name: string;
  type: WalletType;
  initial_balance: number;
  color: string;
  icon: string;
  is_archived: boolean;
}

export interface WalletWithBalance extends Wallet {
  current_balance: number;
  total_inflow: number;
  total_outflow: number;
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
  kind: BudgetKind;
  plannedAmount: number;
  actualPaid: number;
  difference: number;
  status: PaymentStatus;
}

export interface IncomeTrackerSummary {
  totalPlanned: number;
  totalActual: number;
  totalDifference: number;
  receivedCount: number;
  expectedCount: number;
}

export interface UncategorizedSummary {
  count: number;
  totalAmount: number;
  logs: PaymentLog[];
}

export interface MonthlyTrackerSummary {
  monthKey: string;
  rows: TrackerRow[];
  incomeRows: TrackerRow[];
  incomeSummary: IncomeTrackerSummary;
  uncategorized: UncategorizedSummary;
  totalPlanned: number;
  totalActual: number;
  totalDifference: number;
  paidCount: number;
  billableCount: number;
  completionRate: number;
}

export interface PlanVsActualMonth {
  monthKey: string;
  label: string;
  plannedIncome: number;
  actualIncome: number;
  plannedExpense: number;
  actualExpense: number;
  plannedSavings: number;
  actualSavings: number;
  savingsVariance: number;
}

export interface ExpenseByCategory {
  category: string;
  amount: number;
  percentage: number;
}

export interface SavingsGoal {
  id: string;
  user_id?: string;
  name: string;
  target_amount: number;
  deadline_month?: string | null;
  color: string;
  icon: string;
  is_completed: boolean;
}

export interface SavingsGoalWithProgress extends SavingsGoal {
  saved_amount: number;
  remaining_amount: number;
  progress_pct: number;
}

export interface RecurringTemplate {
  id: string;
  user_id?: string;
  name: string;
  tx_type: "expense" | "income";
  budget_item_id: string | null;
  wallet_id: string | null;
  amount: number;
  day_of_month: number;
  is_active: boolean;
  last_confirmed_month?: string | null;
  note?: string | null;
}

export type BudgetAlertType =
  | "budget_warning"
  | "budget_exceeded"
  | "installment_due";

export interface BudgetAlert {
  id: string;
  type: BudgetAlertType;
  severity: "amber" | "rose";
  title: string;
  message: string;
  href: string;
}
