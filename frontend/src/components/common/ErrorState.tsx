import { AlertTriangle } from "lucide-react";
import { Button } from "../ui/Button";

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = "Unable to load data",
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50/60 px-6 py-8 text-center"
    >
      <AlertTriangle className="h-7 w-7 text-red-600" />
      <h3 className="mt-3 text-sm font-bold text-[#172b4d]">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-slate-600">{message}</p>
      {onRetry && (
        <Button size="sm" variant="primary" onClick={onRetry} className="mt-4">
          Retry
        </Button>
      )}
    </div>
  );
}
