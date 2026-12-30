import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MarketingSite } from './marketing/Website.js';
import { FEATURE_CATALOG, FEATURE_GROUPS, PUBLIC_PAGES, normalizePath } from './marketing/content.js';
import { getPageSeo, renderSeoHead, robotsTxt, sitemapXml } from './marketing/seo.js';
import viteConfig from '../vite.config.js';
import entryHtml from '../index.html?raw';
import { PRODUCT_AREAS } from './marketing/LaunchProduct.js';

describe('public website and crawlable page contracts', () => {
  it('links Sign up to registration and keeps the six capabilities without a shortcut bar', () => {
    const home = renderToString(<MarketingSite path="/" />);
    expect(home).toMatch(/href="\/home\?auth=register"[^>]*>Sign up</);
    expect(home).not.toContain('launch-product-index');
    expect(home).not.toContain('Start free');
    expect(renderToString(<MarketingSite path="/" isSignedIn />)).toMatch(/href="\/home"[^>]*>Workspace</);
  });

  it('gives six product areas equal structural prominence with real illustration assets', () => {
    const html = renderToString(<MarketingSite path="/" />);
    expect(PRODUCT_AREAS).toHaveLength(6);
    for (const area of PRODUCT_AREAS) {
      expect(html).toContain(`id="product-${area.id}"`);
      expect(html).toContain(`src="/illustrations/${area.id}.webp"`);
      expect(html).toContain(area.title.replaceAll('&', '&amp;'));
      expect(html).toContain(`href="${area.href}"`);
    }
    expect(html).not.toContain('site-fieldguide');
    expect(html).not.toContain('Pause motion');
    expect(html).not.toContain('One connected developer workspace');
    expect(html).not.toContain('<figcaption>');
    expect(html).toContain('aria-label="Sample request and response"');
    expect(html).toContain('200 OK');
    expect(html).toContain('class="sample-json"');
    expect(html).toContain('href="#product-preview"');
  });

  it('makes monitoring discoverable without promising a measured uptime guarantee', () => {
    const html = renderToString(<MarketingSite path="/api-monitoring" />);
    expect(html).toContain('Simulate a failed check');
    expect(html).toContain('server scheduler');
    expect(html).toContain('not a guarantee');
    expect(sitemapXml()).toContain('/api-monitoring');
  });
  it('explains private SMTP capture and its limits on a crawlable email workflow page', () => {
    const html = renderToString(<MarketingSite path="/email-testing" />);
    expect(html).toContain('SMTP');
    expect(html).toContain('STARTTLS');
    expect(html).toContain('Captured email');
    expect(html).toContain('original .eml');
    expect(html).toContain('not relayed or forwarded');
    expect(html).toContain('Illustrative preview');
    expect(sitemapXml()).toContain('/email-testing');
    expect(renderSeoHead('/email-testing')).toContain('Email Testing Sandbox');
  });
  it('keeps public pages light without changing the saved dashboard theme', () => {
    const script = entryHtml.match(/<script>([\s\S]*?)<\/script>/)![1]!;
    const boot = new Function('window', 'document', 'localStorage', script);
    for (const path of [...Object.keys(PUBLIC_PAGES), '/features/', '/missing', '/home', '/home/', '/admin', '/docs/shared']) {
      for (const preference of ['light', 'dark', 'system']) {
        for (const deviceDark of [false, true]) {
          let theme = entryHtml.match(/data-theme="([^"]+)"/)![1]!;
          const storage = { getItem: vi.fn(() => preference), setItem: vi.fn() };
          boot(
            { location: { pathname: path }, matchMedia: () => ({ matches: deviceDark }) },
            { documentElement: { setAttribute: (_key: string, value: string) => { theme = value; } } },
            storage,
          );
          const app = ['/home', '/home/', '/admin', '/docs/shared'].includes(path);
          expect(theme).toBe(app ? preference === 'system' ? deviceDark ? 'dark' : 'light' : preference : 'light');
          expect(storage.getItem).toHaveBeenCalledTimes(app ? 1 : 0);
          expect(storage.setItem).not.toHaveBeenCalled();
        }
      }
    }
  });

  it('renders every public route as meaningful HTML with one main heading and working account links', () => {
    for (const path of Object.keys(PUBLIC_PAGES)) {
      const html = renderToString(<MarketingSite path={path} />);
      expect(html.match(/<h1[ >]/g)).toHaveLength(1);
      expect(html.match(/<main[ >]/g)).toHaveLength(1);
      expect(html).toContain('id="main-content"');
      expect(html).toContain('href="/home?auth=register"');
      expect(html).toContain('href="/features"');
      expect(html.length).toBeGreaterThan(7000);
      expect(getPageSeo(path).indexable).toBe(!['/privacy', '/terms'].includes(path));
    }
  });

  it('keeps previews illustrative and unreleased testing methods clearly planned', () => {
    const home = renderToString(<MarketingSite path="/" />);
    const features = renderToString(<MarketingSite path="/features" />);
    const security = renderToString(<MarketingSite path="/api-security-testing" />);
    expect(home).toContain('Illustrative preview');
    expect(home).toContain('No requests are sent');
    expect(features).toContain('planned capabilities');
    expect(security).toContain('bearer-only HTTP GET');
    expect(security).toContain('one part of a broader security review');
    expect(home).not.toMatch(/100% secure|trusted by \d|\d[,.]\d+ developers/i);
  });

  it('shows the complete feature directory and the confirmed free offering', () => {
    const home = renderToString(<MarketingSite path="/" />);
    const features = renderToString(<MarketingSite path="/features" />);
    expect(home).toContain('aria-label="All platform features"');
    expect(home).toContain('Every feature is free to use.');
    expect(home).toContain('Is SilkKite free?');
    expect(home).not.toMatch(/class="site-feature-panel"[^>]* hidden/);
    for (const group of FEATURE_GROUPS) {
      for (const [feature] of group.items) {
        expect(home).toContain(feature.replaceAll('&', '&amp;'));
        expect(features).toContain(feature.replaceAll('&', '&amp;'));
      }
    }
    expect(JSON.parse(renderSeoHead('/').match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]!).isAccessibleForFree).toBe(true);
  });

  it('shows every catalogue feature openly with clear reasons to choose the platform', () => {
    const html = renderToString(<MarketingSite path="/features" />);
    expect(html).toContain('Why choose SilkKite?');
    expect(html).toContain('aria-label="Complete feature catalogue"');
    expect(html).not.toContain('role="tabpanel"');
    for (const group of FEATURE_CATALOG) {
      expect(html).toContain(`href="#${group.id}"`);
      for (const [name] of group.items) expect(html).toContain(name.replaceAll('&', '&amp;'));
    }
    expect(html).toContain('Optional external services');
  });

  it('generates unique titles, canonical URLs, social metadata and valid structured data', () => {
    const titles = new Set<string>();
    for (const path of Object.keys(PUBLIC_PAGES)) {
      const seo = getPageSeo(path);
      const head = renderSeoHead(path);
      titles.add(seo.title);
      expect(seo.canonical).toBe(`https://silkkite.arogio.com${path}`);
      expect(head).toContain('name="description"');
      expect(head).toContain('property="og:image"');
      expect(head).toContain('name="twitter:card"');
      if (!seo.indexable) {
        expect(head).toContain('noindex,follow');
        expect(head).not.toContain('rel="canonical"');
        continue;
      }
      expect(head).toContain('rel="canonical"');
      const structured = JSON.parse(head.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]!);
      expect(structured['@context']).toBe('https://schema.org');
      expect(structured).not.toHaveProperty('aggregateRating');
      expect(structured).not.toHaveProperty('offers');
    }
    expect(titles.size).toBe(Object.keys(PUBLIC_PAGES).length);
  });

  it('excludes the workspace and unknown pages from indexing and the sitemap', () => {
    for (const path of ['/home', '/docs/private-token', '/not-a-page']) {
      expect(getPageSeo(path).indexable).toBe(false);
      expect(renderSeoHead(path)).toContain('noindex,follow');
      expect(renderSeoHead(path)).not.toContain('rel="canonical"');
      expect(sitemapXml()).not.toContain(`<loc>https://silkkite.arogio.com${path}</loc>`);
    }
    expect(sitemapXml().match(/<url>/g)).toHaveLength(Object.keys(PUBLIC_PAGES).filter((path) => getPageSeo(path).indexable).length);
    expect(robotsTxt()).toContain('Sitemap: https://silkkite.arogio.com/sitemap.xml');
    expect(robotsTxt()).not.toContain('Disallow: /assets');
    expect(normalizePath('/features/')).toBe('/features');
    expect(normalizePath('/')).toBe('/');
  });

  it('keeps admin pages out of search indexing, snippets, links and the sitemap', () => {
    for (const path of ['/admin', '/admin/', '/admin/index.html']) {
      expect(getPageSeo(path).indexable).toBe(false);
      expect(renderSeoHead(path)).toContain('noindex,nofollow,noarchive,nosnippet');
      expect(renderSeoHead(path)).not.toContain('rel="canonical"');
      expect(sitemapXml()).not.toContain(path);
    }
    // Crawlers must be able to fetch the login page to discover its noindex rules.
    expect(robotsTxt()).not.toContain('Disallow: /admin');
  });

  it('links company pages and keeps unapproved legal drafts out of indexing', () => {
    for (const path of ['/about', '/contact', '/privacy', '/terms']) {
      const html = renderToString(<MarketingSite path={path} />);
      expect(html).toContain('aria-label="Company and policies"');
      expect(html).toContain(`href="${path}"`);
      expect(html).not.toContain('This route');
      if (path === '/privacy' || path === '/terms') {
        expect(html).toContain('Draft for review');
        expect(renderSeoHead(path)).toContain('noindex,follow');
        expect(sitemapXml()).not.toContain(`<loc>https://silkkite.arogio.com${path}</loc>`);
      }
    }
  });

  it('keeps footer destinations and guide anchors valid on every public page', () => {
    const rendered = new Map(Object.keys(PUBLIC_PAGES).map(path => [path, renderToString(<MarketingSite path={path} />)]));
    for (const path of Object.keys(PUBLIC_PAGES)) {
      const html = rendered.get(path)!;
      const footer = html.match(/<footer\b[\s\S]*?<\/footer>/)![0];
      for (const [, href] of footer.matchAll(/href="([^"]+)"/g)) {
        if (href!.startsWith('/home') || href === '/sitemap.xml') continue;
        const [destination, anchor] = href!.split('#');
        expect(Object.hasOwn(PUBLIC_PAGES, destination!)).toBe(true);
        if (anchor) {
          const target = rendered.get(destination!)!;
          expect(target).toContain(`id="${anchor}"`);
        }
      }
      if (['/about', '/contact', '/privacy', '/terms'].includes(path)) {
        expect(footer).toContain(`href="${path}" aria-current="page"`);
      }
    }
  });

  it('validates deployment origins and supports a different self-hosted canonical origin', () => {
    expect(getPageSeo('/features', 'https://example.org').canonical).toBe('https://example.org/features');
    for (const origin of ['javascript:alert(1)', 'https://example.org/path', 'https://user:password@example.org', 'https://example.org?x=1']) {
      expect(() => getPageSeo('/', origin)).toThrow();
    }
  });

  it('proxies API requests without swallowing public API-testing pages', () => {
    const config = viteConfig({ mode: 'test', command: 'serve' });
    const keys = Object.keys(config.server?.proxy ?? {});
    const proxied = (path: string) => keys.some((key) => key.startsWith('^') ? new RegExp(key).test(path) : path.startsWith(key));
    expect(proxied('/api/v1/health/live')).toBe(true);
    expect(proxied('/socket.io/')).toBe(true);
    for (const path of Object.keys(PUBLIC_PAGES)) expect(proxied(path)).toBe(false);
  });
});
