import type { LabSnapshot, Model } from './types.ts';

export const MEASURES = ['capability', 'parameters', 'context', 'inputPrice'] as const;
export type Measure = (typeof MEASURES)[number];

const LANE = 112;
/** Blooms alternate sides along a branch, so they can sit closer than their width. */
const SWAY = 15;
const PITCH = 43;
const TWIN_PITCH = 54;
const STRAND = 5;
export const MAX_RADIUS = 25;
const MIN_RADIUS = 14;
const TWIN_GAP = 26;
const TOP = 66;
const ROOT = 78;
const SIDE = 70;

/** One scale for every lab, so a big bloom means the same thing everywhere. */
const RANGE: Record<Measure, { from: number; to: number; log: boolean }> = {
  capability: { from: 100, to: 180, log: false },
  parameters: { from: 1e8, to: 3e12, log: true },
  context: { from: 4e3, to: 2e6, log: true },
  inputPrice: { from: 0.05, to: 60, log: true },
};

/** Area, not radius, follows the value. Undefined when the lab never published it. */
export const radiusFor = (measure: Measure, value: number | undefined): number | undefined => {
  if (value === undefined || value <= 0) return undefined;
  const { from, to, log } = RANGE[measure];
  const at = (n: number) => (log ? Math.log(n) : n);
  const share = Math.min(1, Math.max(0, (at(value) - at(from)) / (at(to) - at(from))));
  return Math.sqrt(MIN_RADIUS ** 2 + share * (MAX_RADIUS ** 2 - MIN_RADIUS ** 2));
};

export const UNKNOWN_RADIUS = MIN_RADIUS;

export type Bloom = { model: Model; x: number; y: number; laneX: number };
export type Branch = { id: string; name: string; stem: string; shoot: string; leaves: Leaf[]; x: number; topY: number; models: number };
export type Leaf = { x: number; y: number; angle: number };
export type Tick = { year: number; y: number };
/** Date (days since epoch) to height, in drawing order from root to crown. */
export type Anchor = { day: number; y: number };
export type Tree = {
  width: number;
  height: number;
  soilY: number;
  centerX: number;
  branches: Branch[];
  blooms: Bloom[];
  ticks: Tick[];
  anchors: Anchor[];
};

export const dayNumber = (iso: string): number => Math.round(Date.parse(iso.slice(0, 10)) / 86_400_000);

