"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { generateRollingMonths } from "@/lib/budget-engine";
import { ChevronLeft, ChevronRight, CalendarRange, Loader2 } from "lucide-react";

interface PeriodSwitcherProps {
  startMonth: string;
}

function addMonths(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const total = y * 12 + (m - 1) + delta;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, "0")}`;
}

export function PeriodSwitcher({ startMonth }: PeriodSwitcherProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const range = generateRollingMonths(startMonth, 12);
  const label = `${range[0]?.label ?? startMonth} – ${range[range.length - 1]?.label ?? ""}`;

  async function handleShift(delta: number) {
    setBusy(true);
    try {
      const nextStart = addMonths(startMonth, delta);
      const supabase = createClient();
      const { error } = await supabase.rpc("shift_planning_period", {
        p_start: nextStart,
      });
      if (!error) {
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F6F9FF] px-1.5 py-1 text-xs font-semibold text-[#0F3D56]">
      <button
        type="button"
        disabled={busy}
        onClick={() => handleShift(-1)}
        aria-label="Geser periode 1 bulan ke belakang"
        className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white hover:text-[#0F3D56] disabled:opacity-40"
      >
        <ChevronLeft className="h-3.5 w-3.5" />
      </button>

      <span className="inline-flex items-center gap-1.5 px-1.5 tabular-nums">
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F3D56]" />
        ) : (
          <CalendarRange className="h-3.5 w-3.5 text-[#0F3D56]" />
        )}
        <span>{label}</span>
      </span>

      <button
        type="button"
        disabled={busy}
        onClick={() => handleShift(1)}
        aria-label="Geser periode 1 bulan ke depan"
        className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white hover:text-[#0F3D56] disabled:opacity-40"
      >
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
