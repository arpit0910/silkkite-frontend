export const PUBLIC_PAGES = {
  '/': {
    title: 'SilkKite — Build, Test & Monitor APIs in One Free Workspace',
    description: 'Build API requests, automate checks, test load, mock services, monitor endpoints, capture emails and collaborate with your team in one free developer workspace.',
  },
  '/about': {
    title: 'About SilkKite | API Development & Testing Workspace',
    description: 'Learn how SilkKite brings API requests, response inspection, testing and team workflows into one free workspace.',
  },
  '/contact': {
    title: 'Contact & Support | SilkKite',
    description: 'Find SilkKite help, prepare an issue report and understand who manages your workspace or self-hosted deployment.',
  },
  '/privacy': {
    title: 'Privacy Policy Draft | SilkKite',
    description: 'Review draft of the SilkKite privacy policy. Operator details and policy decisions are pending.',
    draft: true,
  },
  '/terms': {
    title: 'Terms of Use Draft | SilkKite',
    description: 'Review draft of the SilkKite terms of use. These terms have not been adopted as the service agreement.',
    draft: true,
  },
  '/tools/json-formatter': { title: 'JSON Formatter & Validator | SilkKite', description: 'Format, minify and validate JSON locally in your browser. Inspect a tree, find errors and validate against JSON Schema. No signup or uploads.' },
  '/tools/sql-formatter': { title: 'SQL Formatter | SilkKite', description: 'Format PostgreSQL, MySQL, SQLite and SQL Server queries locally in your browser. Choose indentation and keyword case. No signup or database access.' },
  '/features': {
    title: 'Free API Development & Testing Features | SilkKite',
    description: 'Explore all free SilkKite features: API client, private email testing, collection runner, access checks, load testing, mocks, inspection and self-hosting.',
  },
  '/email-testing': {
    title: 'Email Testing Sandbox & Private SMTP Inboxes | SilkKite',
    description: 'Capture test emails in private workspace inboxes. Inspect HTML, plain text, headers, original source and attachments without delivering emails to real recipients.',
  },
  '/api-monitoring': {
    title: 'Website & API Monitoring, Check History & Alerts | SilkKite',
    description: 'Configure recurring website and API checks in SilkKite. Inspect check history, set alert policies and keep endpoint monitoring alongside your API workflow.',
  },
  '/api-security-testing': {
    title: 'API Access-Control & Security Testing | SilkKite',
    description: 'Test a saved API request as its owner, another user and a guest. Compare expected access with HTTP evidence and investigate unexpected permissions in SilkKite.',
  },
  '/api-load-testing': {
    title: 'API Load Testing & SLA Thresholds | SilkKite',
    description: 'Load-test API collections with virtual users. Inspect p50, p95 and p99 latency, request throughput and failures, then check performance against your thresholds.',
  },
  '/api-mocking': {
    title: 'API Mock Servers & Failure Simulation | SilkKite',
    description: 'Build against mock APIs before the backend is ready. Generate mocks from saved responses and simulate slow services, intermittent failures and stateful data.',
  },
  '/help': {
    title: 'Getting Started with API Testing | SilkKite Docs',
    description: 'Get started with SilkKite: import API collections, configure environments, send requests, test access permissions, run load tests and automate collection runs.',
  },
  '/faq': {
    title: 'API Testing, Security & Self-Hosting FAQ | SilkKite',
    description: 'Answers about SilkKite API testing, supported protocols, importing collections, bearer access checks, mocks, browser execution and self-hosted deployment.',
  },
} as const;
export type PublicPath = keyof typeof PUBLIC_PAGES;
export function isPublicPath(path: string): path is PublicPath {
  return Object.hasOwn(PUBLIC_PAGES, path);
}
export const normalizePath = (path: string) => path === '/' ? '/' : path.replace(/\/+$/, '');

