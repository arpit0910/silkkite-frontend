import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';

const PAGES = {
  '/about': {
    title: <>Your API workflow.<br /><span>In one workspace.</span></>,
    intro: 'SilkKite, operated by Incretive Pvt. Ltd., brings request authoring, response inspection and API testing together for developers and engineering teams.',
    sections: [
      ['built-for', 'Built for everyday API work', <><p>Start with a single endpoint or import a collection you already use. Keep requests, environments and saved response examples together, then add checks as your API grows.</p><p>Work with HTTP, GraphQL, WebSocket, server-sent events and raw gRPC frame inspection. Move from sending a request to inspecting its response without changing tools.</p></>],
      ['testing', 'Go beyond a successful response', <><p>Run collections, compare responses, validate contracts and investigate access decisions. Use load tests to inspect latency and throughput, or mock APIs to exercise delays and failures while the backend is taking shape.</p><p>Checks provide evidence for your investigation. Status-based access checks and response inspection do not replace a complete security review.</p><a className="site-text-link" href="/features">Explore every feature<ArrowRight size={16} aria-hidden="true" /></a></>],
      ['teams', 'Keep useful context with the team', <><p>Organise collections and environments in shared workspaces. Save examples, publish API documentation and carry repeatable checks into your CI workflow.</p><p>Choose the execution mode that fits your network: Backend Runner uses the SilkKite server; Browser Direct sends requests from your browser and follows browser network restrictions.</p></>],
      ['availability', 'Free to use, with deployment choice', <><p>Every currently available SilkKite feature is free to use. Optional external services, such as a configured AI provider, follow that service’s own requirements.</p><p>Use the hosted workspace or deploy SilkKite in your own infrastructure. Account registration, single sign-on and service availability depend on the deployment.</p><a className="site-text-link" href="/help#self-host">Read the self-hosting guide<ArrowRight size={16} aria-hidden="true" /></a></>],
    ],
  },
  '/contact': {
    title: <>Need a hand?<br /><span>Start here.</span></>,
    intro: 'Find help with your workspace, prepare a useful issue report or learn who manages your deployment.',
    sections: [
      ['help', 'Find an answer', <><p>The getting-started guide covers requests, collection imports, environments, execution modes and self-hosting. The FAQ explains supported protocols and the scope of the testing tools.</p><p><a className="site-text-link" href="/help">Open the getting-started guide<ArrowRight size={16} aria-hidden="true" /></a></p><p><a className="site-text-link" href="/faq">Read common questions<ArrowRight size={16} aria-hidden="true" /></a></p></>],
      ['report', 'Prepare an issue report', <><p>Include the page or action affected, what you expected, what happened and the steps to reproduce it. Add your browser version and whether you use the hosted service or a self-hosted workspace.</p><p>Remove access tokens, passwords, API keys and private request or response data before sharing screenshots or logs.</p></>],
      ['administrator', 'Contact your workspace administrator', <><p>For a self-hosted deployment, contact the person or team that manages your SilkKite installation. They control account access, network configuration and stored workspace data.</p><p>For shared workspace permissions, contact your organisation owner or workspace administrator.</p></>],
      ['direct-contact', 'Direct enquiries', <p>SilkKite is operated by Incretive Pvt. Ltd. Its public support and privacy contact details are being confirmed. They will appear here when available.</p>],
    ],
  },
  '/privacy': {
    title: <>Privacy<br /><span>policy draft.</span></>,
    intro: 'A review draft describing the main data flows in SilkKite. The website operator must confirm the policy before publication.',
    draft: true,
    sections: [
      ['scope', 'Scope and operator', <><p>This draft covers the SilkKite website and hosted workspace. Self-hosted installations are managed by their own operators.</p><p>SilkKite is operated by Incretive Pvt. Ltd. The privacy contact and effective date still need to be supplied.</p></>],
      ['workspace-data', 'Account and workspace data', <><p>SilkKite uses account information to identify signed-in users and enforce workspace permissions. Saved collections can include request URLs, headers, bodies, variables and response examples.</p><p>Account preferences include sidebar position, expanded sections, theme, density and request/response layout. Browser storage is also used for local workspace state and session access.</p></>],
      ['execution', 'Request execution and integrations', <><p>Backend Runner sends API traffic through the configured SilkKite server. Browser Direct sends it from your browser to the selected target. The target service receives the request data you send.</p><p>Optional integrations use the services configured for your deployment. The operator must confirm the production hosting providers, integration processors, analytics or cookies, and any international data transfers.</p></>],
      ['retention', 'Retention and requests about your data', <><p>Retention periods, backup retention, deletion procedures and the contact route for privacy requests must be confirmed by the operator.</p><p>This draft does not establish a retention period or promise a deletion deadline. An approved policy needs to explain the rules that apply to the hosted service.</p></>],
    ],
  },
  '/terms': {
    title: <>Terms of use<br /><span>review draft.</span></>,
    intro: 'A starting point for the website operator to review. These draft terms have not been adopted as the service agreement.',
    draft: true,
    sections: [
      ['service', 'The service', <><p>SilkKite is an API development and testing workspace. Its tools include request authoring, collection runs, access checks, load testing, mocks and response inspection.</p><p>Every currently available platform feature is free to use. Optional external services may have their own terms and charges.</p></>],
      ['authorised-use', 'Authorised use', <><p>Use test targets and credentials you are authorised to access. Plan bounded load tests and review imported scripts before approving them for execution.</p><p>Keep account credentials and API secrets private. Workspace permissions and the deployment’s execution configuration determine which operations are available.</p></>],
      ['results', 'Understanding test results', <><p>Test output is evidence to interpret in context. Access checks, schema validation, mocks and load results do not establish complete security, compatibility or production capacity.</p><p>Review generated requests, scripts, specifications and optional AI output before using them.</p></>],
      ['operator-review', 'Details required before adoption', <><p>The service operator is Incretive Pvt. Ltd. The operator must confirm its contact, applicable jurisdiction, effective date, account termination process, content rights, service availability terms and any warranty or liability provisions.</p><p>Those provisions are not defined by this draft. The approved agreement should be reviewed for the service and jurisdictions where it will be offered.</p></>],
    ],
  },
} satisfies Record<string, { title: ReactNode; intro: string; draft?: boolean; sections: Array<[string, string, ReactNode]> }>;

export type CompanyPath = keyof typeof PAGES;
export function isCompanyPath(path: string): path is CompanyPath {
  return Object.hasOwn(PAGES, path);
}
export function CompanyPage({ path }: { path: CompanyPath }) {
  const page = PAGES[path];
  return <main id="main-content" className="site-company-page">
    <section className="site-page-hero site-container"><h1>{page.title}</h1><p>{page.intro}</p>
      {'draft' in page && page.draft && <p className="site-policy-notice" role="note">Draft for review · Operator details and policy decisions are pending. This page is excluded from search indexing.</p>}
    </section>
    <div className="site-container site-docs-layout">
      <nav aria-label="On this page"><h2>On this page</h2>{page.sections.map(([id, title]) => <a href={`#${id}`} key={id}>{title}</a>)}</nav>
      <div className="site-guide-content">{page.sections.map(([id, title, body]) => <section id={id} key={id}><h2>{title}</h2>{body}</section>)}</div>
    </div>
  </main>;
}
