import { PUBLIC_PAGES, isPublicPath, type PublicPath } from './content.js';

export const SITE_ORIGIN = (import.meta.env.VITE_SITE_URL || 'https://silkkite.arogio.com').replace(/\/+$/, '');

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

export function getPageSeo(path: string, origin = SITE_ORIGIN) {
  const url = new URL(origin);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('VITE_SITE_URL must be an HTTP(S) origin without a path, credentials, query or fragment.');
  }
  const publicPage = isPublicPath(path);
  const meta = publicPage ? PUBLIC_PAGES[path] : { title: path === '/home' ? 'Workspace | SilkKite' : path === '/admin' ? 'Platform Admin | SilkKite' : 'Page Not Found | SilkKite', description: 'Build and test your APIs with SilkKite.' };
  return { ...meta, canonical: new URL(path, url).href, image: new URL('/social-preview.png', url).href, indexable: publicPage && !('draft' in meta && meta.draft) };
}

export function renderSeoHead(path: string, origin = SITE_ORIGIN): string {
  const seo = getPageSeo(path, origin);
  const schema = {
    '@context': 'https://schema.org', '@type': 'WebApplication', name: 'SilkKite',
    url: new URL('/', origin).href, description: PUBLIC_PAGES['/'].description,
    applicationCategory: 'DeveloperApplication', operatingSystem: 'Web browser', isAccessibleForFree: true,
    featureList: ['API client and response inspection', 'Collection and access-control testing', 'API load testing and mocking', 'Website and API monitoring', 'Private SMTP email testing', 'Team workspaces and CI workflows'],
  };
  return `<title>${escapeHtml(seo.title)}</title>
    <meta name="description" content="${escapeHtml(seo.description)}" />
    <meta name="robots" content="${seo.indexable ? 'index,follow,max-image-preview:large' : /^\/admin(?:\/|$)/.test(path) ? 'noindex,nofollow,noarchive,nosnippet' : 'noindex,follow'}" />
    ${seo.indexable ? `<link rel="canonical" href="${escapeHtml(seo.canonical)}" />` : ''}
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="SilkKite" />
    <meta property="og:title" content="${escapeHtml(seo.title)}" />
    <meta property="og:description" content="${escapeHtml(seo.description)}" />
    <meta property="og:url" content="${escapeHtml(seo.canonical)}" />
    <meta property="og:image" content="${escapeHtml(seo.image)}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="SilkKite — Build. Test. Know before you ship." />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(seo.title)}" />
    <meta name="twitter:description" content="${escapeHtml(seo.description)}" />
    <meta name="twitter:image" content="${escapeHtml(seo.image)}" />
    ${seo.indexable ? `<script type="application/ld+json">${JSON.stringify(path === '/' ? schema : {
      '@context': 'https://schema.org', '@type': 'WebPage', name: seo.title, description: seo.description, url: seo.canonical,
      isPartOf: { '@type': 'WebSite', name: 'SilkKite', url: new URL('/', origin).href },
    }).replace(/</g, '\\u003c')}</script>` : ''}`;
}

export function sitemapXml(origin = SITE_ORIGIN): string {
  getPageSeo('/', origin);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${(Object.keys(PUBLIC_PAGES) as PublicPath[]).filter((path) => getPageSeo(path, origin).indexable).map((path) => `  <url><loc>${escapeHtml(new URL(path, origin).href)}</loc></url>`).join('\n')}\n</urlset>\n`;
}

export function robotsTxt(origin = SITE_ORIGIN): string {
  getPageSeo('/', origin);
  return `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${new URL('/sitemap.xml', origin).href}\n`;
}
