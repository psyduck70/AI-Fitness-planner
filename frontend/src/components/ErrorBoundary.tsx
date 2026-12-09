import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('FitPlanner ErrorBoundary caught error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="auth-loading" role="alert">
          <div className="card" style={{ maxWidth: 460, textAlign: 'center' }}>
            <h2 className="page-title" style={{ fontSize: '1.35rem' }}>
              Something went wrong
            </h2>
            <p className="muted" style={{ marginTop: 8 }}>
              We encountered an unexpected error while rendering FitPlanner. Please reload to
              continue.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-md"
              style={{ marginTop: 18 }}
              onClick={() => window.location.reload()}
            >
              Reload FitPlanner
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
