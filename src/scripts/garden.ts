import { COMPARE, isOrder, type Order } from '../lib/order.ts';
import { isFiltering, readFilters, search, writeFilters, type Entry, type Filters } from '../lib/search.ts';
import { formatDate, STATUS_TEXT } from '../lib/status.ts';
import type { Status } from '../lib/types.ts';

const FIRST_ROWS = 5;

const find = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
const shelf = find<HTMLUListElement>('.shelf');
const picker = find<HTMLSelectElement>('#sort');
const box = find<HTMLInputElement>('#search');
const openOnly = find<HTMLButtonElement>('#open-weights');
const statusButtons = [...document.querySelectorAll<HTMLButtonElement>('.filters [data-status]')];
const results = find('#results');
const summary = find('#summary');
const list = find<HTMLOListElement>('#matches');
const more = find<HTMLButtonElement>('#more');
const clear = find<HTMLButtonElement>('#clear');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const entries: Entry[] = JSON.parse(find('#models').textContent!);

const pots = [...shelf.children].map((node) => {
  const item = node as HTMLLIElement;
  return {
    item,
    plant: item.querySelector<HTMLElement>('a')!,
    blooms: [...item.querySelectorAll<SVGGElement>('.bloom')],
    slug: item.dataset.slug!,
    name: item.dataset.name!,
    use: Number(item.dataset.use),
  };
});

/** Applies a change to the shelf and slides every pot from where it was to where it lands. */
const slide = (change: () => void, animate: boolean): void => {
  const moving = animate && !calm.matches;
  // Where each pot is on screen now, even halfway through an earlier move.
  const before = moving ? pots.map(({ plant }) => plant.getBoundingClientRect()) : [];
  for (const { plant } of pots) for (const old of plant.getAnimations()) if (old.id === 'sort') old.cancel();
  // Measured from the shelf, so rows appearing above it don't count as a move.
  const top = shelf.getBoundingClientRect().top;
  change();
  if (!moving) return;
  const shift = shelf.getBoundingClientRect().top - top;
  const after = pots.map(({ plant }) => plant.getBoundingClientRect());
  pots.forEach(({ plant }, i) => {
    if (!after[i].width) return;
    // It was hidden: fade in, there is nowhere to come from.
    if (!before[i].width) {
      plant.animate([{ opacity: 0 }, { opacity: 1 }], { id: 'sort', duration: 300, easing: 'ease-out' });
      return;
    }
    // By centers: a pot alone in its row gets a wider cell.
    const x = before[i].left + before[i].width / 2 - after[i].left - after[i].width / 2;
    const y = before[i].bottom + shift - after[i].bottom;
    if (!x && !y) return;
    plant.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], {
      id: 'sort', duration: 550, easing: 'cubic-bezier(.3, .9, .3, 1)',
    });
  });
};

const params = new URLSearchParams(location.search);
const fromUrl = params.get('sort');
let order: Order = isOrder(fromUrl) ? fromUrl : 'use';
let filters: Filters = readFilters(params);
let matches: Entry[] = [];

const arrange = (): void => shelf.append(...[...pots].sort(COMPARE[order]).map(({ item }) => item));

const span = (text: string, className?: string): HTMLSpanElement => {
  const node = document.createElement('span');
  node.textContent = text;
  if (className) node.className = className;
  return node;
};

const row = (entry: Entry): HTMLLIElement => {
  const item = document.createElement('li');
  const link = document.createElement('a');
  link.href = `/${entry.lab}/?model=${encodeURIComponent(entry.id)}`;
  const name = document.createElement('b');
  name.textContent = entry.name;
  const status = span(STATUS_TEXT[entry.status], 'state-cell');
  status.dataset.status = entry.status;
  const key = document.createElement('i');
  key.className = 'key';
  status.prepend(key);
  const until = entry.shutdown ? `Until ${formatDate(entry.shutdown)}` : 'Date to be announced';
  const date = span(entry.status === 'retiring' ? until : `Released ${formatDate(entry.released)}`, 'date-cell');
  link.append(name, span(entry.labName), status, date);
  item.append(link);
  return item;
};

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

const showRows = (wanted: boolean): void => {
  // Not worth a click for a couple of rows.
  const all = wanted || matches.length <= FIRST_ROWS + 2;
  list.replaceChildren(...(all ? matches : matches.slice(0, FIRST_ROWS)).map(row));
  more.hidden = all;
  more.textContent = `Show all ${matches.length} models`;
};

const showFilters = (): void => {
  const on = isFiltering(filters);
  matches = on ? search(entries, filters) : [];
  const found = new Set(matches.map((entry) => `${entry.lab}/${entry.id}`));
  const labs = new Set(matches.map((entry) => entry.lab));
  for (const button of statusButtons) button.setAttribute('aria-pressed', String(filters.status.includes(button.dataset.status as Status)));
  openOnly.setAttribute('aria-pressed', String(filters.open));
  for (const { item, blooms, slug } of pots) {
    item.hidden = on && !labs.has(slug);
    for (const bloom of blooms) bloom.classList.toggle('miss', on && !found.has(`${slug}/${bloom.dataset.id}`));
  }
  shelf.hidden = on && !matches.length;
  results.hidden = !on;
  // The line stays in the page even when empty: screen readers only announce changes to it.
  summary.textContent = !on ? '' : matches.length ? `${plural(matches.length, 'model')} from ${plural(labs.size, 'lab')}` : 'No model matches. Try fewer words or clear the filters.';
  clear.hidden = !on;
  showRows(false);
};

const saveLink = (): void => {
  const url = new URL(location.href);
  if (order === 'use') url.searchParams.delete('sort');
  else url.searchParams.set('sort', order);
  writeFilters(url.searchParams, filters);
  history.replaceState(null, '', url);
};

let saving: ReturnType<typeof setTimeout>;
const apply = (next: Partial<Filters>): void => {
  filters = { ...filters, ...next };
  slide(showFilters, true);
  // Browsers limit how often the address may change, and typing is fast.
  clearTimeout(saving);
  saving = setTimeout(saveLink, 'text' in next ? 250 : 0);
};

// Set every control each time: browsers restore old choices when going back.
picker.value = order;
box.value = filters.text;
slide(() => { arrange(); showFilters(); }, false);

picker.addEventListener('change', () => {
  order = picker.value as Order;
  slide(arrange, true);
  saveLink();
});
box.addEventListener('input', () => apply({ text: box.value }));
for (const button of statusButtons) {
  const status = button.dataset.status as Status;
  button.addEventListener('click', () => apply({
    status: filters.status.includes(status) ? filters.status.filter((other) => other !== status) : [...filters.status, status],
  }));
}
openOnly.addEventListener('click', () => apply({ open: !filters.open }));
clear.addEventListener('click', () => {
  box.value = '';
  apply({ text: '', status: [], open: false });
  box.focus();
});
more.addEventListener('click', () => {
  slide(() => showRows(true), true);
  // The button is gone: continue at the first row it added.
  list.children[FIRST_ROWS]?.querySelector('a')?.focus();
});
find<HTMLFormElement>('.finder').addEventListener('submit', (event) => {
  event.preventDefault();
  // Leave the link as it is now, so Back returns to these results.
  clearTimeout(saving);
  saveLink();
  if (filters.text.trim()) list.querySelector('a')?.click();
});
document.addEventListener('keydown', (event) => {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
  if ((event.target as HTMLElement).closest('input, select, textarea')) return;
  event.preventDefault();
  box.focus();
});
// A click on a result can come before the link was saved.
addEventListener('pagehide', () => { clearTimeout(saving); saveLink(); });
