import type { Model, Status } from './types.ts';

type Dated = Pick<Model, 'status' | 'noticeDate' | 'shutdownDate'>;

/**
 * Status a model had on a given day (ISO dates). Going back in time a retired
 * model turns green again, because it was still running then.
 */
export const statusOn = (model: Dated, day: string, today = day): Status => {
  if (model.status === 'unconfirmed') return 'unconfirmed';
  if (model.shutdownDate && model.shutdownDate <= day) return 'retired';
  if (day >= today) return model.shutdownDate ? 'retiring' : model.status;
  // Retired on a date the lab never gave: its past can't be told.
  if (model.status === 'retired' && !model.shutdownDate) return 'unconfirmed';
  if (model.noticeDate && model.noticeDate <= day) return 'retiring';
  return 'active';
};

export const STATUS_TEXT: Record<Status, string> = {
  active: 'Active',
  retiring: 'Retiring',
  retired: 'Retired',
  unconfirmed: 'Unconfirmed',
};

export const formatDate = (iso: string): string =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / 86_400_000);

/** Spoken name of a bloom. Holds the text drawn inside it, so voice control can use what is on screen. */
export const bloomName = (model: Pick<Model, 'name' | 'label'>, family: string, status: Status): string => {
  const words = (text: string): string => ` ${text.toLowerCase().replace(/[^a-z0-9.]+/g, ' ')} `;
  const name = words(model.name).includes(words(model.label)) ? model.name : `${model.name}, ${model.label}`;
  return `${name}, ${family} branch, ${STATUS_TEXT[status]}`;
};
