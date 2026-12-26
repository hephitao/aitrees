import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { statusOn } from '../../src/lib/status.ts';
import type { LabSnapshot, Model } from '../../src/lib/types.ts';

// The sync changes the data every few hours, so tests read it instead of repeating it.
const lab = (slug: string): LabSnapshot => JSON.parse(readFileSync(new URL(`../../data/labs/${slug}.json`, import.meta.url), 'utf8'));
const labCount = readdirSync(new URL('../../data/labs/', import.meta.url)).filter((file) => file.endsWith('.json')).length;
const pick = (slug: string, wanted: (m: Model) => unknown): Model => lab(slug).models.find(wanted)!;

const grown = async (page: import('@playwright/test').Page) =>
  expect(page.locator('[data-grown]')).toHaveAttribute('y', '0');

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => { throw error; });
});

test('garden leads to a lab', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /^OpenAI: / }).click();
  await expect(page).toHaveURL(/\/openai\/$/);
  await grown(page);
});

test('the garden starts with the most used labs', async ({ page }) => {
  await page.goto('/');
  const names = await page.locator('.shelf .pot-name').allTextContents();
  expect(names).toHaveLength(labCount);
  expect(names.slice(0, 4)).toEqual(['OpenAI', 'Google', 'Meta', 'ByteDance']);
  // A long name must not push the logo past the slanted side of the pot.
  const cut = await page.locator('.shelf .pot-body').evaluateAll((pots) => pots.filter((pot) => {
    const side = pot.getBoundingClientRect();
    return pot.querySelector('.pot-logo')!.getBoundingClientRect().left < side.left + side.width * .06;
  }).map((pot) => pot.textContent!.trim()));
  expect(cut).toEqual([]);
});

test('selecting a bloom shows the model and Escape returns', async ({ page }) => {
  await page.goto('/anthropic/');
  await grown(page);
  await page.locator('[data-id="claude-opus-5-6"]').click();
  await expect(page.locator('#details h2')).toHaveText('Claude Opus 5.6');
  await expect(page).toHaveURL(/model=claude-opus-5-6/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#overview')).toBeVisible();
  await expect(page.locator('[data-id="claude-opus-5-6"]')).toBeFocused();
});

test('a model link opens its details', async ({ page }) => {
  const model = pick('openai', (m) => m.status === 'retired' && m.shutdownDate);
  await page.goto(`/openai/?model=${model.id}`);
  await expect(page.locator('#details h2')).toHaveText(model.name);
  await expect(page.locator('#details')).toContainText('The API stopped serving it on');
});

test('the chosen model stays visible beside its details', async ({ page }) => {
  await page.goto('/openai/?model=gpt-3.5-turbo');
  await expect(page.locator('#details')).toBeVisible();
  const covered = await page.evaluate(() => {
    const box = document.querySelector('[data-id="gpt-3.5-turbo"] .disc')!.getBoundingClientRect();
    const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return !top?.closest('[data-id="gpt-3.5-turbo"]');
  });
  expect(covered).toBe(false);
});

test('the wheel goes back in time, then hands back to the page', async ({ page, isMobile }) => {
  test.skip(isMobile, 'phones use the date slider');
  await page.goto('/anthropic/');
  await grown(page);
  await page.locator('#stage').hover();
  await page.mouse.wheel(0, -1500);
  await expect(page.locator('[data-id="claude-opus-5-6"]')).toBeHidden();
  await expect(page.locator('#now')).toBeEnabled();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.mouse.wheel(0, 1600);
  await grown(page);
  await page.waitForTimeout(450);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
});

test('the past shows the status of that day', async ({ page }) => {
  await page.goto('/openai/');
  await grown(page);
  const model = page.locator('[data-id="gpt-4"]');
  await expect(model).toHaveAttribute('data-status', 'retired');
  await page.locator('#time').fill('500');
  await expect(model).toHaveAttribute('data-status', 'active');
  await page.locator('#now').click();
  await expect(model).toHaveAttribute('data-status', 'retired');
});

test('arrow keys walk a branch', async ({ page, isMobile }) => {
  test.skip(isMobile);
  await page.goto('/anthropic/');
  await grown(page);
  await page.locator('[data-id="claude-opus-5-6"]').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-id="claude-opus-5-5"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#details h2')).toBeFocused();
});

test('bloom size can follow another measure', async ({ page }) => {
  await page.goto('/anthropic/');
  await grown(page);
  await page.locator('#measure').selectOption('parameters');
  await expect(page.locator('.bloom.unmeasured')).toHaveCount(lab('anthropic').models.filter((m) => m.parameters === undefined).length);
});

test('reduced motion shows the full tree at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/anthropic/');
  await grown(page);
});

test('night mode darkens the page and is remembered', async ({ page }) => {
  await page.goto('/');
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const button = page.getByRole('button', { name: 'Night mode' });
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(background).toBe('rgb(16, 25, 23)');
  await page.goto('/openai/');
  await expect.poll(background).toBe('rgb(16, 25, 23)');
  await page.getByRole('button', { name: 'Night mode' }).click();
  await expect.poll(background).toBe('rgb(230, 238, 233)');
});

