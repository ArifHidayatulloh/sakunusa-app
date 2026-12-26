"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  calculateMonthlyTracker,
  calculateTwelveMonthProjection,
} from "@/lib/budget-engine";
import { formatIDR } from "@/lib/format";
import type {
  BudgetItem,
  BudgetMonthlyPlan,
  Installment,
  InstallmentCustomSchedule,
  MonthlyIncome,
  PaymentLog,
  PaymentStatus,
  PlanningMonth,
  SavingsGoal,
  TrackerRow,
  Wallet,
} from "@/types/budget";
import { Toast, type ToastState } from "@/components/ui/toast";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
} from "lucide-react";

interface TrackerClientProps {
  userId: string;
  months: readonly PlanningMonth[];
  wallets?: Wallet[];
  savingsGoals?: SavingsGoal[];
  incomes: MonthlyIncome[];
  installments: Installment[];
  customSchedules: InstallmentCustomSchedule[];
  budgetItems: BudgetItem[];
  monthlyPlans: BudgetMonthlyPlan[];
  initialPaymentLogs: PaymentLog[];
}

function getStatusBadgeClass(status: PaymentStatus): string {
  switch (status) {
    case "Lunas":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "Sebagian":
      return "border-blue-200 bg-blue-50 text-blue-700";
    case "Belum Bayar":
      return "border-amber-200 bg-amber-50 text-amber-700";
    case "Tidak Ada Tagihan":
      return "border-slate-200 bg-slate-100 text-slate-500";
  }
}

