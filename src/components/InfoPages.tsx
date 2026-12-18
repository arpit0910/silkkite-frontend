import { ArrowLeft, BookOpen, HelpCircle, Sparkles } from 'lucide-react';
import { Badge, Button } from '../ui/index.js';

export type InfoPageKind = 'features' | 'help' | 'faq';

interface InfoPagesProps {
  page: InfoPageKind;
  variant?: 'app' | 'website';
  onNavigate: (page: InfoPageKind) => void;
  onClose: () => void;
}

export const FEATURES_SECTIONS = [
  {
    category: 'Protocols & Request Building',
    badge: 'Core · Free',
    items: [
      {
        title: 'HTTP/HTTPS, Multipart, Binary & GraphQL Client',
        tier: 'Included Free',
        description:
          'Send REST and GraphQL requests with GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS, or CUSTOM methods, plus raw JSON/XML/Text, URL-encoded forms, Multipart/Form-Data, Binary uploads, and GraphQL queries with live Schema Introspection.',
        howToUse: [
          'Select a method and enter the endpoint URL in the Request Editor.',
          'Open the Body tab and pick none, raw, urlencoded, multipart, binary, or graphql.',
          'In graphql mode, click Fetch Schema to introspect the endpoint and click schema fields to insert them into your query.',
        ],
      },
      {
        title: 'WebSocket, SSE & raw gRPC frames',
        tier: 'Pro · Free',
        description:
          'Test real-time persistent WebSocket connections, inspect Server-Sent Events (SSE) streams, and inspect .proto outlines and send raw UTF-8 payloads in a gRPC frame. Protobuf message encoding and decoding are not implemented.',
        howToUse: [
          'Open the Streams tab in the Request Editor and choose WebSocket, SSE, or gRPC.',
          'For WebSocket/SSE, enter ws://, wss://, or an SSE URL and click Connect to send and inspect messages.',
          'For gRPC, paste or load your .proto schema, select the service/method, enter raw payload text, and inspect the frame exchange. This does not encode or decode Protobuf messages.',
        ],
      },
      {
        title: 'Smart URL, Path Vars, Dynamic Tokens & Environments',
        tier: 'Included Free',
        description:
          'Resolve :pathVar URL segments, {{variable}} templates across Iteration Data > Environment > Collection > Global precedence, and dynamic tokens ({{$timestamp}}, {{$isoTimestamp}}, {{$guid}}, {{$uuid}}, {{$randomInt}}, {{$randomEmail}}, {{$randomBoolean}}, {{$randomHexColor}}).',
        howToUse: [
          'Use :varName in the URL bar to edit path parameters inline in the Params tab.',
          'Select an active Environment from the top-right dropdown and reference keys with {{variableName}}.',
          'Click the {{$}} picker in the Request Editor to insert dynamic tokens into URLs, headers, or bodies.',
        ],
      },
      {
        title: 'Auth Schemes, Cookies & Dual Execution Modes',
        tier: 'Included Free',
        description:
          'Authenticate with Inherit, None, Basic, Bearer, API Key, OAuth 2.0 (PKCE & Client Credentials), OAuth 1.0, AWS SigV4, Digest, Hawk, and NTLM, manage domain cookies, and switch between Backend Runner and Browser Direct execution.',
        howToUse: [
          'Open the Auth tab in the Request Editor, pick an auth scheme, and fill in credentials (use {{secretVar}} for sensitive tokens).',
          'Click Cookies in the toolbar to inspect, add, or clear domain cookies.',
          'Use the execution mode toggle in the top bar: Backend Runner avoids CORS and runs full auth/scripts; Browser Direct reaches local/LAN services directly.',
        ],
      },
      {
        title: '6-Language Code Snippet Generator',
        tier: 'Included Free',
        description:
          'Generate ready-to-run snippets for cURL, JavaScript (fetch), Node.js (axios), Python (requests), Go (net/http), and Ruby (net/http) from the resolved request with secrets redacted by default.',
        howToUse: [
          'Configure your URL, auth, headers, and body in the Request Editor.',
          'Click Code in the Request Editor toolbar and pick your target language.',
          'Toggle Reveal secrets only if you need raw secret values included before copying.',
        ],
      },
    ],
  },
  {
    category: 'Testing, Flows, Contract Validation & Codegen',
    badge: 'Pro · Free',
    items: [
      {
        title: 'Sandboxed QuickJS pm.* Scripts & Visual Test-Case Builder',
        tier: 'Pro · Free',
        description:
          'Run pre-request and post-response scripts with pm.test, pm.expect, pm.sendRequest, pm.cookies, pm.visualizer.set, pm.execution.setNextRequest, CryptoJS, lodash (_), and tv4—or build assertions visually with zero code.',
        howToUse: [
          'Open the Scripts tab in the Request Editor.',
          'Use the Visual Test-Case Builder to add Status Code, Max Latency, Header Contains, or JSON Path Equals rules and click Apply to Post-Response, or write custom JS.',
          'For imported collections, check Approved on the script or click Approve All Scripts in Collection Settings.',
        ],
      },
      {
        title: '1-Click Auto-Tests, Contract Validation & Type Codegen',
        tier: 'Pro · Free',
        description:
          'Generate pm.test suites in 1 click, validate responses against JSON schemas/status/content-type in the Contract tab, and generate TypeScript, Zod, Pydantic, or Go types from live responses.',
        howToUse: [
          'Send a request to populate the Response Inspector.',
          'Click Generate pm.test in the Response Inspector toolbar to append status, latency, and tv4 schema tests automatically.',
          'Open the Contract tab to infer or paste a JSON schema and validate responses, or open the Types tab to copy TypeScript, Zod, Pydantic, or Go definitions.',
        ],
      },
      {
        title: 'Live JSONPath Filter, Variable Promotion & Latency Trends',
        tier: 'Pro · Free',
        description:
          'Query large JSON payloads live, promote any JSON path or response header into an Environment or Collection variable, and track historical min, avg, and p95 latency per endpoint.',
        howToUse: [
          'In the Response Inspector Body tab, type a path into Filter JSON path (e.g. data.items[0].name).',
          'Open the Promote tab, pick a JSON path or header, choose Environment or Collection scope (and optional Secret flag), and save.',
          'Check Trend (n=...): min · avg · p95 ms next to the response timing summary after multiple runs.',
        ],
      },
      {
        title: 'Visual Multi-Step API Flows',
        tier: 'Enterprise · Free',
        description:
          'Chain multiple API requests sequentially, extract values from one response into runtime variables for downstream steps, assert expected status codes, and inspect per-step traces.',
        howToUse: [
          'Click Flows in the left sidebar and create or select a Flow.',
          'Add steps from your collections, map extractPath -> saveVar between steps, and set expected status codes.',
          'Click Run Flow to execute the chain and inspect per-step status, timing, and extracted variables.',
        ],
      },
    ],
  },
  {
    category: 'Load Testing, Monitors, Governance & Security',
    badge: 'Enterprise · Free',
    items: [
      {
        title: 'Collection Runner, Load Testing & CI/SLA Gates',
        tier: 'Enterprise · Free',
        description:
          'Run collections sequentially with JSON/CSV data files or simulate 1–50 concurrent Virtual Users (1–100 iterations/VU) with RPS throughput, p50/p95/p99 latency metrics, SLA thresholds, and CLI JUnit reporting.',
        howToUse: [
          'Click the Play icon on any collection in the left sidebar to open the Runner.',
          'Choose Functional Run (with optional JSON/CSV iteration data) or Load Test (configure Virtual Users, Iterations/VU, Max p95 SLA, and Min Pass Rate).',
          'For CI pipelines, run the CLI with --env, --data, --max-p95, --min-pass-rate, and --junit flags.',
        ],
      },
      {
        title: 'Scheduled Monitors & Alert Webhooks',
        tier: 'Pro · Free',
        description:
          'Schedule recurring collection health checks on an interval and trigger failure notifications to Slack, Discord, or custom webhook URLs.',
        howToUse: [
          'Open Monitors in the left sidebar and click New.',
          'Select the target collection, environment, schedule interval, and optional Failure Alert Webhook URL.',
          'Click Run Now anytime to trigger an immediate check and inspect run history.',
        ],
      },
      {
        title: 'Secret Leak Scanner & External Secret Vault Sync',
        tier: 'Enterprise · Free',
        description:
          'Detect hardcoded API keys, tokens, and private keys across collections, redact secrets automatically, and sync secrets from HashiCorp Vault KV v2 or custom JSON endpoints into masked variables.',
        howToUse: [
          'Open Collection Settings (sliders icon) -> General and click Scan Secrets to audit requests for exposed credentials.',
          'Open Workspace Settings (gear icon in the top bar) -> External Secret Vault Sync.',
          'Select HashiCorp Vault KV v2 or Custom JSON Endpoint, configure the URL/token/path, and sync secrets directly into masked environment variables.',
        ],
      },
      {
        title: 'API Governance Linter & Collection Pull Requests',
        tier: 'Enterprise · Free',
        description:
          'Score collections (0–100) for auth coverage, HTTPS usage, naming, descriptions, and test coverage, and review/merge Collection Pull Requests with added/modified/removed diffs.',
        howToUse: [
          'Open Collection Settings -> General and click Governance Lint to view your 0–100 score and actionable findings.',
          'Use Open PR / Pull Requests in Collection Settings to compare changes between collections (+added ~modified -removed).',
          'Review diffs and click Approve & Merge to apply changes cleanly.',
        ],
      },
    ],
  },
  {
    category: 'Mocking, Webhooks, Docs & Collaboration',
    badge: 'Platform · Free',
    items: [
      {
        title: 'Stateful Chaos Mocks, Saved Examples & Live Logs',
        tier: 'Pro · Free',
        description:
          'Serve saved response examples, enable stateful CRUD mocks, inject chaos latency/failures, and inspect live mock server traffic.',
        howToUse: [
          'Click Save Example in the Response Inspector after any run, and manage examples in the Examples tab (Use Body, Rename, Delete).',
          'Open Mocks in the left sidebar to copy your /api/v1/mock/<workspaceId>/<path> endpoint.',
          'Append ?__delay=500, ?__failRate=0.2, or ?__stateful=true to test resilience/CRUD, and click Logs to inspect incoming mock requests.',
        ],
      },
      {
        title: 'Webhook & Callback Inspector',
        tier: 'Pro · Free',
        description:
          'Generate instant callback URLs to capture and inspect incoming webhook headers, query parameters, and payloads in real time.',
        howToUse: [
          'Click Hooks in the left sidebar to copy your /api/v1/hooks/<token> catcher URL.',
          'Point Stripe, GitHub, or any third-party webhook sender to that URL.',
          'Click Refresh in Hooks to inspect captured headers and request bodies.',
        ],
      },
      {
        title: 'Interactive API Docs Portal & Private API Network Catalog',
        tier: 'Enterprise · Free',
        description:
          'Publish interactive /docs/:token API Reference portals with live "Try It Out" execution, or share approved internal APIs across workspaces via the Private Catalog.',
        howToUse: [
          'Click Share in the Request Editor to copy a public /docs/:token API Reference Portal link with live Try It Out.',
          'To share internally, open Collection Settings and click Publish to Catalog.',
          'Open Catalog in the left sidebar to browse and import approved APIs into any workspace.',
        ],
      },
      {
        title: 'Universal Import, Merge, Join/Remove, Ctrl+K & Offline Mode',
        tier: 'Included Free',
        description:
          'Import Postman v2.1, Environments, OpenAPI 3.x / Swagger 2.0 (JSON, YAML, or URL), AsyncAPI 2.x/3.x, cURL, HAR, Insomnia, and Bruno; merge collections; join via invite codes; jump anywhere with Ctrl+K / Cmd+K; and browse offline.',
        howToUse: [
          'Click Import in the sidebar to paste or upload specs/files, or use Refresh OpenAPI in Collection Settings to diff and sync spec updates.',
          'Click Merge (git-merge icon) to combine 2+ collections, or Join to link a shared collection via invite code (use Remove to unlink, or typed-name confirmation to delete owned collections).',
          'Press Ctrl+K (or Cmd+K on Mac) to open the Command Palette; cached collections and environments remain viewable offline with Browser Direct mode.',
        ],
      },
    ],
  },
  {
    category: 'Developer Productivity, Debugging & Access Control',
    badge: 'Platform · Included',
    items: [
      {
        title: 'cURL URL-Bar Paste, Bulk Edit & Header Presets',
        tier: 'Included Free',
        description:
          'Paste any cURL command directly into the Request URL bar to auto-fill method, URL, headers, body, and Basic auth. Switch Params/Headers to Bulk Edit mode or insert common HTTP headers in one click.',
        howToUse: [
          'Copy any cURL command and paste it directly into the Request URL bar.',
          'Open the Headers tab and use + Common header… or <datalist> autocomplete for standard HTTP keys and values.',
          'Click Bulk Edit in Params or Headers to paste or edit multiple Key: Value lines at once (prefix with // to disable a row).',
        ],
      },
      {
        title: 'Ctrl+F Find-in-Response, Response Diff & Wire Console',
        tier: 'Included Free',
        description:
          'Search large JSON/XML/HTML responses with match counts and next/prev navigation, diff any response against a Saved Example or History run, and inspect every outbound header and script log in the Console drawer.',
        howToUse: [
          'Click Find (or press Ctrl+F inside the Response Inspector) to highlight and jump between matches.',
          'Open the Diff tab in Response Inspector to compare the current response against any Saved Example or previous run.',
          'Click Console in the bottom status bar to inspect resolved URLs, request/response headers, and console.log() output.',
        ],
      },
      {
        title: '1-Click Faker Mocks, Auto-Retry & Collection Run Reports',
        tier: 'Included Free',
        description:
          'Convert live JSON responses into dynamic Faker mock endpoints ({{$uuid}}, {{$randomEmail}}, {{$isoTimestamp}}), configure automatic retries on 5xx/network errors, and export HTML or JUnit XML Collection Run Reports.',
        howToUse: [
          'Click Generate Mock in the Response Inspector toolbar to templatize a live JSON response into a dynamic mock.',
          'In Request Settings, configure Auto-Retry count (0–5) and retry delay (ms) plus quick Timeout presets.',
          'Run any collection from the sidebar Play icon and click View Final Report to inspect pass rates and export HTML or JUnit XML.',
        ],
      },
      {
        title: 'Single-Device Sessions, Personal Access Tokens & Workspace Backups',
        tier: 'Included Free',
        description:
          'Protect accounts with automatic single-device session enforcement, generate scoped Personal Access Tokens (pp_pat_*) for CLI/CI pipelines, and download full Workspace JSON backups in one click.',
        howToUse: [
          'Open your User Profile from the top bar to generate or revoke Personal Access Tokens for CLI and CI/CD.',
          'Signing in on a new device automatically invalidates older browser sessions.',
          'Open Workspace Settings (gear icon) and click Export Full Backup (JSON) to download all collections, environments, and examples.',
        ],
      },
    ],
  },
] as const;

