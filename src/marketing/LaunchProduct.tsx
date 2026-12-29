import { useState } from 'react';
import { ArrowRight, FolderOpen, Send, CheckCircle2 } from 'lucide-react';


export const PRODUCT_AREAS = [
  { id: 'build', title: 'Build & inspect', short: 'Build APIs', description: 'From a single request to a complete collection. Work with your protocols, auth, environments and response details in one place.', proof: 'HTTP · GraphQL · WebSocket · SSE · raw gRPC', href: '/features#author', link: 'Explore the API workspace', secondary: '/features#inspect', secondaryLabel: 'Response inspection' },
  { id: 'test', title: 'Test & validate', short: 'Run tests', description: 'Turn expected behavior into repeatable checks. Run collections, validate contracts and compare access across test identities.', proof: 'Assertions · Contracts · Access checks', href: '/api-security-testing', link: 'Explore API testing', secondary: '/features#test', secondaryLabel: 'Collection runs' },
  { id: 'simulate', title: 'Load & simulate', short: 'Load & mocks', description: 'Find the slow paths and rehearse the failures. Reuse saved requests for load tests and build against configurable mock services.', proof: 'Load profiles · Latency · Stateful mocks', href: '/api-load-testing', link: 'Explore load testing', secondary: '/api-mocking', secondaryLabel: 'Mock services' },
  { id: 'observe', title: 'Monitor & debug', short: 'Monitor APIs', description: 'Keep checking after the first successful response. Watch endpoints, inspect their history and capture incoming webhooks.', proof: 'HTTP checks · History · Webhook capture', href: '/api-monitoring', link: 'Explore monitoring', secondary: '/features#operate', secondaryLabel: 'Debugging tools' },
  { id: 'email', title: 'Capture & inspect email', short: 'Test email', description: 'Check the message behind a signup, reset or receipt. Capture SMTP email privately and inspect the content and attachments.', proof: 'Private inboxes · HTML & text · Attachments', href: '/email-testing', link: 'Explore email testing', secondary: '/help#email', secondaryLabel: 'SMTP setup guide' },
  { id: 'collaborate', title: 'Collaborate & ship', short: 'Ship together', description: 'Keep requests and knowledge moving with your team. Share workspaces, publish API docs and take repeatable collection runs into CI.', proof: 'Team roles · Documentation · CI starters', href: '/features#operate', link: 'Explore team workflows', secondary: '/help#self-host', secondaryLabel: 'Deployment options' },
] as const;

export function OrderBody() {
  return <pre className="sample-json">{'{\n'}
    {'  '}<span>"id"</span>{': '}<b>42</b>{',\n'}
    {'  '}<span>"status"</span>{': '}<em>"confirmed"</em>{',\n'}
    {'  '}<span>"owner"</span>{': '}<em>"user_a"</em>{',\n'}
    {'  '}<span>"total"</span>{': '}<b>129.00</b>{'\n}'}
  </pre>;
}

export function RequestExample() {
  const [view, setView] = useState<'Body' | 'Headers' | 'Tests'>('Body');
  return <section className="request-example" aria-label="Sample request and response">
    <div className="example-bar"><FolderOpen size={16} />Orders API <span>/</span> Get an order <small>Sample</small></div>
    <div className="example-address"><code><b>GET</b> <span>https://api.example.com</span>/orders/42</code>
      <a href="#product-preview" aria-label="Try sending a sample request"><Send size={15}/>Try it</a>
    </div>
    <div className="example-header"><span>Headers</span><code>Accept</code><code>application/json</code></div>
    <div className="example-results">
      <div className="example-tabs">{(['Body','Headers','Tests'] as const).map(tab =>
        <button key={tab} type="button" aria-pressed={view === tab} onClick={() => setView(tab)}>{tab}</button>)}
        <strong><CheckCircle2 size={15}/>200 OK</strong>
      </div>
      <div className="example-output" aria-live="polite">
        {view === 'Body' ? <OrderBody /> : view === 'Headers' ? <pre>Content-Type: application/json{'\n'}Cache-Control: no-store</pre> :
          <p><CheckCircle2 size={16} /> Passed · Response status is 200</p>}
      </div>
    </div>
  </section>;
}

export function ProductAreas() {
  return <div className="launch-products" aria-label="Product capabilities">{PRODUCT_AREAS.map(area => <article key={area.id} id={`product-${area.id}`} className={`launch-product launch-product-${area.id}`}>
    <div className="launch-product-art"><img src={`/illustrations/${area.id}.webp`} width={640} height={640} alt="" loading="lazy" decoding="async" /></div>
    <div className="launch-product-copy"><h3>{area.title}</h3><p>{area.description}</p><span className="launch-product-proof">{area.proof}</span><div><a href={area.href}>{area.link}<ArrowRight size={16} /></a><a href={area.secondary} className="launch-secondary-link">{area.secondaryLabel}</a></div></div>
  </article>)}</div>;
}

const STEPS = [
  { title: 'Import or create a request', body: 'Start with a request or import your collections. Review variables, authentication and scripts before you run.', code: 'Postman / OpenAPI / cURL / HAR / Insomnia / Bruno', href: '/help#import', link: 'Import a collection' },
  { title: 'Build and inspect', body: 'Choose an environment, send your request and inspect the status, response headers and body.', code: 'GET /orders/42 → 200 OK', href: '/features#inspect', link: 'Explore response tools' },
  { title: 'Test and validate', body: 'Inspect a response, add an assertion, compare access or simulate a failure. Your saved requests keep the context.', code: 'Request → Inspect → Assert → Compare', href: '/features', link: 'Find your next check' },
  { title: 'Simulate and monitor', body: 'Use a mock to test a failure, then set up a scheduled check for your endpoint.', code: 'Mock 503 → Check error handling → Monitor', href: '/api-monitoring', link: 'Explore monitoring' },
  { title: 'Collaborate and ship', body: 'Share useful context with your team, publish documentation and export repeatable collection runs for CI.', code: 'Team workspaces / API docs / JSON & JUnit reports', href: '/features#operate', link: 'Connect your workflow' },
];

export function DeveloperJourney() {
  const [selected, setSelected] = useState(0);
  const step = STEPS[selected]!;
  return <div className="launch-journey"><div className="launch-journey-steps" role="tablist" aria-label="Developer workflow stages">{STEPS.map((item, index) => <button key={item.title} id={`journey-tab-${index}`} aria-selected={selected === index} aria-controls="journey-panel" role="tab" tabIndex={selected === index ? 0 : -1} onClick={() => setSelected(index)} onKeyDown={event => {
    const next = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? (index + 1) % STEPS.length : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? (index + STEPS.length - 1) % STEPS.length : event.key === 'Home' ? 0 : event.key === 'End' ? STEPS.length - 1 : -1;
    if (next >= 0) { event.preventDefault(); setSelected(next); document.getElementById(`journey-tab-${next}`)?.focus(); }
  }}><span>{index + 1}</span>{item.title}<ArrowRight size={19} /></button>)}</div><div id="journey-panel" className="launch-journey-panel" data-theme="dark" role="tabpanel" aria-labelledby={`journey-tab-${selected}`} tabIndex={0}><div key={selected} className="launch-journey-content"><h3>{step.title}</h3><p>{step.body}</p><code>{step.code}</code><a href={step.href}>{step.link}<ArrowRight size={16} /></a></div></div></div>;
}
