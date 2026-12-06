import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { MarketingSite } from './marketing/Website.js';
import { normalizePath } from './marketing/content.js';
import './index.css';

const root = document.getElementById('root')!;
const path = normalizePath(window.location.pathname);
if (path === '/home' || path.startsWith('/docs/')) {
  document.title = 'Workspace | SilkKite';
  let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (!robots) { robots = document.createElement('meta'); robots.name = 'robots'; document.head.append(robots); }
  robots.content = 'noindex,follow';
  document.querySelector('link[rel="canonical"]')?.remove();
  root.replaceChildren();
  void import('./App.js').then(({ App }) => createRoot(root).render(<StrictMode><App /></StrictMode>));
} else {
  const site = <StrictMode><MarketingSite path={path} /></StrictMode>;
  if (root.dataset.prerendered) hydrateRoot(root, site);
  else createRoot(root).render(site);
}
