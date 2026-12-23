import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <main>
          <h1>Etwas ist schiefgelaufen</h1>
          <p>Es ist ein unerwarteter Fehler aufgetreten. Die App kann neu geladen werden.</p>
          <button type="button" onClick={() => window.location.reload()}>
            Neu laden
          </button>
        </main>
      );
    }
    return this.props.children;
  }
}
