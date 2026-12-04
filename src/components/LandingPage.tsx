import type { ReactNode } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileCode2,
  GitCompare,
  HelpCircle,
  Lock,
  Search,
  Server,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import { FAQ_ITEMS, type InfoPageKind } from './InfoPages.js';
import { SilkKiteMark } from './SilkKiteLogo.js';

interface WebsiteChromeProps {
  activePath: '/' | '/features' | '/help' | '/faq';
  isSignedIn?: boolean;
  onNavigate: (path: string) => void;
  onOpenWorkspace: () => void;
  onSignIn: () => void;
  onSignUp: () => void;
  children: ReactNode;
}

export function WebsiteChrome({
  activePath,
  isSignedIn = false,
  onNavigate,
  onOpenWorkspace,
  onSignIn,
  onSignUp,
  children,
}: WebsiteChromeProps) {
  const primaryAction = isSignedIn ? onOpenWorkspace : onSignUp;
  const primaryLabel = isSignedIn ? 'Open Workspace' : 'Start Free';

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="min-h-screen overflow-y-auto bg-[#0D101B] text-[#E6E9F2] antialiased selection:bg-[#5145CD]/40 selection:text-white">
      <header className="sticky top-0 z-30 border-b border-[#23283B] bg-[#0D101B]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="flex items-center gap-2.5 text-[#E6E9F2] no-underline"
          >
            <SilkKiteMark size={28} />
            <span className="text-sm font-bold tracking-tight text-white">SilkKite</span>
          </a>

          <nav aria-label="Website navigation" className="hidden items-center gap-6 text-xs font-medium md:flex">
            <a
              href="/features"
              onClick={(e) => handleLinkClick(e, '/features')}
              aria-current={activePath === '/features' ? 'page' : undefined}
              className={`transition-colors hover:text-white ${
                activePath === '/features' ? 'text-[#A49BFF]' : 'text-[#949DB8]'
              }`}
            >
              Features
            </a>
            <a
              href="/#workflow"
              onClick={(e) => {
                if (activePath !== '/') {
                  e.preventDefault();
                  onNavigate('/');
                  window.setTimeout(() => {
                    document.getElementById('workflow')?.scrollIntoView({ behavior: 'smooth' });
                  }, 50);
                }
              }}
              className="text-[#949DB8] transition-colors hover:text-white"
            >
              Workflow
            </a>
            <a
              href="/help"
              onClick={(e) => handleLinkClick(e, '/help')}
              aria-current={activePath === '/help' ? 'page' : undefined}
              className={`transition-colors hover:text-white ${
                activePath === '/help' ? 'text-[#A49BFF]' : 'text-[#949DB8]'
              }`}
            >
              Docs &amp; Help
            </a>
            <a
              href="/faq"
              onClick={(e) => handleLinkClick(e, '/faq')}
              aria-current={activePath === '/faq' ? 'page' : undefined}
              className={`transition-colors hover:text-white ${
                activePath === '/faq' ? 'text-[#A49BFF]' : 'text-[#949DB8]'
              }`}
            >
              FAQ
            </a>
            <a
              href="/home"
              onClick={(e) => {
                e.preventDefault();
                onOpenWorkspace();
              }}
              className="text-[#949DB8] transition-colors hover:text-white"
            >
              Workspace
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {!isSignedIn ? (
              <button
                type="button"
                onClick={onSignIn}
                className="rounded-md px-3 py-1.5 text-xs font-medium text-[#949DB8] transition-colors hover:text-white"
              >
                Sign In
              </button>
            ) : null}
            <button
              type="button"
              onClick={primaryAction}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#5145CD] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#4338CA]"
            >
              {primaryLabel} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {children}

      <footer className="border-t border-[#23283B] bg-[#0A0D16] px-6 py-10">
        <div className="mx-auto grid max-w-6xl gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2.5">
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, '/')}
              className="flex items-center gap-2 text-white no-underline"
            >
              <SilkKiteMark size={22} />
              <span className="text-sm font-bold">SilkKite</span>
            </a>
            <p className="m-0 text-xs leading-relaxed text-[#949DB8]">
              Fast, self-hostable API workspace for REST, GraphQL, WebSocket, SSE, and gRPC.
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <div className="font-semibold text-white">Product</div>
            <ul className="m-0 list-none space-y-1.5 p-0 text-[#949DB8]">
              <li>
                <a
                  href="/home"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenWorkspace();
                  }}
                  className="transition-colors hover:text-white"
                >
                  Open Workspace
                </a>
              </li>
              <li>
                <a
                  href="/features"
                  onClick={(e) => handleLinkClick(e, '/features')}
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
                >
                  <FileCode2 className="h-3.5 w-3.5" /> All Features
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2 text-xs">
            <div className="font-semibold text-white">Documentation</div>
            <ul className="m-0 list-none space-y-1.5 p-0 text-[#949DB8]">
              <li>
                <a
                  href="/help"
                  onClick={(e) => handleLinkClick(e, '/help')}
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
                >
                  <BookOpen className="h-3.5 w-3.5" /> Help &amp; Guides
                </a>
              </li>
              <li>
                <a
                  href="/faq"
                  onClick={(e) => handleLinkClick(e, '/faq')}
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
                >
                  <HelpCircle className="h-3.5 w-3.5" /> FAQ
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2 text-xs">
            <div className="font-semibold text-white">Engine</div>
            <ul className="m-0 list-none space-y-1.5 p-0 text-[#949DB8]">
              <li>QuickJS Sandboxed Scripts</li>
              <li>50-VU Load &amp; SLA Runner</li>
              <li>Faker Mocks &amp; Webhooks</li>
              <li>PATs &amp; Single-Device Sessions</li>
            </ul>
          </div>
        </div>
        <div className="mx-auto mt-8 flex max-w-6xl flex-col items-center justify-between gap-2 border-t border-[#23283B] pt-5 text-[11px] text-[#6B748F] sm:flex-row">
          <span>SilkKite API Platform</span>
          <span>HTTP · GraphQL · WebSocket · SSE · gRPC</span>
        </div>
      </footer>
    </div>
  );
}

