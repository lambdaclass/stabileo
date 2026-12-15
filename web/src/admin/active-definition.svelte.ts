import type { ActiveDefinitionParams, ActiveRequirement } from '../lib/api/marketing-admin';

/** Who counts as an active account. Kept in this browser; every request that needs it sends it. */
export interface ActiveDefinition {
  minDays: number;
  window: number;
  require: ActiveRequirement | null;
}

export const DEFAULT_DEFINITION: ActiveDefinition = { minDays: 2, window: 30, require: null };
export const WINDOWS = [7, 14, 30, 60, 90];
export const REQUIREMENTS: ActiveRequirement[] = ['first_analysis', 'first_save', 'first_export'];
export const MAX_MIN_DAYS = 31;

const KEY = 'stabileo-admin-active-definition';

export function normalize(raw: unknown): ActiveDefinition {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<ActiveDefinition>;
  const window = WINDOWS.includes(d.window as number) ? (d.window as number) : DEFAULT_DEFINITION.window;
  const days = Number.isInteger(d.minDays) ? (d.minDays as number) : DEFAULT_DEFINITION.minDays;
  return {
    window,
    minDays: Math.max(1, Math.min(days, window, MAX_MIN_DAYS)),
    require: REQUIREMENTS.includes(d.require as ActiveRequirement) ? (d.require as ActiveRequirement) : null,
  };
}

export function definitionParams(d: ActiveDefinition): ActiveDefinitionParams {
  return { min_days: d.minDays, window: d.window, ...(d.require ? { require: d.require } : {}) };
}

function stored(): ActiveDefinition {
  try {
    return normalize(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return { ...DEFAULT_DEFINITION };
  }
}

let value = $state<ActiveDefinition>(stored());

export const activeDefinition = {
  get value() { return value; },
  get params() { return definitionParams(value); },
  get isDefault() { return JSON.stringify(value) === JSON.stringify(DEFAULT_DEFINITION); },
  set(next: Partial<ActiveDefinition>): void {
    value = normalize({ ...value, ...next });
    try {
      localStorage.setItem(KEY, JSON.stringify(value));
    } catch {
      /* private mode: the definition lasts for this visit */
    }
  },
  reset(): void {
    this.set(DEFAULT_DEFINITION);
  },
};
