export const PUBLIC_PAGES = {
  '/': {
    title: 'SilkKite — Free API Testing, Access Checks & Load Testing',
    description: 'Free API testing in one workspace. Check access, run collection and load tests, simulate failures with mocks, and import existing collections. Every feature is free.',
  },
  '/features': {
    title: 'Free API Development & Testing Features | SilkKite',
    description: 'Explore all free SilkKite features: API client, collection runner, access checks, load testing, chaos mocks, response comparison, code generation and self-hosting.',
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
  { title: 'Bring your existing work', description: 'Import Postman, OpenAPI, cURL, HAR, Insomnia and Bruno collections. Keep familiar requests close to new checks.', href: '/help#import', label: 'See how to import' },
  { title: 'Understand what changed', description: 'Compare JSON responses, validate contracts, inspect request timings and generate types from live API responses.', href: '/features#inspect', label: 'Explore inspection tools' },
  { title: 'Run it in your environment', description: 'Use a self-hostable workspace, backend execution, or browser-direct requests for services reachable from your machine.', href: '/help#self-host', label: 'Explore deployment' },
] as const;

export const MARKETING_FAQS = [
  { question: 'Is SilkKite free?', answer: 'Yes. Every currently available SilkKite feature is free to use, including API requests, collection runs, access-control checks, load testing, mocks, response inspection and team workflows.' },
  { question: 'What is SilkKite?', answer: 'SilkKite is a web workspace for API development and testing. It brings request authoring, collection runs, access-control checks, load testing, mocks and response inspection into one place.' },
  { question: 'Can I bring my Postman collections?', answer: 'Yes. Import Postman v2.1 collections and environments, or start with OpenAPI, cURL, HAR, Insomnia or Bruno files. Review imported scripts before approving them for execution.' },
  { question: 'What do the security checks actually test?', answer: 'The current access-control checks send a saved HTTP GET request using supplied bearer tokens or no authentication. They compare expected access with 2xx, 401 and 403 responses. Other statuses are inconclusive. They do not establish complete security or validate that every supplied token belongs to an active user.' },
  { question: 'Does SilkKite include brute-force or OTP testing?', answer: 'Login and OTP resistance tests and automatic API fuzzing are planned. They are not part of the current access-control testing release.' },
  { question: 'Can I self-host SilkKite?', answer: 'Yes. The frontend and backend have separate deployment configurations. Run the backend with its database and required services, then configure the frontend API URL and backend CORS settings. Your deployment controls where API execution and workspace data live.' },
  { question: 'Which protocols can I work with?', answer: 'SilkKite supports HTTP APIs, GraphQL, WebSocket, server-sent events and unary gRPC. Availability of advanced authentication, scripts and network access depends on the execution mode and server configuration.' },
  { question: 'How does load testing work?', answer: 'Run saved collections with virtual users and inspect throughput, failures and latency percentiles. The local runner supports up to 50 virtual users. Set p95 latency and minimum pass-rate thresholds to evaluate your run.' },
  { question: 'Do I need an account to explore the product?', answer: 'The guided preview on this website works without an account and uses illustrative data. Create an account or sign in to use your own requests in the workspace. Registration and SSO depend on the deployment configuration.' },
] as const;

export const WORKFLOW_PAGES = {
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
    { id: 'author', title: 'Build the request.', description: 'Keep the mechanics close, so you can concentrate on the API.', items: [['Five protocol families', 'HTTP, GraphQL, WebSocket, SSE and unary gRPC.'], ['Bring your collections', 'Import Postman v2.1, OpenAPI, cURL, HAR, Insomnia and Bruno.'], ['Auth and environments', 'Use scoped variables, secret masking, multiple auth schemes and a cookie jar.'], ['Snippets and types', 'Generate request snippets and TypeScript, Zod, Pydantic or Go types from responses.']] },
    { id: 'inspect', title: 'Understand the response.', description: 'Get useful context beyond a status code.', items: [['Response comparison', 'Compare JSON structurally against saved examples and previous responses.'], ['Contracts and visual tests', 'Validate status, content type and schema; build assertions visually.'], ['Timing and wire details', 'Inspect request headers, console output and DNS, TCP, TLS and response timings.'], ['Multi-environment checks', 'Compare the same request across explicitly selected environments.']] },
    { id: 'test', title: 'Question the assumptions.', description: 'Exercise permissions, traffic and dependency behaviour.', items: [['Bearer access checks', 'Test saved GET requests as different identities. Compare expected access with HTTP status evidence.'], ['Collection and load runs', 'Run requests with iteration data and evaluate load-test latency and pass-rate thresholds.'], ['Failure-injected mocks', 'Generate mocks from responses and simulate latency, failures and stateful CRUD operations.'], ['Scripts and reports', 'Run approved scripts in a sandbox and export collection results as HTML or JUnit XML.']] },
    { id: 'operate', title: 'Keep the team moving.', description: 'Carry the work into the rest of your development process.', items: [['Share API documentation', 'Publish interactive API reference pages from collections.'], ['Monitors and webhooks', 'Run recurring health checks, inspect incoming webhooks and replay events.'], ['Secret scanning', 'Find hardcoded credentials in collections and use secret variables for sensitive values.'], ['Self-hosting and CI', 'Deploy the workspace in your infrastructure and run collections through the CLI with scoped tokens.']] },
] as const;
