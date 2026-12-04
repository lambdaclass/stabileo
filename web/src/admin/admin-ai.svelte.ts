import { adminApi, type AdminAiPayment, type AdminAiProvider, type AdminAiSummaryRow, type AdminAiUser } from '../lib/api/admin';
import { adminAuth } from './admin-auth.svelte';
import { createListStore } from './list-store.svelte';

export const adminAiUsers = createListStore<AdminAiUser>((params) => adminApi.listAiAccounts(params));
export const adminAiPayments = createListStore<AdminAiPayment>((params) => adminApi.listAiPayments(params));

let summary = $state<AdminAiSummaryRow[]>([]);
let providers = $state<AdminAiProvider[]>([]);
let loading = $state(false);
let saving = $state<string | null>(null);
let error = $state<unknown>(null);

export const adminAiOverview = {
  get summary() { return summary; },
  get providers() { return providers; },
  get loading() { return loading; },
  get saving() { return saving; },
  get error() { return error; },

  async load(): Promise<void> {
    loading = true;
    try {
      [summary, providers] = await Promise.all([
        adminAuth.call(() => adminApi.aiSummary()),
        adminAuth.call(() => adminApi.aiModels()),
      ]);
      error = null;
    } catch (e) {
      error = e;
    } finally {
      loading = false;
    }
  },

  async setModel(provider: string, model: string): Promise<void> {
    if (saving) return;
    saving = provider;
    try {
      providers = await adminAuth.call(() => adminApi.setAiModel(provider, model));
      error = null;
    } catch (e) {
      error = e;
    } finally {
      saving = null;
    }
  },

  reset(): void {
    summary = [];
    providers = [];
    loading = false;
    saving = null;
    error = null;
  },
};
