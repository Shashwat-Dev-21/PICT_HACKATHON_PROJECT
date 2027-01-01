interface BrandLogoProps {
  compact?: boolean;
  dark?: boolean;
}

export function BrandLogo({ compact = false, dark = false }: BrandLogoProps) {
  return (
    <div className="flex items-center gap-3">
      <svg
        className="h-9 w-9 shrink-0"
        viewBox="0 0 40 40"
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="9" fill="#38BDF8" />
        <path
          d="M17 7h6v10h10v6H23v10h-6V23H7v-6h10z"
          fill="#10233F"
        />
        <circle cx="10" cy="10" r="3" fill="#fff" />
        <circle cx="30" cy="10" r="3" fill="#fff" />
        <circle cx="30" cy="30" r="3" fill="#fff" />
        <circle cx="10" cy="30" r="3" fill="#fff" />
        <path
          d="M12 12l16 16M28 12L12 28"
          stroke="#0D9488"
          strokeWidth="1.5"
        />
      </svg>
      {!compact && (
        <div className="leading-tight">
          <div
            className={`text-sm font-extrabold tracking-wide ${
              dark ? "text-white" : "text-[#172b4d]"
            }`}
          >
            MEDNEXUS AI
          </div>
          <div
            className={`text-[11px] font-medium ${
              dark ? "text-sky-200/80" : "text-slate-500"
            }`}
          >
            Federated Healthcare
          </div>
        </div>
      )}
    </div>
  );
}
