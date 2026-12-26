import type { LabSnapshot } from './types.ts';

const files = import.meta.glob<LabSnapshot>('../../data/labs/*.json', { eager: true, import: 'default' });

export const labs: LabSnapshot[] = Object.values(files).sort((a, b) => a.name.localeCompare(b.name));

/** The day of the newest sync. A lab whose own sync is failing must still see its announced dates arrive. */
export const today: string = labs.map((lab) => lab.syncedAt).sort().at(-1)!.slice(0, 10);

/**
 * Most used first. Reviewed by hand on 2026-12-25; no single source covers every lab.
 * The first eight follow monthly users of their assistants, as reported by the lab or estimated:
 *   OpenAI 1.2B a week (Sep 2026), Google 950M in the Gemini app plus AI answers in Search,
 *   Meta 1B (2025), Anthropic about 250M, Qwen 158M in China, Microsoft 150M (Oct 2025),
 *   DeepSeek about 130M, xAI about 100M.
 * The rest publish no comparable figure and follow requests on OpenRouter (Dec 2026).
 */
const BY_USE = [
  'openai', 'google', 'meta', 'anthropic', 'qwen', 'microsoft', 'deepseek', 'xai',
  'zai', 'mistral', 'moonshot', 'nvidia', 'minimax', 'amazon', 'cohere',
];

/** A lab missing from the list goes last. */
const place = (lab: LabSnapshot): number => (BY_USE.indexOf(lab.slug) + 1 || Infinity);
export const labsByUse: LabSnapshot[] = [...labs].sort((a, b) => place(a) - place(b) || a.name.localeCompare(b.name));
