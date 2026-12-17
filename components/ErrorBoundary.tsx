
import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorInfo: any | null;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorInfo: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorInfo: error.message };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      let displayMessage = "A momentary disconnect in the neural field... 💔";
      let errorDetails = "";

      try {
        const parsed = JSON.parse(this.state.errorInfo);
        if (parsed.error && parsed.operationType) {
          displayMessage = `Neural Link Error: ${parsed.operationType.toUpperCase()} failed.`;
          errorDetails = parsed.error;
        }
      } catch (e) {
        errorDetails = this.state.errorInfo;
      }

      return (
        <div className="min-h-screen bg-[#0d0d0d] flex items-center justify-center p-8 text-center">
          <div className="max-w-md w-full bg-[#121212] border border-white/10 rounded-3xl p-12 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-red-500/50 to-transparent" />
            
            <div className="w-16 h-16 bg-red-600/20 text-red-500 rounded-full flex items-center justify-center mx-auto mb-8 animate-pulse">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            
            <h2 className="text-2xl font-black text-white uppercase tracking-widest mb-4">{displayMessage}</h2>
            <p className="text-neutral-500 text-sm leading-relaxed mb-10 font-mono">
              {errorDetails || "Unknown neural interference detected."}
            </p>
            
            <button
              onClick={() => window.location.reload()}
              className="w-full py-4 bg-white text-black hover:bg-neutral-200 rounded-xl font-black uppercase tracking-widest text-xs transition-all shadow-lg shadow-white/5"
            >
              Re-establish Link
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
