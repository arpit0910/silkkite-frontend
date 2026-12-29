import { DeveloperTools } from './DeveloperTools.js';
import { SilkKiteMark } from './SilkKiteLogo.js';

export function PublicToolsPage({ kind, embedded = false }: { kind: 'json' | 'sql'; embedded?: boolean }) {
  if (embedded) return <main id="main-content" className="site-public-tools"><DeveloperTools key={kind} initialKind={kind} publicPage /></main>;
  return <div data-theme="light" className="min-h-dvh bg-[var(--pp-bg)]"><header className="tools-public-header"><a href="/" aria-label="SilkKite home"><SilkKiteMark size={28} />SilkKite<span className="text-[var(--pp-accent)]">.</span></a><nav aria-label="Tool navigation"><a href="/features">Explore SilkKite</a><a href="/home">Open workspace ↗</a></nav></header><main id="main-content"><DeveloperTools key={kind} initialKind={kind} publicPage /></main><footer className="tools-public-footer"><span>SilkKite · Developer tools</span><nav aria-label="More tools"><a href="/tools/json-formatter">JSON formatter</a><a href="/tools/sql-formatter">SQL formatter</a><a href="/home?auth=register">Create free account</a><a href="/help">Help</a><a href="/privacy">Privacy (draft)</a></nav></footer></div>;
}
