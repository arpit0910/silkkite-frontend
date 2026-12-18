import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Pause, Play } from 'lucide-react';
import { SilkKiteMark } from '../components/SilkKiteLogo.js';

export const PRODUCT_AREAS = [
  { id: 'build', title: 'Build & inspect', short: 'Build APIs', description: 'From a single request to a complete collection. Work with your protocols, auth, environments and response details in one place.', proof: 'HTTP · GraphQL · WebSocket · SSE · gRPC', href: '/features#author', link: 'Explore the API workspace', secondary: '/features#inspect', secondaryLabel: 'Response inspection', x: 28, y: 17 },
  { id: 'test', title: 'Test & validate', short: 'Run tests', description: 'Turn expected behavior into repeatable checks. Run collections, validate contracts and compare access across test identities.', proof: 'Assertions · Contracts · Access checks', href: '/api-security-testing', link: 'Explore API testing', secondary: '/features#test', secondaryLabel: 'Collection runs', x: 72, y: 17 },
  { id: 'simulate', title: 'Load & simulate', short: 'Load & mocks', description: 'Find the slow paths and rehearse the failures. Reuse saved requests for load tests and build against configurable mock services.', proof: 'Load profiles · Latency · Stateful mocks', href: '/api-load-testing', link: 'Explore load testing', secondary: '/api-mocking', secondaryLabel: 'Mock services', x: 86, y: 50 },
  { id: 'observe', title: 'Monitor & debug', short: 'Monitor APIs', description: 'Keep checking after the first successful response. Watch endpoints, inspect their history and capture incoming webhooks.', proof: 'HTTP checks · History · Webhook capture', href: '/api-monitoring', link: 'Explore monitoring', secondary: '/features#operate', secondaryLabel: 'Debugging tools', x: 72, y: 83 },
  { id: 'email', title: 'Capture & inspect email', short: 'Test email', description: 'Check the message behind a signup, reset or receipt. Capture SMTP email privately and inspect the content and attachments.', proof: 'Private inboxes · HTML & text · Attachments', href: '/email-testing', link: 'Explore email testing', secondary: '/help#email', secondaryLabel: 'SMTP setup guide', x: 28, y: 83 },
  { id: 'collaborate', title: 'Collaborate & ship', short: 'Ship together', description: 'Keep requests and knowledge moving with your team. Share workspaces, publish API docs and take repeatable collection runs into CI.', proof: 'Team roles · Documentation · CI starters', href: '/features#operate', link: 'Explore team workflows', secondary: '/help#self-host', secondaryLabel: 'Deployment options', x: 14, y: 50 },
] as const;

export function ProductUniverse() {
  const ref = useRef<HTMLElement>(null);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const preference = () => setReduced(media.matches);
    const visibility = () => setHidden(document.hidden);
    preference(); visibility(); setReady(true);
    media.addEventListener('change', preference);
    document.addEventListener('visibilitychange', visibility);
    const observer = new IntersectionObserver(([entry]) => setVisible(Boolean(entry?.isIntersecting)), { threshold: 0.1 });
    if (ref.current) observer.observe(ref.current);
    return () => { observer.disconnect(); media.removeEventListener('change', preference); document.removeEventListener('visibilitychange', visibility); };
  }, []);

  const running = ready && !paused && visible && !hidden && !reduced;
  return <figure ref={ref} className="launch-universe" data-running={running} onPointerMove={event => {
    if (!running || event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--scene-x', `${((event.clientY - rect.top) / rect.height - 0.5) * -5}deg`);
    event.currentTarget.style.setProperty('--scene-y', `${((event.clientX - rect.left) / rect.width - 0.5) * 5}deg`);
  }} onPointerLeave={event => { event.currentTarget.style.setProperty('--scene-x', '0deg'); event.currentTarget.style.setProperty('--scene-y', '0deg'); }}>
    <div className="launch-scene" aria-label="Explore six connected product areas">
      <svg className="launch-connections" viewBox="0 0 700 600" preserveAspectRatio="none" aria-hidden="true"><ellipse cx="350" cy="300" rx="245" ry="205" />{PRODUCT_AREAS.map(area => <path key={area.id} d={`M350 300 Q${350 + (area.x - 50) * 3} ${300 + (area.y - 50) * 2} ${area.x * 7} ${area.y * 6}`} />)}</svg>
      <div className="launch-core" aria-hidden="true"><SilkKiteMark size={64} /><span>SilkKite</span></div>
      {PRODUCT_AREAS.map((area, index) => <a key={area.id} href={`#product-${area.id}`} className={`launch-node launch-node-${area.id}`} style={{ left: `${area.x}%`, top: `${area.y}%`, animationDelay: `${index * -0.7}s` }}><img src={`/illustrations/${area.id}.webp`} width={640} height={640} alt="" loading="eager" draggable={false} /><span>{area.short}<ArrowRight size={12} aria-hidden="true" /></span></a>)}
    </div>
    <figcaption><span><span className="launch-live-dot" />One connected developer workspace</span><button type="button" disabled={!ready || reduced} aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused || reduced ? <Play size={13} /> : <Pause size={13} />}{reduced ? 'Reduced motion' : paused ? 'Resume motion' : 'Pause motion'}</button></figcaption>
  </figure>;
}

