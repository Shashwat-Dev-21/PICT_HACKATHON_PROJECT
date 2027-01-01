interface StatusIndicatorProps {
  status: "online" | "offline" | "pending" | "active" | "inactive" | "approved" | "rejected";
  label?: string;
}

const STATUS_STYLE: Record<StatusIndicatorProps["status"], string> = {
  online: "bg-emerald-50 text-emerald-700",
  active: "bg-emerald-50 text-emerald-700",
  approved: "bg-emerald-50 text-emerald-700",
  offline: "bg-red-50 text-red-700",
  inactive: "bg-slate-100 text-slate-600",
  rejected: "bg-red-50 text-red-700",
  pending: "bg-amber-50 text-amber-700",
};

const DOT_STYLE: Record<StatusIndicatorProps["status"], string> = {
  online: "bg-emerald-500",
  active: "bg-emerald-500",
  approved: "bg-emerald-500",
  offline: "bg-red-500",
  inactive: "bg-slate-400",
  rejected: "bg-red-500",
  pending: "bg-amber-500",
};

export function StatusIndicator({ status, label }: StatusIndicatorProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLE[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_STYLE[status]}`} />
      {label ?? status}
    </span>
  );
}
