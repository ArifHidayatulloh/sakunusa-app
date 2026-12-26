import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  PLANNING_MONTHS,
  calculateMonthlyTracker,
  calculateTwelveMonthProjection,
  getDebtRatioLevel,
  getInstallmentAmount,
  getPaymentStatus,
} from "./budget-engine.ts";
import type {
  BudgetItem,
  BudgetMonthlyPlan,
  Installment,
  InstallmentCustomSchedule,
  MonthlyIncome,
  PaymentLog,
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
