import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  PLANNING_MONTHS,
  calculateBudgetAlerts,
  calculateExpenseByCategory,
  calculateGoalProgress,
  calculateMonthlyTracker,
  calculatePlanVsActual,
  calculateTwelveMonthProjection,
  calculateWalletBalances,
  generateRollingMonths,
  getDebtRatioLevel,
  getInstallmentAmount,
  getPaymentStatus,
  getPendingRecurringTemplates,
  resolvePlanningMonths,
} from "./budget-engine.ts";
import {
  canAddInstallment,
  canAddWallet,
  canExportCSV,
  getMaxProjectionMonths,
} from "./feature-gates.ts";
import type {
  BudgetItem,
  BudgetMonthlyPlan,
  Installment,
  InstallmentCustomSchedule,
  MonthlyIncome,
  PaymentLog,
  RecurringTemplate,
  SavingsGoal,
  Wallet,
} from "../types/budget.ts";

function buildSeedDataset() {
  const incomes: MonthlyIncome[] = PLANNING_MONTHS.map((m) => ({
    month_key: m.key,
    base_salary: 5_000_000,
    extra_income: 0,
  }));

  const installments: Installment[] = [
    { id: "sh-1", platform: "Shopee", name: "Shopee #1", schedule_type: "fixed", monthly_amount: 339_536, tenor_months: 3, start_month: "2026-12", status: "active", sort_order: 1 },
    { id: "sh-2", platform: "Shopee", name: "Shopee #2", schedule_type: "fixed", monthly_amount: 176_559, tenor_months: 4, start_month: "2026-12", status: "active", sort_order: 2 },
    { id: "sh-3", platform: "Shopee", name: "Shopee #3", schedule_type: "fixed", monthly_amount: 67_907, tenor_months: 4, start_month: "2026-12", status: "active", sort_order: 3 },
    { id: "sh-4", platform: "Shopee", name: "Shopee #4", schedule_type: "fixed", monthly_amount: 308_396, tenor_months: 8, start_month: "2026-12", status: "active", sort_order: 4 },
    { id: "sh-5", platform: "Shopee", name: "Shopee #5", schedule_type: "fixed", monthly_amount: 98_687, tenor_months: 9, start_month: "2026-12", status: "active", sort_order: 5 },
    { id: "sh-6", platform: "Shopee", name: "Shopee #6", schedule_type: "fixed", monthly_amount: 76_563, tenor_months: 6, start_month: "2026-12", status: "active", sort_order: 6 },
    { id: "sh-7", platform: "Shopee", name: "Shopee #7", schedule_type: "fixed", monthly_amount: 185_037, tenor_months: 9, start_month: "2026-12", status: "active", sort_order: 7 },
    { id: "sh-8", platform: "Shopee", name: "Shopee #8", schedule_type: "fixed", monthly_amount: 370_075, tenor_months: 10, start_month: "2026-12", status: "active", sort_order: 8 },
    { id: "sh-9", platform: "Shopee", name: "Shopee #9", schedule_type: "fixed", monthly_amount: 123_359, tenor_months: 10, start_month: "2026-12", status: "active", sort_order: 9 },
    { id: "sh-10", platform: "Shopee", name: "Shopee #10", schedule_type: "fixed", monthly_amount: 246_716, tenor_months: 11, start_month: "2026-12", status: "active", sort_order: 10 },
    { id: "sh-11", platform: "Shopee", name: "Shopee #11", schedule_type: "fixed", monthly_amount: 188_000, tenor_months: 11, start_month: "2026-12", status: "active", sort_order: 11 },
    { id: "sh-12", platform: "Shopee", name: "Shopee #12", schedule_type: "fixed", monthly_amount: 184_250, tenor_months: 12, start_month: "2026-12", status: "active", sort_order: 12 },
    { id: "sh-13", platform: "Shopee", name: "Shopee #13", schedule_type: "fixed", monthly_amount: 110_550, tenor_months: 12, start_month: "2026-12", status: "active", sort_order: 13 },
    { id: "gp-1", platform: "GoPay", name: "GoPay #1", schedule_type: "fixed", monthly_amount: 312_217, tenor_months: 7, start_month: "2026-12", status: "active", sort_order: 14 },
    { id: "gp-2", platform: "GoPay", name: "GoPay #2", schedule_type: "fixed", monthly_amount: 137_376, tenor_months: 8, start_month: "2026-12", status: "active", sort_order: 15 },
    { id: "sp-1", platform: "SPayLater", name: "Tagihan SPayLater (Variabel)", schedule_type: "variable", monthly_amount: 183_703, tenor_months: 3, start_month: "2026-12", status: "active", sort_order: 16 },
  ];

  const customSchedules: InstallmentCustomSchedule[] = [
    { installment_id: "sp-1", month_key: "2026-12", amount: 183_703 },
    { installment_id: "sp-1", month_key: "2027-01", amount: 114_682 },
    { installment_id: "sp-1", month_key: "2027-02", amount: 63_514 },
  ];

  const budgetItems: BudgetItem[] = [
    { id: "item-shopee", code: "cicilan_shopee", category: "Cicilan", name: "Cicilan Shopee (Total Bulan Ini)", due_hint: "Tgl 5 / 25", source_type: "auto_installment", linked_platform: "Shopee", sort_order: 1 },
    { id: "item-gopay", code: "cicilan_gopay", category: "Cicilan", name: "Cicilan GoPay (Total Bulan Ini)", due_hint: "Tgl 1 / 15", source_type: "auto_installment", linked_platform: "GoPay", sort_order: 2 },
    { id: "item-spay", code: "cicilan_spaylater", category: "Cicilan", name: "Cicilan SPayLater (Des–Feb)", due_hint: "Tgl 5 / 25", source_type: "auto_installment", linked_platform: "SPayLater", sort_order: 3 },
    { id: "item-listrik", code: "listrik_wifi", category: "Tagihan Rutin", name: "Listrik, Air & Wi-Fi", due_hint: "Tgl 20", source_type: "manual_plan", linked_platform: null, sort_order: 4 },
    { id: "item-langganan", code: "langganan", category: "Tagihan Rutin", name: "Langganan & Tagihan Lainnya", due_hint: "Sesuai Tgl", source_type: "manual_plan", linked_platform: null, sort_order: 5 },
    { id: "item-ortu", code: "orang_tua", category: "Kewajiban", name: "Orang Tua / Keluarga", due_hint: "Awal Bulan", source_type: "manual_plan", linked_platform: null, sort_order: 6 },
    { id: "item-bensin", code: "transport", category: "Kewajiban", name: "Bensin & Transportasi", due_hint: "Mingguan", source_type: "manual_plan", linked_platform: null, sort_order: 7 },
    { id: "item-makan", code: "makan", category: "Kebutuhan Harian", name: "Makan & Belanja Bulanan", due_hint: "Harian", source_type: "manual_plan", linked_platform: null, sort_order: 8 },
    { id: "item-pribadi", code: "pribadi", category: "Kebutuhan Harian", name: "Kebutuhan Pribadi & Kesehatan", due_hint: "Fleksibel", source_type: "manual_plan", linked_platform: null, sort_order: 9 },
    { id: "item-tabungan", code: "tabungan", category: "Tabungan", name: "Setor Tabungan / Dana Darurat", due_hint: "Setelah Gajian", source_type: "auto_savings", linked_platform: null, sort_order: 10 },
  ];

  const monthlyPlans: BudgetMonthlyPlan[] = [];
  for (const m of PLANNING_MONTHS) {
    const isHemat = m.phase === "hemat";
    monthlyPlans.push(
      { budget_item_id: "item-listrik", month_key: m.key, planned_amount: 300_000, is_saving_phase: false },
      { budget_item_id: "item-langganan", month_key: m.key, planned_amount: isHemat ? 0 : 250_000, is_saving_phase: isHemat },
      { budget_item_id: "item-ortu", month_key: m.key, planned_amount: 500_000, is_saving_phase: false },
      { budget_item_id: "item-bensin", month_key: m.key, planned_amount: 200_000, is_saving_phase: false },
      { budget_item_id: "item-makan", month_key: m.key, planned_amount: isHemat ? 850_000 : 1_200_000, is_saving_phase: isHemat },
      { budget_item_id: "item-pribadi", month_key: m.key, planned_amount: isHemat ? 0 : 74_772, is_saving_phase: isHemat }
    );
  }

  const paymentLogs: PaymentLog[] = [
    { id: "log-1", payment_date: "2026-12-26", month_key: "2026-12", budget_item_id: "item-shopee", amount: 2_475_635, note: "Pembayaran Shopee Des 2026" },
    { id: "log-2", payment_date: "2026-12-26", month_key: "2026-12", budget_item_id: "item-gopay", amount: 449_593, note: "Pembayaran GoPay Des 2026" },
    { id: "log-3", payment_date: "2026-12-26", month_key: "2026-12", budget_item_id: "item-spay", amount: 183_703, note: "Pembayaran SPayLater Des 2026" },
  ];

  return {
    incomes,
    installments,
    customSchedules,
    budgetItems,
    monthlyPlans,
    paymentLogs,
  };
}

