import { marketingAdminApi, type ActiveDefinitionParams, type ActiveRequirement, type SavedActiveDefinition } from '../lib/api/marketing-admin';
import { adminAuth } from './admin-auth.svelte';

/**
 * Who counts as an active account: on `minDays` of the last `window` days; or, with `weeks`, on
 * `minDays` days a week in `minWeeks` of the last `weeks` weeks.
 */
export interface ActiveDefinition {
  minDays: number;
  window: number;
  weeks: number | null;
  minWeeks: number | null;
  require: ActiveRequirement | null;
}

export const DEFAULT_DEFINITION: ActiveDefinition = { minDays: 2, window: 30, weeks: null, minWeeks: null, require: null };
export const DEFAULT_WEEKLY = { minDays: 1, weeks: 4, minWeeks: 4 };
export const WINDOWS = [7, 14, 30, 60, 90];
export const WEEKS = [2, 3, 4, 5, 6, 8, 10, 12];
export const REQUIREMENTS: ActiveRequirement[] = ['activation', 'first_analysis', 'first_save', 'first_export'];

const MAX_MIN_DAYS = 31;
const MAX_WINDOW = 90;
const MAX_WEEKS = 12;
const KEY = 'stabileo-admin-active-trial';

export function mostDays(d: ActiveDefinition): number {
  return d.weeks ? 7 : Math.min(d.window, MAX_MIN_DAYS);
}

function whole(value: unknown, min: number, max: number): number | null {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max ? (value as number) : null;
}

export function normalize(raw: unknown): ActiveDefinition {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<ActiveDefinition>;
  const weeks = whole(d.weeks, 2, MAX_WEEKS);
  const window = weeks ? weeks * 7 : whole(d.window, 1, MAX_WINDOW) ?? DEFAULT_DEFINITION.window;
  const days = Number.isInteger(d.minDays) ? (d.minDays as number) : (weeks ? DEFAULT_WEEKLY : DEFAULT_DEFINITION).minDays;
  const next: ActiveDefinition = {
    minDays: days,
    window,
    weeks,
    minWeeks: weeks && Math.max(1, Math.min(Number.isInteger(d.minWeeks) ? (d.minWeeks as number) : weeks, weeks)),
    require: REQUIREMENTS.includes(d.require as ActiveRequirement) ? (d.require as ActiveRequirement) : null,
  };
  return { ...next, minDays: Math.max(1, Math.min(days, mostDays(next))) };
}

export function definitionParams(d: ActiveDefinition): ActiveDefinitionParams {
  const days = d.weeks && d.minWeeks ? { min_days: d.minDays, weeks: d.weeks, min_weeks: d.minWeeks } : { min_days: d.minDays, window: d.window };
  return { ...days, ...(d.require ? { require: d.require } : {}) };
}

export function fromApi(d: Partial<SavedActiveDefinition>): ActiveDefinition {
  return normalize({ minDays: d.min_days, window: d.window, weeks: d.weeks, minWeeks: d.min_weeks, require: d.require });
}

export function sameDefinition(a: ActiveDefinition, b: ActiveDefinition): boolean {
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
}

function storedTrial(): ActiveDefinition | null {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return raw ? normalize(raw) : null;
  } catch {
    return null;
  }
}

let saved = $state<ActiveDefinition | null>(null);
let draft = $state<ActiveDefinition | null>(null);
let trial = $state<ActiveDefinition | null>(storedTrial());
let loadError = $state<unknown>(null);
let saveError = $state<unknown>(null);
let saving = $state(false);
let loading: Promise<void> | null = null;
let seq = 0;

function setTrial(next: ActiveDefinition | null): void {
  trial = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode: the trial lasts for this visit */
  }
}

function setSaved(next: ActiveDefinition): void {
  saved = next;
  if (draft && sameDefinition(draft, next)) draft = null;
  if (trial && sameDefinition(trial, next)) setTrial(null);
}

async function fetchSaved(): Promise<void> {
  const mine = ++seq;
  try {
    const next = fromApi(await adminAuth.call(() => marketingAdminApi.activeDefinition()));
    if (mine !== seq) return;
    setSaved(next);
    loadError = null;
  } catch (e) {
    if (mine === seq) loadError = e;
  }
}

/** The definition every admin shares. `edit` changes a draft; nobody else sees it until `save`. */
export const panelDefinition = {
  get value() { return draft ?? saved ?? DEFAULT_DEFINITION; },
  get saved() { return saved; },
  get changed() { return draft !== null; },
  get saving() { return saving; },
  get error() { return saveError ?? loadError; },
  /** Empty while nothing is changed: the server then uses the saved one. */
  get params(): Partial<ActiveDefinitionParams> { return draft ? definitionParams(draft) : {}; },

  /** Two callers at once share one request. */
  load(): Promise<void> {
    if (saving) return Promise.resolve();
    if (loading) return loading;
    const request = fetchSaved().finally(() => {
      if (loading === request) loading = null;
    });
    loading = request;
    return request;
  },

  edit(next: Partial<ActiveDefinition>): void {
    if (!saved || saving) return;
    const wanted = normalize({ ...this.value, ...next });
    draft = sameDefinition(wanted, saved) ? null : wanted;
    saveError = null;
  },

  discard(): void {
    if (saving) return;
    draft = null;
    saveError = null;
  },

  async save(): Promise<boolean> {
    if (!draft || saving) return false;
    const mine = ++seq;
    const wanted = definitionParams(draft);
    saving = true;
    saveError = null;
    try {
      const next = fromApi(await adminAuth.call(() => marketingAdminApi.saveActiveDefinition(wanted)));
      if (mine !== seq) return false;
      setSaved(next);
      draft = null;
      return true;
    } catch (e) {
      if (mine === seq) saveError = e;
      return false;
    } finally {
      if (mine === seq) saving = false;
    }
  },

  /** On signing out: the next admin in this browser starts from the panel's, not from a trial left here. */
  reset(): void {
    seq++;
    setTrial(null);
    loading = null;
    saved = null;
    draft = null;
    saving = false;
    loadError = null;
    saveError = null;
  },
};

/** The definition the charts and the users list use: the panel's, or one being tried in this browser. */
export const activeDefinition = {
  get value() { return trial ?? saved ?? DEFAULT_DEFINITION; },
  get ready() { return trial !== null || saved !== null; },
  get isPanel() { return trial === null; },
  get params(): Partial<ActiveDefinitionParams> { return trial ? definitionParams(trial) : {}; },
  set(next: Partial<ActiveDefinition>): void {
    const wanted = normalize({ ...this.value, ...next });
    setTrial(saved && sameDefinition(wanted, saved) ? null : wanted);
  },
  reset(): void {
    setTrial(null);
  },
};
