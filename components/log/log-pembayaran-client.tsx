"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PLANNING_MONTHS } from "@/lib/budget-engine";
import { formatIDR } from "@/lib/format";
import type { BudgetItem, PaymentLog } from "@/types/budget";
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  ReceiptText,
  X,
  Loader2,
  Download,
} from "lucide-react";

interface LogPembayaranClientProps {
  userId: string;
  budgetItems: BudgetItem[];
  initialLogs: PaymentLog[];
  openNewOnMount?: boolean;
}

interface LogFormState {
  id: string | null;
  payment_date: string;
  month_key: string;
  budget_item_id: string;
  amount: string;
  note: string;
}

function getTodayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function getMonthLabel(monthKey: string): string {
  return PLANNING_MONTHS.find((m) => m.key === monthKey)?.label ?? monthKey;
}

export function LogPembayaranClient({
  userId,
  budgetItems,
  initialLogs,
  openNewOnMount = false,
}: LogPembayaranClientProps) {
  const router = useRouter();
  const [logs, setLogs] = useState<PaymentLog[]>(initialLogs);
  const [filterMonth, setFilterMonth] = useState<string>("all");
  const [filterItemId, setFilterItemId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [modalOpen, setModalOpen] = useState<boolean>(openNewOnMount);
  const [form, setForm] = useState<LogFormState>(() => ({
    id: null,
    payment_date: getTodayISO(),
    month_key: PLANNING_MONTHS[0].key,
    budget_item_id: budgetItems[0]?.id ?? "",
    amount: "",
    note: "",
  }));
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PaymentLog | null>(null);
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
      if (filterItemId !== "all" && log.budget_item_id !== filterItemId)
        return false;
      if (q) {
        const item = itemById.get(log.budget_item_id);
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
      payment_date: getTodayISO(),
      month_key:
        filterMonth !== "all" ? filterMonth : PLANNING_MONTHS[0].key,
      budget_item_id:
        filterItemId !== "all" ? filterItemId : (budgetItems[0]?.id ?? ""),
      amount: "",
      note: "",
    });
    setModalOpen(true);
  }

  function openEditModal(log: PaymentLog) {
    setForm({
      id: log.id,
      payment_date: log.payment_date,
      month_key: log.month_key,
      budget_item_id: log.budget_item_id,
      amount: String(log.amount),
      note: log.note ?? "",
    });
    setModalOpen(true);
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

      if (form.id) {
        const { data, error } = await supabase
          .from("payment_logs")
          .update({
            payment_date: form.payment_date,
            month_key: form.month_key,
            budget_item_id: form.budget_item_id,
            amount: amountInt,
            note: form.note.trim() || null,
          })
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
        showToast("success", "Log pembayaran berhasil diperbarui.");
      } else {
        const { data, error } = await supabase
          .from("payment_logs")
          .insert({
            user_id: userId,
            payment_date: form.payment_date,
            month_key: form.month_key,
            budget_item_id: form.budget_item_id,
            amount: amountInt,
            note: form.note.trim() || null,
          })
          .select("*")
          .single();

        if (error) throw error;

        setLogs((prev) =>
          [data as PaymentLog, ...prev].sort((a, b) =>
            b.payment_date.localeCompare(a.payment_date)
          )
        );
        showToast("success", "Pembayaran berhasil dicatat.");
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
    const header = [
      "Tanggal Bayar",
      "Periode Bulan",
      "Kategori",
      "Pos Tagihan",
      "Nominal",
      "Catatan",
    ];
    const rows = filteredLogs.map((log) => {
      const item = itemById.get(log.budget_item_id);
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

      {/* Top Summary & Filter Card */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-3">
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
                {PLANNING_MONTHS.map((m) => (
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#152a45]"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Log</span>
              </button>
            </div>
          </div>
        </div>

        {/* Filtered Total Card */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-[#1E3A5F] p-5 text-white shadow-sm">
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

      {/* Transactions Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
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
                  const item = itemById.get(log.budget_item_id);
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
                          {item?.name ?? "Pos tidak ditemukan"}
                        </p>
                        <p className="text-xs text-slate-400">
                          {item?.category ?? "-"}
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

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#1E3A5F]">
                {form.id ? "Edit Log Pembayaran" : "Catat Pembayaran Baru"}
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
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none"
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

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Pos Tagihan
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
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none"
                >
                  {budgetItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.category})
                    </option>
                  ))}
                </select>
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
                  value={form.amount}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, amount: e.target.value }))
                  }
                  placeholder="Contoh: 250000"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-[#1E3A5F] focus:outline-none"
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
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>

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