describe("Core Financial Engine — Golden Reference Table", () => {
  const dataset = buildSeedDataset();
  const projection = calculateTwelveMonthProjection(dataset);

  const goldenRows = [
    { key: "2026-12", active: 16, cicilan: 3_108_931, rutin: 1_850_000, tabungan: 41_069, akumulasi: 41_069, rasioPct: "62.2" },
    { key: "2027-01", active: 16, cicilan: 3_039_910, rutin: 1_850_000, tabungan: 110_090, akumulasi: 151_159, rasioPct: "60.8" },
    { key: "2027-02", active: 16, cicilan: 2_988_742, rutin: 1_850_000, tabungan: 161_258, akumulasi: 312_417, rasioPct: "59.8" },
    { key: "2027-03", active: 14, cicilan: 2_585_692, rutin: 1_850_000, tabungan: 564_308, akumulasi: 876_725, rasioPct: "51.7" },
    { key: "2027-04", active: 12, cicilan: 2_341_226, rutin: 2_524_772, tabungan: 134_002, akumulasi: 1_010_727, rasioPct: "46.8" },
    { key: "2027-05", active: 12, cicilan: 2_341_226, rutin: 2_524_772, tabungan: 134_002, akumulasi: 1_144_729, rasioPct: "46.8" },
    { key: "2027-06", active: 11, cicilan: 2_264_663, rutin: 2_524_772, tabungan: 210_565, akumulasi: 1_355_294, rasioPct: "45.3" },
    { key: "2027-07", active: 10, cicilan: 1_952_446, rutin: 2_524_772, tabungan: 522_782, akumulasi: 1_878_076, rasioPct: "39.0" },
    { key: "2027-08", active: 8, cicilan: 1_506_674, rutin: 2_524_772, tabungan: 968_554, akumulasi: 2_846_630, rasioPct: "30.1" },
    { key: "2027-09", active: 6, cicilan: 1_222_950, rutin: 2_524_772, tabungan: 1_252_278, akumulasi: 4_098_908, rasioPct: "24.5" },
    { key: "2027-10", active: 4, cicilan: 729_516, rutin: 2_524_772, tabungan: 1_745_712, akumulasi: 5_844_620, rasioPct: "14.6" },
    { key: "2027-11", active: 2, cicilan: 294_800, rutin: 2_524_772, tabungan: 2_180_428, akumulasi: 8_025_048, rasioPct: "5.9" },
  ];

  it("matches every month in the Golden Reference Table exactly", () => {
    assert.equal(projection.months.length, 12);

    for (let i = 0; i < goldenRows.length; i++) {
      const expected = goldenRows[i];
      const actual = projection.months[i];

      assert.equal(actual.monthKey, expected.key);
      assert.equal(actual.activeInstallmentCount, expected.active, `active count ${expected.key}`);
      assert.equal(actual.totalInstallments, expected.cicilan, `cicilan ${expected.key}`);
      assert.equal(actual.totalRoutine, expected.rutin, `rutin ${expected.key}`);
      assert.equal(actual.savingsAllocation, expected.tabungan, `tabungan ${expected.key}`);
      assert.equal(actual.cumulativeSavings, expected.akumulasi, `akumulasi ${expected.key}`);
      assert.equal((actual.debtRatio * 100).toFixed(1), expected.rasioPct, `rasio ${expected.key}`);
    }
  });

  it("matches Grand Totals: Cicilan 24376776, Rutin 27598176, Akumulasi Nov 2027 8025048", () => {
    assert.equal(projection.totals.totalInstallments, 24_376_776);
    assert.equal(projection.totals.totalRoutine, 27_598_176);
    assert.equal(projection.totals.totalSavings, 8_025_048);
    assert.equal(projection.totals.finalCumulativeSavings, 8_025_048);
    assert.equal((projection.totals.overallDebtRatio * 100).toFixed(1), "40.6");
  });

  it("returns 0 across all months when an installment is marked paid_off", () => {
    const paidOffItem: Installment = {
      ...dataset.installments[0],
      status: "paid_off",
    };
    for (const m of PLANNING_MONTHS) {
      assert.equal(getInstallmentAmount(paidOffItem, m.key, dataset.customSchedules), 0);
    }
  });

  it("classifies debtRatio levels accurately", () => {
    assert.equal(getDebtRatioLevel(0.45), "danger");
    assert.equal(getDebtRatioLevel(0.401), "danger");
    assert.equal(getDebtRatioLevel(0.40), "warning");
    assert.equal(getDebtRatioLevel(0.301), "warning");
    assert.equal(getDebtRatioLevel(0.30), "healthy");
    assert.equal(getDebtRatioLevel(0.059), "healthy");
  });
});

