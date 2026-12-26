"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import {
  calculateExpenseByCategory,
  getDebtRatioBadgeClass,
} from "@/lib/budget-engine";
import { formatIDR } from "@/lib/format";
import type {
  BudgetAlert,
  BudgetItem,
  PaymentLog,
  PlanningMonth,
  PlanVsActualMonth,
  TwelveMonthProjection,
} from "@/types/budget";
import { Card } from "@/components/ui/card";
import {
  Wallet,
  CreditCard,
  PiggyBank,
  Plus,
  Download,
  TrendingUp,
  AlertCircle,
  ArrowDownCircle,
  ArrowUpCircle,
  Scale,
} from "lucide-react";

const DONUT_COLORS = [
  "#0F3D56",
  "#F43F5E",
  "#10B981",
  "#F59E0B",
  "#0EA5E9",
  "#8B5CF6",
  "#64748B",
];

interface DashboardClientProps {
  projection: TwelveMonthProjection;
  planVsActual: PlanVsActualMonth[];
  months: readonly PlanningMonth[];
  paymentLogs: PaymentLog[];
  budgetItems: BudgetItem[];
  alerts?: BudgetAlert[];
  pendingRecurringCount?: number;
  hematRoutineSavings: number;
  totalInstallmentPaid: number;
}

function formatCompactAxis(value: number): string {
  if (value === 0) return "0";
  if (Math.abs(value) >= 1_000_000) {
    const jt = value / 1_000_000;
    return `${Number.isInteger(jt) ? jt : jt.toFixed(1)}jt`;
  }
  if (Math.abs(value) >= 1_000) {
    return `${Math.round(value / 1_000)}rb`;
  }
  return String(value);
}