export const HELP_GUIDES = [
  {
    title: '1. Quick Start: Send Your First Request',
    steps: [
      'Sign in or create an account from the top bar (or use OIDC / SSO if configured by your organisation).',
      'Create a Collection in the left sidebar or click Import to bring in Postman v2.1, OpenAPI 3.0, cURL, HAR, Insomnia, or Bruno files.',
      'Select an active Environment from the top-right dropdown if your requests reference {{baseUrl}} or other environment variables.',
      'Enter your URL, headers, auth, or body and click Send to inspect status, timing, cookies, headers, and formatted body.',
    ],
  },
  {
    title: '2. Variable Precedence & Dynamic Helpers',
    steps: [
      'Variables resolve in strict precedence: Iteration Data > Environment > Collection > Global.',
      'Mark sensitive credentials as Secret so values are masked in the UI, redacted from run history, and excluded from exports.',
      'Use built-in dynamic placeholders such as {{$timestamp}}, {{$isoTimestamp}}, {{$guid}}, and {{$randomInt}} in URLs, headers, bodies, and mock responses.',
    ],
  },
  {
    title: '3. Backend Runner vs Browser Direct Mode',
    steps: [
      'Backend Runner (default) executes requests through the SilkKite server: it bypasses browser CORS restrictions, runs QuickJS scripts, signs AWS SigV4/Hawk/NTLM auth, and enforces SSRF protections.',
      'Browser Direct executes requests directly from your browser tab, useful for hitting local or LAN services reachable only from your workstation.',
    ],
  },
  {
    title: '4. Collection Runner, Load Testing & CLI',
    steps: [
      'Open any collection menu and click Run Collection to execute requests sequentially (Functional Run) or concurrently (Load Test).',
      'In Load Test mode, configure Virtual Users (1–50), Iterations per VU (1–100), and optional Max p95 SLA / Min Pass Rate thresholds.',
      'For CI pipelines, run exported collections via the CLI with --env, --data, --max-p95, --min-pass-rate, and --junit.',
    ],
  },
] as const;

