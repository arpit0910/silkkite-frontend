import { PublicToolsPage } from '../components/PublicToolsPage.js';
import { useEffect, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowRight, Check, ChevronDown, Code2, Gauge, Menu, Play, ShieldCheck, X, Braces, Upload, KeyRound, FileCode2, GitCompareArrows, ListChecks, Timer, Layers, FlaskConical, Workflow, BookOpen, Radio, ScanLine, Terminal, Rocket } from 'lucide-react';
import { SilkKiteMark } from '../components/SilkKiteLogo.js';
import { CAPABILITIES, FEATURE_CATALOG, FEATURE_GROUPS, MARKETING_FAQS, PUBLIC_PAGES, WORKFLOW_PAGES, isPublicPath, type PublicPath } from './content.js';
import { renderSeoHead } from './seo.js';
import { CompanyPage, isCompanyPath } from './CompanyPages.js';
import './website.css';

type DemoMode = 'request' | 'security' | 'load' | 'mocks';
interface Actions {
  isSignedIn?: boolean;
  onSignIn?: () => void;
  onSignUp?: () => void;
  onOpenWorkspace?: () => void;
}
function ActionLink({ children, action, href, className = '' }: { children: ReactNode; action?: () => void; href: string; className?: string }) {
  return <a href={href} className={className} onClick={action ? (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); action();
  } : undefined}>{children}</a>;
}
export function StartLink({ isSignedIn, onSignUp, onOpenWorkspace, className = 'site-button', label }: Actions & { className?: string; label?: string }) {
  return <ActionLink className={className} href={isSignedIn ? '/home' : '/home?auth=register'} action={isSignedIn ? onOpenWorkspace : onSignUp}>
    {label ?? (isSignedIn ? 'Open workspace' : 'Create free account')}<ArrowRight size={17} aria-hidden="true" />
  </ActionLink>;
}
const NAVIGATION = [['/features', 'Features'], ['/api-security-testing', 'Security testing'], ['/tools/json-formatter', 'Tools'], ['/help', 'Docs'], ['/faq', 'FAQ']] as const;

export function MarketingChrome({ path, children, ...actions }: Actions & { path: string; children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return <div className="site">
    <a className="site-skip" href="#main-content">Skip to content</a>
    <header className="site-header">
      <div className="site-container site-nav">
        <a href="/" className="site-logo" aria-label="SilkKite home"><SilkKiteMark size={32} /><span>SilkKite<span className="site-logo-dot">.</span></span></a>
        <nav className="site-desktop-nav" aria-label="Main navigation">{NAVIGATION.map(([href, label]) => <a key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</a>)}</nav>
        <div className="site-nav-actions">
          {!actions.isSignedIn && <ActionLink href="/home?auth=login" action={actions.onSignIn} className="site-login">Sign in</ActionLink>}
          <StartLink {...actions} className="site-button site-button-small" label={actions.isSignedIn ? 'Workspace' : 'Start free'} />
          <button className="site-menu-button" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} aria-controls="site-mobile-navigation" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={22} /> : <Menu size={22} />}</button>
        </div>
      </div>
      <nav id="site-mobile-navigation" className="site-mobile-nav" aria-label="Mobile navigation" hidden={!menuOpen}>
        {NAVIGATION.map(([href, label]) => <a key={href} href={href} aria-current={path === href ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{label}<ArrowRight size={16} /></a>)}
        {!actions.isSignedIn && <ActionLink href="/home?auth=login" action={actions.onSignIn}>Sign in<ArrowRight size={16} /></ActionLink>}
      </nav>
    </header>
    {children}
    <footer className="site-footer"><div className="site-container">
      <div className="site-footer-top"><div><a href="/" className="site-logo"><SilkKiteMark size={32} /><span>SilkKite.</span></a><p>Your next API.<br />Better tested.</p></div>
        <nav aria-label="Product links"><h2>Explore</h2><a href="/features">All features</a><a href="/api-security-testing">Access-control testing</a><a href="/api-load-testing">API load testing</a><a href="/api-mocking">Mock APIs</a></nav>
        <nav aria-label="Resources"><h2>Get moving</h2><a href="/tools/json-formatter">JSON formatter</a><a href="/tools/sql-formatter">SQL formatter</a><a href="/help">Getting started</a><a href="/help#import">Import a collection</a><a href="/help#self-host">Self-hosting</a><a href="/faq">Questions & answers</a><a href="/sitemap.xml">Sitemap</a></nav>
        <nav aria-label="Company and policies"><h2>Company</h2>{([['/about', 'About'], ['/contact', 'Contact'], ['/privacy', 'Privacy (draft)'], ['/terms', 'Terms (draft)']] as const).map(([href, label]) => <a key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</a>)}</nav>
      </div>
      <div className="site-footer-bottom"><div><span>SilkKite · API development & testing</span><span>HTTP / GraphQL / WebSocket / SSE / gRPC</span></div><StartLink {...actions} className="site-text-link" /></div>
    </div></footer>
  </div>;
}

