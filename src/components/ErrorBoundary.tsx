import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage =
        'Something went wrong while loading Modern Cloth Store. Please reload and try again.';
      try {
        const parsed = JSON.parse(this.state.errorMessage) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        if (parsed.error && parsed.operationType) {
          friendlyMessage = `Cloud sync encountered a permissions or network check (${parsed.operationType}${
            parsed.path ? ` on ${parsed.path}` : ''
          }).`;
        }
      } catch {
        // Keep friendly fallback message
      }

      return (
        <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-6">
          <div className="bg-white border border-neutral-200 max-w-md w-full p-8 text-center space-y-5 shadow-sm">
            <div className="w-12 h-12 mx-auto bg-[#8B1E24]/10 text-[#8B1E24] flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8B1E24] mb-1">
                Modern Cloth Store
              </p>
              <h1 className="font-serif text-2xl font-semibold text-[#1E1E24]">
                Temporary Connection Notice
              </h1>
              <p className="text-sm text-[#6C757D] mt-2 leading-relaxed">{friendlyMessage}</p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reload Storefront</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