test('the garden can be sorted, and the choice is in the link', async ({ page }) => {
  await page.goto('/');
  const names = () => page.locator('.shelf .pot-name').allTextContents();
  const byUse = await names();
  const sort = page.getByLabel('Sort by');
  await expect(sort).toHaveValue('use');
  await sort.selectOption('Name A–Z');
  await expect(page).toHaveURL(/\?sort=az$/);
  const az = await names();
  expect(az).toEqual([...byUse].sort((a, b) => a.localeCompare(b, 'en')));
  await sort.selectOption('Name Z–A');
  expect(await names()).toEqual([...az].reverse());
  await page.reload();
  expect(await names()).toEqual([...az].reverse());
  await sort.selectOption('Least used');
  expect(await names()).toEqual([...byUse].reverse());
  await sort.selectOption('Most used');
  await expect(page).toHaveURL(/\/$/);
  expect(await names()).toEqual(byUse);
});

test('searching finds a model and opens it', async ({ page }) => {
  const model = pick('openai', (m) => m.name === 'GPT-4o');
  await page.goto('/');
  await page.keyboard.press('/');
  await expect(page.getByRole('searchbox')).toBeFocused();
  await page.keyboard.type('gpt4o');
  await expect(page.locator('#matches b').first()).toHaveText(model.name);
  await expect(page.locator('.shelf li:visible .pot-name')).toHaveText(['OpenAI']);
  await page.keyboard.press('Enter');
  await expect(page.locator('#details h2')).toHaveText(model.name);
  // Back returns to the same results.
  await page.goBack();
  await expect(page.getByRole('searchbox')).toHaveValue('gpt4o');
  await expect(page.locator('#matches b').first()).toHaveText(model.name);
});

test('filters add up, stay in the link and can be cleared', async ({ page }) => {
  const slugs = readdirSync(new URL('../../data/labs/', import.meta.url)).map((file) => file.replace('.json', ''));
  await page.goto('/');
  const filters = page.getByRole('group', { name: 'Show only' });
  await filters.getByRole('button', { name: 'active' }).click();
  await filters.getByRole('button', { name: 'Open weights' }).click();
  await expect(page).toHaveURL(/\?status=active&open=1$/);
  const wanted = slugs.flatMap((slug) => lab(slug).models.filter((m) => statusOn(m, lab(slug).syncedAt.slice(0, 10)) === 'active' && m.openWeights));
  await expect(page.locator('#summary')).toContainText(`${wanted.length} models from`);
  await expect(page.locator('.shelf li:visible .bloom:not(.miss)')).toHaveCount(wanted.length);
  await page.getByRole('button', { name: /^Show all/ }).click();
  await expect(page.locator('#matches li')).toHaveCount(wanted.length);
  await expect(page.locator('#matches li:nth-child(6) a')).toBeFocused();
  await page.reload();
  await expect(page.locator('#summary')).toContainText(`${wanted.length} models from`);
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('.shelf li:visible')).toHaveCount(slugs.length);
  await expect(page.locator('.bloom.miss')).toHaveCount(0);
});

test('a search without matches says so', async ({ page }) => {
  await page.goto('/?q=zzzz');
  await expect(page.locator('#summary')).toContainText('No model matches');
  await expect(page.locator('.shelf')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('selecting lights the way from the pot to that bloom', async ({ page }) => {
  for (const slug of ['openai', 'mistral']) {
    await page.goto(`/${slug}/`);
    await grown(page);
    // Every bloom, twins included: the lit path must end exactly on it.
    const misses = await page.evaluate(() =>
      [...document.querySelectorAll<SVGGElement>('.bloom')].filter((bloom) => {
        bloom.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        const path = document.querySelector<SVGPathElement>('.sap')!;
        const end = path.getPointAtLength(path.getTotalLength());
        return Math.hypot(end.x - Number(bloom.dataset.x), end.y - Number(bloom.dataset.y)) > 0.5;
      }).map((bloom) => bloom.dataset.id));
    expect(misses).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.locator('.sap')).toHaveCount(0);
  }
});

test('no dead GitHub link is published', async ({ page }) => {
  await page.goto('/');
  for (const link of await page.locator('.github').all()) await expect(link).toHaveAttribute('href', /^https:\/\/github\.com\/.+/);
});

test('the labs menu opens any lab', async ({ page }) => {
  await page.goto('/openai/');
  await page.getByRole('button', { name: 'Labs' }).click();
  await expect(page.getByRole('navigation', { name: 'Labs' }).getByRole('link')).toHaveCount(labCount);
  await page.getByRole('link', { name: 'DeepSeek' }).click();
  await expect(page).toHaveURL(/\/deepseek\/$/);
  await grown(page);
});

for (const path of ['/', '/anthropic/', '/openai/', '/google/', '/meta/', '/mistral/', '/qwen/', '/amazon/', '/bytedance/', '/tencent/']) {
  test(`${path} is in English and fits the screen`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const text = await page.evaluate(() => {
      const labels = [...document.querySelectorAll('[aria-label]')].map((n) => n.getAttribute('aria-label'));
      return [document.title, document.querySelector('meta[name=description]')!.getAttribute('content'), document.body.innerText, ...labels].join(' ');
    });
    expect(text).not.toMatch(/[áéíóúñ¿¡]|\b(modelo|empresa|activo|retirado|fecha|árbol|para|los|las|una|del)\b/i);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}
