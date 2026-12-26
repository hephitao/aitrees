import type { Status } from './types.ts';

/** What the garden knows about each model; kept small because it travels inside the page. */
export type Entry = {
  id: string;
  name: string;
  lab: string;
  labName: string;
  family: string;
  status: Status;
  released: string;
  shutdown?: string;
  open: boolean;
};

export type Filters = { text: string; status: Status[]; open: boolean };

const STATUSES: Status[] = ['active', 'retiring', 'retired', 'unconfirmed'];

const plain = (text: string): string => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
/** "GPT-4o" and "gpt4o" become the same. */
const squash = (text: string): string => plain(text).replace(/[^\p{L}\p{N}]/gu, '');

type Word = (entry: Entry) => boolean;

const toWord = (raw: string): Word => {
  const word = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  // A bare version must be the whole number: "3.5" is not the "35" in "235B".
  if (/^[\d.]+$/.test(word)) {
    const version = new RegExp(`(?<![\\d.])${word.replaceAll('.', '\\.')}(?!\\d)`);
    return (entry) => version.test(plain(entry.name)) || version.test(plain(entry.id));
  }
  const letters = squash(word);
  return (entry) => [entry.name, entry.id, entry.labName, entry.family].some((field) => squash(field).includes(letters));
};

const wordsIn = (text: string): Word[] => plain(text).split(/\s+/).filter((word) => squash(word)).map(toWord);

export const isFiltering = ({ text, status, open }: Filters): boolean => wordsIn(text).length > 0 || status.length > 0 || open;

/** Every word must match. Best name match first, then newest. */
export const search = (entries: Entry[], { text, status, open }: Filters): Entry[] => {
  const words = wordsIn(text);
  const whole = squash(text);
  const rank = (entry: Entry): number => {
    if (!whole) return 0;
    const name = squash(entry.name);
    return name === whole ? 0 : name.startsWith(whole) ? 1 : 2;
  };
  return entries
    .filter((entry) => (!status.length || status.includes(entry.status)) && (!open || entry.open) && words.every((word) => word(entry)))
    .sort((a, b) => rank(a) - rank(b) || b.released.localeCompare(a.released) || a.name.localeCompare(b.name, 'en'));
};

export const readFilters = (params: URLSearchParams): Filters => {
  const wanted = params.get('status')?.split(',') ?? [];
  return {
    text: params.get('q') ?? '',
    status: STATUSES.filter((status) => wanted.includes(status)),
    open: params.get('open') === '1',
  };
};

/** Leaves out whatever is at its default, so links stay short. */
export const writeFilters = (params: URLSearchParams, { text, status, open }: Filters): void => {
  const values = { q: text.trim(), status: status.join(','), open: open ? '1' : '' };
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
};
