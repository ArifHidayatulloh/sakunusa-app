"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { getDebtRatioBadgeClass } from "@/lib/budget-engine";
import { formatIDR } from "@/lib/format";
import type { TwelveMonthProjection } from "@/types/budget";
import {
  Wallet,
  CreditCard,
  TrendingDown,
  PiggyBank,
} from "lucide-react";

interface DashboardClientProps {
  projection: TwelveMonthProjection;
  hematRoutineSavings: number;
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
  hematRoutineSavings,
}: DashboardClientProps) {
  const month1 = projection.months[0];
  const chartData = projection.months.map((m) => ({
    label: m.label.replace(" 20", " '"),
    fullLabel: m.label,
    totalInstallments: m.totalInstallments,
    savingsAllocation: m.savingsAllocation,
    cumulativeSavings: m.cumulativeSavings,
  }));

  const kpis = [
    {
      label: "Gaji Bersih / Bulan",
      value: formatIDR(month1?.baseSalary ?? 0),
      subtext: `Total pemasukan 12 bln: ${formatIDR(projection.totals.totalIncome)}`,
      icon: Wallet,
      accent: "bg-slate-100 text-[#1E3A5F]",
    },
    {
      label: "Total Sisa Cicilan (12 Bln)",
      value: formatIDR(projection.totals.totalInstallments),
      subtext: `${month1?.activeInstallmentCount ?? 0} cicilan aktif di ${month1?.label ?? "Des 2026"}`,
      icon: CreditCard,
      accent: "bg-rose-50 text-[#C85A53]",
    },
    {
      label: "Penghematan Fase Hemat",
      value: formatIDR(hematRoutineSavings),
      subtext: "Efisiensi rutin Des 2026 – Mar 2027",
      icon: TrendingDown,
      accent: "bg-amber-50 text-amber-600",
    },
    {
      label: "Estimasi Tabungan 12 Bln",
      value: formatIDR(projection.totals.finalCumulativeSavings),
      subtext: `Rasio tabungan ${(projection.totals.overallSavingsRatio * 100).toFixed(1)}% dari pemasukan`,
      icon: PiggyBank,
      accent: "bg-emerald-50 text-[#2E7D6F]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">
                  {kpi.label}
                </p>
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-lg ${kpi.accent}`}
                >
                  <Icon className="h-4.5 w-4.5" />
                </div>
              </div>
              <p className="mt-3 text-xl font-bold tracking-tight text-slate-900 tabular-nums">
                {kpi.value}
              </p>
              <p className="mt-1 text-xs text-slate-400">{kpi.subtext}</p>
            </div>
          );
        })}
      </div>

      {/* 2 Interactive Charts (Recharts) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Chart 1: Grouped BarChart Cicilan vs Tabungan Bulanan */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-[#1E3A5F]">
              Penurunan Cicilan vs Kenaikan Tabungan Bulanan
            </h2>
            <p className="text-xs text-slate-500">
              100% sisa budget dari cicilan lunas dialokasikan ke tabungan
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={{ stroke: "#cbd5e1" }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatCompactAxis}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  width={46}
                />
                <Tooltip
                  formatter={(value: number, name: string) => [
                    formatIDR(value),
                    name,
                  ]}
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#e2e8f0",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar
                  dataKey="totalInstallments"
                  name="Total Cicilan"
                  fill="#C85A53"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="savingsAllocation"
                  name="Tabungan / Bln"
                  fill="#2E7D6F"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: AreaChart Pertumbuhan Saldo Tabungan Akumulasi */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-[#1E3A5F]">
              Pertumbuhan Saldo Tabungan Akumulasi
            </h2>
            <p className="text-xs text-slate-500">
              Proyeksi dana darurat kumulatif Des 2026 – Nov 2027
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient
                    id="navySavingsGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="5%" stopColor="#1E3A5F" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#1E3A5F" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={{ stroke: "#cbd5e1" }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatCompactAxis}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  width={46}
                />
                <Tooltip
                  formatter={(value: number) => [
                    formatIDR(value),
                    "Saldo Akumulasi",
                  ]}
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#e2e8f0",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="cumulativeSavings"
                  name="Saldo Akumulasi"
                  stroke="#1E3A5F"
                  strokeWidth={2.5}
                  fill="url(#navySavingsGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 12-Month Summary Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-bold text-[#1E3A5F]">
            Ringkasan Arus Kas 12 Bulan
          </h2>
          <p className="text-xs text-slate-500">
            Rasio Cicilan: Hijau ≤ 30% (Sehat), Kuning 30,1%–40% (Waspada),
            Merah &gt; 40% (Bahaya)
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="sticky left-0 z-10 border-r border-slate-200 bg-slate-50 px-4 py-3">
                  Bulan
                </th>
                <th className="px-3 py-3 text-center">Cicilan Aktif</th>
                <th className="px-3 py-3 text-right">Pemasukan</th>
                <th className="px-3 py-3 text-right">Total Cicilan</th>
                <th className="px-3 py-3 text-right">Rutin</th>
                <th className="px-3 py-3 text-right">Sisa / Tabungan</th>
                <th className="px-3 py-3 text-right">Saldo Akumulasi</th>
                <th className="px-4 py-3 text-center">Rasio Cicilan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {projection.months.map((m) => (
                <tr
                  key={m.monthKey}
                  className="transition-colors hover:bg-slate-50/80"
                >
                  <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-2.5 font-semibold text-slate-900">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          m.phase === "hemat"
                            ? "bg-amber-400"
                            : "bg-emerald-500"
                        }`}
                        title={
                          m.phase === "hemat"
                            ? "Fase Penghematan"
                            : "Fase Normal"
                        }
                      />
                      <span>{m.label}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-center font-medium text-slate-600 tabular-nums">
                    {m.activeInstallmentCount}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-700 tabular-nums">
                    {formatIDR(m.totalIncome)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium text-[#C85A53] tabular-nums">
                    {formatIDR(m.totalInstallments)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-700 tabular-nums">
                    {formatIDR(m.totalRoutine)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-[#2E7D6F] tabular-nums">
                    {formatIDR(m.savingsAllocation)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-[#1E3A5F] tabular-nums">
                    {formatIDR(m.cumulativeSavings)}
                  </td>
                  <td className="px-4 py-2.5 text-center">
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

              {/* Totals Footer Row */}
              <tr className="border-t-2 border-slate-200 bg-[#1E3A5F] font-bold text-white">
                <td className="sticky left-0 z-10 border-r border-white/10 bg-[#1E3A5F] px-4 py-3">
                  TOTAL 12 BLN
                </td>
                <td className="px-3 py-3 text-center text-slate-300">—</td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {formatIDR(projection.totals.totalIncome)}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {formatIDR(projection.totals.totalInstallments)}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {formatIDR(projection.totals.totalRoutine)}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {formatIDR(projection.totals.totalSavings)}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {formatIDR(projection.totals.finalCumulativeSavings)}
                </td>
                <td className="px-4 py-3 text-center tabular-nums">
                  {(projection.totals.overallDebtRatio * 100).toFixed(1)}%
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
