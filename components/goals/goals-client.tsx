"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { calculateGoalProgress } from "@/lib/budget-engine";
import { formatIDR } from "@/lib/format";
import type {
  PaymentLog,
  PlanningMonth,
  SavingsGoal,
  SavingsGoalWithProgress,
  Wallet,
} from "@/types/budget";
import { Card } from "@/components/ui/card";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Toast, type ToastState } from "@/components/ui/toast";
import {
  Target,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  Sparkles,
  PiggyBank,
} from "lucide-react";

interface GoalsClientProps {
  userId: string;
  months: readonly PlanningMonth[];
  wallets: Wallet[];
  savingsBudgetItemId: string | null;
  initialGoals: SavingsGoal[];
  initialPaymentLogs: PaymentLog[];
}

export function GoalsClient({
  userId,
  months,
  wallets,
  savingsBudgetItemId,
  initialGoals,
  initialPaymentLogs,
}: GoalsClientProps) {
  const router = useRouter();
  const [goals, setGoals] = useState<SavingsGoal[]>(initialGoals);
  const [paymentLogs, setPaymentLogs] =
    useState<PaymentLog[]>(initialPaymentLogs);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [deadlineMonth, setDeadlineMonth] = useState(
    months[months.length - 1]?.key ?? "2027-11"
  );
  const [savingGoal, setSavingGoal] = useState(false);

  const [allocateTarget, setAllocateTarget] =
    useState<SavingsGoalWithProgress | null>(null);
  const [allocAmount, setAllocAmount] = useState("");
  const [allocDate, setAllocDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [allocMonth, setAllocMonth] = useState(months[0]?.key ?? "2026-12");
  const [allocWalletId, setAllocWalletId] = useState(wallets[0]?.id ?? "");
  const [allocNote, setAllocNote] = useState("");
  const [allocating, setAllocating] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);

  function showToast(type: "success" | "error", message: string) {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3000);
  }

  const goalsWithProgress = useMemo(
    () => calculateGoalProgress(goals, paymentLogs),
    [goals, paymentLogs]
  );

  const totalSaved = useMemo(
    () => goalsWithProgress.reduce((acc, g) => acc + g.saved_amount, 0),
    [goalsWithProgress]
  );
  const totalTarget = useMemo(
    () => goalsWithProgress.reduce((acc, g) => acc + g.target_amount, 0),
    [goalsWithProgress]
  );

  function openAddGoal() {
    setEditingId(null);
    setName("");
    setTargetAmount("");
    setDeadlineMonth(months[months.length - 1]?.key ?? "2027-11");
    setGoalModalOpen(true);
  }

  function openEditGoal(g: SavingsGoal) {
    setEditingId(g.id);
    setName(g.name);
    setTargetAmount(String(g.target_amount));
    setDeadlineMonth(g.deadline_month ?? "");
    setGoalModalOpen(true);
  }

  function openAllocate(g: SavingsGoalWithProgress) {
    setAllocateTarget(g);
    setAllocAmount("");
    setAllocDate(new Date().toISOString().slice(0, 10));
    setAllocMonth(months[0]?.key ?? "2026-12");
    setAllocWalletId(wallets[0]?.id ?? "");
    setAllocNote(`Alokasi tabungan ke ${g.name}`);
  }

  async function handleSaveGoal(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const targetInt = Math.round(Number(targetAmount) || 0);
    if (targetInt <= 0) {
      showToast("error", "Target dana harus lebih dari Rp 0.");
      return;
    }

    setSavingGoal(true);
    try {
      const supabase = createClient();
      if (editingId) {
        const { data, error } = await supabase
          .from("savings_goals")
          .update({
            name: name.trim(),
            target_amount: targetInt,
            deadline_month: deadlineMonth || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingId)
          .eq("user_id", userId)
          .select("*")
          .single();

        if (error) throw error;
        setGoals((prev) =>
          prev.map((g) => (g.id === editingId ? (data as SavingsGoal) : g))
        );
        showToast("success", "Goal tabungan diperbarui.");
      } else {
        const { data, error } = await supabase
          .from("savings_goals")
          .insert({
            user_id: userId,
            name: name.trim(),
            target_amount: targetInt,
            deadline_month: deadlineMonth || null,
            color: "#10B981",
            icon: "target",
            is_completed: false,
          })
          .select("*")
          .single();

        if (error) throw error;
        setGoals((prev) => [...prev, data as SavingsGoal]);
        showToast("success", "Goal tabungan baru ditambahkan.");
      }

      setGoalModalOpen(false);
      router.refresh();
    } catch {
      showToast("error", "Gagal menyimpan goal tabungan.");
    } finally {
      setSavingGoal(false);
    }
  }

  async function handleDeleteGoal(g: SavingsGoal) {
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("savings_goals")
        .delete()
        .eq("id", g.id)
        .eq("user_id", userId);
      if (error) throw error;
      setGoals((prev) => prev.filter((item) => item.id !== g.id));
      showToast("success", `Goal "${g.name}" dihapus.`);
      router.refresh();
    } catch {
      showToast("error", "Gagal menghapus goal.");
    }
  }

  async function handleAllocateSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!allocateTarget) return;
    const amt = Math.round(Number(allocAmount) || 0);
    if (amt <= 0) {
      showToast("error", "Nominal alokasi harus lebih dari Rp 0.");
      return;
    }

    setAllocating(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("payment_logs")
        .insert({
          user_id: userId,
          payment_date: allocDate,
          month_key: allocMonth,
          budget_item_id: savingsBudgetItemId,
          wallet_id: allocWalletId || null,
          goal_id: allocateTarget.id,
          tx_type: "expense",
          amount: amt,
          note: allocNote.trim() || `Alokasi ke ${allocateTarget.name}`,
        })
        .select("*")
        .single();

      if (error) throw error;
      setPaymentLogs((prev) => [data as PaymentLog, ...prev]);
      setAllocateTarget(null);
      showToast(
        "success",
        `Berhasil mengalokasikan ${formatIDR(amt)} ke ${allocateTarget.name}.`
      );
      router.refresh();
    } catch {
      showToast("error", "Gagal mencatat alokasi dana.");
    } finally {
      setAllocating(false);
    }
  }

  return (
    <div className="space-y-6">
      <Toast toast={toast} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#00273A] sm:text-2xl">
            Tujuan Tabungan (Goals)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Alokasi dana ke setiap goal tercatat sebagai transaksi resmi dan
            otomatis memotong dompet sumber.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddGoal}
          className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-[#0F3D56] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#0A2D40]"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Goal</span>
        </button>
      </div>

      {/* Hero Total Goals */}
      <div className="rounded-2xl bg-gradient-to-br from-[#0F3D56] via-[#134B69] to-[#0B2E42] p-5 text-white shadow-md sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{goals.length} Target Aktif</span>
            </div>
            <p className="mt-3 text-xs text-slate-200">
              Total Dana Terkumpul di Goals
            </p>
            <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums sm:text-3xl">
              {formatIDR(totalSaved)}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs text-slate-300">Total Target Keseluruhan</p>
            <p className="mt-1 text-lg font-bold text-emerald-300 tabular-nums">
              {formatIDR(totalTarget)}
            </p>
          </div>
        </div>
      </div>

      {/* Goals Grid */}
      {goalsWithProgress.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-sm font-semibold text-slate-800">
            Belum ada tujuan tabungan
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Buat target seperti Dana Darurat, Liburan, atau DP Rumah lalu
            alokasikan tabungan bulanan Anda.
          </p>
          <button
            type="button"
            onClick={openAddGoal}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D56] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A2D40]"
          >
            <Plus className="h-4 w-4" />
            <span>Buat Goal Pertama</span>
          </button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {goalsWithProgress.map((g) => (
            <Card key={g.id} className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                      <Target className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {g.name}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {g.deadline_month
                          ? `Target: ${g.deadline_month}`
                          : "Tanpa tenggat"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditGoal(g)}
                      aria-label={`Edit ${g.name}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#0F3D56]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteGoal(g)}
                      aria-label={`Hapus ${g.name}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="flex items-baseline justify-between">
                    <p className="text-xl font-extrabold text-emerald-600 tabular-nums">
                      {formatIDR(g.saved_amount)}
                    </p>
                    <span className="text-xs font-bold text-[#0F3D56] tabular-nums">
                      {g.progress_pct}%
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                    dari target {formatIDR(g.target_amount)} (kurang{" "}
                    {formatIDR(g.remaining_amount)})
                  </p>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${g.progress_pct}%` }}
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => openAllocate(g)}
                className="mt-4 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F3D56] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#0A2D40]"
              >
                <PiggyBank className="h-4 w-4" />
                <span>Alokasi Dana</span>
              </button>
            </Card>
          ))}
        </div>
      )}

      {/* Add / Edit Goal Bottom Sheet */}
      <BottomSheet
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title={editingId ? "Edit Goal Tabungan" : "Tambah Goal Tabungan"}
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nama Goal
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Dana Darurat, Liburan, DP Rumah"
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Target Nominal (Rp)
              </label>
              <input
                type="number"
                inputMode="numeric"
                required
                min={1}
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="15000000"
                className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm font-bold tabular-nums focus:border-[#0F3D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Target Bulan (Opsional)
              </label>
              <input
                type="month"
                value={deadlineMonth}
                onChange={(e) => setDeadlineMonth(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 md:flex-row md:justify-end">
            <button
              type="button"
              onClick={() => setGoalModalOpen(false)}
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-4 text-sm font-medium text-slate-600 hover:bg-slate-50 md:w-auto"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingGoal}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F3D56] px-5 text-sm font-semibold text-white hover:bg-[#0A2D40] disabled:opacity-60 md:h-11 md:w-auto"
            >
              {savingGoal && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Simpan Goal</span>
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Allocate Funds Bottom Sheet */}
      <BottomSheet
        open={Boolean(allocateTarget)}
        onClose={() => setAllocateTarget(null)}
        title={`Alokasi ke ${allocateTarget?.name ?? ""}`}
        subtitle="Tercatat sebagai transaksi tabungan & memotong dompet sumber."
      >
        <form onSubmit={handleAllocateSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tanggal
              </label>
              <input
                type="date"
                required
                value={allocDate}
                onChange={(e) => setAllocDate(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Periode Bulan
              </label>
              <select
                value={allocMonth}
                onChange={(e) => setAllocMonth(e.target.value)}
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
                value={allocWalletId}
                onChange={(e) => setAllocWalletId(e.target.value)}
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
              Nominal Alokasi (Rp)
            </label>
            <input
              type="number"
              inputMode="numeric"
              required
              min={1}
              value={allocAmount}
              onChange={(e) => setAllocAmount(e.target.value)}
              placeholder="500000"
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-base font-bold tabular-nums focus:border-[#0F3D56] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Catatan
            </label>
            <input
              type="text"
              value={allocNote}
              onChange={(e) => setAllocNote(e.target.value)}
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 md:flex-row md:justify-end">
            <button
              type="button"
              onClick={() => setAllocateTarget(null)}
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-4 text-sm font-medium text-slate-600 hover:bg-slate-50 md:w-auto"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={allocating}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 md:h-11 md:w-auto"
            >
              {allocating && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Catat Alokasi</span>
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
