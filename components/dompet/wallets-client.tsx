"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { calculateWalletBalances } from "@/lib/budget-engine";
import { canAddWallet, getTierLimits } from "@/lib/feature-gates";
import { formatIDR } from "@/lib/format";
import type {
  PaymentLog,
  SubscriptionTier,
  Wallet,
  WalletType,
} from "@/types/budget";
import { Card } from "@/components/ui/card";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Toast, type ToastState } from "@/components/ui/toast";
import {
  Plus,
  ArrowLeftRight,
  Landmark,
  Smartphone,
  Banknote,
  TrendingUp,
  Pencil,
  Trash2,
  Loader2,
  Lock,
} from "lucide-react";

interface WalletsClientProps {
  userId: string;
  tier: SubscriptionTier;
  initialWallets: Wallet[];
  initialTransactions: PaymentLog[];
}

const WALLET_TYPE_META: Record<
  WalletType,
  { label: string; icon: typeof Landmark; badge: string }
> = {
  bank: {
    label: "Rekening Bank",
    icon: Landmark,
    badge: "bg-[#EEF4FC] text-[#0F3D56]",
  },
  ewallet: {
    label: "E-Wallet",
    icon: Smartphone,
    badge: "bg-sky-50 text-sky-700",
  },
  cash: {
    label: "Tunai / Cash",
    icon: Banknote,
    badge: "bg-emerald-50 text-emerald-700",
  },
  investment: {
    label: "Tabungan / Investasi",
    icon: TrendingUp,
    badge: "bg-amber-50 text-amber-700",
  },
};

