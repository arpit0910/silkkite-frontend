import { renderToString } from 'react-dom/server';
import { MarketingSite } from './Website.js';
import { PUBLIC_PAGES } from './content.js';
export { renderSeoHead, sitemapXml, robotsTxt } from './seo.js';
export const publicPaths = Object.keys(PUBLIC_PAGES);
export const renderMarketingPage = (path: string) => renderToString(<MarketingSite path={path} />);
