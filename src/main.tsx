import { AppErrorBoundary } from './components/AppErrorBoundary.js';
import { installCrashReporting, reportClientCrash } from './api/crash-reporter.js';
import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { MarketingSite } from './marketing/Website.js';
import { normalizePath } from './marketing/content.js';
import './index.css';

installCrashReporting();

const root = document.getElementById('root')!;
const path = normalizePath(window.location.pathname);
if (path === '/home' || path === '/admin' || path.startsWith('/docs/')) {
  document.title = path === '/admin' ? 'Platform Admin | SilkKite' : 'Workspace | SilkKite';
  let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (!robots) { robots = document.createElement('meta'); robots.name = 'robots'; document.head.append(robots); }
  robots.content = path === '/admin' ? 'noindex,nofollow,noarchive,nosnippet' : 'noindex,follow';
  document.querySelector('link[rel="canonical"]')?.remove();
  root.replaceChildren();
  const loadApp = path === '/admin' ? import('./components/PlatformAdmin.js').then(({ PlatformAdmin }) => <PlatformAdmin />) : import('./App.js').then(({ App }) => <App />);
  void loadApp.then(app => createRoot(root).render(<StrictMode><AppErrorBoundary>{app}</AppErrorBoundary></StrictMode>)).catch(error => {
    reportClientCrash(error);
    createRoot(root).render(<main role="alert" className="space-y-4 p-6"><h1 className="text-xl font-semibold">SilkKite could not load</h1><p>Check your connection, then reload this page.</p><button type="button" onClick={() => window.location.reload()}>Reload page</button></main>);
  });
} else {
  const site = <StrictMode><AppErrorBoundary><MarketingSite path={path} /></AppErrorBoundary></StrictMode>;
  if (root.dataset.prerendered) hydrateRoot(root, site);
  else createRoot(root).render(site);
}
