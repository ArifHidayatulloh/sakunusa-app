import { createClient } from "@/lib/supabase/server";
import type {
  BudgetItem,
  BudgetMonthlyPlan,
  Installment,
  InstallmentCustomSchedule,
  MonthlyIncome,
  PaymentLog,
} from "@/types/budget";

export interface UserBudgetDataset {
  userId: string;
  incomes: MonthlyIncome[];
  installments: Installment[];
  customSchedules: InstallmentCustomSchedule[];
  budgetItems: BudgetItem[];
  monthlyPlans: BudgetMonthlyPlan[];
  paymentLogs: PaymentLog[];
}

export async function fetchUserBudgetDataset(): Promise<UserBudgetDataset | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const [
    incomesRes,
    installmentsRes,
    customSchedulesRes,
    budgetItemsRes,
    monthlyPlansRes,
    paymentLogsRes,
  ] = await Promise.all([
    supabase
      .from("monthly_incomes")
      .select("*")
      .eq("user_id", user.id)
      .order("month_key", { ascending: true }),
    supabase
      .from("installments")
      .select("*")
      .eq("user_id", user.id)
      .order("sort_order", { ascending: true }),
    supabase
      .from("installment_custom_schedules")
      .select("*")
      .eq("user_id", user.id)
      .order("month_key", { ascending: true }),
    supabase
      .from("budget_items")
      .select("*")
      .eq("user_id", user.id)
      .order("sort_order", { ascending: true }),
    supabase
      .from("budget_monthly_plans")
      .select("*")
      .eq("user_id", user.id)
      .order("month_key", { ascending: true }),
    supabase
      .from("payment_logs")
      .select("*")
      .eq("user_id", user.id)
      .order("payment_date", { ascending: false }),
  ]);

  return {
    userId: user.id,
    incomes: (incomesRes.data ?? []) as MonthlyIncome[],
    installments: (installmentsRes.data ?? []) as Installment[],
    customSchedules: (customSchedulesRes.data ??
      []) as InstallmentCustomSchedule[],
    budgetItems: (budgetItemsRes.data ?? []) as BudgetItem[],
    monthlyPlans: (monthlyPlansRes.data ?? []) as BudgetMonthlyPlan[],
    paymentLogs: (paymentLogsRes.data ?? []) as PaymentLog[],
  };
}
