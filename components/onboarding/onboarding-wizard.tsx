"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { generateRollingMonths } from "@/lib/budget-engine";
import { formatIDR } from "@/lib/format";
import { Card } from "@/components/ui/card";
import {
  Sparkles,
  Loader2,
  ArrowRight,
  ArrowLeft,
  Wallet,
  CalendarRange,
  Database,
  Plus,
} from "lucide-react";

interface OnboardingWizardProps {
  userId: string;
}

interface OnboardingCategoryDraft {
  code: string;
  category: string;
  name: string;
  due_hint: string;
  amount: string;
  enabled: boolean;
}

const INITIAL_CATEGORIES: OnboardingCategoryDraft[] = [
  { code: "listrik_wifi", category: "Tagihan Rutin", name: "Listrik, Air & Wi-Fi", due_hint: "Tgl 20", amount: "300000", enabled: true },
  { code: "orang_tua", category: "Kewajiban", name: "Orang Tua / Keluarga", due_hint: "Awal Bulan", amount: "500000", enabled: true },
  { code: "transport", category: "Kewajiban", name: "Bensin & Transportasi", due_hint: "Mingguan", amount: "250000", enabled: true },
  { code: "makan", category: "Kebutuhan Harian", name: "Makan & Belanja Bulanan", due_hint: "Harian", amount: "1200000", enabled: true },
  { code: "pribadi", category: "Kebutuhan Harian", name: "Kebutuhan Pribadi", due_hint: "Fleksibel", amount: "250000", enabled: true },
];

