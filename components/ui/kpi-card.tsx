import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";

interface KpiCardProps {
  label: string;
  value: string;
  subtext?: string;
  icon: LucideIcon;
  iconAccentClass?: string;
  valueClass?: string;
}

export function KpiCard({
  label,
  value,
  subtext,
  icon: Icon,
  iconAccentClass = "bg-[#0F3D56]/10 text-[#0F3D56]",
  valueClass = "text-slate-900",
}: KpiCardProps) {
  return (
    <Card className="p-4 transition-shadow hover:shadow-[0_4px_12px_rgba(15,61,86,0.06)] sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${iconAccentClass}`}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p
        className={`mt-2.5 text-lg font-bold tracking-tight tabular-nums sm:text-xl ${valueClass}`}
      >
        {value}
      </p>
      {subtext && (
        <p className="mt-1 truncate text-[11px] text-slate-400">{subtext}</p>
      )}
    </Card>
  );
}
