import { Component, type ReactNode } from 'react';
import { reportClientCrash } from '../api/crash-reporter.js';

export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: Error) { reportClientCrash(error); }
  override render() {
    if (!this.state.failed) return this.props.children;
    return <main className="mx-auto max-w-xl space-y-4 p-6 text-[var(--pp-text)]" role="alert">
      <h1 className="text-xl font-semibold">This screen could not load</h1>
      <p className="leading-relaxed text-[var(--pp-text-muted)]">An unexpected application error interrupted this screen. Reload to try again. Unsaved changes may be lost.</p>
      <button type="button" className="rounded-lg bg-[var(--pp-primary)] px-4 py-2 font-medium text-[var(--pp-accent-contrast)]" onClick={() => window.location.reload()}>Reload SilkKite</button>
      <p className="text-sm text-[var(--pp-text-muted)]">Limited diagnostic details are sent to the platform administrators when reporting is available.</p>
    </main>;
  }
}
