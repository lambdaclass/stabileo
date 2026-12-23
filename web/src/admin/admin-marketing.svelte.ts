import { marketingAdminApi, type Acquisition, type AdAccounts, type ActiveDefinitionParams, type Lifecycle, type MarketingSettings, type PeriodQuery } from '../lib/api/marketing-admin';
import { adminAuth } from './admin-auth.svelte';

export function loader<T, A extends unknown[]>(fetch: (...args: A) => Promise<T>) {
  let value = $state<T | null>(null);
  let loading = $state(false);
  let error = $state<unknown>(null);
  let seq = 0;
  return {
    get value() { return value; },
    get loading() { return loading; },
    get error() { return error; },
    async load(...args: A): Promise<void> {
      const mine = ++seq;
      loading = true;
      try {
        const next = await adminAuth.call(() => fetch(...args));
        if (mine !== seq) return;
        value = next;
        error = null;
      } catch (e) {
        if (mine === seq) error = e;
      } finally {
        if (mine === seq) loading = false;
      }
    },
    reset() {
      seq++;
      value = null;
      loading = false;
      error = null;
    },
  };
}

const settingsLoader = loader(() => marketingAdminApi.settings());

export const marketingSettings = {
  get settings(): MarketingSettings | null { return settingsLoader.value; },
  get loading() { return settingsLoader.loading; },
  get error() { return settingsLoader.error; },
  load: () => settingsLoader.load(),
  reset: () => settingsLoader.reset(),
};

const acquisitionLoader = loader((period: PeriodQuery) => marketingAdminApi.acquisition(period));
let acquisitionPeriod = $state<PeriodQuery>({ days: 30 });

export const acquisition = {
  get data(): Acquisition | null { return acquisitionLoader.value; },
  get loading() { return acquisitionLoader.loading; },
  get error() { return acquisitionLoader.error; },
  get days() { return 'days' in acquisitionPeriod ? acquisitionPeriod.days : null; },
  load(period: number | PeriodQuery = acquisitionPeriod) {
    acquisitionPeriod = typeof period === 'number' ? { days: period } : period;
    return acquisitionLoader.load(acquisitionPeriod);
  },
  reset: () => acquisitionLoader.reset(),
};

const adAccountsLoader = loader((period: PeriodQuery) => marketingAdminApi.adAccounts(period));

export const adAccounts = {
  get data(): AdAccounts | null { return adAccountsLoader.value; },
  get loading() { return adAccountsLoader.loading; },
  get error() { return adAccountsLoader.error; },
  load: (period: PeriodQuery) => adAccountsLoader.load(period),
  reset: () => adAccountsLoader.reset(),
};

const lifecycleLoader = loader((period: PeriodQuery, definition: Partial<ActiveDefinitionParams>, institution: string | null) =>
  marketingAdminApi.lifecycle(period, definition, institution),
);

export const lifecycle = {
  get data(): Lifecycle | null { return lifecycleLoader.value; },
  get loading() { return lifecycleLoader.loading; },
  get error() { return lifecycleLoader.error; },
  load: (period: PeriodQuery, definition: Partial<ActiveDefinitionParams>, institution: string | null = null) =>
    lifecycleLoader.load(period, definition, institution),
  reset: () => lifecycleLoader.reset(),
};