describe("Tracker Aktual Bulanan", () => {
  const dataset = buildSeedDataset();
  const projection = calculateTwelveMonthProjection(dataset);

  it("computes Des 2026 tracker with 3 paid installments and 0-planned items as Tidak Ada Tagihan", () => {
    const decSummary = projection.months[0];
    const tracker = calculateMonthlyTracker({
      selectedMonth: "2026-12",
      budgetItems: dataset.budgetItems,
      monthlyPlans: dataset.monthlyPlans,
      installments: dataset.installments,
      customSchedules: dataset.customSchedules,
      paymentLogs: dataset.paymentLogs,
      savingsAllocationForMonth: decSummary.savingsAllocation,
    });

    const byCode = new Map(tracker.rows.map((r) => [r.budgetItem.code, r]));

    assert.equal(byCode.get("cicilan_shopee")?.status, "Lunas");
    assert.equal(byCode.get("cicilan_gopay")?.status, "Lunas");
    assert.equal(byCode.get("cicilan_spaylater")?.status, "Lunas");
    assert.equal(byCode.get("langganan")?.status, "Tidak Ada Tagihan");
    assert.equal(byCode.get("pribadi")?.status, "Tidak Ada Tagihan");
    assert.equal(byCode.get("makan")?.status, "Belum Bayar");
    assert.equal(byCode.get("tabungan")?.plannedAmount, 41_069);
    assert.equal(tracker.paidCount, 3);
    assert.equal(tracker.billableCount, 8);
  });

  it("resets actualPaid to 0 when switching to Jan 2027 (no logs yet)", () => {
    const janSummary = projection.months[1];
    const tracker = calculateMonthlyTracker({
      selectedMonth: "2027-01",
      budgetItems: dataset.budgetItems,
      monthlyPlans: dataset.monthlyPlans,
      installments: dataset.installments,
      customSchedules: dataset.customSchedules,
      paymentLogs: dataset.paymentLogs,
      savingsAllocationForMonth: janSummary.savingsAllocation,
    });

    assert.equal(tracker.totalActual, 0);
    assert.equal(tracker.paidCount, 0);
    const spayRow = tracker.rows.find((r) => r.budgetItem.code === "cicilan_spaylater");
    assert.equal(spayRow?.plannedAmount, 114_682);
    assert.equal(spayRow?.actualPaid, 0);
    assert.equal(spayRow?.status, "Belum Bayar");
  });

  it("handles partial payment status (Sebagian) accurately", () => {
    assert.equal(getPaymentStatus(0, 0), "Tidak Ada Tagihan");
    assert.equal(getPaymentStatus(0, 50_000), "Lunas");
    assert.equal(getPaymentStatus(850_000, 0), "Belum Bayar");
    assert.equal(getPaymentStatus(850_000, 250_000), "Sebagian");
    assert.equal(getPaymentStatus(850_000, 850_000), "Lunas");
    assert.equal(getPaymentStatus(850_000, 900_000), "Lunas");
  });
});

