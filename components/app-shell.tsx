"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { PeriodSwitcher } from "@/components/ui/period-switcher";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import type { SubscriptionTier } from "@/types/budget";
import {
  LayoutDashboard,
  CalendarRange,
  CreditCard,
  CheckCircle2,
  ReceiptText,
  WalletCards,
  Tag,
  Target,
  Repeat,
  BookOpen,
  Plus,
  LogOut,
  Wallet,
  Search,
  MoreHorizontal,
  type LucideIcon,
} from "lucide-react";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
}

interface NavGroup {
  title: string;
  items: readonly NavItem[];
}

const NAV_GROUPS: readonly NavGroup[] = [
  {
    title: "Ringkasan",
    items: [
      {
        href: "/",
        label: "Dashboard",
        shortLabel: "Dashboard",
        icon: LayoutDashboard,
      },
      {
        href: "/dompet",
        label: "Dompet & Rekening",
        shortLabel: "Dompet",
        icon: WalletCards,
      },
    ],
  },
  {
    title: "Perencanaan",
    items: [
      {
        href: "/proyeksi",
        label: "Proyeksi 12 Bulan",
        shortLabel: "Proyeksi",
        icon: CalendarRange,
      },
      {
        href: "/cicilan",
        label: "Master Cicilan",
        shortLabel: "Cicilan",
        icon: CreditCard,
      },
      {
        href: "/goals",
        label: "Tujuan Tabungan",
        shortLabel: "Goals",
        icon: Target,
      },
    ],
  },
  {
    title: "Aktivitas & Realisasi",
    items: [
      {
        href: "/tracker",
        label: "Tracker Aktual",
        shortLabel: "Tracker",
        icon: CheckCircle2,
      },
      {
        href: "/log",
        label: "Log Pembayaran",
        shortLabel: "Log",
        icon: ReceiptText,
      },
      {
        href: "/rutin",
        label: "Transaksi Berulang",
        shortLabel: "Rutin",
        icon: Repeat,
      },
    ],
  },
  {
    title: "Pengaturan",
    items: [
      {
        href: "/kategori",
        label: "Kelola Kategori",
        shortLabel: "Kategori",
        icon: Tag,
      },
      {
        href: "/panduan",
        label: "Panduan Pengguna",
        shortLabel: "Panduan",
        icon: BookOpen,
      },
    ],
  },
] as const;

const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => [...g.items]);

const MOBILE_PRIMARY_HREFS = ["/", "/dompet", "/tracker", "/log", "/cicilan"];

interface AppShellProps {
  userId: string;
  userEmail: string;
  hasInitialData: boolean;
  tier?: SubscriptionTier;
  startMonth?: string;
  children: React.ReactNode;
}