const DEMO_MODES: Array<{ id: DemoMode; label: string; icon: typeof Code2 }> = [
  { id: 'request', label: 'Send a request', icon: Code2 },
  { id: 'security', label: 'Check access', icon: ShieldCheck },
  { id: 'load', label: 'Test the load', icon: Gauge },
  { id: 'mocks', label: 'Mock a failure', icon: Play },
];

export function ProductPreview({ initialMode = 'request' }: { initialMode?: DemoMode }) {
  const [mode, setMode] = useState<DemoMode>(initialMode);
  const [hasRun, setHasRun] = useState(false);
  const [accessBug, setAccessBug] = useState(false);
  const [traffic, setTraffic] = useState(5);
  const [mock, setMock] = useState<'healthy' | 'slow' | 'unavailable'>('healthy');
  const loadPassed = traffic <= 15;
  return <section className="site-demo" id="product-preview" aria-label="Interactive product preview">
    <div className="site-demo-tabs" role="tablist" aria-label="Preview workflows">
      {DEMO_MODES.map(({ id, label, icon: Icon }) => <button key={id} type="button" id={`preview-tab-${id}`} role="tab" aria-selected={mode === id} aria-controls="preview-panel" tabIndex={mode === id ? 0 : -1}
        onKeyDown={(event) => {
          const index = DEMO_MODES.findIndex((item) => item.id === mode);
          const next = event.key === 'ArrowRight' ? (index + 1) % 4 : event.key === 'ArrowLeft' ? (index + 3) % 4 : event.key === 'Home' ? 0 : event.key === 'End' ? 3 : -1;
          if (next >= 0) { event.preventDefault(); const selected = DEMO_MODES[next]!.id; setMode(selected); document.getElementById(`preview-tab-${selected}`)?.focus(); }
        }} onClick={() => setMode(id)}><Icon size={16} aria-hidden="true" />{label}</button>)}
    </div>
    <div className="site-demo-label"><span><span className="site-status-dot" />SilkKite / Orders API</span><span>Illustrative preview · No requests are sent</span></div>
    <div id="preview-panel" className="site-demo-body" role="tabpanel" aria-labelledby={`preview-tab-${mode}`} tabIndex={0}>
      <aside className="site-demo-sidebar"><span>Orders collection</span><div className="site-demo-request"><b>GET</b> Get an order</div><div><b>POST</b> Create an order</div><div><b>GET</b> List orders</div><div className="site-demo-env">Environment <span>Staging</span></div></aside>
      <div className="site-demo-main">
        <div className="site-demo-url"><span>GET</span><code>https://api.example.com/orders/42</code><span className="site-sample-tag">SAMPLE</span></div>
        {mode === 'request' && <div className="site-demo-content site-request-preview">
          <div><div className="site-demo-subheading">A request is just the beginning.</div><p>Inspect the response. Compare changes. Check the contract. Keep the context.</p><button className="site-demo-button" onClick={() => setHasRun(!hasRun)}><Play size={14} />{hasRun ? 'Reset sample' : 'Run sample request'}</button></div>
          <div className="site-code-preview" aria-live="polite"><div><span className={hasRun ? 'site-status-good' : ''}>{hasRun ? '200 OK' : 'Ready to send'}</span><span>Example response</span></div><pre>{hasRun ? '{\n  "id": 42,\n  "status": "confirmed",\n  "owner": "user_a",\n  "total": 129.00\n}' : 'GET /orders/42\nAccept: application/json\nAuthorization: Bearer ••••••\n\n// Try the sample request'}</pre></div>
        </div>}
        {mode === 'security' && <div className="site-demo-content">
          <div className="site-demo-control"><div><div className="site-demo-subheading">Same resource. Different identities.</div><p>Expected access, compared with HTTP status evidence.</p></div><label className="site-demo-toggle"><input type="checkbox" checked={accessBug} onChange={(event) => setAccessBug(event.target.checked)} />Simulate an access bug</label></div>
          <div className="site-access-table" role="table" aria-label="Sample access results"><div role="row" className="site-access-head"><span role="columnheader">Identity</span><span role="columnheader">Expected</span><span role="columnheader">HTTP</span><span role="columnheader">Result</span></div>
            {[['Resource owner', 'Allow', '200', 'Passed'], ['Another user', 'Deny', accessBug ? '200' : '403', accessBug ? 'Review' : 'Passed'], ['Guest', 'Deny', '401', 'Passed']].map(([identity, expected, status, result]) => <div role="row" key={identity}><strong role="cell">{identity}</strong><span role="cell" data-label="Expected">{expected}</span><code role="cell" data-label="HTTP">{status}</code><span role="cell" className={result === 'Review' ? 'site-status-review' : 'site-status-good'}>{result === 'Passed' && <Check size={12} />}{result}</span></div>)}
          </div><p className="site-demo-note" aria-live="polite">{accessBug ? 'Unexpected 2xx: review the server’s ownership and tenant checks.' : 'This sample returns the expected status for all three identities.'} Status checks do not establish complete security.</p>
        </div>}
        {mode === 'load' && <div className="site-demo-content"><div className="site-demo-control"><div><div className="site-demo-subheading">A performance threshold you can check.</div><p>Change the sample traffic to explore the report.</p></div><label className="site-demo-slider">Virtual users: <strong>{traffic}</strong><input aria-label="Sample virtual users" type="range" min="1" max="50" value={traffic} onChange={(event) => setTraffic(Number(event.target.value))} /></label></div>
          <div className="site-load-report" aria-live="polite"><dl><div><dt>p50 latency</dt><dd>{60 + traffic * 4}<small>ms</small></dd></div><div><dt>p95 latency</dt><dd>{140 + traffic * 12}<small>ms</small></dd></div><div><dt>p99 latency</dt><dd>{180 + traffic * 15}<small>ms</small></dd></div></dl><div className={loadPassed ? 'site-status-good' : 'site-status-review'}><Gauge size={16} />{loadPassed ? 'Within sample threshold' : 'Sample threshold exceeded'}<span>p95 target: 320 ms</span></div></div><p className="site-demo-note">Illustrative values generated for this preview. Run a real load test in your workspace to measure your API.</p>
        </div>}
        {mode === 'mocks' && <div className="site-demo-content"><div className="site-demo-control"><div><div className="site-demo-subheading">The happy path has company.</div><p>Give your loading and error states something to work with.</p></div><label>Sample scenario<select aria-label="Mock scenario" value={mock} onChange={(event) => setMock(event.target.value as typeof mock)}><option value="healthy">Healthy response</option><option value="slow">Slow response</option><option value="unavailable">Service unavailable</option></select></label></div>
          <div className="site-mock-response" aria-live="polite"><span className={mock === 'unavailable' ? 'site-status-review' : 'site-status-good'}>{mock === 'unavailable' ? '503 Service Unavailable' : mock === 'slow' ? '200 OK · 2,000 ms simulated delay' : '200 OK · Healthy'}</span><pre>{mock === 'unavailable' ? '{ "error": "service_unavailable" }' : '{ "id": 42, "status": "confirmed" }'}</pre><p>{mock === 'slow' ? 'Does your interface keep users informed while they wait?' : mock === 'unavailable' ? 'Can your interface explain the failure and offer a way to recover?' : 'Now try the states that a successful response cannot show you.'}</p></div>
        </div>}
      </div>
    </div>
    <div className="site-demo-footer"><span>One collection. More ways to test it.</span><a href="/home?auth=register">Use your own API <ArrowRight size={14} /></a></div>
  </section>;
}

