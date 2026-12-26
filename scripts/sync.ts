/**
 * Pulls every source and writes data/labs/<lab>.json.
 * Usage: node scripts/sync.ts [lab ...]
 */
import { LABS } from '../src/lib/curation.ts';
import { syncLabs } from './sync-labs.ts';

const only = new Set(process.argv.slice(2));
const unknown = [...only].filter((slug) => !LABS.some((lab) => lab.slug === slug));
if (unknown.length) throw new Error(`Unknown lab: ${unknown.join(', ')}`);

const get = async (url: string): Promise<string> => {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.text();
    } catch (error) {
      if (attempt === 3) throw new Error(`${url}: ${(error as Error).message}`);
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
};

const outcomes = await syncLabs({
  labs: LABS.filter((lab) => !only.size || only.has(lab.slug)),
  get,
  folder: new URL('../data/labs/', import.meta.url),
  now: new Date().toISOString(),
});

for (const outcome of outcomes) {
  if ('error' in outcome) {
    // "::error::" also makes GitHub show it at the top of the run.
    console.error(`${process.env.GITHUB_ACTIONS ? '::error::' : '✗ '}${outcome.slug}: kept the last good copy. ${outcome.error}`);
    process.exitCode = 1;
    continue;
  }
  const { models } = outcome.snapshot;
  const tally = models.reduce<Record<string, number>>((all, m) => ({ ...all, [m.status]: (all[m.status] ?? 0) + 1 }), {});
  console.log(`✓ ${outcome.slug}: ${models.length} models`, tally);
}
