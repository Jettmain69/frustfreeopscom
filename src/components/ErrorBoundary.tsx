import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";

type State = { failed: boolean };

/** Shows a recovery screen instead of a blank page when a screen throws while rendering. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };
  static getDerivedStateFromError(): State { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error("Screen crashed", error, info.componentStack); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="workspace-theme flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
        <div className="max-w-sm text-center">
          <h1 className="text-xl font-semibold">Something went wrong on this screen</h1>
          <p className="mt-2 text-sm text-muted-foreground">You're still signed in. Reload to continue where you left off.</p>
          <button className="mt-5 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </main>
    );
  }
}
