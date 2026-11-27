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
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary caught:', error);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#07080c] p-6 text-[#e8e3d9]">
          <div className="max-w-md w-full border border-[#5a2424] bg-[#111319] p-6 shadow-2xl">
            <h1 className="font-display text-2xl font-bold text-[#e2554f] mb-2">
              Connection Interrupted
            </h1>
            <p className="text-sm text-[#b9b2a6] mb-5 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 bg-[#9e2a2b] hover:bg-[#b83234] text-white font-semibold tracking-wider uppercase text-xs transition-colors cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