export const FAQ_ITEMS = [
  {
    question: 'Why do I see "Failed to fetch" or CORS errors when sending a request?',
    answer:
      'Switch execution mode to Backend Runner in the top bar if you are testing third-party APIs that do not send browser CORS headers. If accessing SilkKite from a LAN IP, make sure the frontend and backend servers are reachable and using the configured /api/v1 proxy.',
  },
  {
    question: 'How does SilkKite protect secrets and API keys?',
    answer:
      'Variables marked as Secret are masked in the editor, omitted from exports, and automatically redacted from stored run history. You can also open Collection Settings and click Scan Secrets to detect hardcoded tokens or private keys across requests.',
  },
  {
    question: 'How can I simulate slow responses or 503 errors in a Mock Server?',
    answer:
      'Pass ?__delay=500 (or header x-mock-delay: 500) to inject up to 5000ms of latency, and ?__failRate=0.2 (or header x-mock-fail-rate: 0.2) to randomly return HTTP 503 responses for resilience testing.',
  },
  {
    question: 'Why are scripts in imported collections quarantined?',
    answer:
      'To protect against untrusted code in third-party collections, imported pre-request and post-response scripts are quarantined by default. Review them and use Approve All Scripts in Collection Settings (or approve individually) before running.',
  },
  {
    question: 'Can I generate tests and TypeScript/Zod/Go types from an API response?',
    answer:
      'Yes. After sending a request, click Generate pm.test in the Response Inspector toolbar to append status, latency, and tv4 JSON schema tests, or open the Types tab to copy TypeScript, Zod, Pydantic, or Go definitions.',
  },
  {
    question: 'Where do per-endpoint latency trends come from?',
    answer:
      'The Response Inspector aggregates historical run timings for the active request in your current workspace and displays min, avg, and p95 latency right beside the response timing summary.',
  },
  {
    question: 'How do I share interactive API docs or catch incoming webhooks?',
    answer:
      'Click Share in the Request Editor to generate a /docs/:token Interactive API Docs Portal URL with live "Try It Out" execution. Open Hooks in the left sidebar to copy a /api/v1/hooks/:token webhook catcher URL and inspect incoming payloads.',
  },
  {
    question: 'How do I use Ctrl+K / Cmd+K, Flows, and Offline Mode?',
    answer:
      'Press Ctrl+K (or Cmd+K on Mac) anywhere in the workspace to jump to requests, environments, or actions. Use Flows in the left sidebar to chain multi-step requests, and note that previously opened collections and environments are cached locally for offline viewing and Browser Direct requests (Backend Runner execution requires server connectivity).',
  },
] as const;