interface LandingPageProps {
  isSignedIn?: boolean;
  onNavigate?: (path: string) => void;
  onOpenWorkspace?: () => void;
  onSignIn: () => void;
  onSignUp: () => void;
  onOpenInfo: (page: InfoPageKind) => void;
}

export const LANDING_HIGHLIGHTS = [
  {
    icon: Zap,
    title: 'Fast Request Authoring',
    description:
      'Paste any cURL command straight into the URL bar, bulk-edit headers and params, autocomplete {{variables}}, and configure auto-retries on 5xx errors.',
  },
  {
    icon: Search,
    title: 'Deep Response Inspection',
    description:
      'Search large JSON/XML/HTML payloads with Ctrl+F, compare responses side-by-side in Diff, filter with JSONPath, and inspect DNS/TCP/TLS/TTFB timings.',
  },
  {
    icon: Terminal,
    title: 'Console & Collection Reports',
    description:
      'Debug every outbound header and script log in the persistent Console drawer, run collections with CSV/JSON data, and export HTML or JUnit XML reports.',
  },
  {
    icon: Activity,
    title: 'Load Testing & Uptime Monitors',
    description:
      'Simulate up to 50 concurrent Virtual Users with p50/p95/p99 latency gates, or schedule recurring monitors with uptime sparklines and webhook alerts.',
  },
  {
    icon: Server,
    title: '1-Click Faker Mocks & Hooks',
    description:
      'Turn any live JSON response into a dynamic mock endpoint ({{$uuid}}, {{$randomEmail}}) with ?__delay, ?__failRate, and ?__stateful=true.',
  },
  {
    icon: ShieldCheck,
    title: 'Production-Grade Security',
    description:
      'Single-device session enforcement, scoped Personal Access Tokens for CI/CD, Secret Leak Scanner, Vault sync, and 1-click workspace JSON backups.',
  },
] as const;

const PROTOCOL_BADGES = [
  'HTTP / HTTPS',
  'GraphQL + Schema',
  'WebSocket',
  'SSE Streams',
  'gRPC Unary (.proto)',
] as const;