describe("SaaS Dynamic Engine — Rolling Months, Wallets & Feature Gates", () => {
  it("generates dynamic rolling 12 months crossing year boundary", () => {
    const months = generateRollingMonths("2026-10", 6, ["2026-10", "2026-11"]);
    assert.equal(months.length, 6);
    assert.equal(months[0].key, "2026-10");
    assert.equal(months[0].label, "Okt 2026");
    assert.equal(months[0].phase, "hemat");
    assert.equal(months[2].key, "2026-12");
    assert.equal(months[2].phase, "normal");
    assert.equal(months[3].key, "2027-01");
    assert.equal(months[3].label, "Jan 2027");
  });

  it("calculates wallet balances across expense, income, and transfer", () => {
    const wallets: Wallet[] = [
      { id: "w-bca", name: "BCA", type: "bank", initial_balance: 5_000_000, color: "#0F3D56", icon: "landmark", is_archived: false },
      { id: "w-gopay", name: "GoPay", type: "ewallet", initial_balance: 200_000, color: "#0284C7", icon: "smartphone", is_archived: false },
    ];
    const txs: PaymentLog[] = [
      { id: "t1", payment_date: "2026-12-01", month_key: "2026-12", budget_item_id: null, amount: 1_000_000, tx_type: "income", wallet_id: "w-bca" },
      { id: "t2", payment_date: "2026-12-02", month_key: "2026-12", budget_item_id: null, amount: 500_000, tx_type: "transfer", wallet_id: "w-bca", to_wallet_id: "w-gopay" },
      { id: "t3", payment_date: "2026-12-03", month_key: "2026-12", budget_item_id: "item-makan", amount: 150_000, tx_type: "expense", wallet_id: "w-gopay" },
    ];

    const balances = calculateWalletBalances(wallets, txs);
    const bca = balances.find((w) => w.id === "w-bca")!;
    const gopay = balances.find((w) => w.id === "w-gopay")!;

    assert.equal(bca.current_balance, 5_500_000);
    assert.equal(gopay.current_balance, 550_000);
  });

  it("enforces Free vs Pro SaaS feature gates accurately", () => {
    assert.equal(canAddWallet("free", 1), true);
    assert.equal(canAddWallet("free", 2), false);
    assert.equal(canAddWallet("pro", 10), true);

    assert.equal(canAddInstallment("free", 2), true);
    assert.equal(canAddInstallment("free", 3), false);
    assert.equal(canAddInstallment("pro", 16), true);

    assert.equal(getMaxProjectionMonths("free"), 3);
    assert.equal(getMaxProjectionMonths("pro"), 12);

    assert.equal(canExportCSV("free"), false);
    assert.equal(canExportCSV("pro"), true);
  });
});

