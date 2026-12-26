"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Database, Loader2, Sparkles, CheckCircle2 } from "lucide-react";

interface SeedDataBannerProps {
  userId: string;
}

export function SeedDataBanner({ userId }: SeedDataBannerProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seeded, setSeeded] = useState(false);

  async function handleSeed() {
    setLoading(true);
    setError(null);

    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc(
        "seed_initial_budget_data",
        {
          target_user_id: userId,
        }
      );

      if (rpcError) {
        setError(rpcError.message);
        return;
      }

      setSeeded(true);
      router.refresh();
    } catch {
      setError("Gagal mengisi data awal. Pastikan koneksi Supabase aktif.");
    } finally {
      setLoading(false);
    }
  }

  if (seeded) {
    return (
      <div className="mb-6 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm text-emerald-800">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
        <span>
          Data awal berhasil diisi! Halaman sedang diperbarui...
        </span>
      </div>
    );
  }

  return (
    <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Belum ada data anggaran di akun Anda
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
              Klik tombol di samping untuk mengisi 16 cicilan aktif, rencana 12
              bulan (Des 2026 – Nov 2027), dan 3 log pembayaran awal secara
              otomatis.
            </p>
            {error && (
              <p className="mt-2 text-xs font-medium text-rose-600">{error}</p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleSeed}
          disabled={loading}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#1E3A5F] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#152a45] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Mengisi Data...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>Seed Data Awal</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
