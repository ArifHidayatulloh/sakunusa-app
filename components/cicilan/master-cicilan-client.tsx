"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  getInstallmentAmount,
  getInstallmentTotalAcrossMonths,
} from "@/lib/budget-engine";
import { formatIDR } from "@/lib/format";
import type {
  Installment,
  InstallmentCustomSchedule,
  InstallmentScheduleType,
  PlanningMonth,
  Wallet,
} from "@/types/budget";
import { Toast, type ToastState } from "@/components/ui/toast";
import { KpiCard } from "@/components/ui/kpi-card";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import {
  Plus,
  Pencil,
  Trash2,
  CreditCard,
  CheckCircle2,
  CalendarRange,
  List,
  Loader2,
  TrendingDown,
} from "lucide-react";

const PLATFORM_SUGGESTIONS = [
  "Shopee",
  "GoPay",
  "SPayLater",
  "Kredivo",
  "Akulaku",
  "Kartu Kredit",
  "KPR",
  "Leasing Motor/Mobil",
] as const;

interface MasterCicilanClientProps {
  userId: string;
  months: readonly PlanningMonth[];
  wallets?: Wallet[];
  initialInstallments: Installment[];
  initialCustomSchedules: InstallmentCustomSchedule[];
}

interface FormState {
  id: string | null;
  platform: string;
  name: string;
  schedule_type: InstallmentScheduleType;
  monthly_amount: string;
  tenor_months: string;
  start_month: string;
  variableAmounts: Record<string, string>;
}

function createEmptyForm(defaultStartMonth: string): FormState {
  return {
    id: null,
    platform: "",
    name: "",
    schedule_type: "fixed",
    monthly_amount: "",
    tenor_months: "6",
    start_month: defaultStartMonth,
    variableAmounts: {},
  };
}

function getPlatformBadgeClass(platform: string): string {
  if (platform === "Shopee") {
    return "bg-orange-50 text-orange-700 border-orange-200/70";
  }
  if (platform === "GoPay") {
    return "bg-sky-50 text-sky-700 border-sky-200/70";
  }
  if (platform === "SPayLater") {
    return "bg-amber-50 text-amber-700 border-amber-200/70";
  }
  return "bg-slate-100 text-slate-700 border-slate-200";
}

