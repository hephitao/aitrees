import type { APIRoute } from 'astro';
import { labs } from '../lib/labs.ts';

/** Empty until the site has an address: a sitemap only takes full ones. */
export const GET: APIRoute = ({ site }) => {
  const newest = labs.map((lab) => lab.syncedAt).sort().at(-1)!;
  const pages = [{ path: '/', changed: newest }, ...labs.map((lab) => ({ path: `/${lab.slug}/`, changed: lab.syncedAt }))];
  const urls = site ? pages.map(({ path, changed }) => `<url><loc>${new URL(path, site).href}</loc><lastmod>${changed}</lastmod></url>`) : [];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml' },
  });
};
