import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "An unexpected error occurred.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Application ErrorBoundary caught:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
          <div className="w-full max-w-md border border-[#E2E8F0] bg-[#FFFFFF] p-6">
            <h1 className="font-display text-xl font-semibold text-[#0F172A]">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-[#475569]">
              Your local offline records remain safe on this device. Reload the page to continue.
            </p>
            <p className="mt-3 break-words border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 font-mono text-xs text-[#64748B]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 bg-[#0F4C81] px-4 py-2 text-sm font-medium text-[#FFFFFF] hover:bg-[#0C3D68]"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
