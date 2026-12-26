import { readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.skip(({ isMobile }) => isMobile, 'the same for every screen');

const slugs = readdirSync(new URL('../../data/labs/', import.meta.url)).map((file) => file.replace('.json', ''));

test('every page has its own title, description and one h1', async ({ page }) => {
  const seen = new Set<string>();
  for (const path of ['/', ...slugs.map((slug) => `/${slug}/`)]) {
    await page.goto(path);
    const title = await page.title();
    const description = await page.locator('meta[name=description]').getAttribute('content');
    seen.add(title).add(description!);
    expect(description!.length, path).toBeLessThanOrEqual(170);
    await expect(page.locator('h1')).toHaveCount(1);
  }
  expect(seen.size).toBe((slugs.length + 1) * 2);
});

test('canonical links, sitemap and previews agree', async ({ page, request }) => {
  await page.goto('/openai/?model=gpt-4');
  const canonical = page.locator('link[rel=canonical]');
  test.skip((await canonical.count()) === 0, 'built without SITE_URL');
  const address = (await canonical.getAttribute('href'))!;
  // One address per lab, whichever model is open.
  expect(new URL(address).search).toBe('');
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap.match(/<loc>/g)).toHaveLength(slugs.length + 1);
  expect(sitemap).toContain(`<loc>${address}</loc>`);
  expect(await (await request.get('/robots.txt')).text()).toContain(new URL('/sitemap.xml', address).href);
  const image = new URL((await page.locator('meta[property="og:image"]').getAttribute('content'))!);
  const preview = await request.get(image.pathname);
  expect(preview.headers()['content-type']).toBe('image/png');
  const facts = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(facts.itemListElement.at(-1).item).toBe(address);
});

test('the not-found page stays out of search results', async ({ page }) => {
  await page.goto('/404.html');
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex');
  await page.getByRole('link', { name: 'Go to the garden' }).click();
  await expect(page).toHaveURL(/\/$/);
});
