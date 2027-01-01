interface SkeletonLoaderProps {
  rows?: number;
  className?: string;
}

export function SkeletonLoader({
  rows = 3,
  className = "",
}: SkeletonLoaderProps) {
  return (
    <div className={`space-y-3 ${className}`} aria-busy="true">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="h-4 w-full animate-pulse rounded-md bg-slate-200/80"
        />
      ))}
    </div>
  );
}
