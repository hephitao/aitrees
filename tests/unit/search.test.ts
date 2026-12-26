import { expect, it } from 'vitest';
import { isFiltering, readFilters, search, writeFilters, type Entry, type Filters } from '../../src/lib/search.ts';

const entry = (name: string, more: Partial<Entry> = {}): Entry => ({
  id: name.toLowerCase().replaceAll(/[ .]/g, '-'), name, lab: 'openai', labName: 'OpenAI', family: 'GPT', status: 'active', released: '2025-01-01', open: false, ...more,
});
const all = [
  entry('GPT-4o mini', { released: '2024-07-18', status: 'retiring' }),
  entry('GPT-4o', { released: '2024-05-13', status: 'retired' }),
  entry('GPT-3.5 Turbo', { released: '2022-11-30', status: 'retired' }),
  entry('Claude Sonnet 3.5', { lab: 'anthropic', labName: 'Anthropic', family: 'Sonnet', id: 'claude-3-5-sonnet' }),
  entry('Qwen3 235B', { lab: 'qwen', labName: 'Qwen', family: 'Qwen', open: true }),
];
const names = (filters: Partial<Filters>) => search(all, { text: '', status: [], open: false, ...filters }).map((m) => m.name);

it('ignores case, dashes and spaces, and puts the exact name first', () => {
  for (const text of ['GPT-4o', 'gpt4o', 'gpt 4o']) expect(names({ text })).toEqual(['GPT-4o', 'GPT-4o mini']);
});

it('matches a bare version as a whole number', () => {
  expect(names({ text: '3.5' })).toEqual(['Claude Sonnet 3.5', 'GPT-3.5 Turbo']);
  expect(names({ text: '35' })).toEqual([]);
  expect(names({ text: 'claude 3.' })).toEqual(['Claude Sonnet 3.5']);
});

it('needs every word, from the lab, the family or the name', () => {
  expect(names({ text: 'anthropic sonnet' })).toEqual(['Claude Sonnet 3.5']);
  expect(names({ text: 'openai sonnet' })).toEqual([]);
  expect(names({ text: 'claude-3-5-sonnet' })).toEqual(['Claude Sonnet 3.5']);
});

it('adds up statuses and narrows by open weights', () => {
  expect(names({ status: ['retiring', 'retired'] })).toEqual(['GPT-4o mini', 'GPT-4o', 'GPT-3.5 Turbo']);
  expect(names({ open: true })).toEqual(['Qwen3 235B']);
  expect(names({ open: true, status: ['retired'] })).toEqual([]);
});

it('takes any text without failing, and punctuation alone is no search', () => {
  for (const text of ['(', '[a', '\\', '.*', '...', '  ']) expect(() => names({ text })).not.toThrow();
  expect(isFiltering({ text: ' - ', status: [], open: false })).toBe(false);
  expect(names({ text: 'привет' })).toEqual([]);
});

it('goes through the link and back, dropping unknown values', () => {
  const filters: Filters = { text: 'gpt & co', status: ['active', 'retired'], open: true };
  const params = new URLSearchParams('sort=az');
  writeFilters(params, filters);
  expect(params.get('sort')).toBe('az');
  expect(readFilters(new URLSearchParams(params.toString()))).toEqual(filters);
  expect(readFilters(new URLSearchParams('status=retired,nope,retired&open=x'))).toEqual({ text: '', status: ['retired'], open: false });
  writeFilters(params, { text: ' ', status: [], open: false });
  expect(params.toString()).toBe('sort=az');
});
