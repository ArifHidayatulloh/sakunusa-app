"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  PLANNING_MONTHS,
  getInstallmentAmount,
  getInstallmentTotalAcrossMonths,
} from "@/lib/budget-engine";
import { formatIDR } from "@/lib/format";
import type {
  Installment,
  InstallmentCustomSchedule,
  InstallmentScheduleType,
} from "@/types/budget";
import {
  Plus,
  Pencil,
  Trash2,
  CreditCard,
  CheckCircle2,
  CalendarRange,
  List,
  X,
  Loader2,
  TrendingDown,
} from "lucide-react";

const DEFAULT_PLATFORMS = ["Shopee", "GoPay", "SPayLater"] as const;

interface MasterCicilanClientProps {
  userId: string;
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

function createEmptyForm(): FormState {
  return {
    id: null,
    platform: "Shopee",
    name: "",
    schedule_type: "fixed",
    monthly_amount: "",
    tenor_months: "6",
    start_month: "2026-12",
    variableAmounts: {},
  };
}

function getPlatformBadgeClass(platform: string): string {
  if (platform === "Shopee") {
    return "bg-orange-50 text-orange-700 border-orange-200";
  }
  if (platform === "GoPay") {
    return "bg-sky-50 text-sky-700 border-sky-200";
  }
  if (platform === "SPayLater") {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  return "bg-slate-100 text-slate-700 border-slate-200";
}

export function MasterCicilanClient({
  userId,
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
  const [form, setForm] = useState<FormState>(createEmptyForm);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Installment | null>(null);
  const [deleting, setDeleting] = useState(false);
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

  const platforms = useMemo(() => {
    const set = new Set<string>(DEFAULT_PLATFORMS);
    for (const inst of installments) {
      set.add(inst.platform);
    }
    return ["Semua", ...Array.from(set)];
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
      const total = getInstallmentTotalAcrossMonths(inst, customSchedules);
      grandTotal += total;
      const m1 = getInstallmentAmount(inst, PLANNING_MONTHS[0].key, customSchedules);
      const m12 = getInstallmentAmount(
        inst,
        PLANNING_MONTHS[PLANNING_MONTHS.length - 1].key,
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
  }, [installments, customSchedules]);

  function openAddModal() {
    setForm(createEmptyForm());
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
            platform: form.platform.trim(),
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
            platform: form.platform.trim(),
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
    } catch {
      showToast("error", "Gagal menyimpan data cicilan.");
    } finally {
      setSaving(false);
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

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">
              Grand Total Cicilan (12 Bln)
            </p>
            <CreditCard className="h-4.5 w-4.5 text-[#C85A53]" />
          </div>
          <p className="mt-2.5 text-xl font-bold text-slate-900 tabular-nums">
            {formatIDR(summaryStats.grandTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Total seluruh cicilan aktif
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">
              Beban Bulan 1 (Des 2026)
            </p>
            <CalendarRange className="h-4.5 w-4.5 text-[#1E3A5F]" />
          </div>
          <p className="mt-2.5 text-xl font-bold text-slate-900 tabular-nums">
            {formatIDR(summaryStats.month1Total)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Tagihan awal periode perencanaan
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">
              Status Item Cicilan
            </p>
            <CheckCircle2 className="h-4.5 w-4.5 text-[#2E7D6F]" />
          </div>
          <p className="mt-2.5 text-xl font-bold text-slate-900 tabular-nums">
            {summaryStats.activeCount} / {installments.length} Aktif
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Toggle ke Lunas untuk pelunasan dipercepat
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">
              Dana Bebas di Nov 2027
            </p>
            <TrendingDown className="h-4.5 w-4.5 text-[#2E7D6F]" />
          </div>
          <p className="mt-2.5 text-xl font-bold text-[#2E7D6F] tabular-nums">
            +{formatIDR(summaryStats.freedMonth12)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Penurunan beban vs Bulan 1
          </p>
        </div>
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
                  ? "bg-[#1E3A5F] text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#152a45]"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Cicilan</span>
          </button>
        </div>
      </div>

      {/* View 1: List Table */}
      {viewMode === "list" ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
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
                      customSchedules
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
      ) : (
        /* View 2: 12-Month Schedule Matrix */
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <th className="sticky left-0 z-10 min-w-[180px] border-r border-slate-200 bg-slate-50 px-4 py-3">
                    Item Cicilan
                  </th>
                  {PLANNING_MONTHS.map((m) => (
                    <th
                      key={m.key}
                      className="min-w-[105px] px-3 py-3 text-right"
                    >
                      {m.label}
                    </th>
                  ))}
                  <th className="min-w-[120px] border-l border-slate-200 bg-slate-100 px-3 py-3 text-right">
                    Total 12 Bln
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInstallments.map((inst) => {
                  const rowTotal = getInstallmentTotalAcrossMonths(
                    inst,
                    customSchedules
                  );
                  return (
                    <tr key={inst.id} className="hover:bg-slate-50/70">
                      <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-2.5 font-medium text-slate-900">
                        {inst.name}
                      </td>
                      {PLANNING_MONTHS.map((m) => {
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
                <tr className="border-t-2 border-slate-200 bg-[#1E3A5F] font-semibold text-white">
                  <td className="sticky left-0 z-10 border-r border-white/10 bg-[#1E3A5F] px-4 py-3">
                    Total ({selectedPlatform})
                  </td>
                  {PLANNING_MONTHS.map((m) => {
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
                            customSchedules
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

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#1E3A5F]">
                {form.id ? "Edit Cicilan" : "Tambah Cicilan Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Platform
                  </label>
                  <select
                    value={form.platform}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, platform: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none"
                  >
                    <option value="Shopee">Shopee</option>
                    <option value="GoPay">GoPay</option>
                    <option value="SPayLater">SPayLater</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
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
                  placeholder="Contoh: Shopee #14"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none"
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
                      {PLANNING_MONTHS.map((m) => (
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
                    {PLANNING_MONTHS.map((m) => (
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

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A5F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#152a45] disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Simpan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