export function DashboardClient({
  projection,
  planVsActual,
  months,
  paymentLogs,
  budgetItems,
  alerts = [],
  pendingRecurringCount = 0,
  hematRoutineSavings,
  totalInstallmentPaid,
}: DashboardClientProps) {
  const [selectedDonutMonth, setSelectedDonutMonth] = useState<string>(
    months[0]?.key ?? "2026-12"
  );

  const month1 = projection.months[0];
  const activePva =
    planVsActual.find((p) => p.monthKey === selectedDonutMonth) ??
    planVsActual[0];

  const donutData = useMemo(
    () =>
      calculateExpenseByCategory(selectedDonutMonth, paymentLogs, budgetItems),
    [selectedDonutMonth, paymentLogs, budgetItems]
  );

  const pvaChartData = useMemo(
    () =>
      planVsActual.map((p) => ({
        label: p.label.split(" ")[0],
        plannedExpense: p.plannedExpense,
        actualExpense: p.actualExpense,
        actualIncome: p.actualIncome,
      })),
    [planVsActual]
  );
  const totalDebt12Months = projection.totals.totalInstallments;
  const remainingDebt = Math.max(0, totalDebt12Months - totalInstallmentPaid);
  const debtPaidPct =
    totalDebt12Months > 0
      ? Math.min(
          100,
          Math.round((totalInstallmentPaid / totalDebt12Months) * 100)
        )
      : 100;

  const finalSavingsMillions = (
    projection.totals.finalCumulativeSavings / 1_000_000
  ).toFixed(2);

  const chartData = projection.months.map((m) => ({
    label: m.label.split(" ")[0],
    fullLabel: m.label,
    totalInstallments: m.totalInstallments,
    savingsAllocation: m.savingsAllocation,
    cumulativeSavings: m.cumulativeSavings,
  }));

  function handleExportSummaryCSV() {
    const header = [
      "Bulan",
      "Fase",
      "Cicilan Aktif",
      "Pemasukan",
      "Total Cicilan",
      "Rutin",
      "Tabungan Bulanan",
      "Saldo Akumulasi",
      "Rasio Cicilan (%)",
    ];
    const rows = projection.months.map((m) =>
      [
        m.label,
        m.phase === "hemat" ? "Fase Hemat" : "Normal",
        String(m.activeInstallmentCount),
        String(m.totalIncome),
        String(m.totalInstallments),
        String(m.totalRoutine),
        String(m.savingsAllocation),
        String(m.cumulativeSavings),
        (m.debtRatio * 100).toFixed(1),
      ].join(",")
    );
    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sakunusa-ringkasan-12-bulan.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Page Title Header — Matched to Stitch */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#00273A] sm:text-2xl">
            Ringkasan Keuangan &amp; Pelunasan
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Proyeksi cashflow 12 bulan untuk kebebasan finansial yang terukur.
          </p>
        </div>
        <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-rose-200/80 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700">
          <AlertCircle className="h-3.5 w-3.5 text-rose-500" />
          <span>Fase Hemat: Des 2026 – Mar 2027</span>
        </div>
      </div>

      {/* In-App Alerts & Pending Recurring Strip */}
      {(alerts.length > 0 || pendingRecurringCount > 0) && (
        <div className="space-y-2">
          {pendingRecurringCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <span>
                <strong>{pendingRecurringCount} transaksi berulang</strong>{" "}
                menunggu konfirmasi untuk {month1?.label}.
              </span>
              <Link
                href="/rutin"
                className="rounded-xl bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
              >
                Konfirmasi Sekarang
              </Link>
            </div>
          )}
          {alerts.slice(0, 3).map((alert) => (
            <div
              key={alert.id}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs ${
                alert.severity === "rose"
                  ? "border-rose-200 bg-rose-50 text-rose-800"
                  : "border-amber-200 bg-amber-50/70 text-amber-800"
              }`}
            >
              <span>
                <strong>{alert.title}</strong> — {alert.message}
              </span>
              <Link
                href={alert.href}
                className="font-semibold underline underline-offset-2"
              >
                Lihat
              </Link>
            </div>
          ))}
        </div>
      )}

      {/* 1. Hero Summary Card — Responsive Mobile / Tablet / Desktop */}
      <Card className="p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12 lg:items-center">
          {/* Col 1: Soft Emerald Inner Card */}
          <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/75 p-4 md:col-span-1 lg:col-span-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <TrendingUp className="h-3.5 w-3.5" />
              <span>Estimasi Tabungan 12 Bulan</span>
            </div>
            <p className="mt-2 text-xl font-extrabold tracking-tight text-emerald-700 tabular-nums sm:text-[26px]">
              {formatIDR(projection.totals.finalCumulativeSavings)}
            </p>
            <p className="mt-1 text-[11px] font-medium text-emerald-700/70">
              Akumulasi bersih hingga Nov 2027
            </p>
          </div>

          {/* Col 2: Soft Rose Inner Card */}
          <div className="rounded-xl border border-rose-200/70 bg-rose-50/75 p-4 md:col-span-1 lg:col-span-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
              <CreditCard className="h-3.5 w-3.5" />
              <span>Sisa Cicilan Berjalan</span>
            </div>
            <p className="mt-2 text-xl font-extrabold tracking-tight text-rose-600 tabular-nums sm:text-[26px]">
              {formatIDR(remainingDebt)}
            </p>
            <p className="mt-1 text-[11px] font-medium text-rose-700/70">
              Dari total komitmen awal {formatIDR(totalDebt12Months)}
            </p>
          </div>

          {/* Col 3: Progress Pelunasan + 3 Pill Quick Actions */}
          <div className="flex flex-col justify-between gap-3.5 px-1 md:col-span-2 lg:col-span-4">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#0F3D56]">
                  Progres Pelunasan Cicilan
                </span>
                <span className="font-bold text-[#0F3D56] tabular-nums">
                  {debtPaidPct}% terbayar
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#0F3D56] transition-all duration-500"
                  style={{ width: `${debtPaidPct}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                <span className="tabular-nums">
                  Terbayar:{" "}
                  <strong className="text-slate-700">
                    {formatIDR(totalInstallmentPaid)}
                  </strong>
                </span>
                <span>Target Bebas: Des 2027</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/log?action=new"
                className="inline-flex items-center gap-1 rounded-full bg-[#0F3D56] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0A2D40]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Bayar</span>
              </Link>
              <Link
                href="/tracker"
                className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F3D56] transition-colors hover:bg-slate-50"
              >
                Tracker Bulan Ini
              </Link>
              <Link
                href="/cicilan"
                className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F3D56] transition-colors hover:bg-slate-50"
              >
                Master Cicilan
              </Link>
            </div>
          </div>
        </div>
      </Card>

      {/* 2. 4 KPI Cards — Matched to Stitch */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {/* KPI 1 */}
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">
              Gaji Bersih/Bln
            </p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EEF4FC] text-[#0F3D56]">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-base font-bold tracking-tight text-slate-900 tabular-nums sm:text-xl">
            {formatIDR(month1?.baseSalary ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Pemasukan tetap bulanan
          </p>
        </Card>

        {/* KPI 2 */}
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">
              Total Cicilan 12 Bln
            </p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <CreditCard className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-base font-bold tracking-tight text-rose-600 tabular-nums sm:text-xl">
            {formatIDR(totalDebt12Months)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Menurun bertahap tiap kuartal
          </p>
        </Card>

        {/* KPI 3 */}
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">
              Hemat Fase Hemat
            </p>
            <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-600">
              Fase Aktif
            </span>
          </div>
          <p className="mt-3 text-base font-bold tracking-tight text-slate-900 tabular-nums sm:text-xl">
            {formatIDR(hematRoutineSavings)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Efisiensi pos gaya hidup
          </p>
        </Card>

        {/* KPI 4 */}
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Rasio Tabungan</p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <PiggyBank className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-base font-bold tracking-tight text-emerald-600 tabular-nums sm:text-xl">
            {(projection.totals.overallSavingsRatio * 100).toFixed(1)}%
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Rata-rata dari gaji bersih
          </p>
        </Card>
      </section>

      {/* 2B. Realisasi vs Rencana Bulan Dipilih + Donut & Tren Aktual */}
      <section className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-[#00273A]">
              Realisasi vs Rencana (Arus Kas Aktual)
            </h3>
            <p className="text-xs text-slate-500">
              Terhubung langsung dengan transaksi Pemasukan &amp; Pengeluaran
              Anda.
            </p>
          </div>
          <select
            value={selectedDonutMonth}
            onChange={(e) => setSelectedDonutMonth(e.target.value)}
            className="h-9 w-fit rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F3D56] focus:border-[#0F3D56] focus:outline-none"
          >
            {months.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        {/* 3 Realisasi KPI Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:gap-4">
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">
                Pemasukan Diterima ({activePva?.label})
              </p>
              <ArrowDownCircle className="h-4.5 w-4.5 text-emerald-600" />
            </div>
            <p className="mt-2 text-xl font-bold text-emerald-600 tabular-nums">
              {formatIDR(activePva?.actualIncome ?? 0)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              Rencana: {formatIDR(activePva?.plannedIncome ?? 0)}
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">
                Pengeluaran Aktual ({activePva?.label})
              </p>
              <ArrowUpCircle className="h-4.5 w-4.5 text-rose-600" />
            </div>
            <p className="mt-2 text-xl font-bold text-rose-600 tabular-nums">
              {formatIDR(activePva?.actualExpense ?? 0)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              Rencana: {formatIDR(activePva?.plannedExpense ?? 0)}
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">
                Selisih Tabungan Aktual vs Rencana
              </p>
              <Scale className="h-4.5 w-4.5 text-[#0F3D56]" />
            </div>
            <p
              className={`mt-2 text-xl font-bold tabular-nums ${
                (activePva?.savingsVariance ?? 0) >= 0
                  ? "text-emerald-600"
                  : "text-rose-600"
              }`}
            >
              {(activePva?.savingsVariance ?? 0) >= 0 ? "+" : ""}
              {formatIDR(activePva?.savingsVariance ?? 0)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              Aktual: {formatIDR(activePva?.actualSavings ?? 0)} • Rencana:{" "}
              {formatIDR(activePva?.plannedSavings ?? 0)}
            </p>
          </Card>
        </div>

        {/* Plan vs Actual BarChart + Expense Donut Chart */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card className="p-5">
            <div className="mb-4">
              <h3 className="text-sm font-bold text-[#00273A]">
                Tren Pengeluaran: Rencana vs Aktual
              </h3>
              <p className="text-xs text-slate-400">
                Perbandingan target anggaran bulanan dengan realisasi tercatat
              </p>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={pvaChartData}
                  margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="#E2E8F0"
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatCompactAxis}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <Tooltip
                    formatter={(value: number, name: string) => [
                      formatIDR(value),
                      name,
                    ]}
                    contentStyle={{
                      borderRadius: "12px",
                      borderColor: "#E2E8F0",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "6px" }} />
                  <Bar
                    dataKey="plannedExpense"
                    name="Rencana"
                    fill="#94A3B8"
                    radius={[5, 5, 0, 0]}
                  />
                  <Bar
                    dataKey="actualExpense"
                    name="Aktual"
                    fill="#0F3D56"
                    radius={[5, 5, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-4">
              <h3 className="text-sm font-bold text-[#00273A]">
                Pengeluaran per Kategori ({activePva?.label})
              </h3>
              <p className="text-xs text-slate-400">
                Distribusi realisasi pengeluaran berdasarkan kategori budget
              </p>
            </div>
            {donutData.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-xs text-slate-400">
                Belum ada pengeluaran tercatat di {activePva?.label}.
              </div>
            ) : (
              <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={donutData}
                        dataKey="amount"
                        nameKey="category"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={2}
                      >
                        {donutData.map((entry, idx) => (
                          <Cell
                            key={entry.category}
                            fill={DONUT_COLORS[idx % DONUT_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: number) => formatIDR(value)}
                        contentStyle={{
                          borderRadius: "12px",
                          borderColor: "#E2E8F0",
                          fontSize: "12px",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2 text-xs">
                  {donutData.map((entry, idx) => (
                    <div
                      key={entry.category}
                      className="flex items-center justify-between gap-2"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              DONUT_COLORS[idx % DONUT_COLORS.length],
                          }}
                        />
                        <span className="truncate font-medium text-slate-700">
                          {entry.category}
                        </span>
                      </div>
                      <span className="shrink-0 font-semibold text-slate-900 tabular-nums">
                        {entry.percentage.toFixed(1)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>
      </section>

      {/* 3. Dual Recharts Grid — Matched to Stitch */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#00273A]">
                Penurunan Cicilan vs Tabungan Bulanan
              </h3>
              <p className="text-xs text-slate-400">
                Perbandingan arus keluar cicilan &amp; tabungan (dalam juta Rp)
              </p>
            </div>
          </div>
          <div className="h-64 w-full sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="#E2E8F0"
                  strokeDasharray="3 3"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatCompactAxis}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                />
                <Tooltip
                  formatter={(value: number, name: string) => [
                    formatIDR(value),
                    name,
                  ]}
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#E2E8F0",
                    boxShadow: "0 12px 28px rgba(15,61,86,0.1)",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                <Bar
                  dataKey="totalInstallments"
                  name="Cicilan"
                  fill="#F43F5E"
                  radius={[5, 5, 0, 0]}
                />
                <Bar
                  dataKey="savingsAllocation"
                  name="Tabungan"
                  fill="#10B981"
                  radius={[5, 5, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#00273A]">
                Pertumbuhan Saldo Tabungan Akumulasi
              </h3>
              <p className="text-xs text-slate-400">
                Proyeksi saldo bersih Des 2026 – Nov 2027
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 tabular-nums">
              ↗ +Rp {finalSavingsMillions} jt
            </span>
          </div>
          <div className="h-64 w-full sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
              >
                <defs>
                  <linearGradient
                    id="stitchEmeraldGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="#E2E8F0"
                  strokeDasharray="3 3"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatCompactAxis}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                />
                <Tooltip
                  formatter={(value: number) => [
                    formatIDR(value),
                    "Saldo Akumulasi",
                  ]}
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#E2E8F0",
                    boxShadow: "0 12px 28px rgba(15,61,86,0.1)",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="cumulativeSavings"
                  name="Saldo Akumulasi"
                  stroke="#059669"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "#ffffff", stroke: "#059669", strokeWidth: 2 }}
                  activeDot={{ r: 5 }}
                  fill="url(#stitchEmeraldGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </section>

      {/* 4. Ringkasan 12 Bulan Table — Matched to Stitch (with Ekspor CSV) */}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#00273A]">
              Ringkasan 12 Bulan: Des 2026 – Nov 2027
            </h3>
            <p className="text-xs text-slate-400">
              Rincian alokasi gaji, cicilan, fase pengeluaran, dan akumulasi
              tabungan.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportSummaryCSV}
            className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Ekspor CSV</span>
          </button>
        </div>

        {/* Mobile Card List (< md) */}
        <div className="divide-y divide-slate-100 md:hidden">
          {projection.months.map((m) => (
            <div key={m.monthKey} className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      m.phase === "hemat" ? "bg-amber-400" : "bg-emerald-500"
                    }`}
                  />
                  <span className="text-sm font-bold text-slate-900">
                    {m.label}
                  </span>
                </div>
                <span
                  className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${getDebtRatioBadgeClass(
                    m.debtRatio
                  )}`}
                >
                  {(m.debtRatio * 100).toFixed(1)}%
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div>
                  <p className="text-slate-400">Total Cicilan</p>
                  <p className="font-semibold text-rose-600 tabular-nums">
                    {formatIDR(m.totalInstallments)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Pengeluaran/Fase</p>
                  <p className="font-semibold text-slate-700 tabular-nums">
                    {m.phase === "hemat" ? "Hemat" : "Normal"} (
                    {formatIDR(m.totalRoutine)})
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Tabungan Bulanan</p>
                  <p className="font-semibold text-emerald-600 tabular-nums">
                    +{formatIDR(m.savingsAllocation)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Saldo Akumulasi</p>
                  <p className="font-bold text-[#0F3D56] tabular-nums">
                    {formatIDR(m.cumulativeSavings)}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table (>= md) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F6F9FF] text-xs font-semibold text-slate-500">
                <th className="px-5 py-3">Bulan</th>
                <th className="px-4 py-3 text-right">Gaji Bersih</th>
                <th className="px-4 py-3 text-right">Total Cicilan</th>
                <th className="px-4 py-3">Pengeluaran/Fase</th>
                <th className="px-4 py-3 text-right">Tabungan Bulanan</th>
                <th className="px-4 py-3 text-right">Saldo Akumulasi</th>
                <th className="px-5 py-3 text-center">Rasio Cicilan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {projection.months.map((m) => (
                <tr
                  key={m.monthKey}
                  className="transition-colors hover:bg-slate-50/80"
                >
                  <td className="px-5 py-3 font-semibold text-slate-900">
                    {m.label}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600 tabular-nums">
                    {formatIDR(m.totalIncome)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-rose-600 tabular-nums">
                    {formatIDR(m.totalInstallments)}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">
                    {m.phase === "hemat" ? "Fase Hemat" : "Normal"} (
                    {formatIDR(m.totalRoutine)})
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-emerald-600 tabular-nums">
                    +{formatIDR(m.savingsAllocation)}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-slate-900 tabular-nums">
                    {formatIDR(m.cumulativeSavings)}
                  </td>
                  <td className="px-5 py-3 text-center">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${getDebtRatioBadgeClass(
                        m.debtRatio
                      )}`}
                    >
                      {(m.debtRatio * 100).toFixed(1)}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
