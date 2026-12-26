"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  PLANNING_MONTHS,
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
  TrackerRow,
} from "@/types/budget";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
  Loader2,
  CheckCircle2,
} from "lucide-react";

interface TrackerClientProps {
  userId: string;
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
  incomes,
  installments,
  customSchedules,
  budgetItems,
  monthlyPlans,
  initialPaymentLogs,
}: TrackerClientProps) {
  const router = useRouter();
  const [selectedMonth, setSelectedMonth] = useState<string>(
    PLANNING_MONTHS[0].key
  );
  const [paymentLogs, setPaymentLogs] =
    useState<PaymentLog[]>(initialPaymentLogs);

  const [quickPayRow, setQuickPayRow] = useState<TrackerRow | null>(null);
  const [quickPayDate, setQuickPayDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [quickPayAmount, setQuickPayAmount] = useState<string>("");
  const [quickPayNote, setQuickPayNote] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  function showToast(type: "success" | "error", message: string) {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3000);
  }

  const currentMonthIdx = PLANNING_MONTHS.findIndex(
    (m) => m.key === selectedMonth
  );
  const currentMonthMeta =
    PLANNING_MONTHS[currentMonthIdx] ?? PLANNING_MONTHS[0];

  const projection = useMemo(
    () =>
      calculateTwelveMonthProjection({
        incomes,
        installments,
        customSchedules,
        budgetItems,
        monthlyPlans,
      }),
    [incomes, installments, customSchedules, budgetItems, monthlyPlans]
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
    });
  }, [
    projection,
    selectedMonth,
    budgetItems,
    monthlyPlans,
    installments,
    customSchedules,
    paymentLogs,
  ]);

  function handlePrevMonth() {
    if (currentMonthIdx > 0) {
      setSelectedMonth(PLANNING_MONTHS[currentMonthIdx - 1].key);
    }
  }

  function handleNextMonth() {
    if (currentMonthIdx < PLANNING_MONTHS.length - 1) {
      setSelectedMonth(PLANNING_MONTHS[currentMonthIdx + 1].key);
    }
  }

  function openQuickPay(row: TrackerRow) {
    const suggested =
      row.difference > 0 ? row.difference : Math.max(0, row.plannedAmount);
    setQuickPayRow(row);
    setQuickPayDate(new Date().toISOString().slice(0, 10));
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
      const { data, error } = await supabase
        .from("payment_logs")
        .insert({
          user_id: userId,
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
      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-20 right-4 z-50 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg lg:bottom-6 ${
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Month Selector & Progress Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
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
              className="h-10 rounded-xl border border-slate-200 bg-[#1E3A5F] px-4 text-sm font-semibold text-white shadow-sm focus:outline-none"
            >
              {PLANNING_MONTHS.map((m) => (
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
              disabled={currentMonthIdx >= PLANNING_MONTHS.length - 1}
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
            <div className="flex items-center gap-1.5 text-sm font-semibold text-[#1E3A5F]">
              <CheckCircle2 className="h-4.5 w-4.5 text-[#2E7D6F]" />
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
            className="h-full rounded-full bg-[#2E7D6F] transition-all duration-300"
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

      {/* Tracker Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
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
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A5F] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#152a45]"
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

      {/* Quick Payment Modal */}
      {quickPayRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#1E3A5F]">
                  Quick Pay — {currentMonthMeta.label}
                </h3>
                <p className="text-xs text-slate-500">
                  {quickPayRow.budgetItem.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickPayRow(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
              <div>
                <p className="text-slate-500">Target Rencana</p>
                <p className="font-semibold text-slate-900 tabular-nums">
                  {formatIDR(quickPayRow.plannedAmount)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Sudah Dibayar</p>
                <p className="font-semibold text-[#2E7D6F] tabular-nums">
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
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nominal Dibayar (Rp)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  step={1}
                  value={quickPayAmount}
                  onChange={(e) => setQuickPayAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold tabular-nums focus:border-[#1E3A5F] focus:outline-none"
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
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQuickPayRow(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A5F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#152a45] disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Catat Pembayaran</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