export const CAPABILITIES = [
  { title: 'Check who has access', description: 'Run the same saved request as different bearer-token users and a guest. Compare expected permissions with HTTP status evidence.', href: '/api-security-testing', label: 'Explore access checks' },
  { title: 'Put performance to the test', description: 'Run collection load tests, inspect latency percentiles and throughput, and set p95 and pass-rate thresholds.', href: '/api-load-testing', label: 'Explore load testing' },
  { title: 'Build before the backend is ready', description: 'Turn saved responses into mock APIs. Add latency, failures and stateful data to exercise the unhappy paths.', href: '/api-mocking', label: 'Explore API mocking' },
  { title: 'Follow the email, too', description: 'Capture SMTP test emails in private inboxes. Inspect HTML, plain text, headers and attachments without sending to real recipients.', href: '/email-testing', label: 'Explore email testing' },
  { title: 'Bring your existing work', description: 'Import Postman, OpenAPI, cURL, HAR, Insomnia and Bruno collections. Keep familiar requests close to new checks.', href: '/help#import', label: 'See how to import' },
  { title: 'Understand what changed', description: 'Compare JSON responses, validate contracts, inspect request timings and generate types from live API responses.', href: '/features#inspect', label: 'Explore inspection tools' },
  { title: 'Run it in your environment', description: 'Use a self-hostable workspace, backend execution, or browser-direct requests for services reachable from your machine.', href: '/help#self-host', label: 'Explore deployment' },
] as const;

export const MARKETING_FAQS = [
  { question: 'Is SilkKite free?', answer: 'Yes. Every currently available SilkKite feature is free to use, including API requests, collection runs, access-control checks, load testing, mocks, response inspection and team workflows.' },
  { question: 'What is SilkKite?', answer: 'SilkKite is a web workspace for API development and testing. It brings request authoring, collection runs, access-control checks, load testing, mocks and response inspection into one place.' },
  { question: 'Can I test application emails without sending them to real users?', answer: 'Yes. Create a private inbox in Email testing and configure your test application with its SMTP host, port and inbox credentials. Captured emails stay in SilkKite. Inspect their HTML, plain text, headers, original source and attachments. Provider HTTP APIs are not intercepted; public inbound addresses, spam scoring and real email-client screenshots are not included.' },
  { question: 'Can I bring my Postman collections?', answer: 'Yes. Import Postman v2.1 collections and environments, or start with OpenAPI, cURL, HAR, Insomnia or Bruno files. Review imported scripts before approving them for execution.' },
  { question: 'What do the security checks actually test?', answer: 'The current access-control checks send a saved HTTP GET request using supplied bearer tokens or no authentication. They compare expected access with 2xx, 401 and 403 responses. Other statuses are inconclusive. They do not establish complete security or validate that every supplied token belongs to an active user.' },
  { question: 'Does SilkKite include brute-force or OTP testing?', answer: 'Login and OTP resistance tests and automatic API fuzzing are planned. They are not part of the current access-control testing release.' },
  { question: 'Can I self-host SilkKite?', answer: 'Yes. The frontend and backend have separate deployment configurations. Run the backend with its database and required services, then configure the frontend API URL and backend CORS settings. Your deployment controls where API execution and workspace data live.' },
  { question: 'Which protocols can I work with?', answer: 'SilkKite supports HTTP APIs, GraphQL, WebSocket, server-sent events and raw gRPC frame inspection. Availability of advanced authentication, scripts and network access depends on the execution mode and server configuration.' },
  { question: 'How does load testing work?', answer: 'Run saved collections with virtual users and inspect throughput, failures and latency percentiles. The local runner supports up to 50 virtual users. Set p95 latency and minimum pass-rate thresholds to evaluate your run.' },
  { question: 'Do I need an account to explore the product?', answer: 'The guided preview on this website works without an account and uses illustrative data. Create an account or sign in to use your own requests in the workspace. Registration and SSO depend on the deployment configuration.' },
] as const;

