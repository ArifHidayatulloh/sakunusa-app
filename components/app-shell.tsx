"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { SeedDataBanner } from "@/components/seed-data-banner";
import {
  LayoutDashboard,
  CalendarRange,
  CreditCard,
  CheckCircle2,
  ReceiptText,
  Plus,
  LogOut,
  Wallet,
} from "lucide-react";

const NAV_ITEMS = [
  {
    href: "/",
    label: "Dashboard",
    shortLabel: "Dashboard",
    icon: LayoutDashboard,
  },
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
] as const;

interface AppShellProps {
  userId: string;
  userEmail: string;
  hasInitialData: boolean;
  children: React.ReactNode;
}

export function AppShell({
  userId,
  userEmail,
  hasInitialData,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    ) ?? NAV_ITEMS[0];

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-[#1E3A5F] text-white lg:flex">
        {/* Brand */}
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <p className="text-base font-bold leading-tight tracking-tight">
              SakuNusa
            </p>
            <p className="text-[11px] text-slate-300">Budget &amp; Debt Planner</p>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-white text-[#1E3A5F] shadow-sm"
                    : "text-slate-200 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* User & Logout */}
        <div className="border-t border-white/10 p-4">
          <p className="truncate px-2 text-xs text-slate-300" title={userEmail}>
            {userEmail}
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        {/* Top Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1E3A5F] text-white lg:hidden">
              <Wallet className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#1E3A5F] sm:text-lg">
                {currentNav.label}
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                Periode Perencanaan: Des 2026 – Nov 2027
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/log?action=new"
              className="hidden items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#152a45] sm:inline-flex"
            >
              <Plus className="h-4 w-4" />
              <span>Catat Pembayaran</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Keluar"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:hidden"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-4 py-6 pb-24 sm:px-6 lg:pb-8">
          <div className="mx-auto max-w-7xl">
            {!hasInitialData && <SeedDataBanner userId={userId} />}
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Floating Action Button */}
      <Link
        href="/log?action=new"
        aria-label="Catat Pembayaran"
        className="fixed bottom-20 right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-[#1E3A5F] text-white shadow-lg transition-transform active:scale-95 lg:hidden"
      >
        <Plus className="h-6 w-6" />
      </Link>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white lg:hidden">
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? "text-[#1E3A5F]"
                    : "text-slate-400 hover:text-slate-600"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${
                    isActive ? "stroke-[2.25]" : "stroke-[1.75]"
                  }`}
                />
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
