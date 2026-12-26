export type Status = 'active' | 'retiring' | 'retired' | 'unconfirmed';

export type CuratedModel = {
  /** API id, also the public slug. */
  id: string;
  name: string;
  /** Short text drawn inside the bloom. */
  label: string;
  family: string;
  /** Exact "Model" value in Epoch's catalogue. Defaults to `name`. */
  epoch?: string;
  /** Exact "Display name" in Epoch's Capabilities Index. Defaults to `epoch`. */
  eci?: string;
  /** Overrides Epoch's date, e.g. when Epoch lists an announcement or a later snapshot. */
  released?: string;
  /** Other ids the lab uses for this same model. */
  aliases?: string[];
  /** Published by the lab itself, where Epoch rates its own record below confident. */
  parameters?: number;
  openWeights?: boolean;
  limitedAccess?: boolean;
  /** Retirement read by hand from an official page the sync doesn't cover. */
  ended?: { on: string; source: string };
};

export type CuratedLab = {
  slug: string;
  name: string;
  logo: string;
  modelsDevId: string;
  /** Page where a visitor can check the status. */
  lifecycleUrl: string;
  /** False when the lab has no such page and status comes from the catalogue. */
  officialStatus?: boolean;
  /** Turns a new catalogue id into a model, so the next version shows up by itself. */
  discover?: { pattern: RegExp; family: string; name: (version: string, family: string) => string };
  /** First family is the central stem. */
  families: { id: string; name: string }[];
  models: CuratedModel[];
};

export type Lifecycle = {
  status: Exclude<Status, 'unconfirmed'>;
  noticeDate?: string;
  shutdownDate?: string;
  /** Earliest possible retirement a lab commits to for an active model. */
  notBefore?: string;
  replacement?: string;
};

export type Model = {
  id: string;
  name: string;
  label: string;
  family: string;
  released: string;
  status: Status;
  noticeDate?: string;
  shutdownDate?: string;
  notBefore?: string;
  replacement?: string;
  /** Page that proves the status, when it isn't the lab's usual one. */
  statusSource?: string;
  openWeights: boolean;
  limitedAccess: boolean;
  capability?: number;
  parameters?: number;
  context?: number;
  maxOutput?: number;
  inputPrice?: number;
  outputPrice?: number;
  inputs?: string[];
};

export type LabSnapshot = {
  slug: string;
  name: string;
  logo: string;
  lifecycleUrl: string;
  officialStatus: boolean;
  syncedAt: string;
  families: { id: string; name: string }[];
  models: Model[];
};
