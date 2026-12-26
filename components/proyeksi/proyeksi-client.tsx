"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  calculateTwelveMonthProjection,
  getBudgetItemKind,
  getDebtRatioBadgeClass,
} from "@/lib/budget-engine";
import { getMaxProjectionMonths } from "@/lib/feature-gates";
import { formatIDR } from "@/lib/format";
import type {
  BudgetItem,
  BudgetKind,
  BudgetMonthlyPlan,
  Installment,
  InstallmentCustomSchedule,
  MonthlyIncome,
  PlanningMonth,
  SubscriptionTier,
} from "@/types/budget";
import { Toast, type ToastState } from "@/components/ui/toast";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import {
  Info,
  Lock,
  Plus,
  CopyCheck,
  Trash2,
  Loader2,
} from "lucide-react";

interface ProyeksiClientProps {
  userId: string;
  tier?: SubscriptionTier;
  months: readonly PlanningMonth[];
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
  tier = "pro",
  months,
  initialIncomes,
  installments,
  customSchedules,
  budgetItems,
  initialMonthlyPlans,
}: ProyeksiClientProps) {
  const router = useRouter();
  const [items, setItems] = useState<BudgetItem[]>(budgetItems);
  const [incomes, setIncomes] = useState<MonthlyIncome[]>(initialIncomes);
  const [monthlyPlans, setMonthlyPlans] =
    useState<BudgetMonthlyPlan[]>(initialMonthlyPlans);
  const [phaseFilter, setPhaseFilter] = useState<"all" | "hemat" | "normal">(
    "all"
  );
  const [editing, setEditing] = useState<EditingCell | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Add Pos Bottom Sheet state
  const [addOpen, setAddOpen] = useState(false);
  const [addKind, setAddKind] = useState<BudgetKind>("expense");
  const [addName, setAddName] = useState("");
  const [addCategory, setAddCategory] = useState("Kebutuhan Harian");
  const [addDefaultAmount, setAddDefaultAmount] = useState("");
  const [adding, setAdding] = useState(false);

  function showToast(type: "success" | "error", message: string) {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 2800);
  }

  const projection = useMemo(
    () =>
      calculateTwelveMonthProjection({
        incomes,
        installments,
        customSchedules,
        budgetItems: items,
        monthlyPlans,
        months,
      }),
    [incomes, installments, customSchedules, items, monthlyPlans, months]
  );

  const manualExpenseItems = useMemo(
    () =>
      items
        .filter(
          (i) =>
            i.source_type === "manual_plan" &&
            getBudgetItemKind(i) === "expense"
        )
        .sort((a, b) => a.sort_order - b.sort_order),
    [items]
  );

  const manualIncomeItems = useMemo(
    () =>
      items
        .filter(
          (i) =>
            i.source_type === "manual_plan" &&
            getBudgetItemKind(i) === "income"
        )
        .sort((a, b) => a.sort_order - b.sort_order),
    [items]
  );

  // 100% Dynamic platforms from actual user installments
  const platforms = useMemo(() => {
    const set = new Set<string>();
    for (const inst of installments) {
      set.add(inst.platform);
    }
    return Array.from(set);
  }, [installments]);

  const planLookup = useMemo(() => {
    const map = new Map<string, BudgetMonthlyPlan>();
    for (const p of monthlyPlans) {
      map.set(`${p.budget_item_id}:${p.month_key}`, p);
    }
    return map;
  }, [monthlyPlans]);

  const maxMonths = getMaxProjectionMonths(tier);
  const allowedMonths = useMemo(
    () => months.slice(0, maxMonths),
    [months, maxMonths]
  );
  const hasHematPhase = allowedMonths.some((m) => m.phase === "hemat");
  const hasNormalPhase = allowedMonths.some((m) => m.phase === "normal");

  const visibleMonths = useMemo(() => {
    const allowed = projection.months.slice(0, maxMonths);
    if (phaseFilter === "all") return allowed;
    return allowed.filter((m) => m.phase === phaseFilter);
  }, [projection.months, phaseFilter, maxMonths]);

  const visiblePlanningMonths = useMemo(() => {
    if (phaseFilter === "all") return allowedMonths;
    return allowedMonths.filter((m) => m.phase === phaseFilter);
  }, [allowedMonths, phaseFilter]);

  const hematVisibleCount = visiblePlanningMonths.filter(
    (m) => m.phase === "hemat"
  ).length;
  const normalVisibleCount = visiblePlanningMonths.filter(
    (m) => m.phase === "normal"
  ).length;
  const totalCols = 1 + visiblePlanningMonths.length + 2;

  function openAddPos(kind: BudgetKind) {
    setAddKind(kind);
    setAddName("");
    setAddCategory(kind === "income" ? "Pemasukan" : "Kebutuhan Harian");
    setAddDefaultAmount("");
    setAddOpen(true);
  }

  async function handleAddPosSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAdding(true);
    try {
      const supabase = createClient();
      const defaultAmt = Math.max(
        0,
        Math.round(Number(addDefaultAmount) || 0)
      );
      const nextOrder =
        items.reduce((max, i) => Math.max(max, i.sort_order), 0) + 1;

      const { data: created, error } = await supabase
        .from("budget_items")
        .insert({
          user_id: userId,
          code: `custom_${addKind}_${Date.now()}`,
          kind: addKind,
          category: addCategory.trim(),
          name: addName.trim(),
          due_hint: "Bulanan",
          source_type: "manual_plan",
          linked_platform: null,
          sort_order: nextOrder,
        })
        .select("*")
        .single();

      if (error) throw error;
      const newItem = created as BudgetItem;

      // Seed default amount across all 12 rolling months
      const planRows = months.map((m) => ({
        user_id: userId,
        budget_item_id: newItem.id,
        month_key: m.key,
        planned_amount: defaultAmt,
        is_saving_phase: m.phase === "hemat",
      }));

      if (planRows.length > 0) {
        const { error: planErr } = await supabase
          .from("budget_monthly_plans")
          .upsert(planRows, { onConflict: "budget_item_id,month_key" });
        if (planErr) throw planErr;
      }

      setItems((prev) => [...prev, newItem]);
      setMonthlyPlans((prev) => [...prev, ...planRows]);
      setAddOpen(false);
      showToast(
        "success",
        `Pos "${newItem.name}" ditambahkan ke semua bulan & terhubung ke Tracker/Log.`
      );
      router.refresh();
    } catch {
      showToast("error", "Gagal menambahkan pos anggaran.");
    } finally {
      setAdding(false);
    }
  }

  async function handleDeletePos(item: BudgetItem) {
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("budget_items")
        .delete()
        .eq("id", item.id)
        .eq("user_id", userId);
      if (error) throw error;

      setItems((prev) => prev.filter((i) => i.id !== item.id));
      setMonthlyPlans((prev) =>
        prev.filter((p) => p.budget_item_id !== item.id)
      );
      showToast("success", `Pos "${item.name}" dihapus.`);
      router.refresh();
    } catch {
      showToast(
        "error",
        "Pos tidak bisa dihapus karena sudah memiliki transaksi di Log."
      );
    }
  }

  async function handleApplyIncomeAllMonths(
    field: "base_salary" | "extra_income",
    value: number
  ) {
    const prevIncomes = incomes;
    const rows = months.map((m) => {
      const existing = incomes.find((i) => i.month_key === m.key);
      return {
        user_id: userId,
        month_key: m.key,
        base_salary:
          field === "base_salary" ? value : (existing?.base_salary ?? 0),
        extra_income:
          field === "extra_income" ? value : (existing?.extra_income ?? 0),
        updated_at: new Date().toISOString(),
      };
    });

    setIncomes((prev) => {
      const map = new Map(prev.map((i) => [i.month_key, i]));
      for (const r of rows) {
        map.set(r.month_key, {
          ...map.get(r.month_key),
          month_key: r.month_key,
          base_salary: r.base_salary,
          extra_income: r.extra_income,
        });
      }
      return Array.from(map.values());
    });

    const supabase = createClient();
    const { error } = await supabase
      .from("monthly_incomes")
      .upsert(rows, { onConflict: "user_id,month_key" });

    if (error) {
      setIncomes(prevIncomes);
      showToast("error", "Gagal menerapkan ke semua bulan.");
    } else {
      showToast(
        "success",
        `${formatIDR(value)} diterapkan ke seluruh 12 bulan.`
      );
      router.refresh();
    }
  }

  async function handleApplyPlanAllMonths(item: BudgetItem, value: number) {
    const prevPlans = monthlyPlans;
    const rows = months.map((m) => {
      const existing = planLookup.get(`${item.id}:${m.key}`);
      return {
        user_id: userId,
        budget_item_id: item.id,
        month_key: m.key,
        planned_amount: value,
        is_saving_phase: existing?.is_saving_phase ?? m.phase === "hemat",
        updated_at: new Date().toISOString(),
      };
    });

    setMonthlyPlans((prev) => {
      const filtered = prev.filter(
        (p) =>
          !(
            p.budget_item_id === item.id &&
            months.some((m) => m.key === p.month_key)
          )
      );
      return [...filtered, ...rows];
    });

    const supabase = createClient();
    const { error } = await supabase
      .from("budget_monthly_plans")
      .upsert(rows, { onConflict: "budget_item_id,month_key" });

    if (error) {
      setMonthlyPlans(prevPlans);
      showToast("error", "Gagal menerapkan ke semua bulan.");
    } else {
      showToast(
        "success",
        `${item.name} (${formatIDR(value)}) diterapkan ke seluruh 12 bulan.`
      );
      router.refresh();
    }
  }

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
            inputMode="numeric"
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
    <div className="space-y-5">
      <Toast toast={toast} />

      {/* Page Title Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#00273A] sm:text-2xl">
            Proyeksi Anggaran ({maxMonths} Bulan)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Atur pos pemasukan &amp; pengeluaran Anda secara dinamis — langsung
            terintegrasi ke Tracker, Log, dan Dashboard.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openAddPos("income")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Pos Pemasukan</span>
          </button>
          <button
            type="button"
            onClick={() => openAddPos("expense")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D56] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0A2D40]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Pos Anggaran</span>
          </button>
        </div>
      </div>

      {/* Free Tier Projection Notice */}
      {tier === "free" && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <Lock className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            <strong>Tier Free</strong> menampilkan proyeksi{" "}
            <strong>{maxMonths} bulan pertama</strong>. Upgrade ke{" "}
            <strong>Pro</strong> untuk membuka proyeksi penuh 12 bulan.
          </span>
        </div>
      )}

      {/* Phase Filter & Hint */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_3px_rgba(15,61,86,0.04)] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPhaseFilter("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              phaseFilter === "all"
                ? "bg-[#0F3D56] text-white shadow-sm"
                : "border border-[#E2E8F0] bg-slate-50 text-slate-600 hover:bg-slate-100"
            }`}
          >
            Semua ({allowedMonths.length} Bln)
          </button>
          {hasHematPhase && (
            <button
              type="button"
              onClick={() => setPhaseFilter("hemat")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                phaseFilter === "hemat"
                  ? "bg-amber-600 text-white shadow-sm"
                  : "border border-[#E2E8F0] bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              Fase Hemat
            </button>
          )}
          {hasNormalPhase && hasHematPhase && (
            <button
              type="button"
              onClick={() => setPhaseFilter("normal")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                phaseFilter === "normal"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "border border-[#E2E8F0] bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              Fase Normal
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <Info className="h-4 w-4 shrink-0 text-[#0F3D56]" />
          <span>
            Klik sel untuk edit (Enter = simpan). Klik ikon salin untuk
            terapkan ke 12 bulan.
          </span>
        </div>
      </div>

      {/* Horizontal Dynamic Projection Table */}
      <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(15,61,86,0.04)]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              {/* Dynamic Phase Banner Row (Exact colSpan match!) */}
              <tr className="border-b border-[#E2E8F0]">
                <th className="sticky left-0 z-20 min-w-[148px] max-w-[165px] border-r border-[#E2E8F0] bg-[#F6F9FF] px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500 sm:min-w-[220px] sm:max-w-none sm:px-4 sm:text-[11px]">
                  Periode Perencanaan
                </th>
                {hematVisibleCount > 0 && (
                  <th
                    colSpan={hematVisibleCount}
                    className="border-r border-[#E2E8F0] bg-amber-50 px-3 py-2 text-center text-[11px] font-bold uppercase tracking-wide text-amber-800"
                  >
                    Fase Penghematan
                  </th>
                )}
                {normalVisibleCount > 0 && (
                  <th
                    colSpan={normalVisibleCount}
                    className="border-r border-[#E2E8F0] bg-emerald-50 px-3 py-2 text-center text-[11px] font-bold uppercase tracking-wide text-emerald-800"
                  >
                    {hematVisibleCount > 0
                      ? "Fase Normal & Akselerasi Tabungan"
                      : "Periode Anggaran Aktif"}
                  </th>
                )}
                <th
                  colSpan={2}
                  className="bg-slate-100 px-3 py-2 text-center text-[11px] font-bold uppercase tracking-wide text-slate-600"
                >
                  Ringkasan 12 Bln
                </th>
              </tr>

              {/* Month Labels Row */}
              <tr className="border-b border-[#E2E8F0] bg-[#F6F9FF] font-semibold text-slate-700">
                <th className="sticky left-0 z-20 border-r border-[#E2E8F0] bg-[#F6F9FF] px-4 py-3">
                  Pos Anggaran
                </th>
                {visiblePlanningMonths.map((m) => (
                  <th
                    key={m.key}
                    className="min-w-[96px] px-2.5 py-3 text-right sm:min-w-[115px] sm:px-3"
                  >
                    {m.label}
                  </th>
                ))}
                <th className="min-w-[110px] border-l border-[#E2E8F0] bg-slate-100 px-2.5 py-3 text-right sm:min-w-[125px] sm:px-3">
                  Total 12 Bln
                </th>
                <th className="min-w-[100px] bg-slate-100 px-2.5 py-3 text-right sm:min-w-[115px] sm:px-3">
                  Rata-rata/Bln
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {/* BLOK A: PEMASUKAN */}
              <tr className="bg-[#0F3D56]/5 font-bold text-[#0F3D56]">
                <td
                  colSpan={totalCols}
                  className="sticky left-0 z-10 px-4 py-2 text-[11px] uppercase tracking-wider"
                >
                  <div className="flex items-center justify-between">
                    <span>Blok A — Pemasukan (Editable)</span>
                    <button
                      type="button"
                      onClick={() => openAddPos("income")}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0F3D56] shadow-xs hover:bg-slate-50"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Tambah Pos</span>
                    </button>
                  </div>
                </td>
              </tr>

              <tr className="group hover:bg-slate-50/50">
                <td className="sticky left-0 z-10 border-r border-[#E2E8F0] bg-white px-4 py-2 font-medium text-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span>Gaji Bersih</span>
                    <button
                      type="button"
                      title="Terapkan nominal bulan pertama ke semua 12 bulan"
                      onClick={() =>
                        handleApplyIncomeAllMonths(
                          "base_salary",
                          visibleMonths[0]?.baseSalary ?? 0
                        )
                      }
                      className="rounded p-1 text-slate-400 opacity-60 transition-opacity hover:bg-slate-100 hover:text-[#0F3D56] group-hover:opacity-100"
                    >
                      <CopyCheck className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
                {visibleMonths.map((m) =>
                  renderEditableCell("base_salary", m.monthKey, m.baseSalary)
                )}
                <td className="border-l border-[#E2E8F0] bg-slate-50 px-3 py-2 text-right font-semibold tabular-nums">
                  {formatIDR(baseSalaryTotal)}
                </td>
                <td className="bg-slate-50 px-3 py-2 text-right text-slate-600 tabular-nums">
                  {formatIDR(baseSalaryTotal / 12)}
                </td>
              </tr>

              <tr className="group hover:bg-slate-50/50">
                <td className="sticky left-0 z-10 border-r border-[#E2E8F0] bg-white px-4 py-2 font-medium text-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span>Pemasukan Tambahan (THR/Bonus)</span>
                    <button
                      type="button"
                      title="Terapkan nominal bulan pertama ke semua 12 bulan"
                      onClick={() =>
                        handleApplyIncomeAllMonths(
                          "extra_income",
                          visibleMonths[0]?.extraIncome ?? 0
                        )
                      }
                      className="rounded p-1 text-slate-400 opacity-60 transition-opacity hover:bg-slate-100 hover:text-[#0F3D56] group-hover:opacity-100"
                    >
                      <CopyCheck className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
                {visibleMonths.map((m) =>
                  renderEditableCell("extra_income", m.monthKey, m.extraIncome)
                )}
                <td className="border-l border-[#E2E8F0] bg-slate-50 px-3 py-2 text-right font-semibold tabular-nums">
                  {formatIDR(extraIncomeTotal)}
                </td>
                <td className="bg-slate-50 px-3 py-2 text-right text-slate-600 tabular-nums">
                  {formatIDR(extraIncomeTotal / 12)}
                </td>
              </tr>

              {manualIncomeItems.map((item) => {
                const rowTotal = months.reduce((acc, m) => {
                  const plan = planLookup.get(`${item.id}:${m.key}`);
                  return acc + Math.round(Number(plan?.planned_amount ?? 0));
                }, 0);
                const firstVal = Math.round(
                  Number(
                    planLookup.get(
                      `${item.id}:${visiblePlanningMonths[0]?.key ?? ""}`
                    )?.planned_amount ?? 0
                  )
                );

                return (
                  <tr key={item.id} className="group hover:bg-slate-50/50">
                    <td className="sticky left-0 z-10 border-r border-[#E2E8F0] bg-white px-4 py-2 font-medium text-emerald-700">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate">{item.name}</span>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            title="Terapkan nominal bulan pertama ke semua 12 bulan"
                            onClick={() =>
                              handleApplyPlanAllMonths(item, firstVal)
                            }
                            className="rounded p-1 text-slate-400 opacity-60 hover:bg-slate-100 hover:text-[#0F3D56] group-hover:opacity-100"
                          >
                            <CopyCheck className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Hapus pos ini"
                            onClick={() => handleDeletePos(item)}
                            className="rounded p-1 text-slate-400 opacity-60 hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </td>
                    {visiblePlanningMonths.map((m) => {
                      const plan = planLookup.get(`${item.id}:${m.key}`);
                      const val = Math.round(Number(plan?.planned_amount ?? 0));
                      return renderEditableCell("manual_plan", m.key, val, {
                        budgetItemId: item.id,
                      });
                    })}
                    <td className="border-l border-[#E2E8F0] bg-slate-50 px-3 py-2 text-right font-semibold text-emerald-700 tabular-nums">
                      {formatIDR(rowTotal)}
                    </td>
                    <td className="bg-slate-50 px-3 py-2 text-right text-slate-600 tabular-nums">
                      {formatIDR(rowTotal / 12)}
                    </td>
                  </tr>
                );
              })}

              <tr className="bg-slate-50 font-semibold text-slate-900">
                <td className="sticky left-0 z-10 border-r border-[#E2E8F0] bg-slate-50 px-4 py-2.5">
                  Total Pemasukan
                </td>
                {visibleMonths.map((m) => (
                  <td
                    key={m.monthKey}
                    className="px-3 py-2.5 text-right tabular-nums"
                  >
                    {formatIDR(m.totalIncome)}
                  </td>
                ))}
                <td className="border-l border-[#E2E8F0] bg-slate-100 px-3 py-2.5 text-right tabular-nums">
                  {formatIDR(projection.totals.totalIncome)}
                </td>
                <td className="bg-slate-100 px-3 py-2.5 text-right tabular-nums">
                  {formatIDR(projection.totals.totalIncome / 12)}
                </td>
              </tr>

              {/* BLOK B: TAGIHAN CICILAN (100% Dinamis dari Master Cicilan) */}
              <tr className="bg-rose-50/70 font-bold text-rose-600">
                <td
                  colSpan={totalCols}
                  className="sticky left-0 z-10 px-4 py-2 text-[11px] uppercase tracking-wider"
                >
                  <div className="flex items-center justify-between">
                    <span>
                      Blok B — Tagihan Cicilan (Otomatis dari Master Cicilan)
                    </span>
                    <Link
                      href="/cicilan"
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 text-[11px] font-semibold text-rose-600 shadow-xs hover:bg-rose-50"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Kelola Cicilan</span>
                    </Link>
                  </div>
                </td>
              </tr>

              {platforms.length === 0 ? (
                <tr>
                  <td
                    colSpan={totalCols}
                    className="px-4 py-3 text-center text-xs text-slate-400"
                  >
                    Belum ada cicilan aktif. Tambahkan cicilan di{" "}
                    <Link
                      href="/cicilan"
                      className="font-semibold text-[#0F3D56] underline"
                    >
                      Master Cicilan
                    </Link>{" "}
                    jika ada.
                  </td>
                </tr>
              ) : (
                platforms.map((platform) => {
                  const rowTotal = projection.months.reduce(
                    (acc, m) => acc + (m.installmentsByPlatform[platform] ?? 0),
                    0
                  );
                  return (
                    <tr key={platform} className="hover:bg-slate-50/50">
                      <td className="sticky left-0 z-10 border-r border-[#E2E8F0] bg-white px-4 py-2 font-medium text-slate-700">
                        Cicilan {platform}
                      </td>
                      {visibleMonths.map((m) => {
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
                      <td className="border-l border-[#E2E8F0] bg-slate-50 px-3 py-2 text-right font-semibold text-slate-800 tabular-nums">
                        {formatIDR(rowTotal)}
                      </td>
                      <td className="bg-slate-50 px-3 py-2 text-right text-slate-600 tabular-nums">
                        {formatIDR(rowTotal / 12)}
                      </td>
                    </tr>
                  );
                })
              )}

              <tr className="bg-rose-50/40 font-semibold text-rose-600">
                <td className="sticky left-0 z-10 border-r border-[#E2E8F0] bg-rose-50 px-4 py-2.5">
                  Total Tagihan Cicilan
                </td>
                {visibleMonths.map((m) => (
                  <td
                    key={m.monthKey}
                    className="px-3 py-2.5 text-right tabular-nums"
                  >
                    {formatIDR(m.totalInstallments)}
                  </td>
                ))}
                <td className="border-l border-[#E2E8F0] bg-rose-50 px-3 py-2.5 text-right tabular-nums">
                  {formatIDR(projection.totals.totalInstallments)}
                </td>
                <td className="bg-rose-50 px-3 py-2.5 text-right tabular-nums">
                  {formatIDR(projection.totals.totalInstallments / 12)}
                </td>
              </tr>

              {/* BLOK C: KEWAJIBAN & KEBUTUHAN RUTIN (100% Dinamis & Self-Service) */}
              <tr className="bg-amber-50/70 font-bold text-amber-800">
                <td
                  colSpan={totalCols}
                  className="sticky left-0 z-10 px-4 py-2 text-[11px] uppercase tracking-wider"
                >
                  <div className="flex items-center justify-between">
                    <span>Blok C — Kewajiban &amp; Kebutuhan Rutin (Editable)</span>
                    <button
                      type="button"
                      onClick={() => openAddPos("expense")}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-800 shadow-xs hover:bg-amber-50"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Tambah Pos</span>
                    </button>
                  </div>
                </td>
              </tr>

              {manualExpenseItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={totalCols}
                    className="px-4 py-4 text-center text-xs text-slate-400"
                  >
                    Belum ada pos pengeluaran rutin. Klik{" "}
                    <button
                      type="button"
                      onClick={() => openAddPos("expense")}
                      className="font-semibold text-[#0F3D56] underline"
                    >
                      + Tambah Pos
                    </button>{" "}
                    untuk membuat pos anggaran Anda sendiri (Makan, Listrik,
                    Transport, dll.).
                  </td>
                </tr>
              ) : (
                manualExpenseItems.map((item) => {
                  const rowTotal = months.reduce((acc, m) => {
                    const plan = planLookup.get(`${item.id}:${m.key}`);
                    return acc + Math.round(Number(plan?.planned_amount ?? 0));
                  }, 0);
                  const firstVal = Math.round(
                    Number(
                      planLookup.get(
                        `${item.id}:${visiblePlanningMonths[0]?.key ?? ""}`
                      )?.planned_amount ?? 0
                    )
                  );

                  return (
                    <tr key={item.id} className="group hover:bg-slate-50/50">
                      <td className="sticky left-0 z-10 border-r border-[#E2E8F0] bg-white px-4 py-2 font-medium text-slate-800">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate">{item.name}</span>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              title="Terapkan nominal bulan pertama ke semua 12 bulan"
                              onClick={() =>
                                handleApplyPlanAllMonths(item, firstVal)
                              }
                              className="rounded p-1 text-slate-400 opacity-60 hover:bg-slate-100 hover:text-[#0F3D56] group-hover:opacity-100"
                            >
                              <CopyCheck className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Hapus pos ini"
                              onClick={() => handleDeletePos(item)}
                              className="rounded p-1 text-slate-400 opacity-60 hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </td>
                      {visiblePlanningMonths.map((m) => {
                        const plan = planLookup.get(`${item.id}:${m.key}`);
                        const val = Math.round(
                          Number(plan?.planned_amount ?? 0)
                        );
                        return renderEditableCell("manual_plan", m.key, val, {
                          budgetItemId: item.id,
                          highlightAmber: plan?.is_saving_phase ?? false,
                        });
                      })}
                      <td className="border-l border-[#E2E8F0] bg-slate-50 px-3 py-2 text-right font-semibold text-slate-800 tabular-nums">
                        {formatIDR(rowTotal)}
                      </td>
                      <td className="bg-slate-50 px-3 py-2 text-right text-slate-600 tabular-nums">
                        {formatIDR(rowTotal / 12)}
                      </td>
                    </tr>
                  );
                })
              )}

              <tr className="bg-slate-50 font-semibold text-slate-900">
                <td className="sticky left-0 z-10 border-r border-[#E2E8F0] bg-slate-50 px-4 py-2.5">
                  Total Pengeluaran Rutin
                </td>
                {visibleMonths.map((m) => (
                  <td
                    key={m.monthKey}
                    className="px-3 py-2.5 text-right tabular-nums"
                  >
                    {formatIDR(m.totalRoutine)}
                  </td>
                ))}
                <td className="border-l border-[#E2E8F0] bg-slate-100 px-3 py-2.5 text-right tabular-nums">
                  {formatIDR(projection.totals.totalRoutine)}
                </td>
                <td className="bg-slate-100 px-3 py-2.5 text-right tabular-nums">
                  {formatIDR(projection.totals.totalRoutine / 12)}
                </td>
              </tr>

              {/* BLOK D: ALOKASI SISA BUDGET & TABUNGAN */}
              <tr className="bg-emerald-50/70 font-bold text-emerald-700">
                <td
                  colSpan={totalCols}
                  className="sticky left-0 z-10 px-4 py-2 text-[11px] uppercase tracking-wider"
                >
                  Blok D — Alokasi Sisa Budget &amp; Tabungan (100% Surplus)
                </td>
              </tr>

              <tr className="font-medium text-slate-700">
                <td className="sticky left-0 z-10 border-r border-[#E2E8F0] bg-white px-4 py-2">
                  Total Pengeluaran (Cicilan + Rutin)
                </td>
                {visibleMonths.map((m) => (
                  <td
                    key={m.monthKey}
                    className="px-3 py-2 text-right tabular-nums"
                  >
                    {formatIDR(m.totalExpenses)}
                  </td>
                ))}
                <td className="border-l border-[#E2E8F0] bg-slate-50 px-3 py-2 text-right font-semibold tabular-nums">
                  {formatIDR(projection.totals.totalExpenses)}
                </td>
                <td className="bg-slate-50 px-3 py-2 text-right tabular-nums">
                  {formatIDR(projection.totals.totalExpenses / 12)}
                </td>
              </tr>

              <tr className="bg-emerald-50/40 font-semibold text-emerald-700">
                <td className="sticky left-0 z-10 border-r border-[#E2E8F0] bg-emerald-50 px-4 py-2.5">
                  Alokasi Tabungan / Bln
                </td>
                {visibleMonths.map((m) => (
                  <td
                    key={m.monthKey}
                    className="px-3 py-2.5 text-right tabular-nums"
                  >
                    {formatIDR(m.savingsAllocation)}
                  </td>
                ))}
                <td className="border-l border-[#E2E8F0] bg-emerald-50 px-3 py-2.5 text-right tabular-nums">
                  {formatIDR(projection.totals.totalSavings)}
                </td>
                <td className="bg-emerald-50 px-3 py-2.5 text-right tabular-nums">
                  {formatIDR(projection.totals.totalSavings / 12)}
                </td>
              </tr>

              <tr className="bg-[#0F3D56] font-bold text-white">
                <td className="sticky left-0 z-10 border-r border-white/10 bg-[#0F3D56] px-4 py-3">
                  Saldo Tabungan Akumulasi
                </td>
                {visibleMonths.map((m) => (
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
                  colSpan={totalCols}
                  className="sticky left-0 z-10 px-4 py-2 text-[11px] uppercase tracking-wider"
                >
                  Blok E — Indikator Rasio Keuangan
                </td>
              </tr>

              <tr>
                <td className="sticky left-0 z-10 border-r border-[#E2E8F0] bg-white px-4 py-2.5 font-medium text-slate-800">
                  Rasio Cicilan / Gaji
                </td>
                {visibleMonths.map((m) => (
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
                <td className="border-l border-[#E2E8F0] bg-slate-50 px-3 py-2.5 text-right">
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
                <td className="sticky left-0 z-10 border-r border-[#E2E8F0] bg-white px-4 py-2.5 font-medium text-slate-800">
                  Rasio Tabungan / Gaji
                </td>
                {visibleMonths.map((m) => (
                  <td
                    key={m.monthKey}
                    className="px-3 py-2.5 text-right font-medium text-emerald-600 tabular-nums"
                  >
                    {(m.savingsRatio * 100).toFixed(1)}%
                  </td>
                ))}
                <td className="border-l border-[#E2E8F0] bg-slate-50 px-3 py-2.5 text-right font-semibold text-emerald-600 tabular-nums">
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

      {/* Add Pos Anggaran Bottom Sheet */}
      <BottomSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={
          addKind === "income"
            ? "Tambah Pos Pemasukan Baru"
            : "Tambah Pos Anggaran Rutin"
        }
        subtitle="Otomatis muncul di Proyeksi, Tracker Aktual, dan Log Transaksi."
      >
        <form onSubmit={handleAddPosSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nama Pos
            </label>
            <input
              type="text"
              required
              value={addName}
              onChange={(e) => setAddName(e.target.value)}
              placeholder={
                addKind === "income"
                  ? "Contoh: Freelance, Sewa Properti, Dividen"
                  : "Contoh: Makan & Belanja, Listrik & Wi-Fi, Transport"
              }
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Grup Kategori
              </label>
              <select
                value={addCategory}
                onChange={(e) => setAddCategory(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
              >
                {addKind === "income" ? (
                  <>
                    <option value="Pemasukan">Pemasukan</option>
                    <option value="Usaha / Freelance">Usaha / Freelance</option>
                    <option value="Investasi">Investasi</option>
                  </>
                ) : (
                  <>
                    <option value="Tagihan Rutin">Tagihan Rutin</option>
                    <option value="Kewajiban">Kewajiban</option>
                    <option value="Kebutuhan Harian">Kebutuhan Harian</option>
                    <option value="Gaya Hidup">Gaya Hidup</option>
                    <option value="Lainnya">Lainnya</option>
                  </>
                )}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Anggaran Default / Bln (Rp)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={addDefaultAmount}
                onChange={(e) => setAddDefaultAmount(e.target.value)}
                placeholder="500000"
                className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm font-bold tabular-nums focus:border-[#0F3D56] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 md:flex-row md:justify-end">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-4 text-sm font-medium text-slate-600 hover:bg-slate-50 md:w-auto"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={adding}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F3D56] px-5 text-sm font-semibold text-white hover:bg-[#0A2D40] disabled:opacity-60 md:h-11 md:w-auto"
            >
              {adding && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Tambahkan ke Proyeksi</span>
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
