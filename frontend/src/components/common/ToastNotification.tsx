import { X } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";

const ACCENT_BY_VARIANT = {
  info: "border-l-[#0d9488]",
  success: "border-l-emerald-500",
  warning: "border-l-amber-500",
  error: "border-l-red-500",
};

export function ToastNotification() {
  const { toasts, dismissToast } = useAppStore();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed right-4 bottom-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`flex items-start justify-between gap-2 rounded-lg border border-slate-200 border-l-4 bg-white p-3.5 shadow-lg ${ACCENT_BY_VARIANT[toast.variant]}`}
        >
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#172b4d]">{toast.title}</p>
            {toast.description && (
              <p className="mt-0.5 text-xs text-slate-600">
                {toast.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