export const layoutTree = (lab: LabSnapshot, today = lab.syncedAt.slice(0, 10)): Tree => {
  const ordered = [...lab.models].sort((a, b) => a.released.localeCompare(b.released));
  const byFamily = new Map(lab.families.map((family) => [family.id, ordered.filter((m) => m.family === family.id)]));

  // Lift: distance above the first release. Quiet years are compressed, and
  // two releases on one branch never get closer than a bloom's width.
  const lift = new Map<string, number>();
  const lastInFamily = new Map<string, { level: number; twins: boolean }>();
  let level = 0;
  let previousDay: number | undefined;
  for (const date of [...new Set(ordered.map((m) => m.released))]) {
    const day = dayNumber(date);
    if (previousDay !== undefined) level += Math.min(40, Math.max(6, (day - previousDay) * 0.16));
    const sameDay = ordered.filter((m) => m.released === date);
    for (const { family } of sameDay) {
      const last = lastInFamily.get(family);
      const twins = sameDay.filter((m) => m.family === family).length > 1;
      if (last) level = Math.max(level, last.level + (twins || last.twins ? TWIN_PITCH : PITCH));
    }
    for (const { family } of sameDay) {
      lastInFamily.set(family, { level, twins: sameDay.filter((m) => m.family === family).length > 1 });
    }
    lift.set(date, level);
    previousDay = day;
  }

  const height = TOP + level + ROOT + MAX_RADIUS;
  const soilY = height;
  const baseY = soilY - ROOT;
  const yOf = (date: string) => baseY - (lift.get(date) ?? 0);

  // The branch that starts first leaves the trunk lowest, so it goes outermost:
  // later branches then never have to cross it.
  const [main, ...rest] = lab.families;
  const side = rest
    .filter((family) => byFamily.get(family.id)?.length)
    .sort((a, b) => byFamily.get(a.id)![0].released.localeCompare(byFamily.get(b.id)![0].released));
  const left = side.filter((_, i) => i % 2 === 1);
  const right = side.filter((_, i) => i % 2 === 0);
  const slots = new Map<string, number>([[main.id, 0]]);
  left.forEach((family, i) => slots.set(family.id, -(left.length - i)));
  right.forEach((family, i) => slots.set(family.id, right.length - i));

  const width = (left.length + right.length) * LANE + 2 * (SIDE + MAX_RADIUS);
  const centerX = SIDE + MAX_RADIUS + left.length * LANE;

  const blooms: Bloom[] = [];
  const branches: Branch[] = [];
  for (const family of lab.families) {
    const models = byFamily.get(family.id) ?? [];
    if (!models.length) continue;
    const slot = slots.get(family.id)!;
    const laneX = centerX + slot * LANE;
    const topY = yOf(models.at(-1)!.released);
    const strandX = centerX + slot * STRAND;

    // One knot per release date; twins hang left and right of theirs.
    const lean = slot % 2 ? 1 : -1;
    const knots = [...new Set(models.map((m) => m.released))].map((date, i) => {
      const twins = models.filter((m) => m.released === date);
      const y = yOf(date);
      const x = laneX + (twins.length > 1 ? 0 : SWAY * lean * (i % 2 ? -1 : 1));
      return { x, y, twins };
    });

    const [first] = knots;
    const bend = (from: { x: number; y: number }, to: { x: number; y: number }) => {
      const half = (from.y - to.y) * 0.5;
      return `C${from.x} ${from.y - half} ${to.x} ${to.y + half} ${to.x} ${to.y}`;
    };
    let stem: string;
    const leaves: Leaf[] = [];
    if (slot === 0) stem = `M${centerX} ${soilY}V${first.y + 20}${bend({ x: centerX, y: first.y + 20 }, first)}`;
    else {
      const rise = 44 + Math.abs(slot) * 24;
      const leaveY = Math.min(soilY - 6, first.y + rise);
      const reach = first.x - strandX;
      const drop = leaveY - first.y;
      stem =
        `M${strandX} ${soilY}V${leaveY + 4}` +
        `C${strandX} ${leaveY - drop * 0.34} ${strandX + reach * 0.3} ${leaveY - drop * 0.3} ${strandX + reach * 0.55} ${leaveY - drop * 0.42}` +
        `S${first.x} ${first.y + drop * 0.42} ${first.x} ${first.y}`;
      const away = Math.sign(reach);
      leaves.push({ x: strandX + reach * 0.55, y: leaveY - drop * 0.42, angle: away > 0 ? -70 : -110 });
    }

    let shoot = '';
    knots.forEach((knot, i) => {
      const next = knots[i + 1];
      if (next) {
        shoot += `M${knot.x} ${knot.y}${bend(knot, next)}`;
        const gap = knot.y - next.y;
        // Long quiet stretches grow leaves instead of blooms.
        const pairs = Math.floor((gap - 50) / 34);
        for (let n = 0; n < pairs; n++) {
          const share = (n + 1) / (pairs + 1);
          const ease = share * share * (3 - 2 * share);
          const right = (n + i) % 2 === 0;
          leaves.push({ x: knot.x + (next.x - knot.x) * ease, y: knot.y - gap * share, angle: right ? -35 : -145 });
        }
      }
      knot.twins.forEach((model, n) => {
        const x = knot.x + (n - (knot.twins.length - 1) / 2) * 2 * TWIN_GAP;
        if (x !== knot.x) shoot += `M${knot.x} ${knot.y + 30}Q${knot.x} ${knot.y + 8} ${x} ${knot.y}`;
        blooms.push({ model, x, y: knot.y, laneX });
      });
    });
    branches.push({ id: family.id, name: family.name, stem, shoot, leaves, x: knots.at(-1)!.x, topY, models: models.length });
  }

  const anchors: Anchor[] = [...lift].map(([date, up]) => ({ day: dayNumber(date), y: baseY - up }));
  const last = anchors.at(-1)!;
  if (dayNumber(today) > last.day) anchors.push({ day: dayNumber(today), y: last.y - 4 });

  const ticks: Tick[] = [];
  const firstYear = Number(ordered[0].released.slice(0, 4)) + 1;
  for (let year = firstYear; year <= Number(today.slice(0, 4)); year++) {
    ticks.push({ year, y: heightOn(anchors, dayNumber(`${year}-01-01`)) });
  }

  return { width, height, soilY, centerX, branches, blooms, ticks, anchors };
};

const between = (value: number, a: number, b: number, from: number, to: number): number =>
  b === a ? to : from + ((value - a) / (b - a)) * (to - from);

export const heightOn = (anchors: Anchor[], day: number): number => {
  if (day <= anchors[0].day) return anchors[0].y;
  const i = anchors.findIndex((anchor) => anchor.day >= day);
  if (i < 0) return anchors.at(-1)!.y;
  return between(day, anchors[i - 1].day, anchors[i].day, anchors[i - 1].y, anchors[i].y);
};

export const dayAt = (anchors: Anchor[], y: number): number => {
  if (y >= anchors[0].y) return anchors[0].day;
  const i = anchors.findIndex((anchor) => anchor.y <= y);
  if (i < 0) return anchors.at(-1)!.day;
  return Math.floor(between(y, anchors[i - 1].y, anchors[i].y, anchors[i - 1].day, anchors[i].day) + 1e-6);
};
