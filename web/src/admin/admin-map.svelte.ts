import { adminApi, type UserMap, type UserMapParams } from '../lib/api/admin';
import { adminAuth } from './admin-auth.svelte';

let data = $state<UserMap | null>(null);
let loading = $state(false);
let error = $state<unknown>(null);
let seq = 0;

export const adminMap = {
  get data() { return data; },
  get loading() { return loading; },
  get error() { return error; },

  async load(params: UserMapParams): Promise<void> {
    const mine = ++seq;
    loading = true;
    try {
      const next = await adminAuth.call(() => adminApi.userMap(params));
      if (mine !== seq) return;
      data = next;
      error = null;
    } catch (e) {
      if (mine !== seq) return;
      error = e;
    } finally {
      if (mine === seq) loading = false;
    }
  },

  reset(): void {
    seq++;
    data = null;
    loading = false;
    error = null;
  },
};
