import React, { Component } from 'react';
import { RotateCcw, RefreshCw, ShieldAlert, Home } from 'lucide-react';
import { saveAllProductImagesToIndexedDB } from '../utils/imageStorage';

interface Props {
  children: React.ReactNode;
  fallbackTitle?: string;
  resetKey?: string | number;
  onRecover?: () => void;
  onGoHome?: () => void;
  onError?: (error: Error) => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  confirmingRepair: boolean;
}

export class ErrorBoundary extends React.Component<Props, State> {
  override state: State = {
    hasError: false,
    error: null,
    confirmingRepair: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error, confirmingRepair: false };
  }

  public override componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null, confirmingRepair: false });
    }
  }

  public override componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
    try {
      this.props.onError?.(error);
    } catch {
      // Ignore callback error
    }
  }

  private handleReset = () => {
    try {
      this.props.onRecover?.();
    } catch (err) {
      console.error('Error during recovery callback:', err);
    }
    this.setState({ hasError: false, error: null, confirmingRepair: false });
  };

  private handleGoHome = () => {
    try {
      this.props.onGoHome?.();
      if (!this.props.onGoHome) {
        this.props.onRecover?.();
      }
    } catch (err) {
      console.error('Error during home navigation recovery:', err);
    }
    this.setState({ hasError: false, error: null, confirmingRepair: false });
  };

  private handleFullReload = () => {
    window.location.reload();
  };

  private handleExecuteStorageRepair = () => {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (key === 'retail_pos_products' || key.endsWith('__retail_pos_products')) {
          const rawProducts = localStorage.getItem(key);
          if (rawProducts) {
            try {
              const parsed = JSON.parse(rawProducts);
              if (Array.isArray(parsed)) {
                saveAllProductImagesToIndexedDB(parsed);
                const cleaned = parsed.map((p: any) => ({
                  ...p,
                  imageUrl: p.imageUrl && p.imageUrl.length > 50000 ? '' : p.imageUrl,
                }));
                localStorage.setItem(key, JSON.stringify(cleaned));
              }
            } catch {
              localStorage.removeItem(key);
            }
          }
        }
      }
    } catch (err) {
      console.error('Error repairing storage:', err);
    }
    window.location.reload();
  };

  public override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl space-y-6 text-center">
            <div className="w-16 h-16 bg-rose-500/20 text-rose-400 rounded-2xl flex items-center justify-center mx-auto border border-rose-500/30">
              <ShieldAlert className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-extrabold text-white">
                {this.props.fallbackTitle || 'Application Recovered Gracefully'}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                An unexpected interface rendering issue occurred. We have isolated the error to
                protect your sales and inventory data from corruption.
              </p>
            </div>

            {this.state.error && (
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 text-left overflow-x-auto max-h-32 text-[11px] font-mono text-rose-300">
                {this.state.error.toString()}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-extrabold py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Try Recovering View</span>
              </button>

              {this.props.onGoHome ? (
                <button
                  type="button"
                  onClick={this.handleGoHome}
                  className="bg-sky-600 hover:bg-sky-500 text-white font-extrabold py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  <span>Go to Home POS</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={this.handleFullReload}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Reload App</span>
                </button>
              )}
            </div>
            {this.props.onGoHome && (
              <button
                type="button"
                onClick={this.handleFullReload}
                className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Reload App</span>
              </button>
            )}

            {this.state.confirmingRepair ? (
              <div className="bg-amber-950/50 border border-amber-500/40 rounded-2xl p-3.5 space-y-2.5 text-xs">
                <p className="text-amber-200 font-semibold leading-relaxed">
                  Repair cached product media &amp; reload? Your sales and core records remain safely preserved.
                </p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={this.handleExecuteStorageRepair}
                    className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold px-3.5 py-1.5 rounded-lg cursor-pointer transition"
                  >
                    Confirm Repair &amp; Reload
                  </button>
                  <button
                    type="button"
                    onClick={() => this.setState({ confirmingRepair: false })}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold px-3 py-1.5 rounded-lg cursor-pointer transition"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => this.setState({ confirmingRepair: true })}
                className="text-[11px] text-slate-500 hover:text-amber-400 underline underline-offset-4 transition cursor-pointer"
              >
                Repair cache &amp; optimize storage
              </button>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
