import type { ReactNode } from "react";
import { HelpCircle } from "lucide-react";
import { Tooltip } from "./Tooltip";

interface StatCardProps {
  label: string;
  value: string | number;
  context?: string;
  trend?: string;
  tooltip?: string;
  icon?: ReactNode;
  badge?: ReactNode;
}

export function StatCard({
  label,
  value,
  context,
  trend,
  tooltip,
  icon,
  badge,
}: StatCardProps) {
  return (
    <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(16,35,63,0.04)]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <span>{label}</span>
          {tooltip && (
            <Tooltip content={tooltip}>
              <HelpCircle className="h-3.5 w-3.5 text-slate-400" />
            </Tooltip>
          )}
        </div>
        {icon && (
          <div className="rounded-lg bg-slate-50 p-2 text-[#0d9488]">
            {icon}
          </div>
        )}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <p className="text-2xl font-extrabold text-[#172b4d]">{value}</p>
        {trend && (
          <span className="text-xs font-semibold text-[#0d9488]">{trend}</span>
        )}
      </div>
      {context && <p className="mt-1 text-xs text-slate-500">{context}</p>}
      {badge && <div className="mt-2.5">{badge}</div>}
    </div>
  );
}
