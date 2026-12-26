import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findProblems } from '../../scripts/build-lab.ts';
import { statusOn } from '../../src/lib/status.ts';
import { dayAt, heightOn, layoutTree, MAX_RADIUS, radiusFor } from '../../src/lib/tree.ts';
import type { LabSnapshot } from '../../src/lib/types.ts';

const load = (slug: string): LabSnapshot => JSON.parse(readFileSync(new URL(`../../data/labs/${slug}.json`, import.meta.url), 'utf8'));

describe('statusOn', () => {
  const model = { status: 'retired', noticeDate: '2025-01-01', shutdownDate: '2025-06-01' } as const;
  it('replays the past', () => {
    expect(statusOn(model, '2024-12-31', '2026-12-25')).toBe('active');
    expect(statusOn(model, '2025-01-01', '2026-12-25')).toBe('retiring');
    expect(statusOn(model, '2025-06-01', '2026-12-25')).toBe('retired');
  });
});

it('does not guess the past of a model retired on an unknown date', () => {
  expect(statusOn({ status: 'retired' }, '2025-01-01', '2026-12-25')).toBe('unconfirmed');
  expect(statusOn({ status: 'retired' }, '2026-12-25')).toBe('retired');
});

describe('findProblems', () => {
  const good = load('anthropic');
  it('accepts an unchanged snapshot', () => expect(findProblems(good, good)).toEqual([]));
  it('rejects a snapshot that lost its lifecycle data', () => {
    const broken = { ...good, models: good.models.map((m) => ({ ...m, status: 'unconfirmed' as const })) };
    expect(findProblems(broken, good).length).toBeGreaterThan(0);
  });
  it('rejects retired models coming back', () => {
    const broken = { ...good, models: good.models.map((m) => ({ ...m, status: 'active' as const })) };
    expect(findProblems(broken, good).join()).toMatch(/came back/);
  });
  it('rejects a lost capability source', () => {
    const broken = { ...good, models: good.models.map((m) => ({ ...m, capability: undefined })) };
    expect(findProblems(broken, good).join()).toMatch(/capability/);
  });
});

const slugs = readdirSync(new URL('../../data/labs/', import.meta.url)).map((file) => file.replace('.json', ''));

describe.each(slugs)('layout of %s', (slug) => {
  const tree = layoutTree(load(slug));
  it('never overlaps two blooms', () => {
    tree.blooms.forEach((a, i) =>
      tree.blooms.slice(i + 1).forEach((b) => {
        expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.model.id} / ${b.model.id}`).toBeGreaterThanOrEqual(2 * MAX_RADIUS);
      }),
    );
  });
  it('puts newer models higher', () => {
    const sorted = [...tree.blooms].sort((a, b) => a.model.released.localeCompare(b.model.released));
    sorted.slice(1).forEach((bloom, i) => expect(bloom.y).toBeLessThanOrEqual(sorted[i].y));
  });
  it('converts between height and date both ways', () => {
    for (const { day, y } of tree.anchors) {
      expect(heightOn(tree.anchors, day)).toBeCloseTo(y);
      expect(dayAt(tree.anchors, y)).toBe(day);
    }
  });
});

it('radiusFor leaves unpublished values undefined', () => {
  expect(radiusFor('parameters', undefined)).toBeUndefined();
  expect(radiusFor('capability', 175)!).toBeGreaterThan(radiusFor('capability', 120)!);
});
