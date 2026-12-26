import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import type { CuratedLab, LabSnapshot, Lifecycle } from '../src/lib/types.ts';
import { buildLab, findProblems, type CatalogModel } from './build-lab.ts';
import { parseCsv } from './parsers.ts';
import { SOURCES } from './sources.ts';

type Options = { labs: CuratedLab[]; get: (url: string) => Promise<string>; folder: URL; now: string };
export type Outcome = { slug: string; snapshot: LabSnapshot } | { slug: string; error: string };

const readPrevious = async (file: URL): Promise<LabSnapshot | undefined> => {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
};

/** A lab whose sources fail or look wrong keeps its last good file. */
export const syncLabs = async ({ labs, get, folder, now }: Options): Promise<Outcome[]> => {
  await mkdir(folder, { recursive: true });
  const shared = Promise.all([
    get('https://models.dev/api.json').then((text) => JSON.parse(text) as Record<string, { models: Record<string, CatalogModel> }>),
    get('https://epoch.ai/data/all_ai_models.csv').then(parseCsv),
    get('https://epoch.ai/data/eci_scores.csv').then(parseCsv),
  ]);

  return Promise.all(
    labs.map(async (lab): Promise<Outcome> => {
      const { slug } = lab;
      try {
        const source = SOURCES[slug];
        const [[catalog, epoch, eci], page] = await Promise.all([shared, source?.read(get) ?? '']);
        const lifecycle: Map<string, Lifecycle> = source?.parse(page, now.slice(0, 10)) ?? new Map();
        if (source && lifecycle.size < source.atLeast) {
          throw new Error(`its status page gave ${lifecycle.size} models, expected ${source.atLeast} or more; the format probably changed`);
        }

        const file = new URL(`${slug}.json`, folder);
        const previous = await readPrevious(file);
        const snapshot = buildLab(lab, { lifecycle, catalog: catalog[lab.modelsDevId]?.models ?? {}, epoch, eci }, now, previous);
        const problems = findProblems(snapshot, previous);
        if (problems.length) throw new Error(problems.join('; '));

        // Write aside, then swap, so a crash never leaves half a file.
        const temporary = new URL(`${file.href}.tmp`);
        await writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`);
        await rename(temporary, file);
        return { slug, snapshot };
      } catch (error) {
        return { slug, error: (error as Error).message };
      }
    }),
  );
};