describe("Tahap 8A — Unified Categories, Rolling Months & Plan vs Actual", () => {
  const dataset = buildSeedDataset();

  it("resolvePlanningMonths derives saving phase from monthly plans across year boundary", () => {
    const months = resolvePlanningMonths("2026-12", dataset.monthlyPlans, 12);
    assert.equal(months.length, 12);
    assert.equal(months[0].phase, "hemat");
    assert.equal(months[3].phase, "hemat");
    assert.equal(months[4].phase, "normal");
    assert.equal(months[11].key, "2027-11");
  });

  it("adds custom income category plans to totalIncome without changing routine expenses", () => {
    const customIncomeItem: BudgetItem = {
      id: "item-freelance",
      code: "freelance",
      category: "Pemasukan",
      name: "Freelance",
      due_hint: "Bulanan",
      source_type: "manual_plan",
      linked_platform: null,
      kind: "income",
      sort_order: 103,
    };

    const proj = calculateTwelveMonthProjection({
      ...dataset,
      budgetItems: [...dataset.budgetItems, customIncomeItem],
      monthlyPlans: [
        ...dataset.monthlyPlans,
        {
          budget_item_id: "item-freelance",
          month_key: "2026-12",
          planned_amount: 1_000_000,
          is_saving_phase: false,
        },
      ],
    });

    assert.equal(proj.months[0].totalIncome, 6_000_000);
    assert.equal(proj.months[0].totalRoutine, 1_850_000);
    assert.equal(proj.months[0].savingsAllocation, 1_041_069);
  });

  it("tracks income rows and flags uncategorized transactions while ignoring transfers", () => {
    const gajiItem: BudgetItem = {
      id: "item-gaji",
      code: "gaji",
      category: "Pemasukan",
      name: "Gaji Bersih",
      due_hint: "Awal Bulan",
      source_type: "auto_income",
      linked_platform: null,
      kind: "income",
      sort_order: 101,
    };

    const logs: PaymentLog[] = [
      ...dataset.paymentLogs,
      { id: "inc-1", payment_date: "2026-12-01", month_key: "2026-12", budget_item_id: "item-gaji", amount: 5_000_000, tx_type: "income" },
      { id: "unc-1", payment_date: "2026-12-10", month_key: "2026-12", budget_item_id: null, amount: 75_000, tx_type: "expense" },
      { id: "trf-1", payment_date: "2026-12-11", month_key: "2026-12", budget_item_id: null, amount: 500_000, tx_type: "transfer" },
    ];

    const tracker = calculateMonthlyTracker({
      selectedMonth: "2026-12",
      budgetItems: [...dataset.budgetItems, gajiItem],
      monthlyPlans: dataset.monthlyPlans,
      installments: dataset.installments,
      customSchedules: dataset.customSchedules,
      paymentLogs: logs,
      savingsAllocationForMonth: 41_069,
      incomes: dataset.incomes,
    });

    assert.equal(tracker.incomeRows.length, 1);
    assert.equal(tracker.incomeRows[0].status, "Lunas");
    assert.equal(tracker.incomeSummary.totalActual, 5_000_000);
    assert.equal(tracker.uncategorized.count, 1);
    assert.equal(tracker.uncategorized.totalAmount, 75_000);
  });

  it("calculates Plan vs Actual and Expense by Category accurately", () => {
    const projection = calculateTwelveMonthProjection(dataset);
    const logs: PaymentLog[] = [
      ...dataset.paymentLogs,
      { id: "inc-1", payment_date: "2026-12-01", month_key: "2026-12", budget_item_id: "item-gaji", amount: 5_000_000, tx_type: "income" },
      { id: "sav-1", payment_date: "2026-12-27", month_key: "2026-12", budget_item_id: "item-tabungan", amount: 41_069, tx_type: "expense" },
      { id: "unc-1", payment_date: "2026-12-28", month_key: "2026-12", budget_item_id: null, amount: 50_000, tx_type: "expense" },
    ];

    const pva = calculatePlanVsActual(projection, logs, dataset.budgetItems);
    const dec = pva[0];
    assert.equal(dec.actualIncome, 5_000_000);
    // 3,108,931 cicilan + 50,000 uncategorized (auto_savings excluded from consumption expense)
    assert.equal(dec.actualExpense, 3_158_931);
    assert.equal(dec.actualSavings, 1_841_069);

    const donut = calculateExpenseByCategory("2026-12", logs, dataset.budgetItems);
    const donutTotal = donut.reduce((acc, d) => acc + d.amount, 0);
    assert.equal(donutTotal, 3_158_931);
    assert.equal(donut[0].category, "Cicilan");
    assert.equal(donut[1].category, "Tidak Terkategori");
  });
});

