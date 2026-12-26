export type Pot = { name: string; use: number };

/** The first one is what a visitor sees without choosing. */
export const ORDERS = {
  use: 'Most used',
  'use-asc': 'Least used',
  az: 'Name A–Z',
  za: 'Name Z–A',
} as const;
export type Order = keyof typeof ORDERS;

export const isOrder = (value: string | null): value is Order => value !== null && Object.hasOwn(ORDERS, value);

const byName = (a: Pot, b: Pot): number => a.name.localeCompare(b.name, 'en');
/** `use` is the place in the ranking: 0 is the most used. */
export const COMPARE: Record<Order, (a: Pot, b: Pot) => number> = {
  use: (a, b) => a.use - b.use,
  'use-asc': (a, b) => b.use - a.use,
  az: byName,
  za: (a, b) => byName(b, a),
};
