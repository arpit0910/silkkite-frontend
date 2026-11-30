import type { ReactNode } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Code2,
  FileCode2,
  GitMerge,
  Globe,
  HelpCircle,
  Lock,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Webhook,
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
  const primaryLabel = isSignedIn ? 'Open Workspace' : 'Get Started Free';

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="min-h-screen overflow-y-auto bg-[#101321] text-[#F0F2FA] antialiased selection:bg-[#5145CD]/40 selection:text-[#C1BBFF]">
      {/* Standalone Website Header */}
      <header className="sticky top-0 z-30 border-b border-[#30364C] bg-[#101321]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="flex items-center gap-2.5 text-[#F0F2FA] no-underline"
          >
            <SilkKiteMark size={32} className="shadow-md shadow-[#5145CD]/25" />
            <div className="flex flex-col leading-tight">
              <span className="text-base font-bold tracking-tight text-[#F0F2FA]">SilkKite</span>
              <span className="hidden text-[10px] text-[#A8B0C6] sm:inline">Your APIs, in flow.</span>
            </div>
          </a>

          <nav aria-label="Website navigation" className="hidden items-center gap-7 text-sm md:flex">
            <a
              href="/features"
              onClick={(e) => handleLinkClick(e, '/features')}
              aria-current={activePath === '/features' ? 'page' : undefined}
              className={`transition-colors hover:text-[#F0F2FA] ${
                activePath === '/features' ? 'font-semibold text-[#A49BFF]' : 'text-[#A8B0C6]'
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
              className="text-[#A8B0C6] transition-colors hover:text-[#F0F2FA]"
            >
              How It Works
            </a>
            <a
              href="/help"
              onClick={(e) => handleLinkClick(e, '/help')}
              aria-current={activePath === '/help' ? 'page' : undefined}
              className={`transition-colors hover:text-[#F0F2FA] ${
                activePath === '/help' ? 'font-semibold text-[#A49BFF]' : 'text-[#A8B0C6]'
              }`}
            >
              Help
            </a>
            <a
              href="/faq"
              onClick={(e) => handleLinkClick(e, '/faq')}
              aria-current={activePath === '/faq' ? 'page' : undefined}
              className={`transition-colors hover:text-[#F0F2FA] ${
                activePath === '/faq' ? 'font-semibold text-[#A49BFF]' : 'text-[#A8B0C6]'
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
              className="text-[#A8B0C6] transition-colors hover:text-[#F0F2FA]"
            >
              API Platform
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {!isSignedIn ? (
              <button
                type="button"
                onClick={onSignIn}
                className="rounded-lg px-3.5 py-2 text-sm font-medium text-[#A8B0C6] transition-colors hover:text-[#F0F2FA]"
              >
                Sign In
              </button>
            ) : null}
            <button
              type="button"
              onClick={primaryAction}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#5145CD] px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-[#5145CD]/25 transition-colors hover:bg-[#4034B3]"
            >
              {primaryLabel} <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {children}

      {/* Structured Website Footer */}
      <footer className="border-t border-[#30364C] bg-[#0D101B] px-6 py-12">
        <div className="mx-auto grid max-w-6xl gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, '/')}
              className="flex items-center gap-2.5 text-[#F0F2FA] no-underline"
            >
              <SilkKiteMark size={26} />
              <span className="text-sm font-bold text-[#F0F2FA]">SilkKite</span>
            </a>
            <p className="m-0 text-xs leading-relaxed text-[#A8B0C6]">
              Your APIs, in flow. Build, test, mock, document, and load-test REST, GraphQL,
              WebSocket, and gRPC APIs in one workspace.
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="font-semibold uppercase tracking-wider text-[#F0F2FA]">Product</div>
            <ul className="m-0 list-none space-y-2 p-0 text-[#A8B0C6]">
              <li>
                <a
                  href="/home"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenWorkspace();
                  }}
                  className="transition-colors hover:text-[#F0F2FA]"
                >
                  API Platform (/home)
                </a>
              </li>
              <li>
                <a
                  href="/features"
                  onClick={(e) => handleLinkClick(e, '/features')}
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-[#F0F2FA]"
                >
                  <FileCode2 className="h-3.5 w-3.5" /> Features (/features)
                </a>
              </li>
              <li>
                <a
                  href="/#workflow"
                  onClick={(e) => handleLinkClick(e, '/')}
                  className="transition-colors hover:text-[#F0F2FA]"
                >
                  How It Works
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="font-semibold uppercase tracking-wider text-[#F0F2FA]">Resources</div>
            <ul className="m-0 list-none space-y-2 p-0 text-[#A8B0C6]">
              <li>
                <a
                  href="/help"
                  onClick={(e) => handleLinkClick(e, '/help')}
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-[#F0F2FA]"
                >
                  <BookOpen className="h-3.5 w-3.5" /> Help &amp; Guides (/help)
                </a>
              </li>
              <li>
                <a
                  href="/faq"
                  onClick={(e) => handleLinkClick(e, '/faq')}
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-[#F0F2FA]"
                >
                  <HelpCircle className="h-3.5 w-3.5" /> FAQ (/faq)
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="font-semibold uppercase tracking-wider text-[#F0F2FA]">Capabilities</div>
            <ul className="m-0 list-none space-y-2 p-0 text-[#A8B0C6]">
              <li>HTTP, GraphQL, WebSocket &amp; gRPC</li>
              <li>50-VU Load Testing &amp; SLA Gates</li>
              <li>Stateful Chaos Mocks &amp; Webhooks</li>
              <li>Secret Scanner &amp; Vault Sync</li>
            </ul>
          </div>
        </div>
        <div className="mx-auto mt-10 flex max-w-6xl flex-col items-center justify-between gap-2 border-t border-[#30364C] pt-6 text-xs text-[#A8B0C6] sm:flex-row">
          <span>SilkKite — Your APIs, in flow.</span>
          <span>Build, test and explore APIs in one workspace.</span>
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
    title: 'Multi-Protocol API Client',
    description:
      'Send HTTP/HTTPS, GraphQL queries with live schema introspection, persistent WebSockets, SSE streams, and gRPC Unary RPCs from any browser.',
  },
  {
    icon: Activity,
    title: 'Built-in Load & Stress Testing',
    description:
      'Run up to 50 concurrent Virtual Users with real-time RPS, p50/p95/p99 latency percentiles, and automated SLA pass/fail gates.',
  },
  {
    icon: Server,
    title: 'Stateful Chaos Mock Servers',
    description:
      'Spin up instant mock endpoints from saved responses with stateful CRUD, simulated latency (?__delay), fault injection (?__failRate), and live logs.',
  },
  {
    icon: Sparkles,
    title: 'Auto-Generated Tests & Types',
    description:
      'Generate pm.test + JSON schema assertions in one click, validate contracts, and export TypeScript, Zod, Pydantic, or Go types from live responses.',
  },
  {
    icon: ShieldCheck,
    title: 'Secret Leak & Vault Sync',
    description:
      'Automatically detect exposed tokens and API keys across collections, redact logs, and sync secrets from HashiCorp Vault KV v2.',
  },
  {
    icon: GitMerge,
    title: 'Universal Import & Team Sync',
    description:
      'Import Postman v2.1, OpenAPI 3.x, AsyncAPI, cURL, HAR, Insomnia, and Bruno. Merge collections, open PRs, and collaborate via invite codes.',
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Import or Build in Seconds',
    description:
      'Bring existing Postman, OpenAPI 3.x, AsyncAPI, cURL, HAR, Insomnia, or Bruno collections—or start fresh in a clean web workspace.',
  },
  {
    step: '02',
    title: 'Test, Script & Mock Together',
    description:
      'Chain requests in Visual Flows, run QuickJS pm.* scripts, validate contracts, mock edge-case failures, and inspect incoming webhooks.',
  },
  {
    step: '03',
    title: 'Load-Test & Ship Confidently',
    description:
      'Verify p95 latency targets under load, scan for secret leaks, publish /docs/:token portals, and enforce SLA gates in CI.',
  },
] as const;

const PROTOCOL_BADGES = [
  'HTTP / HTTPS',
  'GraphQL + Introspection',
  'WebSocket',
  'Server-Sent Events (SSE)',
  'gRPC Unary (.proto)',
] as const;

const IMPORT_BADGES = [
  'Postman v2.1',
  'OpenAPI 3.x / Swagger 2.0',
  'AsyncAPI 2.x / 3.x',
  'cURL',
  'HAR',
  'Insomnia',
  'Bruno',
] as const;

const ENTERPRISE_PILLARS = [
  {
    icon: Lock,
    title: 'Sandboxed QuickJS & Script Quarantine',
    description:
      'Imported collection scripts are quarantined until approved, and execute inside an isolated QuickJS sandbox with memory and timeout limits.',
  },
  {
    icon: Webhook,
    title: 'Webhook Catcher & Scheduled Monitors',
    description:
      'Inspect third-party callbacks at /api/v1/hooks/:token and schedule recurring collection health checks with Slack/Discord failure webhooks.',
  },
  {
    icon: Code2,
    title: 'Interactive /docs/:token Portals & Catalog',
    description:
      'Publish live API Reference portals with Try It Out execution for external consumers, or share approved internal APIs in your Private Catalog.',
  },
] as const;

const FREE_PREMIUM_FEATURES = [
  {
    title: '50-VU Load Testing & CI/SLA Gates',
    badge: 'Enterprise · Free',
    whatYouCanDo:
      'Stress-test endpoints with up to 50 concurrent Virtual Users, inspect p50/p95/p99 latency & RPS, and fail CI builds if SLA thresholds miss.',
  },
  {
    title: 'Visual Multi-Step API Flows',
    badge: 'Enterprise · Free',
    whatYouCanDo:
      'Chain requests visually, extract tokens or IDs from one response into the next step, and debug per-step execution traces.',
  },
  {
    title: 'Stateful Chaos Mocks & Live Logs',
    badge: 'Pro · Free',
    whatYouCanDo:
      'Simulate real CRUD state (?__stateful=true), slow networks (?__delay=500), and 503 outages (?__failRate=0.2) without touching backend code.',
  },
  {
    title: 'Secret Leak Scanner & Vault Sync',
    badge: 'Enterprise · Free',
    whatYouCanDo:
      'Scan collections for leaked keys before sharing and pull secrets directly from HashiCorp Vault KV v2 into masked variables.',
  },
  {
    title: 'API Governance Linter & Collection PRs',
    badge: 'Enterprise · Free',
    whatYouCanDo:
      'Score APIs 0–100 for auth, HTTPS, and test coverage, and review +added / ~modified / -removed diffs before merging collection PRs.',
  },
  {
    title: '1-Click Auto-Tests & Type Codegen',
    badge: 'Pro · Free',
    whatYouCanDo:
      'Generate pm.test + JSON schema assertions in one click and export TypeScript, Zod, Pydantic, or Go types from any live response.',
  },
  {
    title: 'Scheduled Monitors & Alert Webhooks',
    badge: 'Pro · Free',
    whatYouCanDo:
      'Run recurring collection checks on a schedule and get instant Slack, Discord, or custom webhook alerts when an API degrades.',
  },
  {
    title: 'Interactive /docs/:token & Private Catalog',
    badge: 'Enterprise · Free',
    whatYouCanDo:
      'Share public interactive API docs with Try It Out execution, or publish approved internal collections to your Private API Catalog.',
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
  const primaryLabel = isSignedIn ? 'Open Workspace' : 'Get Started Free';

  return (
    <WebsiteChrome
      activePath="/"
      isSignedIn={isSignedIn}
      onNavigate={navigate}
      onOpenWorkspace={openWorkspace}
      onSignIn={onSignIn}
      onSignUp={onSignUp}
    >
      {/* Hero Section */}
      <section className="relative overflow-hidden px-6 pb-16 pt-16 sm:pt-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-0 -z-0 h-[440px] w-[820px] -translate-x-1/2 rounded-full bg-gradient-to-tr from-[#5145CD]/25 via-[#A49BFF]/10 to-[#5EEAD4]/15 blur-3xl"
        />
        <div className="relative z-10 mx-auto max-w-5xl space-y-8 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#30364C] bg-[#171B2C] px-4 py-1.5 text-xs font-medium text-[#A49BFF]">
            <Sparkles className="h-3.5 w-3.5 text-[#5EEAD4]" />
            <span>SilkKite · Your APIs, in flow.</span>
          </div>

          <h1 className="m-0 text-4xl font-extrabold tracking-tight text-[#F0F2FA] sm:text-6xl sm:leading-[1.08]">
            Build, Test &amp; Explore APIs{' '}
            <span className="bg-gradient-to-r from-[#A49BFF] via-[#C1BBFF] to-[#5EEAD4] bg-clip-text text-transparent">
              in One Workspace.
            </span>
          </h1>

          <p className="mx-auto max-w-2xl text-base leading-relaxed text-[#A8B0C6] sm:text-lg">
            A lightweight, developer-first workspace to design, debug, mock, and load-test REST,
            GraphQL, WebSocket, and gRPC APIs—directly in your browser.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
            <button
              type="button"
              onClick={primaryAction}
              className="inline-flex items-center gap-2 rounded-lg bg-[#5145CD] px-6 py-3.5 text-sm font-semibold text-white shadow-xl shadow-[#5145CD]/25 transition-all hover:-translate-y-0.5 hover:bg-[#4034B3]"
            >
              {primaryLabel} <ArrowRight className="h-4 w-4" />
            </button>
            {!isSignedIn ? (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 rounded-lg border border-[#30364C] bg-[#171B2C] px-6 py-3.5 text-sm font-semibold text-[#F0F2FA] transition-colors hover:border-[#A49BFF]/50 hover:bg-[#1F243A]"
              >
                Sign In to Workspace
              </button>
            ) : null}
            <a
              href="/features"
              onClick={(e) => {
                e.preventDefault();
                navigate('/features');
              }}
              className="inline-flex items-center gap-2 rounded-lg px-5 py-3.5 text-sm font-medium text-[#A49BFF] transition-colors hover:text-[#C1BBFF]"
            >
              Explore All Features <ArrowRight className="h-4 w-4" />
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 pt-2 text-xs text-[#A8B0C6]">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#6EE7A0]" /> HTTP, GraphQL, WebSocket &amp; gRPC
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#6EE7A0]" /> Postman, OpenAPI, cURL &amp; Bruno Import
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#6EE7A0]" /> Built-in Load Testing &amp; Secret Scanner
            </span>
          </div>

          {/* Product Preview Window */}
          <div className="mx-auto mt-10 max-w-4xl overflow-hidden rounded-xl border border-[#30364C] bg-[#171B2C] text-left shadow-2xl shadow-black/40">
            <div className="flex items-center justify-between border-b border-[#30364C] bg-[#111525] px-4 py-2.5 text-xs text-[#A8B0C6]">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#FF9C93]/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#FCD34D]/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#6EE7A0]/80" />
                <span className="ml-2 font-mono text-[11px] text-[#F0F2FA]">
                  POST https://api.silkkite.dev/v1/orders/:orderId
                </span>
              </div>
              <span className="rounded bg-[#6EE7A0]/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#6EE7A0]">
                200 OK · 42 ms · p95 68 ms
              </span>
            </div>
            <div className="grid divide-y divide-[#30364C] md:grid-cols-2 md:divide-x md:divide-y-0">
              <div className="space-y-2 bg-[#111525] p-4 font-mono text-[11px] leading-relaxed text-[#F0F2FA]">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#A49BFF]">
                  <Terminal className="h-3.5 w-3.5" /> QuickJS pm.test &amp; Contract Check
                </div>
                <pre className="m-0 overflow-x-auto text-[#F0F2FA]">{`pm.test("Order created with valid schema", () => {
  pm.response.to.have.status(200);
  const body = pm.response.json();
  pm.expect(tv4.validate(body, orderSchema)).to.be.true;
});`}</pre>
              </div>
              <div className="space-y-2.5 p-4 text-xs">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#5EEAD4]">
                  Live Runner, Load &amp; Security Telemetry
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg border border-[#30364C] bg-[#111525] p-2.5">
                    <div className="text-[#A8B0C6]">Load Test (50 VUs)</div>
                    <div className="font-mono font-semibold text-[#F0F2FA]">1,240 req/s · 0% err</div>
                  </div>
                  <div className="rounded-lg border border-[#30364C] bg-[#111525] p-2.5">
                    <div className="text-[#A8B0C6]">Governance Score</div>
                    <div className="font-mono font-semibold text-[#6EE7A0]">96 / 100 · Passed</div>
                  </div>
                  <div className="rounded-lg border border-[#30364C] bg-[#111525] p-2.5">
                    <div className="text-[#A8B0C6]">Chaos Mock</div>
                    <div className="font-mono font-semibold text-[#FCD34D]">?__stateful=true</div>
                  </div>
                  <div className="rounded-lg border border-[#30364C] bg-[#111525] p-2.5">
                    <div className="text-[#A8B0C6]">Secret Scan</div>
                    <div className="font-mono font-semibold text-[#6EE7A0]">0 leaks detected</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Protocols & Import Compatibility */}
      <section className="border-t border-[#30364C] bg-[#131727] px-6 py-10">
        <div className="mx-auto max-w-6xl space-y-5 text-center">
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
            <span className="mr-2 font-semibold uppercase tracking-wider text-[#A8B0C6]">Protocols:</span>
            {PROTOCOL_BADGES.map((p) => (
              <span
                key={p}
                className="rounded-full border border-[#30364C] bg-[#171B2C] px-3 py-1 font-medium text-[#F0F2FA]"
              >
                {p}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
            <span className="mr-2 font-semibold uppercase tracking-wider text-[#A8B0C6]">Import &amp; Sync:</span>
            {IMPORT_BADGES.map((fmt) => (
              <span
                key={fmt}
                className="rounded-full border border-[#5145CD]/40 bg-[#302A52] px-3 py-1 font-medium text-[#C1BBFF]"
              >
                {fmt}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* What We Provide */}
      <section id="features" className="border-t border-[#30364C] bg-[#101321] px-6 py-20">
        <div className="mx-auto max-w-6xl space-y-12">
          <div className="mx-auto max-w-2xl space-y-3 text-center">
            <p className="m-0 text-xs font-semibold uppercase tracking-widest text-[#5EEAD4]">
              Platform Capabilities
            </p>
            <h2 className="m-0 text-3xl font-bold tracking-tight text-[#F0F2FA]">
              What You Get with SilkKite
            </h2>
            <p className="m-0 text-sm leading-relaxed text-[#A8B0C6]">
              Full Postman compatibility paired with modern developer tooling—auto-generated tests,
              type codegen, chaos mocking, and performance SLA gates.
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {LANDING_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="group rounded-xl border border-[#30364C] bg-[#171B2C] p-6 transition-all hover:border-[#A49BFF]/50 hover:bg-[#1C2136]"
                >
                  <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#302A52] text-[#A49BFF]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="m-0 mb-2 text-base font-semibold text-[#F0F2FA]">{item.title}</h3>
                  <p className="m-0 text-sm leading-relaxed text-[#A8B0C6]">{item.description}</p>
                </div>
              );
            })}
          </div>

          <div className="text-center">
            <a
              href="/features"
              onClick={(e) => {
                e.preventDefault();
                navigate('/features');
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-[#A49BFF]/40 bg-[#302A52] px-5 py-2.5 text-sm font-semibold text-[#C1BBFF] transition-colors hover:bg-[#3B3464]"
            >
              View all 17+ features &amp; how-to guides <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Premium Features Included Free */}
      <section className="border-t border-[#30364C] bg-[#0E1220] px-6 py-20">
        <div className="mx-auto max-w-6xl space-y-10">
          <div className="mx-auto max-w-2xl space-y-3 text-center">
            <p className="m-0 text-xs font-semibold uppercase tracking-widest text-[#5EEAD4]">
              No Paywalls · Everything Included
            </p>
            <h2 className="m-0 text-3xl font-bold tracking-tight text-[#F0F2FA]">
              Premium Features We Provide for Free
            </h2>
            <p className="m-0 text-sm leading-relaxed text-[#A8B0C6]">
              Other API tools gate load testing, flows, monitors, governance, and secret vaults behind
              expensive enterprise tiers. In SilkKite, they are built in and free to use.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FREE_PREMIUM_FEATURES.map((feat) => (
              <div
                key={feat.title}
                className="flex flex-col justify-between space-y-3 rounded-xl border border-[#30364C] bg-[#171B2C] p-5"
              >
                <div className="space-y-2">
                  <span className="inline-block rounded-full border border-[#5EEAD4]/30 bg-[#0F766E]/25 px-2.5 py-0.5 text-[10px] font-semibold text-[#5EEAD4]">
                    {feat.badge}
                  </span>
                  <h3 className="m-0 text-sm font-semibold text-[#F0F2FA]">{feat.title}</h3>
                  <p className="m-0 text-xs leading-relaxed text-[#A8B0C6]">{feat.whatYouCanDo}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="text-center">
            <a
              href="/features"
              onClick={(e) => {
                e.preventDefault();
                navigate('/features');
              }}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#5EEAD4] transition-colors hover:underline"
            >
              See step-by-step how to use every feature <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="workflow" className="border-t border-[#30364C] bg-[#131727] px-6 py-20">
        <div className="mx-auto max-w-5xl space-y-12">
          <div className="mx-auto max-w-2xl space-y-3 text-center">
            <p className="m-0 text-xs font-semibold uppercase tracking-widest text-[#5EEAD4]">
              Simple Workflow
            </p>
            <h2 className="m-0 text-3xl font-bold tracking-tight text-[#F0F2FA]">
              From First Request to Production Confidence
            </h2>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {WORKFLOW_STEPS.map((w) => (
              <div
                key={w.step}
                className="space-y-3 rounded-xl border border-[#30364C] bg-[#171B2C] p-6"
              >
                <span className="inline-block font-mono text-xs font-bold text-[#A49BFF]">
                  STEP {w.step}
                </span>
                <h3 className="m-0 text-base font-semibold text-[#F0F2FA]">{w.title}</h3>
                <p className="m-0 text-sm leading-relaxed text-[#A8B0C6]">{w.description}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {ENTERPRISE_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="space-y-2.5 rounded-xl border border-[#30364C] bg-[#171B2C] p-5"
                >
                  <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F766E]/25 text-[#5EEAD4]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="m-0 text-sm font-semibold text-[#F0F2FA]">{pillar.title}</h3>
                  <p className="m-0 text-xs leading-relaxed text-[#A8B0C6]">{pillar.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FAQ Preview */}
      <section className="border-t border-[#30364C] bg-[#101321] px-6 py-20">
        <div className="mx-auto max-w-4xl space-y-8">
          <div className="space-y-2 text-center">
            <p className="m-0 text-xs font-semibold uppercase tracking-widest text-[#5EEAD4]">
              Common Questions
            </p>
            <h2 className="m-0 text-3xl font-bold tracking-tight text-[#F0F2FA]">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {FAQ_ITEMS.slice(0, 4).map((item) => (
              <div
                key={item.question}
                className="space-y-2 rounded-xl border border-[#30364C] bg-[#171B2C] p-5"
              >
                <h3 className="m-0 text-sm font-semibold text-[#F0F2FA]">{item.question}</h3>
                <p className="m-0 text-xs leading-relaxed text-[#A8B0C6]">{item.answer}</p>
              </div>
            ))}
          </div>

          <div className="text-center">
            <a
              href="/faq"
              onClick={(e) => {
                e.preventDefault();
                navigate('/faq');
              }}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#A49BFF] transition-colors hover:text-[#C1BBFF]"
            >
              Read all FAQs <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="border-t border-[#30364C] bg-[#131727] px-6 py-16">
        <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-6 rounded-xl border border-[#5145CD]/40 bg-gradient-to-r from-[#302A52] via-[#171B2C] to-[#0F766E]/20 p-8 md:flex-row md:items-center">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#5EEAD4]">
              <Globe className="h-4 w-4" />
              <span>Your APIs, in flow.</span>
            </div>
            <h2 className="m-0 text-2xl font-bold text-[#F0F2FA]">Start working on SilkKite today</h2>
            <p className="m-0 text-sm text-[#A8B0C6]">
              Import your collections, invite your team, and ship reliable APIs faster.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={primaryAction}
              className="inline-flex items-center gap-2 rounded-lg bg-[#5145CD] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-[#5145CD]/25 transition-colors hover:bg-[#4034B3]"
            >
              {primaryLabel} <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    </WebsiteChrome>
  );
}
