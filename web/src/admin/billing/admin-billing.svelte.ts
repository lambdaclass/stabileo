import { adminBillingApi, type BillingOverview, type Mode, type Params } from './api';
import { adminAuth } from '../admin-auth.svelte';
import { createListStore } from '../list-store.svelte';
import { adminToast } from '../admin-toast.svelte';
import { t } from '../../lib/i18n';
import './copy';

type Row = { id: string } & Record<string, any>;

const today = () => new Date().toISOString().slice(0, 10);
const monthAgo = () => new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);

let overview = $state<BillingOverview | null>(null);
let mode = $state<Mode>('test');
let from = $state(monthAgo());
let to = $state(today());
let error = $state<unknown>(null);
let busy = $state(false);
let pending = $state<{ resolve: (yes: boolean) => void } | null>(null);

function confirmInline(): Promise<boolean> {
  pending?.resolve(false);
  return new Promise((resolve) => {
    pending = { resolve: (yes) => { pending = null; resolve(yes); } };
  });
}

const scoped = (load: (p: Params) => Promise<any>) => (params: Params) => load({ ...params, mode });

export const billingLists = {
  subscriptions: createListStore<Row>(scoped(adminBillingApi.subscriptions) as never),
  transactions: createListStore<Row>(scoped(adminBillingApi.transactions) as never),
  adjustments: createListStore<Row>(scoped(adminBillingApi.adjustments) as never),
  events: createListStore<Row>(scoped(adminBillingApi.events) as never),
  issues: createListStore<Row>(scoped(adminBillingApi.issues) as never),
  refundRequests: createListStore<Row>(scoped(adminBillingApi.refundRequests) as never),
  audit: createListStore<Row>(adminBillingApi.audit as never),
};

export const adminBilling = {
  get overview() { return overview; },
  get mode() { return mode; },
  set mode(value: Mode) { mode = value; },
  get from() { return from; },
  set from(value: string) { from = value; },
  get to() { return to; },
  set to(value: string) { to = value; },
  get period(): Params { return { mode, from, to }; },
  get error() { return error; },
  get busy() { return busy; },
  get confirming() { return pending !== null; },
  answer(yes: boolean): void { pending?.resolve(yes); },
  get manager() { return overview?.role === 'manager'; },
  /** A manager may change data of the mode on screen: always test, live only once this build allows real money. */
  get writable() { return overview?.role === 'manager' && (mode === 'test' || overview?.live_allowed === true); },
  get allowed() { return overview?.role === 'viewer' || overview?.role === 'manager'; },

  async load(): Promise<void> {
    try {
      overview = await adminAuth.call(() => adminBillingApi.overview());
      if (!overview.role) return;
      mode = overview.mode;
      error = null;
    } catch (e) {
      error = e;
    }
  },

  /** A sensitive change: asks to confirm, needs a reason, and is recorded with who made it. */
  async change<T>(reason: string, run: (reason: string) => Promise<T>): Promise<T | null> {
    if (reason.trim().length < 3) {
      adminToast.push(t('adminBilling.reasonNeeded'), 'info');
      return null;
    }
    if (!(await confirmInline())) return null;
    busy = true;
    try {
      const out = await adminAuth.call(() => run(reason.trim()));
      adminToast.push(t('adminBilling.saved'));
      error = null;
      return out;
    } catch (e) {
      error = e;
      return null;
    } finally {
      busy = false;
    }
  },

  async run<T>(fn: () => Promise<T>): Promise<T | null> {
    busy = true;
    try {
      const out = await adminAuth.call(fn);
      error = null;
      return out;
    } catch (e) {
      error = e;
      return null;
    } finally {
      busy = false;
    }
  },

  async download(): Promise<void> {
    const file = await this.run(() => adminBillingApi.exportCsv(this.period));
    if (!file) return;
    const url = URL.createObjectURL(file.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    URL.revokeObjectURL(url);
  },

  reset(): void {
    overview = null;
    error = null;
  },
};
