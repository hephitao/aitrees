import type { CuratedLab, CuratedModel, LabSnapshot, Lifecycle, Model } from '../src/lib/types.ts';

export type CatalogModel = {
  id: string;
  release_date?: string;
  open_weights?: boolean;
  status?: string;
  limit?: { context?: number; output?: number };
  cost?: { input?: number; output?: number };
  modalities?: { input?: string[] };
};

export type Sources = {
  lifecycle: Map<string, Lifecycle>;
  catalog: Record<string, CatalogModel>;
  epoch: Record<string, string>[];
  eci: Record<string, string>[];
};

const number = (value: string | undefined): number | undefined => {
  const parsed = Number(value);
  return value && Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** New versions that follow the lab's own naming and nobody has curated yet. */
export const discoverModels = (lab: CuratedLab, catalog: Record<string, CatalogModel>): CuratedModel[] => {
  if (!lab.discover) return [];
  const known = new Set(lab.models.flatMap((m) => [m.id, ...(m.aliases ?? [])]));
  const taken = new Set(lab.models.map((m) => `${m.family} ${m.label}`));
  const found: CuratedModel[] = [];
  for (const entry of Object.values(catalog)) {
    const groups = entry.id.match(lab.discover.pattern)?.groups;
    if (!groups || known.has(entry.id) || !/^\d{4}-\d{2}-\d{2}$/.test(entry.release_date ?? '')) continue;
    const family = groups.family ?? lab.discover.family;
    const label = groups.version.replace('-', '.');
    if (taken.has(`${family} ${label}`) || !lab.families.some((f) => f.id === family)) continue;
    taken.add(`${family} ${label}`);
    const familyName = lab.families.find((f) => f.id === family)!.name;
    found.push({ id: entry.id, name: lab.discover.name(label, capitalize(familyName)), label, family, released: entry.release_date });
  }
  return found;
};

/** Found in an earlier sync and gone from the catalog since: the tree must not lose them. */
export const keepDiscovered = (lab: CuratedLab, listed: CuratedModel[], previous: LabSnapshot | undefined): CuratedModel[] => {
  const known = new Set(listed.flatMap((m) => [m.id, ...(m.aliases ?? [])]));
  const taken = new Set(listed.map((m) => `${m.family} ${m.label}`));
  return (previous?.models ?? [])
    // Only what the pattern finds: a model removed by hand stays removed.
    .filter((m) => lab.discover?.pattern.test(m.id) && !known.has(m.id) && !taken.has(`${m.family} ${m.label}`) && lab.families.some((f) => f.id === m.family))
    .map(({ id, name, label, family, released, openWeights }) => ({ id, name, label, family, released, openWeights }));
};

export const buildLab = (lab: CuratedLab, sources: Sources, now: string, previous?: LabSnapshot): LabSnapshot => {
  const epoch = new Map(sources.epoch.map((row) => [row['Model']?.trim(), row]));
  const eci = new Map(sources.eci.map((row) => [row['Display name'], row]));

  const listed = [...lab.models, ...discoverModels(lab, sources.catalog)];
  const everyone = [...listed, ...keepDiscovered(lab, listed, previous)];
  // Labs name a replacement by id, alias or plain name. Store the id when we have it.
  const byName = new Map(everyone.flatMap((m) => [m.id, m.name, ...(m.aliases ?? [])].map((key) => [key.toLowerCase(), m.id] as const)));

  const models = everyone.map((curated): Model => {
    const ids = [curated.id, ...(curated.aliases ?? [])];
    const fromPage = ids.map((id) => sources.lifecycle.get(id)).find(Boolean);
    const lifecycle: Lifecycle | undefined = fromPage
      ?? (curated.ended && { status: 'retired', shutdownDate: curated.ended.on });
    const catalog = ids.map((id) => sources.catalog[id]).find(Boolean);
    const record = epoch.get(curated.epoch ?? curated.name);
    const released = curated.released ?? record?.['Publication date'];
    const openWeights = curated.openWeights ?? (record?.['Model accessibility']?.startsWith('Open weights') || catalog?.open_weights || false);
    if (!released) throw new Error(`${lab.slug}: no release date for ${curated.id}`);

    // A lab's page only lists what it is retiring, so "still on sale and no
    // notice" counts as active. Missing everywhere does not count as retired.
    const onSale = Boolean(catalog && catalog.status !== 'deprecated');
    const status = lifecycle?.status ?? (openWeights || onSale ? 'active' : 'unconfirmed');

    return {
      id: curated.id,
      name: curated.name,
      label: curated.label,
      family: curated.family,
      released,
      status,
      noticeDate: lifecycle?.noticeDate,
      shutdownDate: lifecycle?.shutdownDate,
      notBefore: lifecycle?.notBefore,
      replacement: lifecycle?.replacement && (byName.get(lifecycle.replacement.toLowerCase()) ?? lifecycle.replacement),
      statusSource: fromPage ? undefined : curated.ended?.source,
      openWeights,
      limitedAccess: curated.limitedAccess ?? false,
      capability: number(eci.get(curated.eci ?? curated.epoch ?? curated.name)?.['eci']),
      // Epoch also carries guesses from leaks. Public weights can be counted; for
      // the rest, only show what Epoch rates as confident.
      parameters: curated.parameters ?? (openWeights || record?.['Confidence'] === 'Confident' ? number(record?.['Parameters']) : undefined),
      context: catalog?.limit?.context || undefined,
      maxOutput: catalog?.limit?.output || undefined,
      inputPrice: catalog?.cost?.input,
      outputPrice: catalog?.cost?.output,
      inputs: catalog?.modalities?.input,
    };
  });

  return { slug: lab.slug, name: lab.name, logo: lab.logo, lifecycleUrl: lab.lifecycleUrl, officialStatus: lab.officialStatus ?? true, syncedAt: now, families: lab.families, models };
};

/** Returns the reasons a new snapshot must not replace the last good one. */
export const findProblems = (next: LabSnapshot, previous: LabSnapshot | undefined): string[] => {
  const problems: string[] = [];
  const count = (snapshot: LabSnapshot, status: string) => snapshot.models.filter((m) => m.status === status).length;

  const unconfirmed = count(next, 'unconfirmed');
  const allowed = previous ? count(previous, 'unconfirmed') + Math.max(2, next.models.length * 0.1) : next.models.length * 0.4;
  if (unconfirmed > allowed) problems.push(`${unconfirmed} of ${next.models.length} models have no status`);
  if (!count(next, 'active')) problems.push('no active models');
  if (previous) {
    const wasRetired = new Set(previous.models.filter((m) => m.status === 'retired').map((m) => m.id));
    const revived = next.models.filter((m) => wasRetired.has(m.id) && m.status !== 'retired').map((m) => m.id);
    // One or two can be a real change of plan. More means a page was misread.
    if (revived.length > 2) problems.push(`retired models came back: ${revived.join(', ')}`);
    for (const key of ['capability', 'context'] as const) {
      const filled = (s: LabSnapshot) => s.models.filter((m) => m[key] !== undefined).length;
      if (filled(next) < filled(previous) * 0.7 && filled(previous) - filled(next) > 2) problems.push(`${key} values dropped from ${filled(previous)} to ${filled(next)}`);
    }
  }
  return problems;
};