const IMPORT_BADGES = [
  'Postman v2.1',
  'OpenAPI 3.x',
  'AsyncAPI',
  'cURL',
  'HAR',
  'Insomnia',
  'Bruno',
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Paste or Import',
    description:
      'Drop in a cURL command or import Postman, OpenAPI, Insomnia, or Bruno collections with folders and environments intact.',
  },
  {
    step: '02',
    title: 'Inspect, Diff & Mock',
    description:
      'Debug with the wire Console, Ctrl+F search, and Response Diff—then generate Faker mocks or pm.test assertions in one click.',
  },
  {
    step: '03',
    title: 'Run Reports & Ship',
    description:
      'Run collections locally or via CLI using Personal Access Tokens, export JUnit/HTML reports, and track uptime in Monitors.',
  },
] as const;

const FEATURE_MATRIX = [
  {
    group: 'Protocols & Authoring',
    items: [
      { name: 'REST, GraphQL, WebSocket, SSE & gRPC', detail: 'Full HTTP methods, GraphQL schema introspection, live WS/SSE streams, and .proto gRPC Unary RPCs.' },
      { name: 'Paste cURL in URL Bar', detail: 'Paste any cURL command straight into the URL input to auto-populate method, headers, body, and Basic auth.' },
      { name: 'Bulk Edit & Header Presets', detail: 'Toggle Bulk Edit for Key: Value lines or insert standard headers with key/value autocomplete.' },
      { name: '{{variable}} Autocomplete & Path Vars', detail: 'Inline variable suggestions across Environment, Collection, Global, and {{$dynamic}} tokens plus :pathVar editing.' },
      { name: '11 Auth Schemes & Cookie Jar', detail: 'Bearer, Basic, API Key, OAuth 2.0 (PKCE & Client Creds), OAuth 1.0, AWS SigV4, Digest, Hawk, NTLM, and mTLS.' },
      { name: '6-Language Codegen', detail: 'Export redacted snippets for cURL, JS fetch, Node axios, Python requests, Go, and Ruby.' },
    ],
  },
  {
    group: 'Inspection & Debugging',
    items: [
      { name: 'Ctrl+F Find-in-Response', detail: 'Search large JSON, XML, HTML, and text responses with match counts and next/prev jump navigation.' },
      { name: 'Side-by-Side Response Diff', detail: 'Compare any live response against Saved Examples or previous History runs with +added / -removed highlights.' },
      { name: 'Accurate Timing Waterfall', detail: 'Non-overlapping DNS, TCP, TLS, TTFB, and Download phase timings plus Body + Headers byte breakdown.' },
      { name: 'Persistent Wire Console', detail: 'Inspect resolved URLs, outbound/inbound headers, and script console.log() across all runs.' },
      { name: 'JSONPath Filter & Var Promotion', detail: 'Query nested JSON payloads live and promote any value or header into an Environment/Collection variable.' },
      { name: 'Type & Schema Codegen', detail: 'Generate TypeScript interfaces, Zod schemas, Pydantic models, or Go structs from any live response.' },
    ],
  },
  {
    group: 'Testing, Mocking & Load',
    items: [
      { name: 'Sandboxed QuickJS pm.* Scripts', detail: 'Run pm.test, pm.expect, pm.sendRequest, CryptoJS, lodash, and tv4 inside an isolated sandbox with script quarantine.' },
      { name: 'Visual Flows & Auto-Tests', detail: 'Chain multi-step API workflows without code, or generate pm.test suites and contract checks in 1 click.' },
      { name: 'Collection Run Reports', detail: 'Run collections with JSON/CSV data files and export pass/fail HTML or JUnit XML reports for CI/CD.' },
      { name: '50-VU Load Testing & SLA Gates', detail: 'Simulate up to 50 concurrent Virtual Users with RPS, p50/p95/p99 latency percentiles, and SLA thresholds.' },
      { name: '1-Click Faker & Chaos Mocks', detail: 'Turn live JSON responses into dynamic mocks ({{$uuid}}, {{$randomEmail}}) with ?__delay, ?__failRate, and ?__stateful=true.' },
      { name: 'Monitors, Sparklines & Webhooks', detail: 'Schedule recurring health checks with uptime % & latency sparklines, Slack/Discord alerts, and /hooks/:token catchers.' },
    ],
  },
  {
    group: 'Security, Docs & Team Ops',
    items: [
      { name: 'Single-Device Session Protection', detail: 'Signing in on a new device automatically signs out older sessions to prevent credential sharing or hijacking.' },
      { name: 'Personal Access Tokens (PATs)', detail: 'Create scoped, expiring pp_pat_* API keys in your profile for CLI and CI/CD automation.' },
      { name: 'Secret Scanner & Vault Sync', detail: 'Detect hardcoded keys across collections and sync masked secrets from HashiCorp Vault KV v2 or custom endpoints.' },
      { name: 'Auto-Retry & Timeout Presets', detail: 'Configure automatic retries (0–5) with backoff on 5xx or network errors plus 5s/15s/30s/60s timeout presets.' },
      { name: 'Interactive /docs/:token & Catalog', detail: 'Publish branded API Reference portals with live Try It Out execution, or share internal APIs in the Private Catalog.' },
      { name: 'Governance Lint, PRs & Backups', detail: 'Score collections 0–100, review collection PR diffs, sync via Git/SCIM/SAML, and export 1-click Workspace JSON backups.' },
    ],
  },
] as const;