describe("Tahap 8B — Goals, Recurring Templates & In-App Alerts", () => {
  const dataset = buildSeedDataset();

  it("calculates savings goal progress from linked payment_logs", () => {
    const goals: SavingsGoal[] = [
      { id: "g-1", name: "Dana Darurat", target_amount: 10_000_000, deadline_month: "2027-11", color: "#10B981", icon: "target", is_completed: false },
    ];
    const logs: PaymentLog[] = [
      { id: "l-1", payment_date: "2026-12-26", month_key: "2026-12", budget_item_id: "item-tabungan", goal_id: "g-1", amount: 2_500_000, tx_type: "expense" },
      { id: "l-2", payment_date: "2027-01-26", month_key: "2027-01", budget_item_id: "item-tabungan", goal_id: "g-1", amount: 1_500_000, tx_type: "expense" },
    ];

    const res = calculateGoalProgress(goals, logs);
    assert.equal(res[0].saved_amount, 4_000_000);
    assert.equal(res[0].remaining_amount, 6_000_000);
    assert.equal(res[0].progress_pct, 40);
  });

  it("filters pending recurring templates for the current month", () => {
    const templates: RecurringTemplate[] = [
      { id: "r-1", name: "Listrik & Wi-Fi", tx_type: "expense", budget_item_id: "item-listrik", wallet_id: null, amount: 300_000, day_of_month: 20, is_active: true, last_confirmed_month: null },
      { id: "r-2", name: "Gaji Bulanan", tx_type: "income", budget_item_id: null, wallet_id: null, amount: 5_000_000, day_of_month: 1, is_active: true, last_confirmed_month: "2026-12" },
    ];

    const pendingDec = getPendingRecurringTemplates(templates, "2026-12");
    assert.equal(pendingDec.length, 1);
    assert.equal(pendingDec[0].id, "r-1");

    const pendingJan = getPendingRecurringTemplates(templates, "2027-01");
    assert.equal(pendingJan.length, 2);
    assert.equal(pendingJan[0].id, "r-2"); // sorted by day_of_month ASC
  });

  it("generates 80% warning and 100% exceeded budget alerts", () => {
    const logs: PaymentLog[] = [
      ...dataset.paymentLogs,
      { id: "m-1", payment_date: "2026-12-20", month_key: "2026-12", budget_item_id: "item-makan", amount: 700_000, tx_type: "expense" }, // 82% of 850k
      { id: "l-1", payment_date: "2026-12-20", month_key: "2026-12", budget_item_id: "item-listrik", amount: 320_000, tx_type: "expense" }, // 107% of 300k
    ];

    const tracker = calculateMonthlyTracker({
      selectedMonth: "2026-12",
      budgetItems: dataset.budgetItems,
      monthlyPlans: dataset.monthlyPlans,
      installments: dataset.installments,
      customSchedules: dataset.customSchedules,
      paymentLogs: logs,
      savingsAllocationForMonth: 41_069,
    });

    const alerts = calculateBudgetAlerts(tracker);
    assert.ok(alerts.some((a) => a.type === "budget_warning" && a.id.includes("item-makan")));
    assert.ok(alerts.some((a) => a.type === "budget_exceeded" && a.id.includes("item-listrik")));
  });
});
