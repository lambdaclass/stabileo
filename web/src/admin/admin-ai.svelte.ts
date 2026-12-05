import { adminApi, type AdminAiModel, type AdminAiPayment, type AdminAiSummaryRow, type AdminAiUser } from '../lib/api/admin';
import { adminAuth } from './admin-auth.svelte';
import { createListStore } from './list-store.svelte';

export const adminAiUsers = createListStore<AdminAiUser>((params) => adminApi.listAiAccounts(params));
export const adminAiPayments = createListStore<AdminAiPayment>((params) => adminApi.listAiPayments(params));

let summary = $state<AdminAiSummaryRow[]>([]);
let model = $state<AdminAiModel | null>(null);
let loading = $state(false);
let saving = $state(false);
let error = $state<unknown>(null);

export const adminAiOverview = {
  get summary() { return summary; },
  get model() { return model; },
  get loading() { return loading; },
  get saving() { return saving; },
  get error() { return error; },

  async load(): Promise<void> {
    loading = true;
    try {
      [summary, model] = await Promise.all([
        adminAuth.call(() => adminApi.aiSummary()),
        adminAuth.call(() => adminApi.aiModel()),
      ]);
      error = null;
    } catch (e) {
      error = e;
    } finally {
      loading = false;
    }
  },

  async setModel(chosen: string): Promise<void> {
    if (saving) return;
    saving = true;
    try {
      model = await adminAuth.call(() => adminApi.setAiModel(chosen));
      error = null;
    } catch (e) {
      error = e;
    } finally {
      saving = false;
    }
  },

  reset(): void {
    summary = [];
    model = null;
    loading = false;
    saving = false;
    error = null;
  },
};