export const WORKFLOW_PAGES = {
  '/api-monitoring': {
    title: 'Keep an eye on the endpoints that matter.',
    intro: 'A successful response is a moment. Recurring website and API checks help you follow what happens next, with useful history and configurable notifications.',
    demo: 'monitor',
    heading: 'From one check to a useful history.',
    points: [
      ['Choose what to watch', 'Create a website or API monitor in your workspace. Set the endpoint, expected behavior and cadence. Use targets you are authorised to check.'],
      ['Define when to hear about it', 'Configure failure thresholds, cooldowns and recovery notifications. Email and webhook channels depend on your deployment settings.'],
      ['Read the evidence', 'Inspect check history and safe failure reasons. Pause or resume a monitor, or run a manual check with the appropriate role.'],
    ],
    boundary: 'Automatic monitoring requires an enabled server scheduler and a reachable target. Recorded checks are evidence from that runner, not a guarantee of continuous uptime or a multi-location SLA.',
  },
  '/email-testing': {
    title: 'Your email. Before their inbox.',
    intro: 'Check welcome messages, password resets and receipts in a private SMTP inbox. Inspect what your application actually sends, without delivering it to real recipients.',
    demo: 'email',
    heading: 'From application event to captured message.',
    points: [
      ['Create a private inbox', 'Open Email testing in your workspace and create an inbox. Editors and administrators manage inboxes; read-only team members can inspect captured messages.'],
      ['Connect your test application', 'Copy the SMTP host, port, username and password from inbox settings. Use STARTTLS when required. Trigger an email from your application using this SMTP transport.'],
      ['Inspect the whole message', 'Read HTML and plain text, inspect headers and delivery-envelope recipients, and download the original .eml and attachments. Search messages or switch preview widths. Remote resources and scripts stay blocked.'],
    ],
    boundary: 'Private SMTP capture only; emails are not relayed or forwarded. Applications must use the sandbox SMTP settings. Inbox settings show your deployment’s storage limit and retention period. Public inbound addresses, spam analysis and real email-client screenshots are not included.',
  },
  '/api-security-testing': {
    title: 'A successful request should not be everyone’s request.',
    intro: 'An endpoint returning 200 is only part of the story. Check the same resource as its owner, a different user and a guest to spot unexpected access.',
    demo: 'security',
    heading: 'Make permissions part of your API workflow.',
    points: [
      ['Start with a real resource', 'Save an HTTP GET request for a resource belonging to your test user, such as an invoice or an order. Use valid bearer tokens and a target you are authorised to test.'],
      ['Define who should get in', 'Set Allow or Deny for each identity. The runner checks an allowed baseline before interpreting denied-user results.'],
      ['Read the evidence', 'See the identity, expected access and observed HTTP status. Investigate unexpected 2xx responses. Redirects, missing resources and transport errors stay inconclusive.'],
    ],
    boundary: 'Current scope: bearer-only HTTP GET checks. Saved headers, cookies, scripts and inherited authentication are excluded. Status evidence can miss application-level errors; these checks are one part of a broader security review.',
  },
  '/api-load-testing': {
    title: 'Find the slow path before your users do.',
    intro: 'A request can pass once and struggle under traffic. Load-test the collection you already use, then inspect latency, throughput and failures in the same workspace.',
    demo: 'load',
    heading: 'Turn “it feels fast” into a threshold.',
    points: [
      ['Reuse your collection', 'Open the collection runner, select Load Test and choose the environment you are authorised to test.'],
      ['Set a realistic workload', 'Configure virtual users, iterations, a traffic profile and request limits. The local runner supports up to 50 virtual users.'],
      ['Evaluate the result', 'Review p50, p95 and p99 latency, requests per second and the HTTP status breakdown. Set maximum p95 and minimum pass-rate thresholds.'],
    ],
    boundary: 'Run controlled tests against authorised targets. Results depend on the workload, runner capacity and network conditions; one load test is not a production capacity guarantee.',
  },
  '/api-mocking': {
    title: 'Your frontend does not have to wait.',
    intro: 'Keep building while the backend takes shape. Create mock APIs from saved responses, then try the delays and failures your interface needs to handle.',
    demo: 'mocks',
    heading: 'Give the unhappy path a proper test.',
    points: [
      ['Start from a response', 'Save a response example or generate a mock from a live JSON response. Use dynamic placeholders for data that should change.'],
      ['Make failure testable', 'Inject response latency and intermittent failures to exercise loading indicators, retries and error recovery.'],
      ['Work through a sequence', 'Use stateful CRUD mocks and inspect mock traffic while you build and debug the surrounding workflow.'],
    ],
    boundary: 'Mocks simulate configured behaviour. Validate contracts, authorisation and real service behaviour separately before releasing your application.',
  },
} as const;