export function LandingPage({
  isSignedIn = false,
  onNavigate,
  onOpenWorkspace,
  onSignIn,
  onSignUp,
  onOpenInfo,
}: LandingPageProps) {
  const navigate = onNavigate ?? ((path: string) => {
    if (path === '/features') onOpenInfo('features');
    else if (path === '/help') onOpenInfo('help');
    else if (path === '/faq') onOpenInfo('faq');
    else if (path === '/home' && onOpenWorkspace) onOpenWorkspace();
  });
  const openWorkspace = onOpenWorkspace ?? onSignUp;
  const primaryAction = isSignedIn ? openWorkspace : onSignUp;
  const primaryLabel = isSignedIn ? 'Open Workspace' : 'Create Free Workspace';

  return (
    <WebsiteChrome
      activePath="/"
      isSignedIn={isSignedIn}
      onNavigate={navigate}
      onOpenWorkspace={openWorkspace}
      onSignIn={onSignIn}
      onSignUp={onSignUp}
    >
      {/* Hero */}
      <section className="px-6 pb-14 pt-14 sm:pt-20">
        <div className="mx-auto max-w-5xl space-y-7 text-center">
          <div className="inline-flex items-center gap-2 rounded-md border border-[#23283B] bg-[#141827] px-3 py-1 font-mono text-[11px] text-[#949DB8]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
            <span>REST · GraphQL · WebSocket · SSE · gRPC</span>
          </div>

          <h1 className="m-0 text-3xl font-bold tracking-tight text-white sm:text-5xl sm:leading-[1.12]">
            The API workspace built for speed, not bloat.
          </h1>

          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-[#949DB8] sm:text-base">
            Debug requests, inspect exact DNS-to-TTFB timings, diff responses, generate Faker mocks,
            and run collection load tests—all in a fast, self-hostable web workspace.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={primaryAction}
              className="inline-flex items-center gap-2 rounded-md bg-[#5145CD] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#4338CA]"
            >
              {primaryLabel} <ArrowRight className="h-4 w-4" />
            </button>
            {!isSignedIn ? (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 rounded-md border border-[#2A3045] bg-[#141827] px-5 py-2.5 text-sm font-medium text-[#E6E9F2] transition-colors hover:border-[#5145CD] hover:bg-[#1A2033]"
              >
                Sign In
              </button>
            ) : null}
            <a
              href="/features"
              onClick={(e) => {
                e.preventDefault();
                navigate('/features');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#A49BFF] transition-colors hover:text-white"
            >
              Browse Features <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>

          {/* Realistic Workspace Preview */}
          <div className="mx-auto mt-8 max-w-4xl overflow-hidden rounded-lg border border-[#23283B] bg-[#131726] text-left shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#23283B] bg-[#0F1320] px-4 py-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="rounded bg-[#059669]/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#34D399]">
                  POST
                </span>
                <span className="font-mono text-[11px] text-[#E6E9F2]">
                  https://api.example.com/v1/orders/:orderId
                </span>
              </div>
              <div className="hidden items-center gap-2 font-mono text-[11px] sm:flex">
                <span className="rounded bg-[#34D399]/15 px-2 py-0.5 text-[#34D399]">200 OK</span>
                <span className="text-[#949DB8]">Total 43.2 ms</span>
                <span className="text-[#949DB8]">·</span>
                <span className="text-[#949DB8]">TTFB 18.4 ms</span>
                <span className="text-[#949DB8]">·</span>
                <span className="text-[#A49BFF]">1.4 KB</span>
              </div>
            </div>

            <div className="grid divide-y divide-[#23283B] md:grid-cols-12 md:divide-x md:divide-y-0">
              <div className="space-y-1.5 bg-[#0F1320] p-3 font-mono text-[11px] md:col-span-4">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B748F]">
                  Orders Collection
                </div>
                <div className="flex items-center gap-1.5 rounded bg-[#5145CD]/15 px-2 py-1 text-white">
                  <span className="w-9 text-[10px] font-semibold text-[#34D399]">POST</span>
                  <span className="truncate">Create Order</span>
                </div>
                <div className="flex items-center gap-1.5 px-2 py-1 text-[#949DB8]">
                  <span className="w-9 text-[10px] font-semibold text-[#60A5FA]">GET</span>
                  <span className="truncate">Get Order Status</span>
                </div>
                <div className="flex items-center gap-1.5 px-2 py-1 text-[#949DB8]">
                  <span className="w-9 text-[10px] font-semibold text-[#F87171]">DEL</span>
                  <span className="truncate">Cancel Order</span>
                </div>
              </div>

              <div className="space-y-3 p-3.5 md:col-span-8">
                <div className="flex flex-wrap items-center gap-3 border-b border-[#23283B] pb-2 text-[11px] text-[#949DB8]">
                  <span className="font-semibold text-white">Body</span>
                  <span>Diff</span>
                  <span>Headers (8)</span>
                  <span>Tests (3/3)</span>
                  <span>Waterfall</span>
                </div>
                <pre className="m-0 overflow-x-auto font-mono text-[11px] leading-relaxed text-[#D1D5DB]">{`{
  "orderId": "ord_94f2a1",
  "status": "confirmed",
  "latencyBreakdown": { "dnsMs": 4.1, "tcpMs": 8.6, "tlsMs": 12.1, "ttfbMs": 18.4 }
}`}</pre>
                <div className="flex flex-wrap items-center gap-3 pt-1 font-mono text-[10px] text-[#949DB8]">
                  <span className="inline-flex items-center gap-1 text-[#34D399]">
                    <CheckCircle2 className="h-3 w-3" /> Status 200
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#34D399]">
                    <CheckCircle2 className="h-3 w-3" /> Schema Valid
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#A49BFF]">
                    <GitCompare className="h-3 w-3" /> 0 Diffs vs Example
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#949DB8]">
                    <Lock className="h-3 w-3" /> 0 Secret Leaks
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Compatibility Strip */}
      <section className="border-y border-[#23283B] bg-[#101423] px-6 py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-xs lg:flex-row">
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <span className="mr-1.5 font-mono text-[11px] uppercase text-[#6B748F]">Protocols:</span>
            {PROTOCOL_BADGES.map((p) => (
              <span
                key={p}
                className="rounded border border-[#23283B] bg-[#141827] px-2.5 py-1 font-mono text-[11px] text-[#E6E9F2]"
              >
                {p}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <span className="mr-1.5 font-mono text-[11px] uppercase text-[#6B748F]">Import:</span>
            {IMPORT_BADGES.map((fmt) => (
              <span
                key={fmt}
                className="rounded border border-[#5145CD]/30 bg-[#5145CD]/10 px-2.5 py-1 font-mono text-[11px] text-[#C1BBFF]"
              >
                {fmt}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section id="features" className="px-6 py-16">
        <div className="mx-auto max-w-6xl space-y-10">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-1.5">
              <h2 className="m-0 text-2xl font-bold tracking-tight text-white">
                Everything needed for the full API lifecycle
              </h2>
              <p className="m-0 text-sm text-[#949DB8]">
                No paywalled runners or bloated desktop apps—run everything in your browser or self-hosted server.
              </p>
            </div>
            <a
              href="/features"
              onClick={(e) => {
                e.preventDefault();
                navigate('/features');
              }}
              className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[#A49BFF] hover:text-white"
            >
              Full feature guide <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {LANDING_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-lg border border-[#23283B] bg-[#131726] p-5 transition-colors hover:border-[#3A4260]"
                >
                  <div className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-md bg-[#5145CD]/15 text-[#A49BFF]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="m-0 mb-1.5 text-sm font-semibold text-white">{item.title}</h3>
                  <p className="m-0 text-xs leading-relaxed text-[#949DB8]">{item.description}</p>
                </div>
              );
            })}
          </div>

          {/* Complete Feature Matrix */}
          <div className="space-y-4 pt-4">
            <h3 className="m-0 text-lg font-bold text-white">Complete Feature Breakdown</h3>
            <div className="grid gap-4 md:grid-cols-2">
              {FEATURE_MATRIX.map((section) => (
                <div
                  key={section.group}
                  className="space-y-3 rounded-lg border border-[#23283B] bg-[#101423] p-5"
                >
                  <div className="border-b border-[#23283B] pb-2 font-mono text-xs font-semibold uppercase tracking-wider text-[#A49BFF]">
                    {section.group}
                  </div>
                  <ul className="m-0 list-none space-y-2.5 p-0">
                    {section.items.map((feat) => (
                      <li key={feat.name} className="space-y-0.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
                          <span>{feat.name}</span>
                        </div>
                        <p className="m-0 pl-5 text-[11px] leading-relaxed text-[#949DB8]">{feat.detail}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Visual Architecture & API Flows */}
      <section className="border-t border-[#23283B] bg-[#0B0E18] px-6 py-16">
        <div className="mx-auto max-w-6xl space-y-10">
          <div className="space-y-1.5">
            <p className="m-0 font-mono text-[11px] font-semibold uppercase tracking-widest text-[#5EEAD4]">
              Architecture &amp; Flows
            </p>
            <h2 className="m-0 text-2xl font-bold tracking-tight text-white">
              How requests, flows, mocks, and monitors connect
            </h2>
            <p className="m-0 text-sm text-[#949DB8]">
              Visual pipelines from local authoring to CI/CD reports and production uptime monitoring.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Diagram 1: Chained API Flow & Collection Report */}
            <div className="space-y-4 rounded-xl border border-[#23283B] bg-[#131726] p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-white">1. Visual API Flow &amp; Collection Report</span>
                <span className="rounded bg-[#5145CD]/20 px-2 py-0.5 font-mono text-[10px] text-[#A49BFF]">
                  Flows + Runner
                </span>
              </div>
              <svg viewBox="0 0 520 175" className="w-full rounded-lg border border-[#23283B] bg-[#0D101B]" role="img" aria-label="Visual API Flow diagram">
                <defs>
                  <marker id="arrow-indigo" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                    <path d="M0,0 L6,3 L0,6 Z" fill="#A49BFF" />
                  </marker>
                  <marker id="arrow-emerald" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                    <path d="M0,0 L6,3 L0,6 Z" fill="#34D399" />
                  </marker>
                </defs>
                {/* Step 1 */}
                <rect x="16" y="28" width="112" height="66" rx="8" fill="#171B2E" stroke="#5145CD" strokeWidth="1.5" />
                <text x="26" y="47" fill="#34D399" fontSize="9" fontFamily="monospace" fontWeight="bold">POST /auth/login</text>
                <text x="26" y="63" fill="#E6E9F2" fontSize="10" fontWeight="600">01. Sign In</text>
                <text x="26" y="79" fill="#949DB8" fontSize="8.5" fontFamily="monospace">extract: token</text>

                <line x1="128" y1="61" x2="152" y2="61" stroke="#A49BFF" strokeWidth="1.5" markerEnd="url(#arrow-indigo)" />

                {/* Step 2 */}
                <rect x="158" y="28" width="116" height="66" rx="8" fill="#171B2E" stroke="#30364C" strokeWidth="1.5" />
                <text x="168" y="47" fill="#60A5FA" fontSize="9" fontFamily="monospace" fontWeight="bold">POST /orders</text>
                <text x="168" y="63" fill="#E6E9F2" fontSize="10" fontWeight="600">02. Create Order</text>
                <text x="168" y="79" fill="#949DB8" fontSize="8.5" fontFamily="monospace">{'{{token}} + pm.test'}</text>

                <line x1="274" y1="61" x2="298" y2="61" stroke="#A49BFF" strokeWidth="1.5" markerEnd="url(#arrow-indigo)" />

                {/* Step 3 */}
                <rect x="304" y="28" width="102" height="66" rx="8" fill="#171B2E" stroke="#30364C" strokeWidth="1.5" />
                <text x="314" y="47" fill="#FBBF24" fontSize="9" fontFamily="monospace" fontWeight="bold">GET /orders/:id</text>
                <text x="314" y="63" fill="#E6E9F2" fontSize="10" fontWeight="600">03. Verify &amp; Diff</text>
                <text x="314" y="79" fill="#949DB8" fontSize="8.5" fontFamily="monospace">tv4 + Diff</text>

                <line x1="406" y1="61" x2="426" y2="61" stroke="#34D399" strokeWidth="1.5" markerEnd="url(#arrow-emerald)" />

                {/* Report Node */}
                <rect x="432" y="28" width="74" height="66" rx="8" fill="#0F2922" stroke="#34D399" strokeWidth="1.5" />
                <text x="442" y="50" fill="#34D399" fontSize="9.5" fontFamily="monospace" fontWeight="bold">REPORT</text>
                <text x="442" y="66" fill="#E6E9F2" fontSize="9">HTML</text>
                <text x="442" y="80" fill="#E6E9F2" fontSize="9">JUnit XML</text>

                {/* Bottom summary bar */}
                <rect x="16" y="114" width="490" height="42" rx="6" fill="#111525" stroke="#23283B" />
                <text x="28" y="132" fill="#949DB8" fontSize="9" fontFamily="monospace">
                  DATA: JSON/CSV rows  ·  LOAD: 1–50 VUs  ·  SLA: p95 &lt; 250ms, 100% pass  ·  CLI: pp_pat_*
                </text>
                <text x="28" y="147" fill="#34D399" fontSize="9" fontFamily="monospace">
                  ✓ 12/12 assertions passed  ·  Avg 38 ms  ·  p95 64 ms  ·  0 errors
                </text>
              </svg>
              <p className="m-0 text-xs leading-relaxed text-[#949DB8]">
                Chain requests sequentially, pass extracted JSON values downstream without writing glue code, and export HTML or JUnit XML run reports.
              </p>
            </div>

            {/* Diagram 2: Dual Execution, Security & Mock/Monitor Loop */}
            <div className="space-y-4 rounded-xl border border-[#23283B] bg-[#131726] p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-white">2. Secure Runner, Faker Mocks &amp; Monitors</span>
                <span className="rounded bg-[#0F766E]/25 px-2 py-0.5 font-mono text-[10px] text-[#5EEAD4]">
                  Security + Ops
                </span>
              </div>
              <svg viewBox="0 0 520 175" className="w-full rounded-lg border border-[#23283B] bg-[#0D101B]" role="img" aria-label="Secure Runner and Mock Monitor diagram">
                {/* Browser */}
                <rect x="16" y="20" width="110" height="54" rx="8" fill="#171B2E" stroke="#5145CD" strokeWidth="1.5" />
                <text x="26" y="42" fill="#A49BFF" fontSize="9.5" fontFamily="monospace" fontWeight="bold">Browser UI</text>
                <text x="26" y="58" fill="#949DB8" fontSize="8.5">1-Device Session</text>

                <line x1="126" y1="47" x2="158" y2="47" stroke="#A49BFF" strokeWidth="1.5" markerEnd="url(#arrow-indigo)" />

                {/* Backend Runner */}
                <rect x="164" y="16" width="176" height="62" rx="8" fill="#171B2E" stroke="#5EEAD4" strokeWidth="1.5" />
                <text x="176" y="34" fill="#5EEAD4" fontSize="9.5" fontFamily="monospace" fontWeight="bold">Backend Runner</text>
                <text x="176" y="49" fill="#E6E9F2" fontSize="8.5">QuickJS Sandbox · SSRF Guard</text>
                <text x="176" y="64" fill="#949DB8" fontSize="8.5" fontFamily="monospace">Auto-Retry · DNS/TCP/TLS/TTFB</text>

                <line x1="340" y1="47" x2="372" y2="47" stroke="#34D399" strokeWidth="1.5" markerEnd="url(#arrow-emerald)" />

                {/* Target API */}
                <rect x="378" y="20" width="126" height="54" rx="8" fill="#0F2922" stroke="#34D399" strokeWidth="1.5" />
                <text x="390" y="42" fill="#34D399" fontSize="9.5" fontFamily="monospace" fontWeight="bold">Target API</text>
                <text x="390" y="58" fill="#E6E9F2" fontSize="8.5">REST / GQL / WS / gRPC</text>

                {/* Bottom row: Mock -> Monitor -> Webhook */}
                <rect x="16" y="100" width="150" height="56" rx="8" fill="#141827" stroke="#30364C" />
                <text x="26" y="119" fill="#FCD34D" fontSize="9" fontFamily="monospace" fontWeight="bold">1-Click Faker Mock</text>
                <text x="26" y="135" fill="#949DB8" fontSize="8.5">{'{{$uuid}} · ?__delay=500'}</text>
                <text x="26" y="148" fill="#949DB8" fontSize="8.5">{'?__stateful=true'}</text>

                <line x1="166" y1="128" x2="190" y2="128" stroke="#A49BFF" strokeWidth="1.5" markerEnd="url(#arrow-indigo)" />

                <rect x="196" y="100" width="150" height="56" rx="8" fill="#141827" stroke="#30364C" />
                <text x="206" y="119" fill="#5EEAD4" fontSize="9" fontFamily="monospace" fontWeight="bold">Scheduled Monitor</text>
                <text x="206" y="135" fill="#E6E9F2" fontSize="8.5">Uptime 99.9% · p95 48ms</text>
                <polyline points="208,150 228,144 248,148 268,141 288,145 308,140 330,143" fill="none" stroke="#34D399" strokeWidth="1.5" />

                <line x1="346" y1="128" x2="370" y2="128" stroke="#34D399" strokeWidth="1.5" markerEnd="url(#arrow-emerald)" />

                <rect x="376" y="100" width="128" height="56" rx="8" fill="#141827" stroke="#30364C" />
                <text x="386" y="119" fill="#FB923C" fontSize="9" fontFamily="monospace" fontWeight="bold">Alerts &amp; Backup</text>
                <text x="386" y="135" fill="#949DB8" fontSize="8.5">Slack / Discord Hook</text>
                <text x="386" y="148" fill="#949DB8" fontSize="8.5">Workspace JSON Export</text>
              </svg>
              <p className="m-0 text-xs leading-relaxed text-[#949DB8]">
                Execute through the SSRF-protected Backend Runner (or Browser Direct for local LAN APIs), spin up Faker mocks, and monitor uptime with webhook alerts.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Workflow & FAQ */}
      <section id="workflow" className="border-t border-[#23283B] bg-[#101423] px-6 py-16">
        <div className="mx-auto max-w-6xl space-y-14">
          <div className="grid gap-4 md:grid-cols-3">
            {WORKFLOW_STEPS.map((w) => (
              <div key={w.step} className="space-y-2 rounded-lg border border-[#23283B] bg-[#131726] p-5">
                <span className="font-mono text-[11px] font-bold text-[#A49BFF]">STEP {w.step}</span>
                <h3 className="m-0 text-sm font-semibold text-white">{w.title}</h3>
                <p className="m-0 text-xs leading-relaxed text-[#949DB8]">{w.description}</p>
              </div>
            ))}
          </div>

          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="m-0 text-xl font-bold text-white">Frequently Asked Questions</h2>
              <a
                href="/faq"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/faq');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#A49BFF] hover:text-white"
              >
                All FAQs <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {FAQ_ITEMS.slice(0, 4).map((item) => (
                <div key={item.question} className="space-y-1.5 rounded-lg border border-[#23283B] bg-[#131726] p-4">
                  <h3 className="m-0 text-xs font-semibold text-white">{item.question}</h3>
                  <p className="m-0 text-xs leading-relaxed text-[#949DB8]">{item.answer}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col items-start justify-between gap-4 rounded-lg border border-[#5145CD]/40 bg-[#171B2E] p-6 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <h2 className="m-0 text-lg font-bold text-white">Ready to test your APIs?</h2>
              <p className="m-0 text-xs text-[#949DB8]">
                Open your workspace, paste a cURL or import a collection, and start debugging.
              </p>
            </div>
            <button
              type="button"
              onClick={primaryAction}
              className="inline-flex shrink-0 items-center gap-2 rounded-md bg-[#5145CD] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4338CA]"
            >
              {primaryLabel} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>
    </WebsiteChrome>
  );
}
