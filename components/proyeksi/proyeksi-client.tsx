"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  PLANNING_MONTHS,
  calculateTwelveMonthProjection,
  getDebtRatioBadgeClass,
} from "@/lib/budget-engine";
import { formatIDR } from "@/lib/format";
import type {
  BudgetItem,
  BudgetMonthlyPlan,
  Installment,
  InstallmentCustomSchedule,
  MonthlyIncome,
} from "@/types/budget";
import { Info } from "lucide-react";

interface ProyeksiClientProps {
  userId: string;
  initialIncomes: MonthlyIncome[];
  installments: Installment[];
  customSchedules: InstallmentCustomSchedule[];
  budgetItems: BudgetItem[];
  initialMonthlyPlans: BudgetMonthlyPlan[];
}

interface EditingCell {
  kind: "base_salary" | "extra_income" | "manual_plan";
  monthKey: string;
  budgetItemId?: string;
  rawValue: string;
}

export function ProyeksiClient({
  userId,
  initialIncomes,
  installments,
  customSchedules,
  budgetItems,
  initialMonthlyPlans,
}: ProyeksiClientProps) {
  const router = useRouter();
  const [incomes, setIncomes] = useState<MonthlyIncome[]>(initialIncomes);
  const [monthlyPlans, setMonthlyPlans] =
    useState<BudgetMonthlyPlan[]>(initialMonthlyPlans);
  const [editing, setEditing] = useState<EditingCell | null>(null);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  function showToast(type: "success" | "error", message: string) {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 2500);
  }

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

  const manualItems = useMemo(
    () =>
      budgetItems
        .filter((i) => i.source_type === "manual_plan")
        .sort((a, b) => a.sort_order - b.sort_order),
    [budgetItems]
  );

  const platforms = useMemo(() => {
    const ordered = ["Shopee", "GoPay", "SPayLater"];
    const extra = new Set<string>();
    for (const inst of installments) {
      if (!ordered.includes(inst.platform)) {
        extra.add(inst.platform);
      }
    }
    return [...ordered, ...Array.from(extra)];
  }, [installments]);

  const planLookup = useMemo(() => {
    const map = new Map<string, BudgetMonthlyPlan>();
    for (const p of monthlyPlans) {
      map.set(`${p.budget_item_id}:${p.month_key}`, p);
    }
    return map;
  }, [monthlyPlans]);

  async function commitEdit() {
    if (!editing) return;
    const target = editing;
    setEditing(null);

    const parsedValue = Math.max(0, Math.round(Number(target.rawValue) || 0));
    const supabase = createClient();

    if (target.kind === "base_salary" || target.kind === "extra_income") {
      const prevIncomes = incomes;
      const existing = incomes.find((i) => i.month_key === target.monthKey);
      const nextBase =
        target.kind === "base_salary"
          ? parsedValue
          : (existing?.base_salary ?? 0);
      const nextExtra =
        target.kind === "extra_income"
          ? parsedValue
          : (existing?.extra_income ?? 0);

      // Optimistic update
      setIncomes((prev) => {
        const idx = prev.findIndex((i) => i.month_key === target.monthKey);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = {
            ...copy[idx],
            base_salary: nextBase,
            extra_income: nextExtra,
          };
          return copy;
        }
        return [
          ...prev,
          {
            user_id: userId,
            month_key: target.monthKey,
            base_salary: nextBase,
            extra_income: nextExtra,
          },
        ];
      });

      const { error } = await supabase.from("monthly_incomes").upsert(
        {
          user_id: userId,
          month_key: target.monthKey,
          base_salary: nextBase,
          extra_income: nextExtra,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,month_key" }
      );

      if (error) {
        setIncomes(prevIncomes);
        showToast("error", "Gagal menyimpan pemasukan.");
      } else {
        showToast("success", "Pemasukan berhasil diperbarui.");
        router.refresh();
      }
      return;
    }

    if (target.kind === "manual_plan" && target.budgetItemId) {
      const prevPlans = monthlyPlans;
      const key = `${target.budgetItemId}:${target.monthKey}`;
      const existing = planLookup.get(key);
      const isSavingPhase = existing?.is_saving_phase ?? false;

      // Optimistic update
      setMonthlyPlans((prev) => {
        const idx = prev.findIndex(
          (p) =>
            p.budget_item_id === target.budgetItemId &&
            p.month_key === target.monthKey
        );
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], planned_amount: parsedValue };
          return copy;
        }
        return [
          ...prev,
          {
            user_id: userId,
            budget_item_id: target.budgetItemId!,
            month_key: target.monthKey,
            planned_amount: parsedValue,
            is_saving_phase: isSavingPhase,
          },
        ];
      });

      const { error } = await supabase.from("budget_monthly_plans").upsert(
        {
          user_id: userId,
          budget_item_id: target.budgetItemId,
          month_key: target.monthKey,
          planned_amount: parsedValue,
          is_saving_phase: isSavingPhase,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "budget_item_id,month_key" }
      );

      if (error) {
        setMonthlyPlans(prevPlans);
        showToast("error", "Gagal menyimpan rencana anggaran.");
      } else {
        showToast("success", "Rencana anggaran diperbarui.");
        router.refresh();
      }
    }
  }

  function renderEditableCell(
    kind: EditingCell["kind"],
    monthKey: string,
    value: number,
    options?: { budgetItemId?: string; highlightAmber?: boolean }
  ) {
    const isEditing =
      editing?.kind === kind &&
      editing.monthKey === monthKey &&
      editing.budgetItemId === options?.budgetItemId;

    if (isEditing) {
      return (
        <td key={monthKey} className="p-1">
          <input
            type="number"
            min={0}
            step={1}
            autoFocus
            value={editing.rawValue}
            onChange={(e) =>
              setEditing((prev) =>
                prev ? { ...prev, rawValue: e.target.value } : null
              )
            }
            onBlur={commitEdit}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.currentTarget.blur();
              } else if (e.key === "Escape") {
                setEditing(null);
              }
            }}
            className="w-full rounded-md border border-blue-500 bg-white px-2 py-1 text-right text-xs font-medium text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </td>
      );
    }

    return (
      <td
        key={monthKey}
        onClick={() =>
          setEditing({
            kind,
            monthKey,
            budgetItemId: options?.budgetItemId,
            rawValue: String(value),
          })
        }
        title="Klik untuk edit nominal"
        className={`cursor-pointer border border-transparent px-3 py-2 text-right tabular-nums transition-colors hover:border-blue-400 hover:bg-blue-50/40 ${
          options?.highlightAmber ? "bg-amber-50/60" : ""
        }`}
      >
        {formatIDR(value)}
      </td>
    );
  }

  const baseSalaryTotal = projection.months.reduce(
    (acc, m) => acc + m.baseSalary,
    0
  );
  const extraIncomeTotal = projection.months.reduce(
    (acc, m) => acc + m.extraIncome,
    0
  );

  return (
    <div className="space-y-4">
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

      {/* Phase Legend & Hint */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            FASE PENGHEMATAN (Des 2026 – Mar 2027)
          </span>
          <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            FASE NORMAL &amp; AKSELERASI TABUNGAN (Apr – Nov 2027)
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <Info className="h-4 w-4 shrink-0 text-[#1E3A5F]" />
          <span>
            Klik sel Pemasukan atau Rutin untuk edit langsung (Enter untuk
            simpan).
          </span>
        </div>
      </div>

      {/* Horizontal 12-Month Projection Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              {/* Phase Banner Row */}
              <tr className="border-b border-slate-200">
                <th className="sticky left-0 z-20 min-w-[220px] border-r border-slate-200 bg-slate-50 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Fase Perencanaan
                </th>
                <th
                  colSpan={4}
                  className="border-r border-slate-200 bg-amber-50 px-3 py-2 text-center text-[11px] font-bold uppercase tracking-wide text-amber-800"
                >
                  Fase Penghematan (Des – Mar)
                </th>
                <th
                  colSpan={8}
                  className="border-r border-slate-200 bg-emerald-50 px-3 py-2 text-center text-[11px] font-bold uppercase tracking-wide text-emerald-800"
                >
                  Fase Normal &amp; Akselerasi Tabungan (Apr – Nov)
                </th>
                <th
                  colSpan={2}
                  className="bg-slate-100 px-3 py-2 text-center text-[11px] font-bold uppercase tracking-wide text-slate-600"
                >
                  Ringkasan
                </th>
              </tr>

              {/* Month Labels Row */}
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-700">
                <th className="sticky left-0 z-20 border-r border-slate-200 bg-slate-50 px-4 py-3">
                  Pos Anggaran
                </th>
                {PLANNING_MONTHS.map((m) => (
                  <th
                    key={m.key}
                    className="min-w-[112px] px-3 py-3 text-right"
                  >
                    {m.label}
                  </th>
                ))}
                <th className="min-w-[125px] border-l border-slate-200 bg-slate-100 px-3 py-3 text-right">
                  Total 12 Bln
                </th>
                <th className="min-w-[115px] bg-slate-100 px-3 py-3 text-right">
                  Rata-rata/Bln
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {/* BLOK A: PEMASUKAN */}
              <tr className="bg-[#1E3A5F]/5 font-bold text-[#1E3A5F]">
                <td
                  colSpan={15}
                  className="sticky left-0 z-10 px-4 py-2 text-[11px] uppercase tracking-wider"
                >
                  Blok A — Pemasukan (Editable)
                </td>
              </tr>

              <tr className="hover:bg-slate-50/50">
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-2 font-medium text-slate-800">
                  Gaji Bersih
                </td>
                {projection.months.map((m) =>
                  renderEditableCell("base_salary", m.monthKey, m.baseSalary)
                )}
                <td className="border-l border-slate-200 bg-slate-50 px-3 py-2 text-right font-semibold tabular-nums">
                  {formatIDR(baseSalaryTotal)}
                </td>
                <td className="bg-slate-50 px-3 py-2 text-right text-slate-600 tabular-nums">
                  {formatIDR(baseSalaryTotal / 12)}
                </td>
              </tr>

              <tr className="hover:bg-slate-50/50">
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-2 font-medium text-slate-800">
                  Pemasukan Tambahan (THR/Bonus)
                </td>
                {projection.months.map((m) =>
                  renderEditableCell("extra_income", m.monthKey, m.extraIncome)
                )}
                <td className="border-l border-slate-200 bg-slate-50 px-3 py-2 text-right font-semibold tabular-nums">
                  {formatIDR(extraIncomeTotal)}
                </td>
                <td className="bg-slate-50 px-3 py-2 text-right text-slate-600 tabular-nums">
                  {formatIDR(extraIncomeTotal / 12)}
                </td>
              </tr>

              <tr className="bg-slate-50 font-semibold text-slate-900">
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-slate-50 px-4 py-2.5">
                  Total Pemasukan
                </td>
                {projection.months.map((m) => (
                  <td
                    key={m.monthKey}
                    className="px-3 py-2.5 text-right tabular-nums"
                  >
                    {formatIDR(m.totalIncome)}
                  </td>
                ))}
                <td className="border-l border-slate-200 bg-slate-100 px-3 py-2.5 text-right tabular-nums">
                  {formatIDR(projection.totals.totalIncome)}
                </td>
                <td className="bg-slate-100 px-3 py-2.5 text-right tabular-nums">
                  {formatIDR(projection.totals.totalIncome / 12)}
                </td>
              </tr>

              {/* BLOK B: TAGIHAN CICILAN */}
              <tr className="bg-rose-50/70 font-bold text-[#C85A53]">
                <td
                  colSpan={15}
                  className="sticky left-0 z-10 px-4 py-2 text-[11px] uppercase tracking-wider"
                >
                  Blok B — Tagihan Cicilan (Otomatis dari Master Cicilan)
                </td>
              </tr>

              {platforms.map((platform) => {
                const rowTotal = projection.months.reduce(
                  (acc, m) => acc + (m.installmentsByPlatform[platform] ?? 0),
                  0
                );
                return (
                  <tr key={platform} className="hover:bg-slate-50/50">
                    <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-2 font-medium text-slate-700">
                      Cicilan {platform}
                    </td>
                    {projection.months.map((m) => {
                      const amt = m.installmentsByPlatform[platform] ?? 0;
                      return (
                        <td
                          key={m.monthKey}
                          className={`px-3 py-2 text-right tabular-nums ${
                            amt > 0 ? "text-slate-700" : "text-slate-300"
                          }`}
                        >
                          {amt > 0 ? formatIDR(amt) : "Rp 0"}
                        </td>
                      );
                    })}
                    <td className="border-l border-slate-200 bg-slate-50 px-3 py-2 text-right font-semibold text-slate-800 tabular-nums">
                      {formatIDR(rowTotal)}
                    </td>
                    <td className="bg-slate-50 px-3 py-2 text-right text-slate-600 tabular-nums">
                      {formatIDR(rowTotal / 12)}
                    </td>
                  </tr>
                );
              })}

              <tr className="bg-rose-50/40 font-semibold text-[#C85A53]">
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-rose-50 px-4 py-2.5">
                  Total Tagihan Cicilan
                </td>
                {projection.months.map((m) => (
                  <td
                    key={m.monthKey}
                    className="px-3 py-2.5 text-right tabular-nums"
                  >
                    {formatIDR(m.totalInstallments)}
                  </td>
                ))}
                <td className="border-l border-slate-200 bg-rose-50 px-3 py-2.5 text-right tabular-nums">
                  {formatIDR(projection.totals.totalInstallments)}
                </td>
                <td className="bg-rose-50 px-3 py-2.5 text-right tabular-nums">
                  {formatIDR(projection.totals.totalInstallments / 12)}
                </td>
              </tr>

              {/* BLOK C: KEWAJIBAN & KEBUTUHAN RUTIN */}
              <tr className="bg-amber-50/70 font-bold text-amber-800">
                <td
                  colSpan={15}
                  className="sticky left-0 z-10 px-4 py-2 text-[11px] uppercase tracking-wider"
                >
                  Blok C — Kewajiban &amp; Kebutuhan Rutin (Editable)
                </td>
              </tr>

              {manualItems.map((item) => {
                const rowTotal = PLANNING_MONTHS.reduce((acc, m) => {
                  const plan = planLookup.get(`${item.id}:${m.key}`);
                  return acc + Math.round(Number(plan?.planned_amount ?? 0));
                }, 0);

                return (
                  <tr key={item.id} className="hover:bg-slate-50/50">
                    <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-2 font-medium text-slate-800">
                      {item.name}
                    </td>
                    {PLANNING_MONTHS.map((m) => {
                      const plan = planLookup.get(`${item.id}:${m.key}`);
                      const val = Math.round(Number(plan?.planned_amount ?? 0));
                      return renderEditableCell("manual_plan", m.key, val, {
                        budgetItemId: item.id,
                        highlightAmber: plan?.is_saving_phase ?? false,
                      });
                    })}
                    <td className="border-l border-slate-200 bg-slate-50 px-3 py-2 text-right font-semibold text-slate-800 tabular-nums">
                      {formatIDR(rowTotal)}
                    </td>
                    <td className="bg-slate-50 px-3 py-2 text-right text-slate-600 tabular-nums">
                      {formatIDR(rowTotal / 12)}
                    </td>
                  </tr>
                );
              })}

              <tr className="bg-slate-50 font-semibold text-slate-900">
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-slate-50 px-4 py-2.5">
                  Total Pengeluaran Rutin
                </td>
                {projection.months.map((m) => (
                  <td
                    key={m.monthKey}
                    className="px-3 py-2.5 text-right tabular-nums"
                  >
                    {formatIDR(m.totalRoutine)}
                  </td>
                ))}
                <td className="border-l border-slate-200 bg-slate-100 px-3 py-2.5 text-right tabular-nums">
                  {formatIDR(projection.totals.totalRoutine)}
                </td>
                <td className="bg-slate-100 px-3 py-2.5 text-right tabular-nums">
                  {formatIDR(projection.totals.totalRoutine / 12)}
                </td>
              </tr>

              {/* BLOK D: ALOKASI SISA BUDGET & TABUNGAN */}
              <tr className="bg-emerald-50/70 font-bold text-[#2E7D6F]">
                <td
                  colSpan={15}
                  className="sticky left-0 z-10 px-4 py-2 text-[11px] uppercase tracking-wider"
                >
                  Blok D — Alokasi Sisa Budget &amp; Tabungan (100% Surplus)
                </td>
              </tr>

              <tr className="font-medium text-slate-700">
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-2">
                  Total Pengeluaran (Cicilan + Rutin)
                </td>
                {projection.months.map((m) => (
                  <td
                    key={m.monthKey}
                    className="px-3 py-2 text-right tabular-nums"
                  >
                    {formatIDR(m.totalExpenses)}
                  </td>
                ))}
                <td className="border-l border-slate-200 bg-slate-50 px-3 py-2 text-right font-semibold tabular-nums">
                  {formatIDR(projection.totals.totalExpenses)}
                </td>
                <td className="bg-slate-50 px-3 py-2 text-right tabular-nums">
                  {formatIDR(projection.totals.totalExpenses / 12)}
                </td>
              </tr>

              <tr className="bg-emerald-50/40 font-semibold text-[#2E7D6F]">
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-emerald-50 px-4 py-2.5">
                  Alokasi Tabungan / Bln
                </td>
                {projection.months.map((m) => (
                  <td
                    key={m.monthKey}
                    className="px-3 py-2.5 text-right tabular-nums"
                  >
                    {formatIDR(m.savingsAllocation)}
                  </td>
                ))}
                <td className="border-l border-slate-200 bg-emerald-50 px-3 py-2.5 text-right tabular-nums">
                  {formatIDR(projection.totals.totalSavings)}
                </td>
                <td className="bg-emerald-50 px-3 py-2.5 text-right tabular-nums">
                  {formatIDR(projection.totals.totalSavings / 12)}
                </td>
              </tr>

              <tr className="bg-[#1E3A5F] font-bold text-white">
                <td className="sticky left-0 z-10 border-r border-white/10 bg-[#1E3A5F] px-4 py-3">
                  Saldo Tabungan Akumulasi
                </td>
                {projection.months.map((m) => (
                  <td
                    key={m.monthKey}
                    className="px-3 py-3 text-right tabular-nums"
                  >
                    {formatIDR(m.cumulativeSavings)}
                  </td>
                ))}
                <td className="border-l border-white/10 px-3 py-3 text-right tabular-nums">
                  {formatIDR(projection.totals.finalCumulativeSavings)}
                </td>
                <td className="px-3 py-3 text-right text-slate-300">—</td>
              </tr>

              {/* BLOK E: INDIKATOR RASIO */}
              <tr className="bg-slate-100 font-bold text-slate-700">
                <td
                  colSpan={15}
                  className="sticky left-0 z-10 px-4 py-2 text-[11px] uppercase tracking-wider"
                >
                  Blok E — Indikator Rasio Keuangan
                </td>
              </tr>

              <tr>
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-2.5 font-medium text-slate-800">
                  Rasio Cicilan / Gaji
                </td>
                {projection.months.map((m) => (
                  <td key={m.monthKey} className="px-3 py-2.5 text-right">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${getDebtRatioBadgeClass(
                        m.debtRatio
                      )}`}
                    >
                      {(m.debtRatio * 100).toFixed(1)}%
                    </span>
                  </td>
                ))}
                <td className="border-l border-slate-200 bg-slate-50 px-3 py-2.5 text-right">
                  <span
                    className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${getDebtRatioBadgeClass(
                      projection.totals.overallDebtRatio
                    )}`}
                  >
                    {(projection.totals.overallDebtRatio * 100).toFixed(1)}%
                  </span>
                </td>
                <td className="bg-slate-50 px-3 py-2.5 text-right text-slate-400">
                  —
                </td>
              </tr>

              <tr>
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-2.5 font-medium text-slate-800">
                  Rasio Tabungan / Gaji
                </td>
                {projection.months.map((m) => (
                  <td
                    key={m.monthKey}
                    className="px-3 py-2.5 text-right font-medium text-[#2E7D6F] tabular-nums"
                  >
                    {(m.savingsRatio * 100).toFixed(1)}%
                  </td>
                ))}
                <td className="border-l border-slate-200 bg-slate-50 px-3 py-2.5 text-right font-semibold text-[#2E7D6F] tabular-nums">
                  {(projection.totals.overallSavingsRatio * 100).toFixed(1)}%
                </td>
                <td className="bg-slate-50 px-3 py-2.5 text-right text-slate-400">
                  —
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