export function ProductAreas() {
  return <div className="launch-products" aria-label="Six equally featured product areas">{PRODUCT_AREAS.map(area => <article key={area.id} id={`product-${area.id}`} className={`launch-product launch-product-${area.id}`}>
    <div className="launch-product-art"><img src={`/illustrations/${area.id}.webp`} width={640} height={640} alt="" loading="lazy" decoding="async" /></div>
    <div className="launch-product-copy"><h3>{area.title}</h3><p>{area.description}</p><span className="launch-product-proof">{area.proof}</span><div><a href={area.href}>{area.link}<ArrowRight size={16} /></a><a href={area.secondary} className="launch-secondary-link">{area.secondaryLabel}</a></div></div>
  </article>)}</div>;
}

const STEPS = [
  { title: 'Bring your existing work.', body: 'Start with a request or import your collections. Review variables, authentication and scripts before you run.', code: 'Postman / OpenAPI / cURL / HAR / Insomnia / Bruno', href: '/help#import', link: 'Import a collection' },
  { title: 'Choose what to question.', body: 'Inspect a response, add an assertion, compare access or simulate a failure. Your saved requests keep the context.', code: 'Request → Inspect → Assert → Compare', href: '/features', link: 'Find your next check' },
  { title: 'Take the evidence with you.', body: 'Share useful context with your team, publish documentation and export repeatable collection runs for CI.', code: 'Team workspaces / API docs / JSON & JUnit reports', href: '/features#operate', link: 'Connect your workflow' },
];

export function DeveloperJourney() {
  const [selected, setSelected] = useState(0);
  const step = STEPS[selected]!;
  return <div className="launch-journey"><div className="launch-journey-steps" role="tablist" aria-label="Developer workflow stages">{STEPS.map((item, index) => <button key={item.title} id={`journey-tab-${index}`} aria-selected={selected === index} aria-controls="journey-panel" role="tab" tabIndex={selected === index ? 0 : -1} onClick={() => setSelected(index)} onKeyDown={event => {
    const next = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? (index + 1) % STEPS.length : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? (index + STEPS.length - 1) % STEPS.length : event.key === 'Home' ? 0 : event.key === 'End' ? STEPS.length - 1 : -1;
    if (next >= 0) { event.preventDefault(); setSelected(next); document.getElementById(`journey-tab-${next}`)?.focus(); }
  }}><span><Check size={16} /></span>{item.title}<ArrowRight size={19} /></button>)}</div><div id="journey-panel" className="launch-journey-panel" role="tabpanel" aria-labelledby={`journey-tab-${selected}`} tabIndex={0}><div key={selected} className="launch-journey-content"><h3>{step.title}</h3><p>{step.body}</p><code>{step.code}</code><a href={step.href}>{step.link}<ArrowRight size={16} /></a></div></div></div>;
}
