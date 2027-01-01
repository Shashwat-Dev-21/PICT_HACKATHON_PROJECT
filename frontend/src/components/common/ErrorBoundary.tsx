import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "../ui/Button";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: "",
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("MEDNEXUS UI boundary error:", error, info);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-red-200 bg-white p-8 text-center">
          <h2 className="text-lg font-bold text-[#172b4d]">
            Something went wrong in this view
          </h2>
          <p className="mt-2 max-w-md text-sm text-slate-600">
            {this.state.message || "An unexpected rendering error occurred."}
          </p>
          <Button
            className="mt-4"
            variant="primary"
            onClick={() => this.setState({ hasError: false, message: "" })}
          >
            Reload view
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
