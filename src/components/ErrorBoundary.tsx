import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F6F2] dark:bg-[#15181C] text-[#23272D] dark:text-[#ECEFF2] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-6 shadow-[0_2px_10px_rgba(35,39,45,0.05)] dark:shadow-none">
            <h2 className="text-xl font-semibold tracking-tight mb-2">Something paused</h2>
            <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8] mb-4">
              Your workspace data stays safely saved. Refresh the page to continue.
            </p>
            <p className="text-xs font-mono-tabular bg-[#F7F6F2] dark:bg-[#15181C] p-3 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] break-words mb-4">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-[#30465A] text-white border border-[#30465A] hover:bg-[#253747] dark:bg-[#496987] dark:border-[#496987] text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
            >
              Reload dashboard
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