export function TrackerClient({
  userId,
  months,
  wallets = [],
  savingsGoals = [],
  incomes,
  installments,
  customSchedules,
  budgetItems,
  monthlyPlans,
  initialPaymentLogs,
}: TrackerClientProps) {
  const router = useRouter();
  const [selectedMonth, setSelectedMonth] = useState<string>(
    months[0]?.key ?? "2026-12"
  );
  const [paymentLogs, setPaymentLogs] =
    useState<PaymentLog[]>(initialPaymentLogs);

  const [quickPayRow, setQuickPayRow] = useState<TrackerRow | null>(null);
  const [quickPayDate, setQuickPayDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [quickPayWalletId, setQuickPayWalletId] = useState<string>(
    () => wallets[0]?.id ?? ""
  );
  const [quickPayGoalId, setQuickPayGoalId] = useState<string>(
    () => savingsGoals[0]?.id ?? ""
  );
  const [quickPayAmount, setQuickPayAmount] = useState<string>("");
  const [quickPayNote, setQuickPayNote] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);

  function showToast(type: "success" | "error", message: string) {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3000);
  }

  const currentMonthIdx = months.findIndex((m) => m.key === selectedMonth);
  const currentMonthMeta = months[currentMonthIdx] ?? months[0];

  const projection = useMemo(
    () =>
      calculateTwelveMonthProjection({
        incomes,
        installments,
        customSchedules,
        budgetItems,
        monthlyPlans,
        months,
      }),
    [incomes, installments, customSchedules, budgetItems, monthlyPlans, months]
  );

  const tracker = useMemo(() => {
    const monthSummary = projection.months.find(
      (m) => m.monthKey === selectedMonth
    );
    return calculateMonthlyTracker({
      selectedMonth,
      budgetItems,
      monthlyPlans,
      installments,
      customSchedules,
      paymentLogs,
      savingsAllocationForMonth: monthSummary?.savingsAllocation ?? 0,
      incomes,
    });
  }, [
    projection,
    selectedMonth,
    budgetItems,
    monthlyPlans,
    installments,
    customSchedules,
    paymentLogs,
    incomes,
  ]);

  function handlePrevMonth() {
    if (currentMonthIdx > 0) {
      setSelectedMonth(months[currentMonthIdx - 1].key);
    }
  }

  function handleNextMonth() {
    if (currentMonthIdx < months.length - 1) {
      setSelectedMonth(months[currentMonthIdx + 1].key);
    }
  }

  function openQuickPay(row: TrackerRow) {
    const suggested =
      row.difference > 0 ? row.difference : Math.max(0, row.plannedAmount);
    setQuickPayRow(row);
    setQuickPayDate(new Date().toISOString().slice(0, 10));
    setQuickPayGoalId(
      row.budgetItem.source_type === "auto_savings"
        ? (savingsGoals[0]?.id ?? "")
        : ""
    );
    setQuickPayAmount(suggested > 0 ? String(suggested) : "");
    setQuickPayNote(`Pembayaran ${row.budgetItem.name} ${currentMonthMeta.label}`);
  }

  async function handleQuickPaySubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!quickPayRow) return;

    const amountInt = Math.round(Number(quickPayAmount) || 0);
    if (amountInt <= 0) {
      showToast("error", "Nominal pembayaran harus lebih dari Rp 0.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const isIncome = quickPayRow.kind === "income";
      const isSavings = quickPayRow.budgetItem.source_type === "auto_savings";
      const { data, error } = await supabase
        .from("payment_logs")
        .insert({
          user_id: userId,
          tx_type: isIncome ? "income" : "expense",
          wallet_id: quickPayWalletId || null,
          goal_id: isSavings && quickPayGoalId ? quickPayGoalId : null,
          payment_date: quickPayDate,
          month_key: selectedMonth,
          budget_item_id: quickPayRow.budgetItem.id,
          amount: amountInt,
          note: quickPayNote.trim() || null,
        })
        .select("*")
        .single();

      if (error) throw error;

      setPaymentLogs((prev) => [data as PaymentLog, ...prev]);
      setQuickPayRow(null);
      showToast(
        "success",
        `Pembayaran ${quickPayRow.budgetItem.name} sebesar ${formatIDR(amountInt)} tercatat.`
      );
      router.refresh();
    } catch {
      showToast("error", "Gagal mencatat pembayaran.");
    } finally {
      setSubmitting(false);
    }
  }

  const progressPct = Math.round(tracker.completionRate * 100);

  return (
    <div className="space-y-6">
      <Toast toast={toast} />

      {/* Page Title Header — Matched to Stitch */}
      <div>
        <h2 className="text-xl font-bold tracking-tight text-[#00273A] sm:text-2xl">
          Tracker Aktual Bulanan
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
          Pantau realisasi pembayaran tiap pos dan catat pembayaran 1-klik.
        </p>
      </div>

      {/* Month Selector & Progress Bar */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,61,86,0.04),0_1px_2px_rgba(15,61,86,0.02)]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={currentMonthIdx <= 0}
              aria-label="Bulan sebelumnya"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="h-10 flex-1 rounded-xl border border-[#E2E8F0] bg-[#0F3D56] px-4 text-sm font-semibold text-white shadow-sm focus:outline-none sm:flex-none"
            >
              {months.map((m) => (
                <option
                  key={m.key}
                  value={m.key}
                  className="bg-white text-slate-900"
                >
                  {m.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleNextMonth}
              disabled={currentMonthIdx >= months.length - 1}
              aria-label="Bulan berikutnya"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

            <span
              className={`ml-1 hidden rounded-full border px-3 py-1 text-xs font-semibold sm:inline-flex ${
                currentMonthMeta.phase === "hemat"
                  ? "border-amber-200 bg-amber-50 text-amber-700"
                  : "border-emerald-200 bg-emerald-50 text-emerald-700"
              }`}
            >
              {currentMonthMeta.phase === "hemat"
                ? "Fase Penghematan"
                : "Fase Normal"}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-[#0F3D56]">
              <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
              <span>
                {tracker.paidCount} / {tracker.billableCount} Pos Lunas
              </span>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700 tabular-nums">
              {progressPct}%
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Monthly Totals Strip */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-slate-500">Total Rencana (Budget)</p>
            <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
              {formatIDR(tracker.totalPlanned)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Aktual Dibayar</p>
            <p className="mt-0.5 text-base font-bold text-[#2E7D6F] tabular-nums">
              {formatIDR(tracker.totalActual)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Selisih (Sisa Tagihan)</p>
            <p
              className={`mt-0.5 text-base font-bold tabular-nums ${
                tracker.totalDifference > 0
                  ? "text-[#C85A53]"
                  : "text-[#2E7D6F]"
              }`}
            >
              {formatIDR(tracker.totalDifference)}
            </p>
          </div>
        </div>
      </div>

      {/* Uncategorized Warning Banner */}
      {tracker.uncategorized.count > 0 && (
        <div className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-amber-600" />
            <span>
              Ada <strong>{tracker.uncategorized.count} transaksi</strong> (
              <strong className="tabular-nums">
                {formatIDR(tracker.uncategorized.totalAmount)}
              </strong>
              ) di {currentMonthMeta.label} yang belum memiliki kategori.
            </span>
          </div>
          <Link
            href="/log?filter=uncategorized"
            className="inline-flex w-fit items-center rounded-xl bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
          >
            Lengkapi Kategori
          </Link>
        </div>
      )}

      {/* Pemasukan Bulan Ini (Rencana vs Diterima) */}
      {tracker.incomeRows.length > 0 && (
        <div className="rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,61,86,0.04)]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <TrendingUp className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#00273A]">
                  Pemasukan Bulan Ini
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  Diterima{" "}
                  <strong className="text-emerald-600">
                    {formatIDR(tracker.incomeSummary.totalActual)}
                  </strong>{" "}
                  dari rencana{" "}
                  <strong>{formatIDR(tracker.incomeSummary.totalPlanned)}</strong>
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {tracker.incomeRows.map((row) => {
              const incomeStatusLabel =
                row.status === "Lunas"
                  ? "Diterima"
                  : row.status === "Belum Bayar"
                    ? "Belum Diterima"
                    : row.status;
              return (
                <div
                  key={row.budgetItem.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {row.budgetItem.name}
                    </p>
                    <p className="text-xs text-slate-400 tabular-nums">
                      Rencana {formatIDR(row.plannedAmount)} • Diterima{" "}
                      <span className="font-semibold text-emerald-600">
                        {formatIDR(row.actualPaid)}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getStatusBadgeClass(
                        row.status
                      )}`}
                    >
                      {incomeStatusLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => openQuickPay(row)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Catat</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Mobile Bill Cards (< md) */}
      <div className="space-y-3 md:hidden">
        <h3 className="px-1 text-sm font-bold text-[#00273A]">
          Daftar Pos Bulanan
        </h3>
        {tracker.rows.map((row) => {
          const pct =
            row.plannedAmount > 0
              ? Math.min(
                  100,
                  Math.round((row.actualPaid / row.plannedAmount) * 100)
                )
              : 0;
          const showPayButton =
            row.status !== "Lunas" && row.status !== "Tidak Ada Tagihan";

          return (
            <div
              key={row.budgetItem.id}
              className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {row.budgetItem.category}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {row.budgetItem.due_hint}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-slate-900">
                    {row.budgetItem.name}
                  </p>
                </div>

                <span
                  className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                    row.status
                  )}`}
                >
                  {row.status}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-slate-400">Rencana</p>
                  <p className="font-semibold text-slate-800 tabular-nums">
                    {formatIDR(row.plannedAmount)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Aktual Dibayar</p>
                  <p className="font-semibold text-emerald-600 tabular-nums">
                    {formatIDR(row.actualPaid)}
                  </p>
                </div>
              </div>

              {row.status === "Sebagian" && (
                <div className="mt-3">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-blue-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                    Terbayar {pct}% • Sisa {formatIDR(row.difference)}
                  </p>
                </div>
              )}

              {showPayButton && (
                <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-xs text-slate-500 tabular-nums">
                    Sisa:{" "}
                    <strong className="text-rose-600">
                      {formatIDR(row.difference)}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => openQuickPay(row)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#0F3D56] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0A2D40]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Bayar</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Desktop Tracker Table (>= md) */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.04)] md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F6F9FF] text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3">Pos Tagihan</th>
                <th className="px-4 py-3">Jatuh Tempo</th>
                <th className="px-4 py-3 text-right">Rencana (Budget)</th>
                <th className="px-4 py-3 text-right">Aktual Dibayar</th>
                <th className="px-4 py-3 text-right">Selisih</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tracker.rows.map((row) => (
                <tr
                  key={row.budgetItem.id}
                  className="transition-colors hover:bg-slate-50/80"
                >
                  <td className="px-4 py-3 text-xs font-medium text-slate-500">
                    {row.budgetItem.category}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {row.budgetItem.name}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {row.budgetItem.due_hint}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-800 tabular-nums">
                    {formatIDR(row.plannedAmount)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-[#2E7D6F] tabular-nums">
                    {formatIDR(row.actualPaid)}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-medium tabular-nums ${
                      row.difference > 0
                        ? "text-[#C85A53]"
                        : row.difference < 0
                          ? "text-blue-600"
                          : "text-slate-400"
                    }`}
                  >
                    {formatIDR(row.difference)}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getStatusBadgeClass(
                        row.status
                      )}`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openQuickPay(row)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0F3D56] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0A2D40]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Bayar</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Payment Bottom Sheet */}
      <BottomSheet
        open={Boolean(quickPayRow)}
        onClose={() => setQuickPayRow(null)}
        title={`Quick Pay — ${currentMonthMeta.label}`}
        subtitle={quickPayRow?.budgetItem.name}
      >
        {quickPayRow && (
          <>
            <div className="mb-4 grid grid-cols-2 gap-3 rounded-xl bg-[#F6F8FA] p-3 text-xs">
              <div>
                <p className="text-slate-500">Target Rencana</p>
                <p className="font-semibold text-slate-900 tabular-nums">
                  {formatIDR(quickPayRow.plannedAmount)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Sudah Dibayar</p>
                <p className="font-semibold text-emerald-600 tabular-nums">
                  {formatIDR(quickPayRow.actualPaid)}
                </p>
              </div>
            </div>

            <form onSubmit={handleQuickPaySubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tanggal Bayar
                </label>
                <input
                  type="date"
                  required
                  value={quickPayDate}
                  onChange={(e) => setQuickPayDate(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
                />
              </div>

              {wallets.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Dompet Sumber
                  </label>
                  <select
                    value={quickPayWalletId}
                    onChange={(e) => setQuickPayWalletId(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
                  >
                    <option value="">Tanpa Dompet</option>
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {quickPayRow.budgetItem.source_type === "auto_savings" &&
                savingsGoals.length > 0 && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Alokasikan ke Tujuan Tabungan (Goal)
                    </label>
                    <select
                      value={quickPayGoalId}
                      onChange={(e) => setQuickPayGoalId(e.target.value)}
                      className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
                    >
                      <option value="">Tidak dikaitkan ke Goal</option>
                      {savingsGoals.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nominal Dibayar (Rp)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  required
                  min={1}
                  step={1}
                  value={quickPayAmount}
                  onChange={(e) => setQuickPayAmount(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-base font-bold tracking-tight tabular-nums focus:border-[#0F3D56] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Catatan
                </label>
                <input
                  type="text"
                  value={quickPayNote}
                  onChange={(e) => setQuickPayNote(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
                />
              </div>

              <div className="flex flex-col-reverse gap-2 pt-2 md:flex-row md:justify-end">
                <button
                  type="button"
                  onClick={() => setQuickPayRow(null)}
                  className="h-11 w-full rounded-xl border border-[#E2E8F0] px-4 text-sm font-medium text-slate-600 hover:bg-slate-50 md:w-auto"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F3D56] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[#0A2D40] disabled:opacity-60 md:h-11 md:w-auto"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Catat Pembayaran</span>
                </button>
              </div>
            </form>
          </>
        )}
      </BottomSheet>
    </div>
  );
}
