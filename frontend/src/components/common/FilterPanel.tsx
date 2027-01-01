import type { ReactNode } from "react";

interface FilterPanelProps {
  children: ReactNode;
  className?: string;
}

export function FilterPanel({ children, className = "" }: FilterPanelProps) {
  return (
    <div
      className={`mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200/90 bg-white p-4 ${className}`}
    >
      {children}
    </div>
  );
}
