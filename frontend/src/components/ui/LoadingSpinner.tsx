interface LoadingSpinnerProps {
  label?: string;
  size?: "sm" | "md" | "lg";
}

const SIZES = {
  sm: "h-4 w-4 border-2",
  md: "h-6 w-6 border-2",
  lg: "h-9 w-9 border-[3px]",
};

export function LoadingSpinner({ label, size = "md" }: LoadingSpinnerProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-6">
      <div
        role="status"
        aria-label={label || "Loading"}
        className={`animate-spin rounded-full border-[#0d9488] border-t-transparent ${SIZES[size]}`}
      />
      {label && <p className="text-xs font-medium text-slate-500">{label}</p>}
    </div>
  );
}
