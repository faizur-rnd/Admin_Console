import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { FirestoreErrorInfo } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isFirestoreError: boolean;
  operationType?: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isFirestoreError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    try {
      const parsed = JSON.parse(error.message) as Partial<FirestoreErrorInfo>;
      if (parsed && typeof parsed.error === 'string' && parsed.operationType) {
        return {
          hasError: true,
          message: parsed.error,
          isFirestoreError: true,
          operationType: parsed.operationType,
        };
      }
    } catch {
      // Not a structured Firestore error
    }
    return {
      hasError: true,
      message: error?.message || 'An unexpected application error occurred.',
      isFirestoreError: false,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Unhandled application error:', error, info.componentStack);
  }

  handleReload = (): void => {
    this.setState({ hasError: false, message: '', isFirestoreError: false });
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="min-h-screen w-full flex items-center justify-center p-6 bg-[var(--ph-surface-secondary)] text-[var(--ph-text-primary)]"
        >
          <div className="max-w-lg w-full rounded-xl border border-[var(--ph-border)] bg-[var(--ph-surface-elevated)] p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-lg bg-[var(--ph-error-bg)] text-[var(--ph-error)] flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-[17px] font-semibold text-[var(--ph-text-primary)]">
                  {this.state.isFirestoreError ? 'Cloud Data Access Error' : 'Something went wrong'}
                </h1>
                <p className="text-[13px] text-[var(--ph-text-secondary)] mt-1 leading-relaxed">
                  {this.state.isFirestoreError
                    ? `A cloud database ${this.state.operationType || 'request'} could not be completed. Confirm you are signed in with a verified account that has access to this workspace.`
                    : 'The interface encountered an unexpected error. Reload the page to recover your workspace safely.'}
                </p>
                <div className="mt-3 p-3 rounded-lg bg-[var(--ph-surface-secondary)] font-mono text-[11px] text-[var(--ph-text-primary)] break-words">
                  {this.state.message}
                </div>
                <div className="mt-5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={this.handleReload}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-medium bg-[var(--ph-brand)] hover:bg-[var(--ph-brand-hover)] text-[var(--ph-brand-contrast)] transition-colors"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reload Console
                  </button>
                  <button
                    type="button"
                    onClick={() => this.setState({ hasError: false, message: '', isFirestoreError: false })}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-medium border border-[var(--ph-border)] text-[var(--ph-text-primary)] hover:bg-[var(--ph-surface-secondary)]"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
