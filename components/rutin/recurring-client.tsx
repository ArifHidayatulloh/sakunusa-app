"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  getBudgetItemKind,
  getPendingRecurringTemplates,
} from "@/lib/budget-engine";
import { formatIDR } from "@/lib/format";
import type { BudgetItem, RecurringTemplate, Wallet } from "@/types/budget";
import { Card } from "@/components/ui/card";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Toast, type ToastState } from "@/components/ui/toast";
import {
  Repeat,
  Plus,
  CheckCircle2,
  Trash2,
  Loader2,
  CalendarClock,
} from "lucide-react";

interface RecurringClientProps {
  userId: string;
  currentMonthKey: string;
  currentMonthLabel: string;
  wallets: Wallet[];
  budgetItems: BudgetItem[];
  initialTemplates: RecurringTemplate[];
}

export function RecurringClient({
  userId,
  currentMonthKey,
  currentMonthLabel,
  wallets,
  budgetItems,
  initialTemplates,
}: RecurringClientProps) {
  const router = useRouter();
  const [templates, setTemplates] =
    useState<RecurringTemplate[]>(initialTemplates);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [txType, setTxType] = useState<"expense" | "income">("expense");
  const [budgetItemId, setBudgetItemId] = useState(
    () =>
      budgetItems.find((i) => getBudgetItemKind(i) === "expense")?.id ?? ""
  );
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [dayOfMonth, setDayOfMonth] = useState("1");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  function showToast(type: "success" | "error", message: string) {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3000);
  }

  const pending = useMemo(
    () => getPendingRecurringTemplates(templates, currentMonthKey),
    [templates, currentMonthKey]
  );

  const filteredItems = useMemo(
    () => budgetItems.filter((i) => getBudgetItemKind(i) === txType),
    [budgetItems, txType]
  );

  async function handleSaveTemplate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const amt = Math.round(Number(amount) || 0);
    if (amt <= 0) {
      showToast("error", "Nominal harus lebih dari Rp 0.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("recurring_templates")
        .insert({
          user_id: userId,
          name: name.trim(),
          tx_type: txType,
          budget_item_id: budgetItemId || null,
          wallet_id: walletId || null,
          amount: amt,
          day_of_month: Math.min(31, Math.max(1, Number(dayOfMonth) || 1)),
          is_active: true,
          note: note.trim() || null,
        })
        .select("*")
        .single();

      if (error) throw error;
      setTemplates((prev) => [...prev, data as RecurringTemplate]);
      setModalOpen(false);
      setName("");
      setAmount("");
      setNote("");
      showToast("success", "Template transaksi berulang ditambahkan.");
      router.refresh();
    } catch {
      showToast("error", "Gagal menyimpan template.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirm(tpl: RecurringTemplate) {
    setConfirmingId(tpl.id);
    try {
      const supabase = createClient();
      const today = new Date().toISOString().slice(0, 10);

      const { error: logErr } = await supabase.from("payment_logs").insert({
        user_id: userId,
        payment_date: today,
        month_key: currentMonthKey,
        budget_item_id: tpl.budget_item_id,
        wallet_id: tpl.wallet_id,
        tx_type: tpl.tx_type,
        amount: tpl.amount,
        note: tpl.note || `${tpl.name} (${currentMonthLabel})`,
      });
      if (logErr) throw logErr;

      const { error: updErr } = await supabase
        .from("recurring_templates")
        .update({
          last_confirmed_month: currentMonthKey,
          updated_at: new Date().toISOString(),
        })
        .eq("id", tpl.id)
        .eq("user_id", userId);
      if (updErr) throw updErr;

      setTemplates((prev) =>
        prev.map((item) =>
          item.id === tpl.id
            ? { ...item, last_confirmed_month: currentMonthKey }
            : item
        )
      );
      showToast(
        "success",
        `"${tpl.name}" sebesar ${formatIDR(tpl.amount)} berhasil dicatat.`
      );
      router.refresh();
    } catch {
      showToast("error", "Gagal mengonfirmasi transaksi berulang.");
    } finally {
      setConfirmingId(null);
    }
  }

  async function handleDelete(tpl: RecurringTemplate) {
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("recurring_templates")
        .delete()
        .eq("id", tpl.id)
        .eq("user_id", userId);
      if (error) throw error;
      setTemplates((prev) => prev.filter((item) => item.id !== tpl.id));
      showToast("success", `Template "${tpl.name}" dihapus.`);
      router.refresh();
    } catch {
      showToast("error", "Gagal menghapus template.");
    }
  }

  return (
    <div className="space-y-6">
      <Toast toast={toast} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#00273A] sm:text-2xl">
            Transaksi Berulang
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Gaji, listrik, Wi-Fi, dan langganan muncul sebagai tagihan menunggu
            konfirmasi 1-klik setiap bulan.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-[#0F3D56] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#0A2D40]"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Template</span>
        </button>
      </div>

      {/* Pending Confirmation for Current Month */}
      {pending.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/50 p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-amber-900">
            <CalendarClock className="h-4.5 w-4.5 text-amber-600" />
            <span>
              Menunggu Konfirmasi — {currentMonthLabel} ({pending.length})
            </span>
          </div>
          <div className="space-y-2">
            {pending.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/70 bg-white px-4 py-3"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {tpl.name}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    Setiap tgl {tpl.day_of_month} •{" "}
                    <strong
                      className={
                        tpl.tx_type === "income"
                          ? "text-emerald-600"
                          : "text-rose-600"
                      }
                    >
                      {tpl.tx_type === "income" ? "+" : "-"}
                      {formatIDR(tpl.amount)}
                    </strong>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={confirmingId === tpl.id}
                  onClick={() => handleConfirm(tpl)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D56] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0A2D40] disabled:opacity-60"
                >
                  {confirmingId === tpl.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>Konfirmasi &amp; Catat</span>
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* All Templates */}
      <Card className="divide-y divide-slate-100 overflow-hidden">
        {templates.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Belum ada template transaksi berulang.
          </div>
        ) : (
          templates.map((tpl) => {
            const confirmed = tpl.last_confirmed_month === currentMonthKey;
            return (
              <div
                key={tpl.id}
                className="flex items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      tpl.tx_type === "income"
                        ? "bg-emerald-50 text-emerald-600"
                        : "bg-[#EEF4FC] text-[#0F3D56]"
                    }`}
                  >
                    <Repeat className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {tpl.name}
                    </p>
                    <p className="text-xs text-slate-400 tabular-nums">
                      Tgl {tpl.day_of_month} • {formatIDR(tpl.amount)} •{" "}
                      {confirmed ? "Tercatat bulan ini" : "Belum dikonfirmasi"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(tpl)}
                  aria-label={`Hapus ${tpl.name}`}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })
        )}
      </Card>

      <BottomSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Tambah Template Berulang"
      >
        <form onSubmit={handleSaveTemplate} className="space-y-4">
          <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setTxType("expense");
                setBudgetItemId(
                  budgetItems.find((i) => getBudgetItemKind(i) === "expense")
                    ?.id ?? ""
                );
              }}
              className={`rounded-lg py-1.5 text-xs font-semibold ${
                txType === "expense"
                  ? "bg-[#0F3D56] text-white"
                  : "text-slate-600"
              }`}
            >
              Pengeluaran
            </button>
            <button
              type="button"
              onClick={() => {
                setTxType("income");
                setBudgetItemId(
                  budgetItems.find((i) => getBudgetItemKind(i) === "income")
                    ?.id ?? ""
                );
              }}
              className={`rounded-lg py-1.5 text-xs font-semibold ${
                txType === "income"
                  ? "bg-emerald-600 text-white"
                  : "text-slate-600"
              }`}
            >
              Pemasukan
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nama Tagihan / Pemasukan
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Gaji Bulanan, Wi-Fi Rumah, Spotify"
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nominal (Rp)
              </label>
              <input
                type="number"
                inputMode="numeric"
                required
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm font-bold tabular-nums focus:border-[#0F3D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tanggal (1–31)
              </label>
              <input
                type="number"
                required
                min={1}
                max={31}
                value={dayOfMonth}
                onChange={(e) => setDayOfMonth(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm tabular-nums focus:border-[#0F3D56] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Kategori
            </label>
            <select
              required
              value={budgetItemId}
              onChange={(e) => setBudgetItemId(e.target.value)}
              className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
            >
              <option value="">-- Pilih Kategori --</option>
              {filteredItems.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </div>

          {wallets.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Dompet Default
              </label>
              <select
                value={walletId}
                onChange={(e) => setWalletId(e.target.value)}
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
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F3D56] px-5 text-sm font-semibold text-white hover:bg-[#0A2D40] disabled:opacity-60 md:h-11 md:w-auto"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Simpan Template</span>
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
