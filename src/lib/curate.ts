import type { CuratedModel } from './types.ts';

export const model = (id: string, name: string, label: string, family: string, extra: Partial<CuratedModel> = {}): CuratedModel => ({
  id, name, label, family, ...extra,
});