export function OnboardingWizard({ userId }: OnboardingWizardProps) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [salary, setSalary] = useState("5000000");
  const [startMonth, setStartMonth] = useState(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [walletName, setWalletName] = useState("BCA Utama");
  const [walletBalance, setWalletBalance] = useState("1000000");

  // Step 3: Customizable categories
  const [categories, setCategories] =
    useState<OnboardingCategoryDraft[]>(INITIAL_CATEGORIES);
  const [customName, setCustomName] = useState("");
  const [customAmount, setCustomAmount] = useState("");

  const [loading, setLoading] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedCategories = useMemo(
    () => categories.filter((c) => c.enabled),
    [categories]
  );

  const totalRoutineSelected = useMemo(
    () =>
      selectedCategories.reduce(
        (acc, c) => acc + Math.max(0, Math.round(Number(c.amount) || 0)),
        0
      ),
    [selectedCategories]
  );

  const salaryInt = Math.max(0, Math.round(Number(salary) || 0));
  const estSavings = Math.max(0, salaryInt - totalRoutineSelected);

  function handleAddCustomCategory() {
    const trimmed = customName.trim();
    if (!trimmed) return;
    setCategories((prev) => [
      ...prev,
      {
        code: `custom_exp_${Date.now()}`,
        category: "Kebutuhan Harian",
        name: trimmed,
        due_hint: "Bulanan",
        amount: String(Math.max(0, Math.round(Number(customAmount) || 0))),
        enabled: true,
      },
    ]);
    setCustomName("");
    setCustomAmount("");
  }

  async function handleSeedDemo() {
    setSeedingDemo(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc("seed_demo_data");
      if (rpcError) throw rpcError;

      router.refresh();
    } catch {
      setError(
        "Gagal mengisi data demo. Pastikan migrasi supabase_unified_migration.sql sudah dijalankan."
      );
    } finally {
      setSeedingDemo(false);
    }
  }

  async function handleComplete(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const supabase = createClient();
      const balanceInt = Math.max(0, Math.round(Number(walletBalance) || 0));
      const months = generateRollingMonths(startMonth, 12);

      // 1. Subscription & onboarding flag
      const { error: subErr } = await supabase
        .from("user_subscriptions")
        .upsert(
          {
            user_id: userId,
            tier: "free",
            status: "active",
            onboarding_completed: true,
            default_start_month: startMonth,
          },
          { onConflict: "user_id" }
        );
      if (subErr) throw subErr;

      // 2. Initial wallet (idempotent)
      if (walletName.trim()) {
        const { count: walletCount } = await supabase
          .from("wallets")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .eq("is_archived", false);

        if ((walletCount ?? 0) === 0) {
          const { error: walErr } = await supabase.from("wallets").insert({
            user_id: userId,
            name: walletName.trim(),
            type: "bank",
            initial_balance: balanceInt,
            color: "#0F3D56",
            icon: "bank",
            is_archived: false,
          });
          if (walErr) throw walErr;
        }
      }

      // 3. 12 rolling monthly incomes
      const { error: incErr } = await supabase.from("monthly_incomes").upsert(
        months.map((m) => ({
          user_id: userId,
          month_key: m.key,
          base_salary: salaryInt,
          extra_income: 0,
        })),
        { onConflict: "user_id,month_key" }
      );
      if (incErr) throw incErr;

      // 4. Selected custom/starter budget items + system income & savings
      const { data: insertedItems, error: itemErr } = await supabase
        .from("budget_items")
        .upsert(
          [
            ...selectedCategories.map((c, idx) => ({
              user_id: userId,
              code: c.code,
              category: c.category,
              name: c.name,
              due_hint: c.due_hint,
              source_type: "manual_plan",
              linked_platform: null,
              kind: "expense",
              sort_order: idx + 1,
            })),
            {
              user_id: userId,
              code: "gaji",
              category: "Pemasukan",
              name: "Gaji Bersih",
              due_hint: "Awal Bulan",
              source_type: "auto_income",
              linked_platform: null,
              kind: "income",
              sort_order: 101,
            },
            {
              user_id: userId,
              code: "pemasukan_tambahan",
              category: "Pemasukan",
              name: "Bonus / THR / Lainnya",
              due_hint: "Fleksibel",
              source_type: "auto_income",
              linked_platform: null,
              kind: "income",
              sort_order: 102,
            },
            {
              user_id: userId,
              code: "tabungan",
              category: "Tabungan",
              name: "Setor Tabungan / Dana Darurat",
              due_hint: "Setelah Gajian",
              source_type: "auto_savings",
              linked_platform: null,
              kind: "expense",
              sort_order: 99,
            },
          ],
          { onConflict: "user_id,code" }
        )
        .select("id, code");

      if (itemErr) throw itemErr;

      // 5. Default monthly plans for 12 rolling months using user-defined amounts
      const plansToInsert = [];
      for (const item of insertedItems ?? []) {
        const chosen = selectedCategories.find((c) => c.code === item.code);
        if (!chosen) continue;
        const amt = Math.max(0, Math.round(Number(chosen.amount) || 0));
        for (const m of months) {
          plansToInsert.push({
            user_id: userId,
            budget_item_id: item.id,
            month_key: m.key,
            planned_amount: amt,
            is_saving_phase: false,
          });
        }
      }

      if (plansToInsert.length > 0) {
        const { error: planErr } = await supabase
          .from("budget_monthly_plans")
          .upsert(plansToInsert, { onConflict: "budget_item_id,month_key" });
        if (planErr) throw planErr;
      }

      router.refresh();
    } catch (err) {
      const detail = err instanceof Error ? err.message : "";
      setError(
        detail
          ? `Gagal menyelesaikan onboarding: ${detail}`
          : "Gagal menyelesaikan onboarding. Silakan coba lagi."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="mb-6 overflow-hidden border-[#0F3D56]/20 p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Setup Akun Baru • Langkah {step} dari 3</span>
          </span>
          <h2 className="mt-2 text-lg font-bold text-[#00273A]">
            Mulai Rencana Keuangan SakuNusa Anda
          </h2>
        </div>

        <button
          type="button"
          onClick={handleSeedDemo}
          disabled={seedingDemo || loading}
          className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F6F9FF] px-3.5 py-2 text-xs font-semibold text-[#0F3D56] transition-colors hover:bg-slate-100 disabled:opacity-60"
        >
          {seedingDemo ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Database className="h-3.5 w-3.5" />
          )}
          <span>Pakai Data Demo (16 Cicilan)</span>
        </button>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      <form onSubmit={handleComplete} className="mt-5">
        {step === 1 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Wallet className="h-3.5 w-3.5 text-[#0F3D56]" />
                <span>Gaji / Pemasukan Bulanan (Rp)</span>
              </label>
              <input
                type="number"
                inputMode="numeric"
                required
                min={0}
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm font-bold tabular-nums focus:border-[#0F3D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <CalendarRange className="h-3.5 w-3.5 text-[#0F3D56]" />
                <span>Bulan Mulai Proyeksi</span>
              </label>
              <input
                type="month"
                required
                value={startMonth}
                onChange={(e) => setStartMonth(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nama Dompet Utama
              </label>
              <input
                type="text"
                required
                value={walletName}
                onChange={(e) => setWalletName(e.target.value)}
                placeholder="Contoh: BCA Utama / Mandiri"
                className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Saldo Awal Saat Ini (Rp)
              </label>
              <input
                type="number"
                inputMode="numeric"
                required
                value={walletBalance}
                onChange={(e) => setWalletBalance(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm font-bold tabular-nums focus:border-[#0F3D56] focus:outline-none"
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-700">
                Pilih &amp; sesuaikan pos pengeluaran rutin bulanan Anda (opsional):
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                Total rutin:{" "}
                <strong className="text-[#0F3D56]">
                  {formatIDR(totalRoutineSelected)}
                </strong>{" "}
                • Sisa tabungan:{" "}
                <strong className="text-emerald-600">
                  {formatIDR(estSavings)}
                </strong>
              </p>
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-[#E2E8F0] bg-[#F6F9FF]/60">
              {categories.map((cat, idx) => (
                <div
                  key={cat.code}
                  className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={cat.enabled}
                      onChange={(e) =>
                        setCategories((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, enabled: e.target.checked }
                              : item
                          )
                        )
                      }
                      className="h-4 w-4 rounded border-slate-300 accent-[#0F3D56]"
                    />
                    <span
                      className={`truncate text-sm font-medium ${
                        cat.enabled
                          ? "text-slate-800"
                          : "text-slate-400 line-through"
                      }`}
                    >
                      {cat.name}
                    </span>
                  </label>

                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    disabled={!cat.enabled}
                    value={cat.amount}
                    onChange={(e) =>
                      setCategories((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, amount: e.target.value } : item
                        )
                      )
                    }
                    className="h-9 w-28 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-right text-xs font-bold tabular-nums focus:border-[#0F3D56] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 sm:w-36"
                  />
                </div>
              ))}
            </div>

            {/* Inline Add Custom Pos */}
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Tambah pos sendiri (misal: Kos/Sewa, BPJS, Gym)"
                className="h-10 flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs focus:border-[#0F3D56] focus:outline-none"
              />
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
                placeholder="Nominal / bln"
                className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold tabular-nums focus:border-[#0F3D56] focus:outline-none sm:w-36"
              />
              <button
                type="button"
                onClick={handleAddCustomCategory}
                className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-[#0F3D56] bg-white px-3.5 text-xs font-semibold text-[#0F3D56] hover:bg-[#EEF4FC]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah</span>
              </button>
            </div>
          </div>
        )}

        <div className="mt-5 flex items-center justify-between">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Kembali</span>
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D56] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A2D40]"
            >
              <span>Lanjut</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Buat Rencana Keuangan Saya</span>
            </button>
          )}
        </div>
      </form>
    </Card>
  );
}