export function MasterCicilanClient({
  userId,
  months,
  wallets = [],
  initialInstallments,
  initialCustomSchedules,
}: MasterCicilanClientProps) {
  const router = useRouter();
  const [installments, setInstallments] =
    useState<Installment[]>(initialInstallments);
  const [customSchedules, setCustomSchedules] = useState<
    InstallmentCustomSchedule[]
  >(initialCustomSchedules);

  const [selectedPlatform, setSelectedPlatform] = useState<string>("Semua");
  const [viewMode, setViewMode] = useState<"list" | "schedule">("list");

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<FormState>(() =>
    createEmptyForm(months[0]?.key ?? "2026-12")
  );
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Installment | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [payTarget, setPayTarget] = useState<Installment | null>(null);
  const [payMonth, setPayMonth] = useState(months[0]?.key ?? "2026-12");
  const [payDate, setPayDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [payAmount, setPayAmount] = useState("");
  const [payWalletId, setPayWalletId] = useState(wallets[0]?.id ?? "");
  const [paying, setPaying] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);

  function showToast(type: "success" | "error", message: string) {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3000);
  }

  const platforms = useMemo(() => {
    const set = new Set<string>();
    for (const inst of installments) {
      if (inst.platform.trim()) set.add(inst.platform.trim());
    }
    return ["Semua", ...Array.from(set)];
  }, [installments]);

  const platformSuggestions = useMemo(() => {
    const set = new Set<string>(PLATFORM_SUGGESTIONS);
    for (const inst of installments) {
      if (inst.platform.trim()) set.add(inst.platform.trim());
    }
    return Array.from(set);
  }, [installments]);

  const filteredInstallments = useMemo(() => {
    if (selectedPlatform === "Semua") return installments;
    return installments.filter((i) => i.platform === selectedPlatform);
  }, [installments, selectedPlatform]);

  const summaryStats = useMemo(() => {
    let grandTotal = 0;
    let month1Total = 0;
    let month12Total = 0;
    let activeCount = 0;

    for (const inst of installments) {
      const total = getInstallmentTotalAcrossMonths(
        inst,
        customSchedules,
        months
      );
      grandTotal += total;
      const m1 = getInstallmentAmount(
        inst,
        months[0]?.key ?? "2026-12",
        customSchedules
      );
      const m12 = getInstallmentAmount(
        inst,
        months[months.length - 1]?.key ?? "2027-11",
        customSchedules
      );
      month1Total += m1;
      month12Total += m12;
      if (inst.status === "active") activeCount += 1;
    }

    return {
      grandTotal,
      month1Total,
      activeCount,
      freedMonth12: Math.max(0, month1Total - month12Total),
    };
  }, [installments, customSchedules, months]);

  function openAddModal() {
    setForm(createEmptyForm(months[0]?.key ?? "2026-12"));
    setModalOpen(true);
  }

  function openEditModal(inst: Installment) {
    const varMap: Record<string, string> = {};
    for (const sched of customSchedules) {
      if (sched.installment_id === inst.id) {
        varMap[sched.month_key] = String(sched.amount);
      }
    }
    setForm({
      id: inst.id,
      platform: inst.platform,
      name: inst.name,
      schedule_type: inst.schedule_type,
      monthly_amount: String(inst.monthly_amount),
      tenor_months: String(inst.tenor_months),
      start_month: inst.start_month,
      variableAmounts: varMap,
    });
    setModalOpen(true);
  }

  async function handleToggleStatus(inst: Installment) {
    const nextStatus = inst.status === "active" ? "paid_off" : "active";
    const paidOffMonth = nextStatus === "paid_off" ? "2026-12" : null;

    setTogglingId(inst.id);
    // Optimistic update
    setInstallments((prev) =>
      prev.map((item) =>
        item.id === inst.id
          ? { ...item, status: nextStatus, paid_off_month: paidOffMonth }
          : item
      )
    );

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("installments")
        .update({
          status: nextStatus,
          paid_off_month: paidOffMonth,
          updated_at: new Date().toISOString(),
        })
        .eq("id", inst.id)
        .eq("user_id", userId);

      if (error) throw error;

      showToast(
        "success",
        `${inst.name} ditandai sebagai ${nextStatus === "paid_off" ? "Lunas" : "Aktif"}.`
      );
      router.refresh();
    } catch {
      // Revert optimistic update
      setInstallments((prev) =>
        prev.map((item) => (item.id === inst.id ? inst : item))
      );
      showToast("error", "Gagal mengubah status cicilan.");
    } finally {
      setTogglingId(null);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);

    try {
      const supabase = createClient();
      const platformName = form.platform.trim();
      if (!platformName) {
        showToast("error", "Nama platform cicilan wajib diisi.");
        setSaving(false);
        return;
      }

      // Pastikan pos auto_installment di budget_items tersedia untuk platform ini (agar terintegrasi ke Tracker & Bayar 1x)
      const { data: existingPos } = await supabase
        .from("budget_items")
        .select("id")
        .eq("user_id", userId)
        .eq("source_type", "auto_installment")
        .eq("linked_platform", platformName)
        .maybeSingle();

      if (!existingPos) {
        const slug = platformName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "_")
          .replace(/^_|_$/g, "");
        await supabase.from("budget_items").upsert(
          {
            user_id: userId,
            code: `cicilan_${slug || Date.now()}`,
            category: "Cicilan",
            name: `Cicilan ${platformName}`,
            due_hint: "Bulanan",
            source_type: "auto_installment",
            linked_platform: platformName,
            kind: "expense",
            sort_order: 3,
          },
          { onConflict: "user_id,code" }
        );
      }

      const monthlyAmountInt = Math.max(
        0,
        Math.round(Number(form.monthly_amount) || 0)
      );
      const tenorInt = Math.max(1, Math.round(Number(form.tenor_months) || 1));

      if (form.id) {
        // Update existing installment
        const { data, error } = await supabase
          .from("installments")
          .update({
            platform: platformName,
            name: form.name.trim(),
            schedule_type: form.schedule_type,
            monthly_amount:
              form.schedule_type === "fixed" ? monthlyAmountInt : 0,
            tenor_months: form.schedule_type === "fixed" ? tenorInt : 0,
            start_month: form.start_month,
            updated_at: new Date().toISOString(),
          })
          .eq("id", form.id)
          .eq("user_id", userId)
          .select("*")
          .single();

        if (error) throw error;

        if (form.schedule_type === "variable") {
          await supabase
            .from("installment_custom_schedules")
            .delete()
            .eq("installment_id", form.id)
            .eq("user_id", userId);

          const rowsToInsert = Object.entries(form.variableAmounts)
            .map(([month_key, raw]) => ({
              user_id: userId,
              installment_id: form.id!,
              month_key,
              amount: Math.max(0, Math.round(Number(raw) || 0)),
            }))
            .filter((r) => r.amount > 0);

          if (rowsToInsert.length > 0) {
            const { error: schedErr } = await supabase
              .from("installment_custom_schedules")
              .insert(rowsToInsert);
            if (schedErr) throw schedErr;
          }

          setCustomSchedules((prev) => [
            ...prev.filter((s) => s.installment_id !== form.id),
            ...rowsToInsert,
          ]);
        }

        setInstallments((prev) =>
          prev.map((item) =>
            item.id === form.id ? (data as Installment) : item
          )
        );
        showToast("success", "Cicilan berhasil diperbarui.");
      } else {
        // Insert new installment
        const nextOrder =
          installments.reduce((max, i) => Math.max(max, i.sort_order), 0) + 1;

        const { data, error } = await supabase
          .from("installments")
          .insert({
            user_id: userId,
            platform: platformName,
            name: form.name.trim(),
            schedule_type: form.schedule_type,
            monthly_amount:
              form.schedule_type === "fixed" ? monthlyAmountInt : 0,
            tenor_months: form.schedule_type === "fixed" ? tenorInt : 0,
            start_month: form.start_month,
            status: "active",
            sort_order: nextOrder,
          })
          .select("*")
          .single();

        if (error) throw error;
        const created = data as Installment;

        if (form.schedule_type === "variable") {
          const rowsToInsert = Object.entries(form.variableAmounts)
            .map(([month_key, raw]) => ({
              user_id: userId,
              installment_id: created.id,
              month_key,
              amount: Math.max(0, Math.round(Number(raw) || 0)),
            }))
            .filter((r) => r.amount > 0);

          if (rowsToInsert.length > 0) {
            const { error: schedErr } = await supabase
              .from("installment_custom_schedules")
              .insert(rowsToInsert);
            if (schedErr) throw schedErr;
            setCustomSchedules((prev) => [...prev, ...rowsToInsert]);
          }
        }

        setInstallments((prev) => [...prev, created]);
        showToast("success", "Cicilan baru berhasil ditambahkan.");
      }

      setModalOpen(false);
      router.refresh();
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes("TIER_LIMIT_INSTALLMENT")
          ? "Batas Tier Free maksimal 3 cicilan aktif. Upgrade ke Pro untuk cicilan unlimited."
          : "Gagal menyimpan data cicilan.";
      showToast("error", msg);
    } finally {
      setSaving(false);
    }
  }

  function openPayModal(inst: Installment) {
    const mKey = months[0]?.key ?? "2026-12";
    const suggested = getInstallmentAmount(inst, mKey, customSchedules) || inst.monthly_amount;
    setPayTarget(inst);
    setPayMonth(mKey);
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayAmount(suggested > 0 ? String(suggested) : "");
    setPayWalletId(wallets[0]?.id ?? "");
  }

  async function handlePayItemSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!payTarget) return;
    const amt = Math.round(Number(payAmount) || 0);
    if (amt <= 0) {
      showToast("error", "Nominal pembayaran harus lebih dari Rp 0.");
      return;
    }

    setPaying(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("pay_installment_item", {
        p_installment_id: payTarget.id,
        p_month_key: payMonth,
        p_payment_date: payDate,
        p_amount: amt,
        p_wallet_id: payWalletId || null,
        p_note: `Bayar ${payTarget.name}`,
      });
      if (error) throw error;

      // Update local tenor immediately
      if (payTarget.schedule_type === "fixed") {
        setInstallments((prev) =>
          prev.map((i) => {
            if (i.id !== payTarget.id) return i;
            const nextTenor = Math.max(0, i.tenor_months - 1);
            return {
              ...i,
              tenor_months: nextTenor,
              status: nextTenor === 0 ? "paid_off" : i.status,
            };
          })
        );
      }

      setPayTarget(null);
      showToast(
        "success",
        `Pembayaran ${payTarget.name} (${formatIDR(amt)}) tercatat & sisa tenor diperbarui.`
      );
      router.refresh();
    } catch {
      showToast(
        "error",
        "Gagal mencatat pembayaran cicilan. Pastikan migrasi 8B sudah dijalankan."
      );
    } finally {
      setPaying(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("installments")
        .delete()
        .eq("id", deleteTarget.id)
        .eq("user_id", userId);

      if (error) throw error;

      setInstallments((prev) => prev.filter((i) => i.id !== deleteTarget.id));
      setCustomSchedules((prev) =>
        prev.filter((s) => s.installment_id !== deleteTarget.id)
      );
      setDeleteTarget(null);
      showToast("success", `${deleteTarget.name} berhasil dihapus.`);
      router.refresh();
    } catch {
      showToast("error", "Gagal menghapus cicilan.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <Toast toast={toast} />

      {/* Page Title Header — Matched to Stitch */}
      <div>
        <h2 className="text-xl font-bold tracking-tight text-[#00273A] sm:text-2xl">
          Master Cicilan
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
          Kelola seluruh komitmen cicilan aktif dan simulasi pelunasan
          dipercepat.
        </p>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <KpiCard
          label="Grand Total Cicilan"
          value={formatIDR(summaryStats.grandTotal)}
          subtext="Total seluruh cicilan aktif"
          icon={CreditCard}
          iconAccentClass="bg-rose-50 text-rose-600"
        />
        <KpiCard
          label="Beban Des 2026"
          value={formatIDR(summaryStats.month1Total)}
          subtext="Tagihan awal periode"
          icon={CalendarRange}
          iconAccentClass="bg-[#0F3D56]/10 text-[#0F3D56]"
        />
        <KpiCard
          label="Status Item Cicilan"
          value={`${summaryStats.activeCount} / ${installments.length} Aktif`}
          subtext="Toggle Lunas kapan saja"
          icon={CheckCircle2}
          iconAccentClass="bg-emerald-50 text-emerald-600"
        />
        <KpiCard
          label="Dana Bebas Nov 2027"
          value={`+${formatIDR(summaryStats.freedMonth12)}`}
          subtext="Penurunan beban vs Bln 1"
          icon={TrendingDown}
          iconAccentClass="bg-emerald-50 text-emerald-600"
          valueClass="text-emerald-600"
        />
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Platform Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {platforms.map((platform) => (
            <button
              key={platform}
              type="button"
              onClick={() => setSelectedPlatform(platform)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                selectedPlatform === platform
                  ? "bg-[#0F3D56] text-white shadow-sm"
                  : "border border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {platform}
            </button>
          ))}
        </div>

        {/* View Toggle & Add Button */}
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === "list"
                  ? "bg-slate-100 text-[#1E3A5F]"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Daftar</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("schedule")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === "schedule"
                  ? "bg-slate-100 text-[#1E3A5F]"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <CalendarRange className="h-3.5 w-3.5" />
              <span>Jadwal 12 Bln</span>
            </button>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D56] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0A2D40]"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Cicilan</span>
          </button>
        </div>
      </div>

      {/* View 1: Mobile Installment Cards (< md) + Desktop Table (>= md) */}
      {viewMode === "list" ? (
        <>
          {/* Mobile Installment Cards (< md) */}
          <div className="space-y-3 md:hidden">
            {filteredInstallments.length === 0 ? (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center text-sm text-slate-400 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
                Belum ada data cicilan untuk filter ini.
              </div>
            ) : (
              filteredInstallments.map((inst) => {
                const totalRemaining = getInstallmentTotalAcrossMonths(
                  inst,
                  customSchedules,
                  months
                );
                const isPaidOff = inst.status === "paid_off";

                return (
                  <div
                    key={inst.id}
                    className={`rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] ${
                      isPaidOff ? "opacity-65" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getPlatformBadgeClass(
                            inst.platform
                          )}`}
                        >
                          {inst.platform}
                        </span>
                        <p
                          className={`mt-1.5 text-sm font-bold text-slate-900 ${
                            isPaidOff ? "line-through" : ""
                          }`}
                        >
                          {inst.name}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={togglingId === inst.id}
                        onClick={() => handleToggleStatus(inst)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                          isPaidOff
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-amber-200 bg-amber-50 text-amber-700"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isPaidOff ? "bg-emerald-500" : "bg-amber-500"
                          }`}
                        />
                        {isPaidOff ? "Lunas" : "Aktif"}
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <p className="text-slate-400">Per Bulan</p>
                        <p className="font-semibold text-slate-800 tabular-nums">
                          {inst.schedule_type === "fixed"
                            ? formatIDR(inst.monthly_amount)
                            : "Variabel"}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400">Tenor</p>
                        <p className="font-semibold text-slate-700 tabular-nums">
                          {inst.schedule_type === "fixed"
                            ? `${inst.tenor_months} bln`
                            : "Kustom"}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-slate-400">Total Sisa</p>
                        <p className="font-bold text-rose-600 tabular-nums">
                          {formatIDR(totalRemaining)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-2.5">
                      {!isPaidOff && (
                        <button
                          type="button"
                          onClick={() => openPayModal(inst)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <span>Bayar 1x</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(inst)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(inst)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.04)] md:block">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F6F9FF] text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Nama Cicilan</th>
                  <th className="px-4 py-3">Platform</th>
                  <th className="px-4 py-3">Tipe</th>
                  <th className="px-4 py-3 text-right">Nominal / Bln</th>
                  <th className="px-4 py-3 text-center">Tenor</th>
                  <th className="px-4 py-3 text-right">Total Sisa</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInstallments.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-10 text-center text-sm text-slate-400"
                    >
                      Belum ada data cicilan untuk filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredInstallments.map((inst) => {
                    const totalRemaining = getInstallmentTotalAcrossMonths(
                      inst,
                      customSchedules,
                      months
                    );
                    const isPaidOff = inst.status === "paid_off";

                    return (
                      <tr
                        key={inst.id}
                        className={`transition-colors hover:bg-slate-50/80 ${
                          isPaidOff ? "bg-slate-50/50 opacity-65" : ""
                        }`}
                      >
                        <td className="px-4 py-3 font-medium text-slate-900">
                          <span className={isPaidOff ? "line-through" : ""}>
                            {inst.name}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${getPlatformBadgeClass(
                              inst.platform
                            )}`}
                          >
                            {inst.platform}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {inst.schedule_type === "fixed"
                            ? "Tenor Tetap"
                            : "Variabel"}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-slate-800 tabular-nums">
                          {inst.schedule_type === "fixed"
                            ? formatIDR(inst.monthly_amount)
                            : "Sesuai Jadwal"}
                        </td>
                        <td className="px-4 py-3 text-center text-xs text-slate-600 tabular-nums">
                          {inst.schedule_type === "fixed"
                            ? `${inst.tenor_months} bln`
                            : "Kustom"}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                          {formatIDR(totalRemaining)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            disabled={togglingId === inst.id}
                            onClick={() => handleToggleStatus(inst)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                              isPaidOff
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                : "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isPaidOff ? "bg-emerald-500" : "bg-amber-500"
                              }`}
                            />
                            {isPaidOff ? "Lunas" : "Aktif"}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {!isPaidOff && (
                              <button
                                type="button"
                                onClick={() => openPayModal(inst)}
                                className="mr-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                              >
                                Bayar 1x
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(inst)}
                              aria-label={`Edit ${inst.name}`}
                              className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#1E3A5F]"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(inst)}
                              aria-label={`Hapus ${inst.name}`}
                              className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
        </>
      ) : (
        /* View 2: 12-Month Schedule Matrix */
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <th className="sticky left-0 z-10 min-w-[130px] border-r border-slate-200 bg-slate-50 px-3 py-3 sm:min-w-[180px] sm:px-4">
                    Item Cicilan
                  </th>
                  {months.map((m) => (
                    <th
                      key={m.key}
                      className="min-w-[95px] px-2.5 py-3 text-right sm:min-w-[105px] sm:px-3"
                    >
                      {m.label}
                    </th>
                  ))}
                  <th className="min-w-[110px] border-l border-slate-200 bg-slate-100 px-2.5 py-3 text-right sm:min-w-[120px] sm:px-3">
                    Total 12 Bln
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInstallments.map((inst) => {
                  const rowTotal = getInstallmentTotalAcrossMonths(
                    inst,
                    customSchedules,
                    months
                  );
                  return (
                    <tr key={inst.id} className="hover:bg-slate-50/70">
                      <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-2.5 font-medium text-slate-900">
                        {inst.name}
                      </td>
                      {months.map((m) => {
                        const amt = getInstallmentAmount(
                          inst,
                          m.key,
                          customSchedules
                        );
                        return (
                          <td
                            key={m.key}
                            className={`px-3 py-2.5 text-right tabular-nums ${
                              amt > 0 ? "text-slate-800" : "text-slate-300"
                            }`}
                          >
                            {amt > 0 ? formatIDR(amt) : "—"}
                          </td>
                        );
                      })}
                      <td className="border-l border-slate-200 bg-slate-50 px-3 py-2.5 text-right font-semibold text-slate-900 tabular-nums">
                        {formatIDR(rowTotal)}
                      </td>
                    </tr>
                  );
                })}

                {/* Grand Total Row */}
                <tr className="border-t-2 border-slate-200 bg-[#0F3D56] font-semibold text-white">
                  <td className="sticky left-0 z-10 border-r border-white/10 bg-[#0F3D56] px-4 py-3">
                    Total ({selectedPlatform})
                  </td>
                  {months.map((m) => {
                    const monthSum = filteredInstallments.reduce(
                      (acc, inst) =>
                        acc +
                        getInstallmentAmount(inst, m.key, customSchedules),
                      0
                    );
                    return (
                      <td
                        key={m.key}
                        className="px-3 py-3 text-right tabular-nums"
                      >
                        {formatIDR(monthSum)}
                      </td>
                    );
                  })}
                  <td className="border-l border-white/10 px-3 py-3 text-right tabular-nums">
                    {formatIDR(
                      filteredInstallments.reduce(
                        (acc, inst) =>
                          acc +
                          getInstallmentTotalAcrossMonths(
                            inst,
                            customSchedules,
                            months
                          ),
                        0
                      )
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Bottom Sheet */}
      <BottomSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? "Edit Cicilan" : "Tambah Cicilan Baru"}
        maxWidthClass="md:max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Platform / Sumber Cicilan
                  </label>
                  <input
                    type="text"
                    required
                    list="platform-suggestions"
                    value={form.platform}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, platform: e.target.value }))
                    }
                    placeholder="Ketik bebas (misal: Kredivo, KPR, BCA, Shopee)"
                    className="h-10 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
                  />
                  <datalist id="platform-suggestions">
                    {platformSuggestions.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tipe Jadwal
                  </label>
                  <select
                    value={form.schedule_type}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        schedule_type: e.target
                          .value as InstallmentScheduleType,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none"
                  >
                    <option value="fixed">Tenor Tetap (Fixed)</option>
                    <option value="variable">Jadwal Kustom (Variable)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama Cicilan
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                  placeholder="Contoh: Kredivo Laptop, KPR Rumah, Shopee #1"
                  className="h-10 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
                />
              </div>

              {form.schedule_type === "fixed" ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Nominal / Bln (Rp)
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      step={1}
                      value={form.monthly_amount}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          monthly_amount: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Sisa Tenor (Bln)
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={60}
                      value={form.tenor_months}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          tenor_months: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Bulan Mulai
                    </label>
                    <select
                      value={form.start_month}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          start_month: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none"
                    >
                      {months.map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-700">
                    Nominal per Bulan (Rp)
                  </label>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {months.map((m) => (
                      <div key={m.key}>
                        <span className="mb-1 block text-[11px] text-slate-500">
                          {m.label}
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={form.variableAmounts[m.key] ?? ""}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              variableAmounts: {
                                ...prev.variableAmounts,
                                [m.key]: e.target.value,
                              },
                            }))
                          }
                          placeholder="0"
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs tabular-nums focus:border-[#1E3A5F] focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 md:flex-row md:justify-end">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-11 w-full rounded-xl border border-[#E2E8F0] px-4 text-sm font-medium text-slate-600 hover:bg-slate-50 md:w-auto"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F3D56] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[#0A2D40] disabled:opacity-60 md:h-11 md:w-auto"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Simpan</span>
                </button>
              </div>
            </form>
      </BottomSheet>

      {/* Pay Installment Item Bottom Sheet */}
      <BottomSheet
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Bayar Cicilan — ${payTarget?.name ?? ""}`}
        subtitle="Otomatis memotong dompet, mengisi Tracker, dan mengurangi sisa tenor."
      >
        <form onSubmit={handlePayItemSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tanggal Bayar
              </label>
              <input
                type="date"
                required
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Periode Bulan
              </label>
              <select
                value={payMonth}
                onChange={(e) => setPayMonth(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
              >
                {months.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {wallets.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Dompet Sumber
              </label>
              <select
                value={payWalletId}
                onChange={(e) => setPayWalletId(e.target.value)}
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

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nominal Dibayar (Rp)
            </label>
            <input
              type="number"
              inputMode="numeric"
              required
              min={1}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-base font-bold tabular-nums focus:border-[#0F3D56] focus:outline-none"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 md:flex-row md:justify-end">
            <button
              type="button"
              onClick={() => setPayTarget(null)}
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-4 text-sm font-medium text-slate-600 hover:bg-slate-50 md:w-auto"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={paying}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 md:h-11 md:w-auto"
            >
              {paying && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Konfirmasi Bayar</span>
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Hapus Cicilan?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Anda yakin ingin menghapus{" "}
              <span className="font-semibold text-slate-900">
                {deleteTarget.name}
              </span>
              ? Proyeksi 12 bulan akan otomatis diperbarui.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