export const FEATURE_GROUPS = [
    { id: 'author', title: 'Build the request.', description: 'Keep the mechanics close, so you can concentrate on the API.', items: [['Five protocol families', 'HTTP, GraphQL, WebSocket, SSE and raw gRPC frame inspection.'], ['Bring your collections', 'Import Postman v2.1, OpenAPI, cURL, HAR, Insomnia and Bruno. Review template variables, auth requirements and quarantined scripts before saving.'], ['Auth and environments', 'Use scoped variables and secret masking with Basic, bearer, API-key, OAuth 1.0/2.0, Digest and AWS SigV4 authentication.'], ['Snippets and types', 'Generate request snippets and TypeScript, Zod, Pydantic or Go types from responses.']] },
    { id: 'inspect', title: 'Understand the response.', description: 'Get useful context beyond a status code.', items: [['Response comparison', 'Compare JSON structurally against saved examples and previous responses.'], ['Contracts and visual tests', 'Validate status, content type and schema; build assertions visually.'], ['Timing and wire details', 'Inspect request headers, console output and DNS, TCP, TLS and response timings.'], ['Multi-environment checks', 'Compare the same request across explicitly selected environments.']] },
    { id: 'test', title: 'Question the assumptions.', description: 'Exercise permissions, traffic, emails and dependency behaviour.', items: [['Bearer access checks', 'Test saved GET requests as different identities. Compare expected access with HTTP status evidence.'], ['Collection and load runs', 'Run requests with iteration data and evaluate load-test latency and pass-rate thresholds.'], ['Failure-injected mocks', 'Generate mocks from responses and simulate latency, failures and stateful CRUD operations.'], ['Scripts and reports', 'Run approved scripts in a sandbox and export collection results as HTML or JUnit XML.'], ['Private email testing', 'Capture SMTP test emails and inspect HTML, plain text, headers, original source and attachments without delivering to real recipients.']] },
    { id: 'operate', title: 'Keep the team moving.', description: 'Carry the work into the rest of your development process.', items: [['Share API documentation', 'Publish interactive API reference pages from collections.'], ['Monitors and webhooks', 'Run recurring health checks, inspect incoming webhooks and replay events.'], ['Secret scanning', 'Find hardcoded credentials in collections and use secret variables for sensitive values.'], ['Self-hosting and CI', 'Deploy the workspace in your infrastructure and run collections through the CLI with scoped tokens.']] },
] as const;

