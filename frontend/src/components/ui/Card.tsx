import type { ReactNode } from "react";

interface CardProps {
  title?: string;
  subtitle?: string;
  headerRight?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function Card({
  title,
  subtitle,
  headerRight,
  children,
  className = "",
  bodyClassName = "",
}: CardProps) {
  return (
    <section
      className={`rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(16,35,63,0.04)] ${className}`}
    >
      {(title || headerRight) && (
        <div className="flex min-h-[54px] items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-3">
          <div>
            {title && (
              <h2 className="text-sm font-bold text-[#172b4d]">{title}</h2>
            )}
            {subtitle && (
              <p className="text-xs text-slate-500">{subtitle}</p>
            )}
          </div>
          {headerRight && <div className="shrink-0">{headerRight}</div>}
        </div>
      )}
      <div className={`p-5 ${bodyClassName}`}>{children}</div>
    </section>
  );
}
