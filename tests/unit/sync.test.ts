import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { discoverModels } from '../../scripts/build-lab.ts';
import { syncLabs } from '../../scripts/sync-labs.ts';
import type { CuratedLab } from '../../src/lib/types.ts';

const lab = (slug: string): CuratedLab => ({
  slug, name: slug, logo: slug, modelsDevId: slug, lifecycleUrl: 'https://example.com',
  families: [{ id: 'k', name: 'K' }],
  discover: { pattern: /^kimi-k(?<version>\d+)$/, family: 'k', name: (v) => `Kimi K${v}` },
  models: [
    { id: 'kimi-k1', name: 'Kimi K1', label: '1', family: 'k' },
    { id: 'kimi-k2', name: 'Kimi K2', label: '2', family: 'k' },
  ],
});
// Moonshot has a status page; "plain" has none.
const labs = [lab('moonshot'), lab('plain')];

const status = `## Models\n${Array.from({ length: 10 }, (_, i) => `| \`other-${i}\` | x |`).join('\n')}\n| \`kimi-k2\` | x |\n## Deprecated Models\n| \`kimi-k1\` | Deprecated |`;
const catalog = JSON.stringify(Object.fromEntries(labs.map(({ slug }) => [slug, { models: { 'kimi-k2': { id: 'kimi-k2' }, 'kimi-k1': { id: 'kimi-k1' } } }])));
const pages: Record<string, string> = {
  'https://models.dev/api.json': catalog,
  'https://epoch.ai/data/all_ai_models.csv': 'Model,Publication date\nKimi K1,2025-01-01\nKimi K2,2025-06-01\n',
  'https://epoch.ai/data/eci_scores.csv': 'Display name,eci\nKimi K2,140\n',
  'https://platform.kimi.ai/docs/models.md': status,
};

let folder: string;
beforeEach(async () => { folder = await mkdtemp(join(tmpdir(), 'aitrees-')); });
afterEach(() => rm(folder, { recursive: true }));

const run = (changes: Record<string, string | Error> = {}, now = '2026-12-25T00:00:00Z') =>
  syncLabs({
    labs, now, folder: pathToFileURL(`${folder}/`),
    get: async (url) => {
      const page = changes[url] ?? pages[url];
      if (page instanceof Error) throw page;
      return page;
    },
  });
const saved = (slug: string) => readFile(join(folder, `${slug}.json`), 'utf8');

it('writes one file per lab', async () => {
  await run();
  expect((await readdir(folder)).sort()).toEqual(['moonshot.json', 'plain.json']);
  expect(JSON.parse(await saved('moonshot')).models.map((m: { status: string }) => m.status)).toEqual(['retired', 'active']);
});

it.each([
  ['is down', new Error('HTTP 503')],
  ['changed shape', '<h1>We moved</h1>'],
  ['came back almost empty', '## Models\n| `kimi-k2` | x |'],
])('keeps the last good copy when a status page %s, and still updates the rest', async (_, page) => {
  await run();
  const before = await saved('moonshot');
  const outcomes = await run({ 'https://platform.kimi.ai/docs/models.md': page }, '2026-12-26T00:00:00Z');
  expect(outcomes.map((o) => 'error' in o)).toEqual([true, false]);
  expect(await saved('moonshot')).toBe(before);
  expect(JSON.parse(await saved('plain')).syncedAt).toBe('2026-12-26T00:00:00Z');
});

it.each(['https://models.dev/api.json', 'https://epoch.ai/data/all_ai_models.csv'])('changes nothing when %s breaks', async (url) => {
  await run();
  const before = await saved('plain');
  const outcomes = await run({ [url]: '<html>Error</html>' });
  expect(outcomes.every((o) => 'error' in o)).toBe(true);
  expect(await saved('plain')).toBe(before);
});

it('adds a new version by itself, once', () => {
  const entry = (id: string, release_date?: string) => ({ [id]: { id, release_date } });
  const found = discoverModels(labs[0], { ...entry('kimi-k2', '2025-06-01'), ...entry('kimi-k3', '2026-07-01'), ...entry('kimi-k4'), ...entry('kimi-k3-turbo', '2026-07-01') });
  expect(found).toEqual([{ id: 'kimi-k3', name: 'Kimi K3', label: '3', family: 'k', released: '2026-07-01' }]);
});

it('keeps a model it found by itself after the catalog drops it', async () => {
  const models = { 'kimi-k1': { id: 'kimi-k1' }, 'kimi-k2': { id: 'kimi-k2' } };
  const found = { ...models, 'kimi-k3': { id: 'kimi-k3', release_date: '2026-07-01' } };
  await run({ 'https://models.dev/api.json': JSON.stringify({ moonshot: { models }, plain: { models: found } }) });
  await run();
  const kept = JSON.parse(await saved('plain')).models.find((m: { id: string }) => m.id === 'kimi-k3');
  expect(kept).toMatchObject({ name: 'Kimi K3', released: '2026-07-01', status: 'unconfirmed' });
});