export function WalletsClient({
  userId,
  tier,
  initialWallets,
  initialTransactions,
}: WalletsClientProps) {
  const router = useRouter();
  const [wallets, setWallets] = useState<Wallet[]>(initialWallets);
  const [transactions, setTransactions] =
    useState<PaymentLog[]>(initialTransactions);

  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<WalletType>("bank");
  const [initialBalance, setInitialBalance] = useState("0");
  const [saving, setSaving] = useState(false);

  const [transferOpen, setTransferOpen] = useState(false);
  const [fromWalletId, setFromWalletId] = useState("");
  const [toWalletId, setToWalletId] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferDate, setTransferDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [transferNote, setTransferNote] = useState("");
  const [transferring, setTransferring] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);

  function showToast(toastType: "success" | "error", message: string) {
    setToast({ type: toastType, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3000);
  }

  const walletsWithBalance = useMemo(
    () => calculateWalletBalances(wallets, transactions),
    [wallets, transactions]
  );

  const totalLiquidity = useMemo(
    () =>
      walletsWithBalance.reduce((acc, w) => acc + w.current_balance, 0),
    [walletsWithBalance]
  );

  const limits = getTierLimits(tier);
  const allowedToAdd = canAddWallet(tier, wallets.length);

  function openAddWallet() {
    if (!allowedToAdd) {
      showToast(
        "error",
        `Tier Free maksimal ${limits.maxWallets} dompet. Upgrade ke Pro untuk dompet unlimited.`
      );
      return;
    }
    setEditingId(null);
    setName("");
    setType("bank");
    setInitialBalance("0");
    setWalletModalOpen(true);
  }

  function openEditWallet(w: Wallet) {
    setEditingId(w.id);
    setName(w.name);
    setType(w.type);
    setInitialBalance(String(w.initial_balance));
    setWalletModalOpen(true);
  }

  function openTransfer() {
    if (wallets.length < 2) {
      showToast("error", "Tambahkan minimal 2 dompet untuk melakukan transfer.");
      return;
    }
    setFromWalletId(wallets[0]?.id ?? "");
    setToWalletId(wallets[1]?.id ?? "");
    setTransferAmount("");
    setTransferDate(new Date().toISOString().slice(0, 10));
    setTransferNote("Transfer antar dompet");
    setTransferOpen(true);
  }

  async function handleSaveWallet(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    try {
      const supabase = createClient();
      const balInt = Math.round(Number(initialBalance) || 0);

      if (editingId) {
        const { data, error } = await supabase
          .from("wallets")
          .update({
            name: name.trim(),
            type,
            initial_balance: balInt,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingId)
          .eq("user_id", userId)
          .select("*")
          .single();

        if (error) throw error;
        setWallets((prev) =>
          prev.map((w) => (w.id === editingId ? (data as Wallet) : w))
        );
        showToast("success", "Dompet berhasil diperbarui.");
      } else {
        const { data, error } = await supabase
          .from("wallets")
          .insert({
            user_id: userId,
            name: name.trim(),
            type,
            initial_balance: balInt,
            color: "#0F3D56",
            icon: type,
            is_archived: false,
          })
          .select("*")
          .single();

        if (error) throw error;
        setWallets((prev) => [...prev, data as Wallet]);
        showToast("success", "Dompet baru berhasil ditambahkan.");
      }

      setWalletModalOpen(false);
      router.refresh();
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes("TIER_LIMIT_WALLET")
          ? "Batas Tier Free maksimal 2 dompet aktif. Upgrade ke Pro untuk dompet unlimited."
          : "Gagal menyimpan dompet.";
      showToast("error", msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteWallet(w: Wallet) {
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("wallets")
        .update({ is_archived: true })
        .eq("id", w.id)
        .eq("user_id", userId);

      if (error) throw error;
      setWallets((prev) => prev.filter((item) => item.id !== w.id));
      showToast("success", `Dompet ${w.name} diarsipkan.`);
      router.refresh();
    } catch {
      showToast("error", "Gagal menghapus dompet.");
    }
  }

  async function handleTransferSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const amt = Math.round(Number(transferAmount) || 0);
    if (amt <= 0) {
      showToast("error", "Nominal transfer harus lebih dari Rp 0.");
      return;
    }
    if (fromWalletId === toWalletId) {
      showToast("error", "Dompet sumber dan tujuan harus berbeda.");
      return;
    }

    setTransferring(true);
    try {
      const supabase = createClient();
      const monthKey = transferDate.slice(0, 7);
      const { data, error } = await supabase
        .from("payment_logs")
        .insert({
          user_id: userId,
          payment_date: transferDate,
          month_key: monthKey,
          budget_item_id: null,
          amount: amt,
          tx_type: "transfer",
          wallet_id: fromWalletId,
          to_wallet_id: toWalletId,
          note: transferNote.trim() || "Transfer antar dompet",
        })
        .select("*")
        .single();

      if (error) throw error;
      setTransactions((prev) => [data as PaymentLog, ...prev]);
      setTransferOpen(false);
      showToast("success", `Transfer ${formatIDR(amt)} berhasil dicatat.`);
      router.refresh();
    } catch {
      showToast("error", "Gagal mencatat transfer.");
    } finally {
      setTransferring(false);
    }
  }

  return (
    <div className="space-y-6">
      <Toast toast={toast} />

      {/* Page Title */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#00273A] sm:text-2xl">
            Dompet &amp; Rekening
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Saldo otomatis terpotong &amp; bertambah dari setiap transaksi di
            Expense Tracker.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openTransfer}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F3D56] shadow-sm transition-colors hover:bg-slate-50"
          >
            <ArrowLeftRight className="h-4 w-4" />
            <span>Transfer</span>
          </button>
          <button
            type="button"
            onClick={openAddWallet}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D56] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0A2D40]"
          >
            {allowedToAdd ? (
              <Plus className="h-4 w-4" />
            ) : (
              <Lock className="h-3.5 w-3.5" />
            )}
            <span>Tambah Dompet</span>
          </button>
        </div>
      </div>

      {/* Total Liquidity Hero Card */}
      <div className="rounded-2xl bg-gradient-to-br from-[#0F3D56] via-[#134B69] to-[#0B2E42] p-5 text-white shadow-md sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-slate-200">
              Total Saldo Likuiditas ({wallets.length} Dompet Aktif)
            </p>
            <p className="mt-1.5 text-2xl font-extrabold tracking-tight tabular-nums sm:text-3xl">
              {formatIDR(totalLiquidity)}
            </p>
          </div>
          <span className="inline-flex w-fit items-center rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            Tier {tier.toUpperCase()} •{" "}
            {tier === "pro"
              ? "Unlimited Dompet"
              : `${wallets.length}/${limits.maxWallets} Dompet`}
          </span>
        </div>
      </div>

      {/* Wallet Cards Grid */}
      {walletsWithBalance.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-sm font-semibold text-slate-800">
            Belum ada dompet yang ditambahkan
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Tambahkan rekening bank, e-wallet, atau kas tunai agar saldo
            terlacak otomatis.
          </p>
          <button
            type="button"
            onClick={openAddWallet}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D56] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A2D40]"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Dompet Pertama</span>
          </button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {walletsWithBalance.map((w) => {
            const meta = WALLET_TYPE_META[w.type] ?? WALLET_TYPE_META.bank;
            const Icon = meta.icon;
            return (
              <Card key={w.id} className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${meta.badge}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {w.name}
                      </p>
                      <p className="text-[11px] font-medium text-slate-400">
                        {meta.label}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditWallet(w)}
                      aria-label={`Edit ${w.name}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#0F3D56]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteWallet(w)}
                      aria-label={`Hapus ${w.name}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="mt-4 text-2xl font-extrabold tracking-tight text-[#0F3D56] tabular-nums">
                  {formatIDR(w.current_balance)}
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-[11px]">
                  <div>
                    <p className="text-slate-400">Total Masuk</p>
                    <p className="font-semibold text-emerald-600 tabular-nums">
                      +{formatIDR(w.total_inflow)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-slate-400">Total Keluar</p>
                    <p className="font-semibold text-rose-600 tabular-nums">
                      -{formatIDR(w.total_outflow)}
                    </p>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Wallet Bottom Sheet */}
      <BottomSheet
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        title={editingId ? "Edit Dompet" : "Tambah Dompet Baru"}
      >
        <form onSubmit={handleSaveWallet} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nama Dompet / Rekening
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: BCA Utama, GoPay, Cash"
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tipe Dompet
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as WalletType)}
              className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
            >
              <option value="bank">Rekening Bank</option>
              <option value="ewallet">E-Wallet</option>
              <option value="cash">Tunai / Cash</option>
              <option value="investment">Tabungan / Investasi</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Saldo Awal (Rp)
            </label>
            <input
              type="number"
              inputMode="numeric"
              required
              value={initialBalance}
              onChange={(e) => setInitialBalance(e.target.value)}
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-base font-bold tabular-nums focus:border-[#0F3D56] focus:outline-none"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 md:flex-row md:justify-end">
            <button
              type="button"
              onClick={() => setWalletModalOpen(false)}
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
              <span>Simpan Dompet</span>
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Transfer Between Wallets Bottom Sheet */}
      <BottomSheet
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title="Transfer antar Dompet"
        subtitle="Memindahkan saldo tanpa mempengaruhi total pengeluaran bulanan."
      >
        <form onSubmit={handleTransferSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Dari Dompet
              </label>
              <select
                required
                value={fromWalletId}
                onChange={(e) => setFromWalletId(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Ke Dompet
              </label>
              <select
                required
                value={toWalletId}
                onChange={(e) => setToWalletId(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tanggal
              </label>
              <input
                type="date"
                required
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nominal (Rp)
              </label>
              <input
                type="number"
                inputMode="numeric"
                required
                min={1}
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder="500000"
                className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-base font-bold tabular-nums focus:border-[#0F3D56] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Catatan
            </label>
            <input
              type="text"
              value={transferNote}
              onChange={(e) => setTransferNote(e.target.value)}
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 md:flex-row md:justify-end">
            <button
              type="button"
              onClick={() => setTransferOpen(false)}
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-4 text-sm font-medium text-slate-600 hover:bg-slate-50 md:w-auto"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={transferring}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F3D56] px-5 text-sm font-semibold text-white hover:bg-[#0A2D40] disabled:opacity-60 md:h-11 md:w-auto"
            >
              {transferring && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Catat Transfer</span>
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
