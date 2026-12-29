import { marketingAdminApi } from '../lib/api/marketing-admin';
import { acquisitionPeriod } from './admin-insights.svelte';
import { loader } from './admin-marketing.svelte';
import { activeDefinition, panelDefinition } from './active-definition.svelte';

const now = loader(() => marketingAdminApi.lifecycle({ days: 31 }, panelDefinition.params));
const history = loader(() => marketingAdminApi.lifecycle(acquisitionPeriod({ kind: 'all' }), activeDefinition.params));

/** How many accounts are active today, and were 30 days ago, by the panel's definition or its draft. */
export const activeNow = {
  get count() { return now.value?.categories.active ?? null; },
  get accounts() { return now.value?.accounts ?? 0; },
  get monthAgo() { return now.value?.daily[0]?.active ?? null; },
  get loading() { return now.loading; },
  get error() { return now.error; },
  load: () => now.load(),
  reset: () => now.reset(),
};

/** The active accounts of each day since the first one, by the definition the charts use. */
export const activeHistory = {
  get daily() { return history.value?.daily ?? []; },
  get loaded() { return history.value !== null; },
  get loading() { return history.loading; },
  get error() { return history.error; },
  load: () => history.load(),
  reset: () => history.reset(),
};