export function InfoPages({ page, variant = 'app', onNavigate, onClose }: InfoPagesProps) {
  const isWebsite = variant === 'website';
  const subtitle =
    page === 'features'
      ? 'Explore everything included in SilkKite Web — from multi-protocol API requests to load testing, chaos mocks, and security scanning.'
      : page === 'help'
        ? 'Step-by-step documentation to help your team configure environments, run collections, and automate API tests.'
        : 'Answers to common questions about request execution, secrets, mocking, script security, and performance metrics.';

  return (
    <main
      aria-label={`${page} page`}
      className={`flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-10 ${
        isWebsite ? 'bg-[#101321] text-[#f0f2fa]' : 'bg-[var(--pp-bg)]'
      }`}
    >
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <div className={`space-y-3 border-b pb-5 ${isWebsite ? 'border-white/10' : 'border-[var(--pp-border)]'}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button size="sm" variant="secondary" onClick={onClose}>
              <ArrowLeft className="h-3.5 w-3.5" /> {isWebsite ? 'Back to Website' : 'Back to App'}
            </Button>
            <div className="flex items-center gap-1.5">
              {([
                ['features', 'Features', Sparkles],
                ['help', 'Help', BookOpen],
                ['faq', 'FAQ', HelpCircle],
              ] as const).map(([key, label, Icon]) => (
                <Button
                  key={key}
                  size="sm"
                  variant={page === key ? 'primary' : 'ghost'}
                  onClick={() => onNavigate(key)}
                >
                  <Icon className="h-3.5 w-3.5" /> {label}
                </Button>
              ))}
            </div>
          </div>
          <div className="space-y-1">
            <h1 className={`m-0 text-2xl font-bold ${isWebsite ? 'text-white' : 'text-[var(--pp-text)]'}`}>
              {page === 'faq' ? 'Frequently Asked Questions' : page === 'help' ? 'Help & Documentation' : 'SilkKite Features'}
            </h1>
            <p className={`m-0 text-xs leading-relaxed ${isWebsite ? 'text-slate-400' : 'text-[var(--pp-text-muted)]'}`}>
              {subtitle}
            </p>
          </div>
        </div>

        {page === 'features' ? (
          <div className="space-y-6">
            <div
              className={`rounded-xl border p-4 text-xs ${
                isWebsite
                  ? 'border-[#984b34]/40 bg-[#523a2a]/50 text-[#f0f2fa]'
                  : 'border-[var(--pp-border)] bg-[var(--pp-surface)] text-[var(--pp-text)]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">17 Core, Pro &amp; Enterprise Features — 100% Free</span>
                  <p className={`m-0 mt-1 text-xs ${isWebsite ? 'text-[#a8b0c6]' : 'text-[var(--pp-text-muted)]'}`}>
                    Capabilities that normally require paid seats elsewhere—load testing, visual flows,
                    chaos mocks, secret scanning, Vault sync, governance linting, and live docs—are
                    all included out of the box in SilkKite.
                  </p>
                </div>
                <Badge tone="success">All Included Free</Badge>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {FEATURES_SECTIONS.map((s) => (
                  <a
                    key={s.category}
                    href={`#cat-${s.category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium no-underline transition-colors ${
                      isWebsite
                        ? 'border-[#30364c] bg-[#171b2c] text-[#e9dbd1] hover:border-[#decabc]'
                        : 'border-[var(--pp-border)] bg-[var(--pp-surface-elevated)] text-[var(--pp-text)]'
                    }`}
                  >
                    {s.category}
                  </a>
                ))}
              </div>
            </div>
            {FEATURES_SECTIONS.map((section) => (
              <section
                id={`cat-${section.category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                key={section.category}
                className={`overflow-hidden rounded-xl border ${
                  isWebsite
                    ? 'border-white/10 bg-white/[0.03]'
                    : 'border-[var(--pp-border)] bg-[var(--pp-surface)]'
                }`}
              >
                <div
                  className={`flex items-center justify-between border-b px-5 py-3 ${
                    isWebsite
                      ? 'border-white/10 bg-white/[0.04]'
                      : 'border-[var(--pp-border)] bg-[var(--pp-surface-elevated)]/40'
                  }`}
                >
                  <h2 className={`m-0 text-sm font-semibold ${isWebsite ? 'text-white' : 'text-[var(--pp-text)]'}`}>
                    {section.category}
                  </h2>
                  <Badge tone="neutral">{section.badge}</Badge>
                </div>
                <div className={`divide-y ${isWebsite ? 'divide-white/10' : 'divide-[var(--pp-border)]'}`}>
                  {section.items.map((item) => (
                    <div key={item.title} className="space-y-2 px-5 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className={`m-0 text-xs font-semibold ${isWebsite ? 'text-white' : 'text-[var(--pp-text)]'}`}>
                          {item.title}
                        </h3>
                        <Badge tone={item.tier.startsWith('Enterprise') ? 'info' : item.tier.startsWith('Pro') ? 'success' : 'neutral'}>
                          {item.tier}
                        </Badge>
                      </div>
                      <p className={`m-0 text-xs leading-relaxed ${isWebsite ? 'text-slate-300' : 'text-[var(--pp-text-muted)]'}`}>
                        {item.description}
                      </p>
                      <div
                        className={`rounded-md border px-3 py-2 ${
                          isWebsite
                            ? 'border-white/10 bg-[#090d16]/80'
                            : 'border-[var(--pp-border)] bg-[var(--pp-surface-elevated)]/30'
                        }`}
                      >
                        <div
                          className={`mb-1 text-[11px] font-semibold uppercase tracking-wide ${
                            isWebsite ? 'text-[#5eead4]' : 'text-[var(--sk-teal)]'
                          }`}
                        >
                          How to use
                        </div>
                        <ol
                          className={`m-0 list-decimal space-y-1 pl-4 text-xs leading-relaxed ${
                            isWebsite ? 'text-slate-400' : 'text-[var(--pp-text-muted)]'
                          }`}
                        >
                          {item.howToUse.map((step, stepIndex) => (
                            <li key={stepIndex}>{step}</li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : page === 'help' ? (
          <div className="space-y-4">
            {HELP_GUIDES.map((guide) => (
              <section
                key={guide.title}
                className={`space-y-3 rounded-xl border p-5 ${
                  isWebsite
                    ? 'border-white/10 bg-white/[0.03]'
                    : 'border-[var(--pp-border)] bg-[var(--pp-surface)]'
                }`}
              >
                <h2 className={`m-0 text-sm font-semibold ${isWebsite ? 'text-white' : 'text-[var(--pp-text)]'}`}>
                  {guide.title}
                </h2>
                <ol
                  className={`m-0 list-decimal space-y-2 pl-5 text-xs leading-relaxed ${
                    isWebsite ? 'text-slate-300' : 'text-[var(--pp-text-muted)]'
                  }`}
                >
                  {guide.steps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        ) : (
          <div
            className={`divide-y rounded-xl border ${
              isWebsite
                ? 'divide-white/10 border-white/10 bg-white/[0.03]'
                : 'divide-[var(--pp-border)] border-[var(--pp-border)] bg-[var(--pp-surface)]'
            }`}
          >
            {FAQ_ITEMS.map((item, idx) => (
              <article key={item.question} className="space-y-1.5 p-5">
                <h2 className={`m-0 text-xs font-semibold ${isWebsite ? 'text-white' : 'text-[var(--pp-text)]'}`}>
                  Q{idx + 1}. {item.question}
                </h2>
                <p className={`m-0 text-xs leading-relaxed ${isWebsite ? 'text-slate-300' : 'text-[var(--pp-text-muted)]'}`}>
                  {item.answer}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
