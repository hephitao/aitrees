import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

for (const path of ['/', '/?q=gpt&status=retired', '/openai/', '/openai/?model=gpt-4', '/mistral/', '/404.html']) {
  for (const look of ['daylight', 'night']) {
    test(`${path} has no accessibility errors in ${look}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript((value) => localStorage.setItem('look', value), look);
      await page.goto(path);
      const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([]);
    });
  }
}

test('the first Tab offers to skip to the content', async ({ page, isMobile }) => {
  test.skip(isMobile);
  await page.goto('/openai/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeInViewport();
});

test('no page logs an error while it opens', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  for (const path of ['/', '/openai/']) {
    await page.goto(path);
    await page.waitForTimeout(1200);
  }
  expect(errors).toEqual([]);
});
