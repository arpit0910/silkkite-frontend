import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { log } from 'node:console';
import { join } from 'node:path';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
try {
  const { renderMarketingPage, publicPaths, renderSeoHead, sitemapXml, robotsTxt } = await server.ssrLoadModule('/src/marketing/prerender.tsx');
  const template = await readFile('dist/index.html', 'utf8');
  const document = (path, markup) => template
    .replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->/, renderSeoHead(path))
    .replace('<div id="root"></div>', `<div id="root"${markup ? ' data-prerendered="true"' : ''}>${markup}</div>`);
  // Keep the authenticated app shell separate from indexable public content.
  await writeFile('dist/app.html', document('/home', ''));
  // Physical entry points also work on shared hosts without SPA rewrites.
  for (const path of ['/home', '/admin']) {
    const directory = join('dist', path.slice(1));
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, 'index.html'), document(path, ''));
  }
  await writeFile('dist/404.html', document('/404', renderMarketingPage('/404')));
  for (const path of publicPaths) {
    const directory = path === '/' ? 'dist' : join('dist', path.slice(1));
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, 'index.html'), document(path, renderMarketingPage(path)));
  }
  await writeFile('dist/sitemap.xml', sitemapXml());
  await writeFile('dist/robots.txt', robotsTxt());
  log(`Pre-rendered ${publicPaths.length} public pages, sitemap, robots.txt and a noindex app shell.`);
} finally {
  await server.close();
}