function FaqList({ compact = false }: { compact?: boolean }) {
  return <div className="site-faq-list">{(compact ? MARKETING_FAQS.slice(0, 4) : MARKETING_FAQS).map(({ question, answer }) => <details key={question}><summary>{question}<ChevronDown size={19} aria-hidden="true" /></summary><p>{answer}</p></details>)}</div>;
}
function FinalAction(actions: Actions) {
  return <section className="site-final"><div className="site-container"><h2>Your next release.<br /><span>Better tested.</span></h2><div><p>Every feature is free to use.<br />Bring a request. Build up the evidence.</p><StartLink {...actions} className="site-button site-button-light" /><a className="site-final-docs" href="/help">Read the getting-started guide <ArrowRight size={15} /></a></div></div></section>;
}
const FEATURE_VISUALS = [
  { label: 'Build', icon: Braces, icons: [Braces, Upload, KeyRound, FileCode2], note: 'From an existing collection to your next request.', href: '/help#import', link: 'Bring your API' },
  { label: 'Inspect', icon: GitCompareArrows, icons: [GitCompareArrows, ListChecks, Timer, Layers], note: 'See what changed. Understand what matters.', href: '/help#start', link: 'Explore your responses' },
  { label: 'Test', icon: ShieldCheck, icons: [ShieldCheck, Gauge, FlaskConical, Workflow], note: 'Access, performance and failures. In the same workspace.', href: '/api-security-testing', link: 'Explore access checks' },
  { label: 'Ship', icon: Rocket, icons: [BookOpen, Radio, ScanLine, Terminal], note: 'Keep useful checks close to every release.', href: '/help#self-host', link: 'Connect your workflow' },
] as const;

