"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getBudgetItemKind } from "@/lib/budget-engine";
import { canExportCSV } from "@/lib/feature-gates";
import { formatIDR } from "@/lib/format";
import type {
  BudgetItem,
  PaymentLog,
  PlanningMonth,
  SavingsGoal,
  SubscriptionTier,
  TransactionType,
  Wallet,
} from "@/types/budget";
import { Toast, type ToastState } from "@/components/ui/toast";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  ReceiptText,
  Loader2,
  Download,
  AlertTriangle,
  Camera,
  Image as ImageIcon,
  X,
} from "lucide-react";

interface LogPembayaranClientProps {
  userId: string;
  tier?: SubscriptionTier;
  months: readonly PlanningMonth[];
  wallets?: Wallet[];
  savingsGoals?: SavingsGoal[];
  budgetItems: BudgetItem[];
  initialLogs: PaymentLog[];
  openNewOnMount?: boolean;
  initialUncategorizedOnly?: boolean;
}

interface LogFormState {
  id: string | null;
  tx_type: TransactionType;
  payment_date: string;
  month_key: string;
  budget_item_id: string;
  wallet_id: string;
  to_wallet_id: string;
  goal_id: string;
  receipt_url: string | null;
  amount: string;
  note: string;
}

function getTodayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function LogPembayaranClient({
  userId,
  tier = "pro",
  months,
  wallets = [],
  savingsGoals = [],
  budgetItems,
  initialLogs,
  openNewOnMount = false,
  initialUncategorizedOnly = false,
}: LogPembayaranClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const actionParam = searchParams.get("action");
  const [logs, setLogs] = useState<PaymentLog[]>(initialLogs);
  const [filterMonth, setFilterMonth] = useState<string>("all");
  const [filterItemId, setFilterItemId] = useState<string>(
    initialUncategorizedOnly ? "uncategorized" : "all"
  );
  const [searchQuery, setSearchQuery] = useState<string>("");

  const expenseItems = useMemo(
    () => budgetItems.filter((i) => getBudgetItemKind(i) === "expense"),
    [budgetItems]
  );
  const incomeItems = useMemo(
    () => budgetItems.filter((i) => getBudgetItemKind(i) === "income"),
    [budgetItems]
  );

  function getMonthLabel(monthKey: string): string {
    return months.find((m) => m.key === monthKey)?.label ?? monthKey;
  }

  const [modalOpen, setModalOpen] = useState<boolean>(
    openNewOnMount || actionParam === "new"
  );

  useEffect(() => {
    if (openNewOnMount || actionParam === "new") {
      setModalOpen(true);
      router.replace("/log", { scroll: false });
    }
  }, [openNewOnMount, actionParam, router]);
  const [form, setForm] = useState<LogFormState>(() => ({
    id: null,
    tx_type: "expense",
    payment_date: getTodayISO(),
    month_key: months[0]?.key ?? "2026-12",
    budget_item_id: expenseItems[0]?.id ?? budgetItems[0]?.id ?? "",
    wallet_id: wallets[0]?.id ?? "",
    to_wallet_id: wallets[1]?.id ?? "",
    goal_id: "",
    receipt_url: null,
    amount: "",
    note: "",
  }));
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [viewingReceiptUrl, setViewingReceiptUrl] = useState<string | null>(
    null
  );
  const [loadingReceiptId, setLoadingReceiptId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PaymentLog | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  function showToast(type: "success" | "error", message: string) {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3000);
  }

  const itemById = useMemo(() => {
    const map = new Map<string, BudgetItem>();
    for (const item of budgetItems) {
      map.set(item.id, item);
    }
    return map;
  }, [budgetItems]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (filterMonth !== "all" && log.month_key !== filterMonth) return false;
      if (filterItemId === "uncategorized") {
        const txType = log.tx_type ?? "expense";
        if (txType === "transfer" || log.budget_item_id) return false;
      } else if (filterItemId !== "all" && log.budget_item_id !== filterItemId) {
        return false;
      }
      if (q) {
        const item = log.budget_item_id
          ? itemById.get(log.budget_item_id)
          : undefined;
        const hay =
          `${item?.name ?? ""} ${item?.category ?? ""} ${log.note ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, filterMonth, filterItemId, searchQuery, itemById]);

  const filteredTotal = useMemo(
    () =>
      filteredLogs.reduce(
        (acc, log) => acc + Math.round(Number(log.amount) || 0),
        0
      ),
    [filteredLogs]
  );

  function openAddModal() {
    setForm({
      id: null,
      tx_type: "expense",
      payment_date: getTodayISO(),
      month_key:
        filterMonth !== "all" ? filterMonth : (months[0]?.key ?? "2026-12"),
      budget_item_id:
        filterItemId !== "all" && filterItemId !== "uncategorized"
          ? filterItemId
          : (expenseItems[0]?.id ?? budgetItems[0]?.id ?? ""),
      wallet_id: wallets[0]?.id ?? "",
      to_wallet_id: wallets[1]?.id ?? "",
      goal_id: "",
      receipt_url: null,
      amount: "",
      note: "",
    });
    setReceiptFile(null);
    setReceiptPreview(null);
    setModalOpen(true);
  }

  function openEditModal(log: PaymentLog) {
    setForm({
      id: log.id,
      tx_type: log.tx_type ?? "expense",
      payment_date: log.payment_date,
      month_key: log.month_key,
      budget_item_id: log.budget_item_id ?? "",
      wallet_id: log.wallet_id ?? "",
      to_wallet_id: log.to_wallet_id ?? "",
      goal_id: log.goal_id ?? "",
      receipt_url: log.receipt_url ?? null,
      amount: String(log.amount),
      note: log.note ?? "",
    });
    setReceiptFile(null);
    setReceiptPreview(null);
    setModalOpen(true);
  }

  function handleFileChange(file: File | null) {
    if (!file) {
      setReceiptFile(null);
      setReceiptPreview(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast("error", "Ukuran foto maksimal 5 MB.");
      return;
    }
    setReceiptFile(file);
    setReceiptPreview(URL.createObjectURL(file));
  }

  async function handleViewReceipt(log: PaymentLog) {
    if (!log.receipt_url) return;
    setLoadingReceiptId(log.id);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.storage
        .from("receipts")
        .createSignedUrl(log.receipt_url, 300);
      if (error || !data?.signedUrl) throw error;
      setViewingReceiptUrl(data.signedUrl);
    } catch {
      showToast("error", "Gagal memuat foto bukti transaksi.");
    } finally {
      setLoadingReceiptId(null);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const amountInt = Math.round(Number(form.amount) || 0);
    if (amountInt <= 0) {
      showToast("error", "Nominal pembayaran harus lebih dari Rp 0.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();

      let uploadedReceiptPath = form.receipt_url;
      if (receiptFile) {
        const ext = receiptFile.name.split(".").pop()?.toLowerCase() || "jpg";
        const filePath = `${userId}/${Date.now()}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from("receipts")
          .upload(filePath, receiptFile, { upsert: false });
        if (uploadErr) {
          showToast(
            "error",
            "Gagal mengunggah foto. Pastikan migrasi supabase_receipts_migration.sql sudah dijalankan."
          );
          setSaving(false);
          return;
        }
        uploadedReceiptPath = filePath;
      }

      const payload = {
        tx_type: form.tx_type,
        payment_date: form.payment_date,
        month_key: form.month_key,
        budget_item_id:
          form.tx_type === "transfer" ? null : form.budget_item_id || null,
        wallet_id: form.wallet_id || null,
        to_wallet_id:
          form.tx_type === "transfer" ? form.to_wallet_id || null : null,
        goal_id: form.tx_type === "expense" ? form.goal_id || null : null,
        receipt_url: uploadedReceiptPath,
        amount: amountInt,
        note: form.note.trim() || null,
      };

      if (form.id) {
        const { data, error } = await supabase
          .from("payment_logs")
          .update(payload)
          .eq("id", form.id)
          .eq("user_id", userId)
          .select("*")
          .single();

        if (error) throw error;

        setLogs((prev) =>
          prev
            .map((item) =>
              item.id === form.id ? (data as PaymentLog) : item
            )
            .sort((a, b) => b.payment_date.localeCompare(a.payment_date))
        );
        showToast("success", "Transaksi berhasil diperbarui.");
      } else {
        const { data, error } = await supabase
          .from("payment_logs")
          .insert({
            user_id: userId,
            ...payload,
          })
          .select("*")
          .single();

        if (error) throw error;

        setLogs((prev) =>
          [data as PaymentLog, ...prev].sort((a, b) =>
            b.payment_date.localeCompare(a.payment_date)
          )
        );
        showToast("success", "Transaksi berhasil dicatat.");
      }

      setModalOpen(false);
      router.refresh();
    } catch {
      showToast("error", "Gagal menyimpan log pembayaran.");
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
        .from("payment_logs")
        .delete()
        .eq("id", deleteTarget.id)
        .eq("user_id", userId);

      if (error) throw error;

      setLogs((prev) => prev.filter((l) => l.id !== deleteTarget.id));
      setDeleteTarget(null);
      showToast("success", "Log pembayaran berhasil dihapus.");
      router.refresh();
    } catch {
      showToast("error", "Gagal menghapus log pembayaran.");
    } finally {
      setDeleting(false);
    }
  }

  function handleExportCSV() {
    if (!canExportCSV(tier)) {
      showToast(
        "error",
        "Ekspor CSV tersedia khusus untuk tier Pro."
      );
      return;
    }
    const header = [
      "Tanggal Bayar",
      "Periode Bulan",
      "Kategori",
      "Pos Tagihan",
      "Nominal",
      "Catatan",
    ];
    const rows = filteredLogs.map((log) => {
      const item = log.budget_item_id
        ? itemById.get(log.budget_item_id)
        : undefined;
      return [
        log.payment_date,
        getMonthLabel(log.month_key),
        item?.category ?? "-",
        item?.name ?? "-",
        String(log.amount),
        (log.note ?? "").replace(/"/g, '""'),
      ]
        .map((cell) => `"${cell}"`)
        .join(",");
    });

    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sakunusa-log-pembayaran-${filterMonth}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <Toast toast={toast} />

      {/* Page Title Header — Matched to Stitch */}
      <div>
        <h2 className="text-xl font-bold tracking-tight text-[#00273A] sm:text-2xl">
          Log Pembayaran
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
          Riwayat seluruh transaksi aktual lintas 12 bulan dengan filter dan
          ekspor CSV.
        </p>
      </div>

      {/* Top Summary & Filter Card */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_3px_rgba(15,61,86,0.04),0_1px_2px_rgba(15,61,86,0.02)] lg:col-span-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Periode Bulan
              </label>
              <select
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
              >
                <option value="all">Semua Bulan</option>
                {months.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Pos Tagihan
              </label>
              <select
                value={filterItemId}
                onChange={(e) => setFilterItemId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
              >
                <option value="all">Semua Pos</option>
                <option value="uncategorized">⚠ Tidak Terkategori</option>
                {budgetItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Cari Catatan / Pos
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Ketik kata kunci..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <p className="text-xs text-slate-500">
              Menampilkan{" "}
              <span className="font-semibold text-slate-800">
                {filteredLogs.length}
              </span>{" "}
              transaksi
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCSV}
                disabled={filteredLogs.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D56] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0A2D40]"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Log</span>
              </button>
            </div>
          </div>
        </div>

        {/* Filtered Total Card */}
        <div className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#0F3D56] via-[#134B69] to-[#0B2E42] p-5 text-white shadow-md">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-200">
              Total Nominal Terfilter
            </p>
            <ReceiptText className="h-4.5 w-4.5 text-slate-300" />
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight tabular-nums">
            {formatIDR(filteredTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-300">
            {filterMonth === "all"
              ? "Lintas 12 bulan"
              : `Periode ${getMonthLabel(filterMonth)}`}
          </p>
        </div>
      </div>

      {/* Mobile Mutasi Rekening List (< md) */}
      <div className="space-y-4 md:hidden">
        {filteredLogs.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center text-sm text-slate-400 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
            Belum ada log pembayaran yang sesuai filter.
          </div>
        ) : (
          Array.from(
            filteredLogs.reduce((groups, log) => {
              const list = groups.get(log.payment_date) ?? [];
              list.push(log);
              groups.set(log.payment_date, list);
              return groups;
            }, new Map<string, PaymentLog[]>())
          ).map(([dateKey, dateLogs]) => (
            <div key={dateKey} className="space-y-2">
              <p className="px-1 text-xs font-bold tracking-wide text-slate-500 tabular-nums">
                {dateKey}
              </p>
              <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
                {dateLogs.map((log) => {
                  const item = log.budget_item_id
                    ? itemById.get(log.budget_item_id)
                    : undefined;
                  return (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-3 p-3.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1E3A5F]/10 text-[#1E3A5F]">
                          <ReceiptText className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {log.tx_type === "transfer"
                              ? "Transfer antar Dompet"
                              : item?.name ?? (
                                  <span className="inline-flex items-center gap-1 text-amber-700">
                                    <AlertTriangle className="h-3.5 w-3.5" />
                                    Tidak Terkategori
                                  </span>
                                )}
                          </p>
                          <p className="truncate text-xs text-slate-400">
                            {getMonthLabel(log.month_key)}
                            {log.note ? ` • ${log.note}` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <p className="text-sm font-bold text-rose-600 tabular-nums">
                          -{formatIDR(log.amount)}
                        </p>
                        <div className="flex items-center gap-1">
                          {log.receipt_url && (
                            <button
                              type="button"
                              onClick={() => handleViewReceipt(log)}
                              aria-label="Lihat foto struk"
                              className="rounded-lg p-1 text-emerald-600 hover:bg-emerald-50"
                            >
                              {loadingReceiptId === log.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <ImageIcon className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(log)}
                            aria-label="Edit log"
                            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-[#1E3A5F]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(log)}
                            aria-label="Hapus log"
                            className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Transactions Table (>= md) */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.04)] md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F6F9FF] text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Periode</th>
                <th className="px-4 py-3">Pos Tagihan</th>
                <th className="px-4 py-3 text-right">Nominal</th>
                <th className="px-4 py-3">Catatan</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-sm text-slate-400"
                  >
                    Belum ada log pembayaran yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const item = log.budget_item_id
                    ? itemById.get(log.budget_item_id)
                    : undefined;
                  return (
                    <tr
                      key={log.id}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="px-4 py-3 text-xs font-medium text-slate-600 tabular-nums">
                        {log.payment_date}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {getMonthLabel(log.month_key)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {log.tx_type === "transfer"
                            ? "Transfer antar Dompet"
                            : item?.name ?? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                                  <AlertTriangle className="h-3 w-3" />
                                  Tidak Terkategori
                                </span>
                              )}
                        </p>
                        <p className="text-xs text-slate-400">
                          {log.tx_type === "transfer"
                            ? "Transfer"
                            : item?.category ?? "Perlu dikategorikan"}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                        {formatIDR(log.amount)}
                      </td>
                      <td className="max-w-[240px] truncate px-4 py-3 text-xs text-slate-500">
                        {log.note || "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {log.receipt_url && (
                            <button
                              type="button"
                              onClick={() => handleViewReceipt(log)}
                              title="Lihat foto bukti"
                              aria-label="Lihat foto bukti"
                              className="rounded-lg p-1.5 text-emerald-600 transition-colors hover:bg-emerald-50"
                            >
                              {loadingReceiptId === log.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <ImageIcon className="h-4 w-4" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(log)}
                            aria-label="Edit log"
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#1E3A5F]"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(log)}
                            aria-label="Hapus log"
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

      {/* Add / Edit Bottom Sheet */}
      <BottomSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? "Edit Transaksi" : "Catat Transaksi Baru"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 3-Type Transaction Tabs */}
          <div className="grid grid-cols-3 rounded-xl bg-slate-100 p-1">
            {(
              [
                { key: "expense", label: "Pengeluaran" },
                { key: "income", label: "Pemasukan" },
                { key: "transfer", label: "Transfer" },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    tx_type: t.key,
                    budget_item_id:
                      t.key === "income"
                        ? (incomeItems[0]?.id ?? "")
                        : t.key === "expense"
                          ? (expenseItems[0]?.id ?? "")
                          : "",
                  }))
                }
                className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  form.tx_type === t.key
                    ? "bg-[#0F3D56] text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tanggal Bayar
              </label>
              <input
                type="date"
                required
                value={form.payment_date}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    payment_date: e.target.value,
                  }))
                }
                className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Periode Bulan
              </label>
              <select
                required
                value={form.month_key}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    month_key: e.target.value,
                  }))
                }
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

          {form.tx_type !== "transfer" && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {form.tx_type === "income"
                  ? "Kategori Pemasukan (Wajib)"
                  : "Kategori Pengeluaran / Pos Tagihan (Wajib)"}
              </label>
              <select
                required
                value={form.budget_item_id}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    budget_item_id: e.target.value,
                  }))
                }
                className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
              >
                <option value="">-- Pilih Kategori --</option>
                {(form.tx_type === "income" ? incomeItems : expenseItems).map(
                  (item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.category})
                    </option>
                  )
                )}
              </select>
            </div>
          )}

          {wallets.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {form.tx_type === "income"
                    ? "Masuk ke Dompet"
                    : "Dompet Sumber"}
                </label>
                <select
                  value={form.wallet_id}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, wallet_id: e.target.value }))
                  }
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

              {form.tx_type === "transfer" && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Dompet Tujuan
                  </label>
                  <select
                    required
                    value={form.to_wallet_id}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        to_wallet_id: e.target.value,
                      }))
                    }
                    className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {form.tx_type === "expense" &&
            savingsGoals.length > 0 &&
            itemById.get(form.budget_item_id)?.source_type === "auto_savings" && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Alokasikan ke Tujuan Tabungan (Goal)
                </label>
                <select
                  value={form.goal_id}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, goal_id: e.target.value }))
                  }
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
              value={form.amount}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, amount: e.target.value }))
              }
              placeholder="Contoh: 250000"
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-base font-bold tracking-tight tabular-nums focus:border-[#0F3D56] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Catatan (Opsional)
            </label>
            <input
              type="text"
              value={form.note}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, note: e.target.value }))
              }
              placeholder="Contoh: Belanja mingguan supermarket"
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
            />
          </div>

          {/* Optional Receipt Photo Upload */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Foto Struk / Bukti Bayar (Opsional, maks. 5 MB)
            </label>
            {receiptPreview ? (
              <div className="relative overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F6F9FF] p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={receiptPreview}
                  alt="Preview struk"
                  className="max-h-40 w-full rounded-lg object-contain"
                />
                <button
                  type="button"
                  onClick={() => handleFileChange(null)}
                  className="absolute right-3 top-3 rounded-full bg-slate-900/70 p-1 text-white hover:bg-slate-900"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-[#F6F9FF] px-4 py-3 text-xs font-medium text-slate-600 transition-colors hover:border-[#0F3D56] hover:text-[#0F3D56]">
                <Camera className="h-4 w-4" />
                <span>
                  {form.receipt_url
                    ? "Ganti foto bukti yang tersimpan"
                    : "Pilih atau ambil foto struk"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    handleFileChange(e.target.files?.[0] ?? null)
                  }
                />
              </label>
            )}
          </div>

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

      {/* Receipt Lightbox Preview Modal */}
      {viewingReceiptUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4 backdrop-blur-xs"
          onClick={() => setViewingReceiptUrl(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-2xl overflow-hidden rounded-2xl bg-white p-3 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setViewingReceiptUrl(null)}
              aria-label="Tutup preview"
              className="absolute right-4 top-4 rounded-full bg-slate-900/70 p-1.5 text-white hover:bg-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={viewingReceiptUrl}
              alt="Foto bukti transaksi"
              className="max-h-[82vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Hapus Log Pembayaran?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Transaksi sebesar{" "}
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatIDR(deleteTarget.amount)}
              </span>{" "}
              pada {deleteTarget.payment_date} akan dihapus dan Tracker Aktual
              otomatis diperbarui.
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