// Additional released capabilities, grouped under the same workflows as the homepage explorer.
const FEATURE_DETAILS = {
    author: [
        ['HTTP request editor', 'Build requests with query parameters, headers, JSON, forms, multipart uploads and binary bodies.'],
        ['GraphQL schema tools', 'Introspect a schema and work with queries, mutations and variables.'],
        ['WebSocket sessions', 'Connect to a WebSocket endpoint, send messages and inspect incoming events.'],
        ['Server-sent events', 'Connect to an SSE stream and inspect events as they arrive.'],
        ['Raw gRPC frame inspection', 'Inspect .proto schemas and send raw UTF-8 payloads in a gRPC frame. Protobuf message encoding and decoding are not implemented.'],
        ['OpenAPI refresh preview', 'Review changed request fields, post-response scripts and saved examples before refreshing a collection from its specification.'],
        ['Import readiness review', 'Find unfilled template variables, set values and secret flags, and review authentication requirements and quarantined scripts before saving.'],
        ['OpenAPI spec designer', 'Edit and validate JSON or YAML specifications, sync them into collections and generate specs from collections.'],
        ['AI-assisted drafts', 'Generate starter requests, assertion scripts and OpenAPI documents. Connected AI uses a configured provider key.'],
        ['Collection SDK generation', 'Generate TypeScript, Python or Go clients from your saved requests.'],
    ],
    inspect: [
        ['Response explorer', 'Browse JSON trees, search response content, inspect headers and preview HTML in a sandbox.'],
        ['Saved examples and history', 'Keep response examples and inspect previous runs without rebuilding the request.'],
        ['Response security signals', 'Flag selected missing headers, wildcard CORS, exposed JWTs and database errors. These are inspection hints, not a complete security audit.'],
        ['Contract drift inspection', 'Compare response status and top-level JSON fields against a saved example to spot possible breaking changes.'],
        ['Response visualizer', 'Render script-produced visual output in a sandboxed response view.'],
        ['Promote response values', 'Extract a JSON path or response header into an environment or collection variable.'],
        ['Cookie management', 'Inspect and manage the cookie jar used by your requests.'],
        ['Request console', 'Read script output and execution diagnostics alongside your response.'],
        ['Execution controls', 'Configure redirects, TLS verification, timeouts, response-size limits and retries.'],
    ],
    test: [
        ['Regression test creation', 'Choose the expected status and an optional JSON field value, then add a reusable assertion to the request draft. Existing script approval is preserved.'],
        ['Test data lifecycle', 'Run a setup request before each data iteration and cleanup afterward, including after test failures. Cancellation stops all traffic.'],
        ['Reusable identity profiles', 'Save role names and token variable references in your browser. Bearer tokens resolve on the server from the selected environment or collection.'],
        ['Data-driven collection runs', 'Use iteration data to exercise multiple inputs with the same collection.'],
        ['Feature tests and API flows', 'Chain saved requests, check expected statuses and extract values for subsequent steps.'],
        ['Visual assertion builder', 'Create response checks with form controls instead of writing every assertion by hand.'],
        ['Load profiles and thresholds', 'Exercise up to 50 local virtual users and inspect throughput, latency percentiles and pass rates.'],
        ['Stateful mock APIs', 'Model CRUD behaviour so frontend flows can work against changing sample state.'],
        ['Mock traffic logs', 'Inspect calls to mock routes to understand what your application actually sent.'],
        ['HTTP traffic capture', 'Capture authorised traffic through a local proxy and import recorded exchanges into a collection.'],
    ],
    operate: [
        ['Single sign-on', 'Use OIDC sign-in when configured for your deployment. Availability follows your administrator’s authentication settings.'],
        ['Audit logs and analytics', 'Review recorded organisation activity, collection governance scores and run statistics with the appropriate admin role.'],
        ['Branded documentation exports', 'Publish branded documentation hubs and export static documentation bundles from your collections.'],
        ['Team workspaces and roles', 'Organise collections and environments by workspace, with role-based access for your team.'],
        ['Collection sharing and forks', 'Join collections with a code, fork them for experiments and merge changes back.'],
        ['Collection change reviews', 'Submit and review collection changes through the built-in pull-request workflow.'],
        ['GitHub and GitLab sync', 'Connect a repository to push and pull collection changes using your configured credentials.'],
        ['Private API catalogue', 'Publish collections to an internal catalogue so teammates can discover existing APIs.'],
        ['Webhook capture and replay', 'Inspect incoming callback payloads and replay captured events against a chosen target.'],
        ['Secret-provider integrations', 'Sync configured values from HashiCorp Vault, AWS, Azure, GCP or a custom JSON endpoint.'],
        ['Client certificates', 'Configure client certificates for APIs that require mutual TLS.'],
        ['API governance checks', 'Lint collections against configured governance rules and review policy findings.'],
        ['CI starter files', 'Download a native collection and portable runner script with JSON and JUnit reports, then supply your CI environment and credentials.'],
        ['CLI watch mode', 'Rerun a collection when its collection, environment or data file changes. Runs are serialised and stop with Ctrl+C.'],
        ['Shareable debug summaries', 'Export timings, HTTP status and assertion counts while excluding URLs, headers, bodies, cookies, console and error text.'],
        ['Workspace backups', 'Export workspace data to keep a portable copy of your work.'],
        ['Browser or backend execution', 'Choose Browser Direct for local browser requests, subject to CORS, or the Backend Runner.'],
        ['Command palette and themes', 'Find actions quickly and choose light, dark or system appearance in your workspace.'],
    ],
} as const;

export const FEATURE_CATALOG = FEATURE_GROUPS.map((group) => ({
    ...group,
    items: [...group.items, ...FEATURE_DETAILS[group.id]],
}));