export function FeatureExplorer({ headingLevel = 3 }: { headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const [selected, setSelected] = useState(0);
  const [interactive, setInteractive] = useState(false);
  useEffect(() => setInteractive(true), []);
  return <div data-interactive={interactive ? 'true' : undefined} className="site-feature-explorer" aria-label="All platform features">
    <div className="site-feature-navigation" hidden={!interactive} role="tablist" aria-label="Feature categories">
      {FEATURE_GROUPS.map((group, index) => {
        const { icon: Icon, label } = FEATURE_VISUALS[index]!;
        return <button type="button" key={group.id} id={`feature-tab-${group.id}`} role="tab" aria-selected={selected === index} aria-controls={`feature-panel-${group.id}`} tabIndex={selected === index ? 0 : -1} onClick={() => setSelected(index)} onKeyDown={(event) => {
          const next = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? (index + 1) % FEATURE_GROUPS.length : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? (index + FEATURE_GROUPS.length - 1) % FEATURE_GROUPS.length : event.key === 'Home' ? 0 : event.key === 'End' ? FEATURE_GROUPS.length - 1 : -1;
          if (next >= 0) { event.preventDefault(); setSelected(next); document.getElementById(`feature-tab-${FEATURE_GROUPS[next]!.id}`)?.focus(); }
        }}><Icon size={22} aria-hidden="true" /><span>{label}<small>{group.title}</small></span><ArrowRight size={18} className="site-category-arrow" aria-hidden="true" /></button>;
      })}
      <span className="site-explorer-free"><Check size={16} aria-hidden="true" />Every feature. Free to use.</span>
    </div>
    <div className="site-feature-panels">{FEATURE_GROUPS.map((group, index) => {
      const visual = FEATURE_VISUALS[index]!;
      return <section className="site-feature-panel" id={`feature-panel-${group.id}`} key={group.id} role="tabpanel" aria-labelledby={`feature-tab-${group.id}`} tabIndex={0} hidden={interactive && selected !== index}>
        <div className="site-feature-panel-heading"><Heading>{group.title}</Heading><p>{group.description}</p></div>
        <dl>{group.items.map(([name, detail], itemIndex) => { const Icon = visual.icons[itemIndex]!; return <div key={name}><Icon size={21} aria-hidden="true" /><dt>{name}</dt><dd>{detail}</dd></div>; })}</dl>
        <div className="site-feature-panel-footer"><p>{visual.note}</p><a href={visual.href} className="site-text-link">{visual.link}<ArrowRight size={16} aria-hidden="true" /></a></div>
      </section>;
    })}</div>
  </div>;
}

export function MarketingHome(actions: Actions) {
  return <main id="main-content">
    <section className="site-hero site-container"><h1>Build. Test.<br /><span>Know before you ship.</span></h1><div className="site-hero-bottom"><p>An API workspace for the whole picture.<br />{' '}Send requests, check access, test the load, and mock the unexpected.<span className="site-free-note"><Check size={15} aria-hidden="true" />Every feature is free to use.</span></p><div className="site-hero-actions"><StartLink {...actions} /><a className="site-text-link" href="#product-preview">Explore the product <ArrowDown size={16} /></a></div></div><ProductPreview /></section>
    <div className="site-compatibility site-container"><span>Bring what you already use.</span><ul aria-label="Supported import formats">{['Postman', 'OpenAPI', 'cURL', 'HAR', 'Insomnia', 'Bruno'].map((format) => <li key={format}>{format}</li>)}</ul><a href="/help#import" aria-label="Learn about importing API collections"><ArrowRight size={20} /></a></div>
    <section className="site-section site-container" id="features"><div className="site-section-heading"><h2>One collection.<br /><span>Every feature. All free.</span></h2><p>Stay close to the requests you are building.<br />Every SilkKite feature is free to use.</p></div>
      <div className="site-capability-list">{CAPABILITIES.slice(0, 3).map((feature, index) => <article key={feature.title}><span className="site-feature-symbol" aria-hidden="true">{index === 0 ? <ShieldCheck size={28} /> : index === 1 ? <Gauge size={28} /> : <Code2 size={28} />}</span><h3>{feature.title}</h3><div><p>{feature.description}</p><a href={feature.href} className="site-text-link">{feature.label}<ArrowRight size={16} /></a></div></article>)}</div>
      <div className="site-directory-heading"><h3>Explore the full platform.</h3><a className="site-text-link" href="/features">All features, in detail<ArrowRight size={16} /></a></div>
      <FeatureExplorer />
    </section>
    <section className="site-security-story"><div className="site-container"><div><h2>“It returned 200.”<br /><span>For which user?</span></h2><p>Move beyond checking whether an endpoint works. Use different test identities to check who should be able to reach it.</p><a href="/api-security-testing" className="site-text-link">Meet access-control testing<ArrowRight size={17} /></a></div><div className="site-identity-story"><div><span>Resource owner</span><b>200</b><span>Expected access<Check size={14} /></span></div><div><span>Another tenant</span><b>200</b><span>Unexpected access<X size={14} /></span></div><div><span>Guest</span><b>401</b><span>Expected denial<Check size={14} /></span></div><p>Illustrative access-check results. Investigate status evidence in your own API.</p></div></div></section>
    <section className="site-section site-container" id="workflow"><div className="site-section-heading"><h2>From first request<br /><span>to the next release.</span></h2><a className="site-text-link" href="/help">Your getting-started guide<ArrowRight size={16} /></a></div><ol className="site-workflow"><li><span>01</span><h3>Bring your API.</h3><p>Import an existing collection or start with a cURL command. Add your environment and test credentials.</p></li><li><span>02</span><h3>Test the assumptions.</h3><p>Check contracts and access, run a realistic workload, and try the failure states with mocks.</p></li><li><span>03</span><h3>Take the evidence with you.</h3><p>Inspect results in the workspace. Export collection reports as HTML or JUnit XML for your release workflow.</p></li></ol></section>
    <section className="site-ownership site-container"><div><h2>Your workflow.<br /><span>Your environment.</span></h2><p>Work in your browser. Run requests through the backend or directly from your machine. Deploy SilkKite in your own infrastructure when that fits your team.</p><a className="site-text-link" href="/help#self-host">Explore self-hosting<ArrowRight size={16} /></a></div><ul>{CAPABILITIES.slice(3).map(({ title, description, href }) => <li key={title}><a href={href}><h3>{title}</h3><ArrowRight size={17} /></a><p>{description}</p></li>)}</ul></section>
    <section className="site-section site-container site-home-faq"><div><h2>A few things<br /><span>you might be asking.</span></h2><a className="site-text-link" href="/faq">All questions<ArrowRight size={16} /></a></div><FaqList compact /></section>
    <FinalAction {...actions} />
  </main>;
}

function FeaturesPage(actions: Actions) {
  const reasons = [
    { icon: Check, title: 'Every feature is free.', detail: 'Access checks, load tests, mocks and team tools are all included. Choose the checks your API needs.' },
    { icon: Workflow, title: 'Keep the context together.', detail: 'Reuse saved requests across inspection, access checks, collection runs, mocks and documentation.' },
    { icon: Terminal, title: 'Work in your environment.', detail: 'Import existing work, choose where requests execute, self-host the workspace and take collection runs into CI.' },
  ];
  const benefits = ['Bring your existing work. Spend less time rebuilding it.', 'Keep the evidence beside the request. Debug with context.', 'Reuse your requests to question more assumptions.', 'Carry the same API knowledge into your team and release process.'];
  return <main id="main-content"><section className="site-page-hero site-container"><h1>Your API workflow.<br /><span>Every feature. Free.</span></h1><p>From the first request to release checks, explore everything SilkKite brings into one workspace. Built for developers and small teams who want to spend more time shipping.</p><div className="site-inline-actions"><StartLink {...actions} /><a href="#feature-catalogue" className="site-text-link">Explore every feature<ArrowDown size={16} /></a></div></section>
    <section className="site-container site-why-silkkite" aria-labelledby="why-silkkite"><h2 id="why-silkkite">Why choose SilkKite?</h2><div>{reasons.map(({ icon: Icon, title, detail }) => <article key={title}><Icon size={25} aria-hidden="true" /><h3>{title}</h3><p>{detail}</p></article>)}</div><p className="site-service-note">SilkKite feature access is free. Optional external services and self-hosting infrastructure may have their own costs.</p></section>
    <div className="site-container" id="feature-catalogue"><nav className="site-catalogue-nav" aria-label="Jump to feature category">{FEATURE_CATALOG.map((group, index) => { const { icon: Icon, label } = FEATURE_VISUALS[index]!; return <a key={group.id} href={`#${group.id}`}><Icon size={19} aria-hidden="true" />{label}<ArrowDown size={14} aria-hidden="true" /></a>; })}</nav>
      <div className="site-feature-catalogue" aria-label="Complete feature catalogue">{FEATURE_CATALOG.map((group, index) => { const visual = FEATURE_VISUALS[index]!; const GroupIcon = visual.icon; return <section key={group.id} id={group.id} className="site-catalogue-group" aria-labelledby={`catalogue-heading-${group.id}`}><div className="site-catalogue-intro"><span className="site-catalogue-symbol"><GroupIcon size={32} aria-hidden="true" /></span><h2 id={`catalogue-heading-${group.id}`}>{group.title}</h2><p>{benefits[index]}</p><span className="site-catalogue-included"><Check size={15} aria-hidden="true" />All included. All free.</span><a href={visual.href} className="site-text-link">{visual.link}<ArrowRight size={16} /></a></div><div className="site-catalogue-items">{group.items.map(([name, detail], itemIndex) => { const Icon = visual.icons[itemIndex % visual.icons.length]!; return <article key={name}><Icon size={21} aria-hidden="true" /><div><h3>{name}</h3><p>{detail}</p></div></article>; })}</div></section>; })}</div>
      <aside className="site-roadmap"><div className="site-roadmap-icon"><FlaskConical size={26} aria-hidden="true" /></div><div><h2>More ways to test. On the way.</h2><p>Bounded login and OTP resistance checks, followed by automatic API fuzzing. These are planned capabilities; the current security release provides bearer-based access checks.</p><a className="site-text-link" href="/api-security-testing">See the current scope<ArrowRight size={15} /></a></div></aside></div><FinalAction {...actions} /></main>;
}
function WorkflowPage({ path, ...actions }: Actions & { path: keyof typeof WORKFLOW_PAGES }) {
  const page = WORKFLOW_PAGES[path];
  return <main id="main-content"><section className="site-page-hero site-container"><a className="site-back-link" href="/features">All features<ArrowRight size={14} /></a><h1>{page.title}</h1><p>{page.intro}</p><div className="site-inline-actions"><StartLink {...actions} /><a className="site-text-link" href="#workflow-details">How it works<ArrowDown size={16} /></a></div><ProductPreview initialMode={page.demo} /></section><section className="site-section site-container" id="workflow-details"><h2>{page.heading}</h2><ol className="site-workflow">{page.points.map(([title, body], index) => <li key={title}><span>0{index + 1}</span><h3>{title}</h3><p>{body}</p></li>)}</ol><p className="site-scope-note">{page.boundary}</p></section><section className="site-related site-container"><h2>Keep exploring.</h2>{CAPABILITIES.slice(0, 3).filter((item) => item.href !== path).map(({ title, href }) => <a key={href} className="site-text-link" href={href}>{title}<ArrowRight size={16} /></a>)}</section><FinalAction {...actions} /></main>;
}
function HelpPage(actions: Actions) {
  return <main id="main-content"><section className="site-page-hero site-container"><h1>Your first request.<br /><span>Your next good habit.</span></h1><p>A practical route from an existing API to useful tests. Start small, then add checks that match the way your application behaves.</p><StartLink {...actions} /></section><div className="site-container site-docs-layout"><nav aria-label="Guide contents"><a href="#start">Get started</a><a href="#import">Import a collection</a><a href="#environment">Set an environment</a><a href="#security">Check access</a><a href="#load">Run a load test</a><a href="#self-host">Self-hosting</a></nav><div className="site-guide-content">
    <section id="start"><h2>Start with a request.</h2><p>Create an account or sign in, create a collection and enter your endpoint. Configure the request method, authentication and body, then select Send. Inspect the status, body, headers and timings.</p><p>Account registration and SSO options depend on how your SilkKite deployment is configured.</p></section>
    <section id="import"><h2>Bring your existing collection.</h2><p>Choose Import in the workspace. Select a Postman v2.1, OpenAPI, HAR, Insomnia or Bruno file, or paste a cURL command. Review the imported requests and approve any imported scripts you intend to execute.</p><p>Postman environments can be imported separately. Keep credentials in secret variables rather than embedding them in request URLs.</p></section>
    <section id="environment"><h2>Give each environment its own values.</h2><p>Create an environment for staging and define values such as <code>baseUrl</code>. Select it from the workspace toolbar and reference it with <code>{'{{baseUrl}}'}</code> in your requests. Mark sensitive values as secrets.</p><p>Backend Runner sends requests through the SilkKite server. Browser Direct sends requests from your browser and is subject to browser CORS and network restrictions.</p></section>
    <section id="security"><h2>Check the same resource as different users.</h2><p>Save an HTTP GET request for a resource belonging to a test user. Open Run Collection → Security, select the saved request and supply valid bearer tokens. Set the owner to Allow and another user and a guest to Deny. Confirm that you are authorised to test the target, then run the checks.</p><p>Review unexpected access in your server. A passing status check does not prove complete security, and an invalid or expired test token can produce a misleading denial.</p><a className="site-text-link" href="/api-security-testing">Understand access-check results<ArrowRight size={16} /></a></section>
    <section id="load"><h2>Set a threshold before you run.</h2><p>Open Run Collection → Load Test. Choose virtual users, iterations and a traffic profile. Set a maximum p95 latency and minimum pass rate that reflect your application’s requirements. Use authorised test targets and a bounded workload.</p><p>Inspect throughput, latency percentiles and HTTP status distribution together. Export functional collection run reports as HTML or JUnit XML for your team or CI workflow.</p><a className="site-text-link" href="/api-load-testing">Explore load-test reports<ArrowRight size={16} /></a></section>
    <section id="self-host"><h2>Run SilkKite in your infrastructure.</h2><p>The frontend and backend deploy separately. Configure the frontend API URL, the backend’s allowed CORS origins, OIDC settings and required production secrets. Use the supplied Docker configurations and the deployment READMEs in your SilkKite source distribution.</p><p>The backend supports PostgreSQL or local SQLite. Configure its required Redis and object-storage services for your deployment. Where requests execute depends on the selected execution mode and your network policy.</p><p>Self-hosting provides deployment control; secure operation still depends on your authentication, infrastructure and configuration.</p></section>
  </div></div><FinalAction {...actions} /></main>;
}

export function MarketingSite({ path = '/', ...actions }: Actions & { path?: string }) {
  const [storedSession, setStoredSession] = useState(false);
  useEffect(() => {
    try { setStoredSession(Boolean(localStorage.getItem('pp_session_token'))); } catch { /* Storage can be unavailable. */ }
    document.querySelectorAll('title,meta[name="description"],meta[name="robots"],link[rel="canonical"],meta[property^="og:"],meta[name^="twitter:"],script[type="application/ld+json"]').forEach((node) => node.remove());
    const template = document.createElement('template'); template.innerHTML = renderSeoHead(path);
    document.head.append(template.content);
  }, [path]);
  const effectiveActions = { ...actions, isSignedIn: actions.isSignedIn ?? storedSession };
  const publicPath: PublicPath | null = isPublicPath(path) ? path : null;
  if (path === '/tools/json-formatter' || path === '/tools/sql-formatter') return <PublicToolsPage kind={path === '/tools/sql-formatter' ? 'sql' : 'json'} />;
  return <MarketingChrome path={path} {...effectiveActions}>
    {publicPath === '/' ? <MarketingHome {...effectiveActions} />
      : publicPath === '/features' ? <FeaturesPage {...effectiveActions} />
      : publicPath && publicPath in WORKFLOW_PAGES ? <WorkflowPage path={publicPath as keyof typeof WORKFLOW_PAGES} {...effectiveActions} />
      : publicPath && isCompanyPath(publicPath) ? <CompanyPage path={publicPath} />
      : publicPath === '/help' ? <HelpPage {...effectiveActions} />
      : publicPath === '/faq' ? <main id="main-content"><section className="site-page-hero site-container"><h1>Good questions.<br /><span>Clear answers.</span></h1><p>What SilkKite does, where to start, and the limits worth understanding.</p></section><section className="site-container site-faq-page" aria-label="Frequently asked questions"><FaqList /></section><FinalAction {...effectiveActions} /></main>
      : <main id="main-content" className="site-container site-not-found"><h1>This route<br /><span>does not exist.</span></h1><p>Find your next step in the features or getting-started guide.</p><a href="/" className="site-button">Back to SilkKite<ArrowRight size={17} /></a></main>}
  </MarketingChrome>;
}

export const publicPageTitles = Object.fromEntries(Object.entries(PUBLIC_PAGES).map(([path, meta]) => [path, meta.title]));