export function AppShell({
  userId,
  userEmail,
  hasInitialData,
  tier = "free",
  startMonth = "2026-12",
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    ) ?? NAV_ITEMS[0];

  const userInitial = (userEmail.trim()[0] ?? "U").toUpperCase();

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const mobilePrimaryItems = NAV_ITEMS.filter((item) =>
    MOBILE_PRIMARY_HREFS.includes(item.href)
  );

  return (
    <div className="flex min-h-screen bg-[#F6F9FF]">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col justify-between border-r border-[#E2E8F0] bg-white p-5 lg:flex">
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="mb-6 flex shrink-0 items-center gap-3 px-1">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F3D56] text-white shadow-sm">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-bold leading-tight tracking-tight text-[#0F3D56]">
                SakuNusa
              </p>
              <p className="text-[11px] font-medium text-slate-400">
                Personal Fintech
              </p>
            </div>
          </div>

          <nav className="flex-1 space-y-5 overflow-y-auto pr-1">
            {NAV_GROUPS.map((group) => (
              <div key={group.title}>
                <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {group.title}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const isActive =
                      item.href === "/"
                        ? pathname === "/"
                        : pathname.startsWith(item.href);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`flex items-center gap-3 rounded-lg py-2 pr-3 text-[13px] transition-all ${
                          isActive
                            ? "border-l-4 border-[#0F3D56] bg-[#EEF4FC] pl-3 font-bold text-[#0F3D56]"
                            : "pl-4 font-medium text-slate-500 hover:bg-slate-50 hover:text-[#0F3D56]"
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-4 shrink-0 space-y-3 border-t border-slate-100 pt-4">
          <Link
            href="/log?action=new"
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#0F3D56] px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0A2D40]"
          >
            <Plus className="h-4 w-4" />
            <span>Catat Transaksi</span>
          </Link>

          <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0F3D56]/10 text-xs font-bold text-[#0F3D56]">
                {userInitial}
              </div>
              <div className="min-w-0">
                <p
                  className="truncate text-xs font-semibold text-slate-800"
                  title={userEmail}
                >
                  {userEmail.split("@")[0]}
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-600">
                  Tier {tier}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Keluar"
              aria-label="Keluar"
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col overflow-x-clip lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[#E2E8F0] bg-white/90 px-3 backdrop-blur-md sm:px-6 lg:h-16">
          <div className="flex min-w-0 items-center gap-2 lg:hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0F3D56] text-white shadow-sm">
              <Wallet className="h-4 w-4" />
            </div>
            <h1 className="truncate text-sm font-bold tracking-tight text-[#0F3D56] sm:text-base">
              {currentNav.label}
            </h1>
          </div>

          <div className="hidden items-center gap-3 lg:flex">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                readOnly
                onClick={() => router.push("/log")}
                placeholder="Cari cicilan, bulan, atau transaksi..."
                className="h-9 w-full cursor-pointer rounded-xl border border-[#E2E8F0] bg-[#F6F9FF] pl-9 pr-3 text-xs text-slate-600 placeholder:text-slate-400 focus:border-[#0F3D56] focus:outline-none"
              />
            </div>
            {hasInitialData && <PeriodSwitcher startMonth={startMonth} />}
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {hasInitialData && (
              <div className="hidden sm:block lg:hidden">
                <PeriodSwitcher startMonth={startMonth} />
              </div>
            )}

            <Link
              href="/cicilan"
              className="hidden items-center gap-1.5 rounded-xl bg-[#0F3D56] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0A2D40] lg:inline-flex"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Cicilan</span>
            </Link>

            <Link
              href="/log?action=new"
              className="inline-flex items-center gap-1 rounded-full bg-[#0F3D56] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0A2D40] lg:hidden"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Catat</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 px-3.5 py-4 pb-24 sm:px-6 sm:py-7 lg:pb-10">
          <div className="mx-auto max-w-6xl">
            {hasInitialData && (
              <div className="mb-4 flex justify-center sm:hidden">
                <PeriodSwitcher startMonth={startMonth} />
              </div>
            )}
            {!hasInitialData && <OnboardingWizard userId={userId} />}
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (5 primary + Lainnya) */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-[#E2E8F0] bg-white/95 backdrop-blur-md lg:hidden">
        <div className="grid grid-cols-6 px-0.5 pt-1.5">
          {mobilePrimaryItems.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex min-w-0 flex-col items-center justify-center gap-0.5 py-1 text-[10px] transition-colors"
              >
                <span
                  className={`flex h-7 w-9 items-center justify-center rounded-full transition-colors ${
                    isActive
                      ? "bg-[#0F3D56]/10 text-[#0F3D56]"
                      : "text-slate-400"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${
                      isActive ? "stroke-[2.25]" : "stroke-[1.75]"
                    }`}
                  />
                </span>
                <span
                  className={`max-w-full truncate px-0.5 ${
                    isActive
                      ? "font-semibold text-[#0F3D56]"
                      : "font-medium text-slate-400"
                  }`}
                >
                  {item.shortLabel}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className="flex min-w-0 flex-col items-center justify-center gap-0.5 py-1 text-[10px] transition-colors"
          >
            <span
              className={`flex h-7 w-9 items-center justify-center rounded-full ${
                pathname.startsWith("/proyeksi") ||
                pathname.startsWith("/kategori") ||
                pathname.startsWith("/goals") ||
                pathname.startsWith("/rutin")
                  ? "bg-[#0F3D56]/10 text-[#0F3D56]"
                  : "text-slate-400"
              }`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </span>
            <span className="truncate font-medium text-slate-500">Lainnya</span>
          </button>
        </div>
      </nav>

      {/* Mobile "Lainnya" Bottom Sheet */}
      <BottomSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Menu Lainnya"
        subtitle={`${userEmail} • Tier ${tier.toUpperCase()}`}
      >
        <div className="space-y-2">
          <Link
            href="/proyeksi"
            onClick={() => setMoreOpen(false)}
            className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] px-4 py-3 text-sm font-semibold text-[#0F3D56] hover:bg-slate-50"
          >
            <CalendarRange className="h-4.5 w-4.5" />
            <span>Proyeksi 12 Bulan</span>
          </Link>
          <Link
            href="/goals"
            onClick={() => setMoreOpen(false)}
            className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] px-4 py-3 text-sm font-semibold text-[#0F3D56] hover:bg-slate-50"
          >
            <Target className="h-4.5 w-4.5" />
            <span>Tujuan Tabungan (Goals)</span>
          </Link>
          <Link
            href="/rutin"
            onClick={() => setMoreOpen(false)}
            className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] px-4 py-3 text-sm font-semibold text-[#0F3D56] hover:bg-slate-50"
          >
            <Repeat className="h-4.5 w-4.5" />
            <span>Transaksi Berulang</span>
          </Link>
          <Link
            href="/kategori"
            onClick={() => setMoreOpen(false)}
            className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] px-4 py-3 text-sm font-semibold text-[#0F3D56] hover:bg-slate-50"
          >
            <Tag className="h-4.5 w-4.5" />
            <span>Kelola Kategori Budget</span>
          </Link>
          <Link
            href="/panduan"
            onClick={() => setMoreOpen(false)}
            className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] px-4 py-3 text-sm font-semibold text-[#0F3D56] hover:bg-slate-50"
          >
            <BookOpen className="h-4.5 w-4.5" />
            <span>Panduan Pengguna</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 hover:bg-rose-100"
          >
            <LogOut className="h-4.5 w-4.5" />
            <span>Keluar dari Akun</span>
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
