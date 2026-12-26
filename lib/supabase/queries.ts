import { createClient } from "@/lib/supabase/server";
import { resolvePlanningMonths } from "@/lib/budget-engine";
import type {
  BudgetItem,
  BudgetMonthlyPlan,
  Installment,
  InstallmentCustomSchedule,
  MonthlyIncome,
  PaymentLog,
  PlanningMonth,
  RecurringTemplate,
  SavingsGoal,
  SubscriptionTier,
  UserSubscription,
  Wallet,
} from "@/types/budget";

export interface UserBudgetDataset {
  userId: string;
  subscription: UserSubscription;
  tier: SubscriptionTier;
  startMonth: string;
  months: PlanningMonth[];
  wallets: Wallet[];
  incomes: MonthlyIncome[];
  installments: Installment[];
  customSchedules: InstallmentCustomSchedule[];
  budgetItems: BudgetItem[];
  monthlyPlans: BudgetMonthlyPlan[];
  paymentLogs: PaymentLog[];
  savingsGoals: SavingsGoal[];
  recurringTemplates: RecurringTemplate[];
}

export async function fetchUserBudgetDataset(): Promise<UserBudgetDataset | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const [
    subRes,
    walletsRes,
    incomesRes,
    installmentsRes,
    customSchedulesRes,
    budgetItemsRes,
    monthlyPlansRes,
    paymentLogsRes,
    goalsRes,
    recurringRes,
  ] = await Promise.all([
    supabase
      .from("user_subscriptions")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("wallets")
      .select("*")
      .eq("user_id", user.id)
      .eq("is_archived", false)
      .order("created_at", { ascending: true }),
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
    supabase
      .from("savings_goals")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("recurring_templates")
      .select("*")
      .eq("user_id", user.id)
      .order("day_of_month", { ascending: true }),
  ]);

  const subscription: UserSubscription = (subRes.data as UserSubscription | null) ?? {
    user_id: user.id,
    tier: "free",
    status: "active",
    onboarding_completed: (budgetItemsRes.data?.length ?? 0) > 0,
    default_start_month: "2026-12",
  };

  const monthlyPlans = (monthlyPlansRes.data ?? []) as BudgetMonthlyPlan[];
  const startMonth = subscription.default_start_month || "2026-12";
  const months = resolvePlanningMonths(startMonth, monthlyPlans, 12);

  return {
    userId: user.id,
    subscription,
    tier: subscription.tier,
    startMonth,
    months,
    wallets: (walletsRes.data ?? []) as Wallet[],
    incomes: (incomesRes.data ?? []) as MonthlyIncome[],
    installments: (installmentsRes.data ?? []) as Installment[],
    customSchedules: (customSchedulesRes.data ??
      []) as InstallmentCustomSchedule[],
    budgetItems: (budgetItemsRes.data ?? []) as BudgetItem[],
    monthlyPlans,
    paymentLogs: (paymentLogsRes.data ?? []) as PaymentLog[],
    savingsGoals: (goalsRes.data ?? []) as SavingsGoal[],
    recurringTemplates: (recurringRes.data ?? []) as RecurringTemplate[],
  };
}
