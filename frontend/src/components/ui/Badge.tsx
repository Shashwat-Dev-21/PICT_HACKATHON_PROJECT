import type { ReactNode } from "react";

interface BadgeProps {
  variant?: "neutral" | "teal" | "cyan" | "success" | "warning" | "danger";
  children: ReactNode;
  className?: string;
}

const BADGE_CLASSES: Record<NonNullable<BadgeProps["variant"]>, string> = {
  neutral: "bg-slate-100 text-slate-700 border-slate-200",
  teal: "bg-[#eaf7f5] text-[#087c72] border-[#99f6e4]",
  cyan: "bg-sky-50 text-sky-700 border-sky-200",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  warning: "bg-amber-50 text-amber-700 border-amber-200",
  danger: "bg-red-50 text-red-700 border-red-200",
};

export function Badge({
  variant = "neutral",
  children,
  className = "",
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${BADGE_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
