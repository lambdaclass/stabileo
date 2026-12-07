import {
  adminApi,
  type AutoresearchConfig,
  type AutoresearchKeyStatus,
  type AutoresearchKeyVerifyResult,
  type AutoresearchOverview,
  type AutoresearchProviderId,
  type AutoresearchRun,
  type EnqueueAutoresearchRunInput,
  type ListMeta,
} from '../lib/api/admin';
import { adminAuth } from './admin-auth.svelte';

let overview = $state<AutoresearchOverview | null>(null);
let loading = $state(false);
let loadError = $state<unknown>(null);
let savingConfig = $state(false);
let configError = $state<unknown>(null);
let configSavedAt = $state<number | null>(null);

let busyKey = $state<Partial<Record<AutoresearchProviderId, 'save' | 'clear' | 'verify'>>>({});
let keyErrors = $state<Partial<Record<AutoresearchProviderId, unknown>>>({});
let verifyResults = $state<Partial<Record<AutoresearchProviderId, AutoresearchKeyVerifyResult>>>({});

let workerBusy = $state(false);
let workerError = $state<unknown>(null);
let mintedWorkerToken = $state<string | null>(null);

let runs = $state<AutoresearchRun[]>([]);
let runsMeta = $state<ListMeta>({ total: 0, limit: 25, offset: 0 });
let runsLoading = $state(false);
let runsError = $state<unknown>(null);
let runStatusFilter = $state<string>('');
let enqueueing = $state(false);
let enqueueError = $state<unknown>(null);
let cancellingIds = $state<Record<string, boolean>>({});

let loadSeq = 0;
let runsSeq = 0;
let sessionSeq = 0;

function patchKeyInOverview(updated: AutoresearchKeyStatus): void {
  if (!overview) return;
  overview = {
    ...overview,
    keys: overview.keys.map((k) => (k.provider === updated.provider ? updated : k)),
  };
}

export const adminAutoresearch = {
  get overview() { return overview; },
  get loading() { return loading; },
  get loadError() { return loadError; },
  get savingConfig() { return savingConfig; },
  get configError() { return configError; },
  get configSavedAt() { return configSavedAt; },
  get busyKey() { return busyKey; },
  get keyErrors() { return keyErrors; },
  get verifyResults() { return verifyResults; },
  get workerBusy() { return workerBusy; },
  get workerError() { return workerError; },
  get mintedWorkerToken() { return mintedWorkerToken; },
  get runs() { return runs; },
  get runsMeta() { return runsMeta; },
  get runsLoading() { return runsLoading; },
  get runsError() { return runsError; },
  get runStatusFilter() { return runStatusFilter; },
  get enqueueing() { return enqueueing; },
  get enqueueError() { return enqueueError; },
  get cancellingIds() { return cancellingIds; },

  async load(): Promise<void> {
    const seq = ++loadSeq;
    const rSeq = ++runsSeq;
    loading = true;
    try {
      const [ov, page] = await Promise.all([
        adminAuth.call(() => adminApi.getAutoresearch()),
        adminAuth.call(() => adminApi.listAutoresearchRuns({ status: runStatusFilter || undefined, limit: 25, offset: 0 })),
      ]);
      if (seq !== loadSeq) return;
      overview = ov;
      loadError = null;
      if (rSeq === runsSeq) {
        runs = page.data;
        runsMeta = page.meta;
        runsError = null;
      }
    } catch (e) {
      if (seq !== loadSeq) return;
      loadError = e;
    } finally {
      if (seq === loadSeq) loading = false;
    }
  },

  async loadRuns(opts: { status?: string; offset?: number } = {}): Promise<void> {
    if (opts.status !== undefined) runStatusFilter = opts.status;
    const offset = opts.offset ?? 0;
    const rSeq = ++runsSeq;
    runsLoading = true;
    try {
      const page = await adminAuth.call(() =>
        adminApi.listAutoresearchRuns({ status: runStatusFilter || undefined, limit: runsMeta.limit || 25, offset }),
      );
      if (rSeq !== runsSeq) return;
      runs = page.data;
      runsMeta = page.meta;
      runsError = null;
    } catch (e) {
      if (rSeq !== runsSeq) return;
      runsError = e;
    } finally {
      if (rSeq === runsSeq) runsLoading = false;
    }
  },

  async updateConfig(update: Partial<AutoresearchConfig>): Promise<boolean> {
    if (savingConfig) return false;
    savingConfig = true;
    configError = null;
    try {
      overview = await adminAuth.call(() => adminApi.updateAutoresearchConfig(update));
      configSavedAt = Date.now();
      if (update.enabled === false) void this.loadRuns({ offset: 0 });
      return true;
    } catch (e) {
      configError = e;
      return false;
    } finally {
      savingConfig = false;
    }
  },

  async setKey(provider: AutoresearchProviderId, value: string): Promise<boolean> {
    if (busyKey[provider]) return false;
    busyKey = { ...busyKey, [provider]: 'save' };
    keyErrors = { ...keyErrors, [provider]: null };
    try {
      const updated = await adminAuth.call(() => adminApi.setAutoresearchKey(provider, value));
      patchKeyInOverview(updated);
      verifyResults = { ...verifyResults, [provider]: undefined };
      return true;
    } catch (e) {
      keyErrors = { ...keyErrors, [provider]: e };
      return false;
    } finally {
      const { [provider]: _, ...rest } = busyKey;
      busyKey = rest;
    }
  },

  async clearKey(provider: AutoresearchProviderId): Promise<boolean> {
    if (busyKey[provider]) return false;
    busyKey = { ...busyKey, [provider]: 'clear' };
    keyErrors = { ...keyErrors, [provider]: null };
    try {
      const updated = await adminAuth.call(() => adminApi.clearAutoresearchKey(provider));
      patchKeyInOverview(updated);
      verifyResults = { ...verifyResults, [provider]: undefined };
      return true;
    } catch (e) {
      keyErrors = { ...keyErrors, [provider]: e };
      return false;
    } finally {
      const { [provider]: _, ...rest } = busyKey;
      busyKey = rest;
    }
  },

  async verifyKey(provider: AutoresearchProviderId): Promise<AutoresearchKeyVerifyResult | null> {
    if (busyKey[provider]) return null;
    busyKey = { ...busyKey, [provider]: 'verify' };
    keyErrors = { ...keyErrors, [provider]: null };
    try {
      const result = await adminAuth.call(() => adminApi.verifyAutoresearchKey(provider));
      verifyResults = { ...verifyResults, [provider]: result };
      return result;
    } catch (e) {
      keyErrors = { ...keyErrors, [provider]: e };
      return null;
    } finally {
      const { [provider]: _, ...rest } = busyKey;
      busyKey = rest;
    }
  },

  async generateWorkerToken(): Promise<string | null> {
    if (workerBusy) return null;
    const sSeq = sessionSeq;
    workerBusy = true;
    workerError = null;
    try {
      const res = await adminAuth.call(() => adminApi.generateAutoresearchWorkerToken());
      if (sSeq !== sessionSeq) return null;
      mintedWorkerToken = res.token;
      if (overview) {
        overview = { ...overview, worker: res.status, worker_configured: res.status.configured };
      }
      return res.token;
    } catch (e) {
      if (sSeq === sessionSeq) workerError = e;
      return null;
    } finally {
      if (sSeq === sessionSeq) workerBusy = false;
    }
  },

  async revokeWorkerToken(): Promise<boolean> {
    if (workerBusy) return false;
    workerBusy = true;
    workerError = null;
    try {
      const status = await adminAuth.call(() => adminApi.revokeAutoresearchWorkerToken());
      mintedWorkerToken = null;
      if (overview) {
        overview = { ...overview, worker: status, worker_configured: status.configured };
      }
      return true;
    } catch (e) {
      workerError = e;
      return false;
    } finally {
      workerBusy = false;
    }
  },

  dismissMintedToken(): void {
    mintedWorkerToken = null;
  },

  async enqueueRun(input: EnqueueAutoresearchRunInput): Promise<AutoresearchRun | null> {
    if (enqueueing) return null;
    enqueueing = true;
    enqueueError = null;
    try {
      const run = await adminAuth.call(() => adminApi.enqueueAutoresearchRun(input));
      await this.load();
      return run;
    } catch (e) {
      enqueueError = e;
      return null;
    } finally {
      enqueueing = false;
    }
  },

  async cancelRun(id: string): Promise<boolean> {
    if (cancellingIds[id]) return false;
    cancellingIds = { ...cancellingIds, [id]: true };
    try {
      const updated = await adminAuth.call(() => adminApi.cancelAutoresearchRun(id));
      runs = runs.map((r) => (r.id === id ? updated : r));
      if (overview) {
        overview = await adminAuth.call(() => adminApi.getAutoresearch());
      }
      return true;
    } catch (e) {
      runsError = e;
      return false;
    } finally {
      const { [id]: _, ...rest } = cancellingIds;
      cancellingIds = rest;
    }
  },

  reset(): void {
    loadSeq++;
    runsSeq++;
    sessionSeq++;
    overview = null;
    loading = false;
    loadError = null;
    savingConfig = false;
    configError = null;
    configSavedAt = null;
    busyKey = {};
    keyErrors = {};
    verifyResults = {};
    workerBusy = false;
    workerError = null;
    mintedWorkerToken = null;
    runs = [];
    runsMeta = { total: 0, limit: 25, offset: 0 };
    runsLoading = false;
    runsError = null;
    runStatusFilter = '';
    enqueueing = false;
    enqueueError = null;
    cancellingIds = {};
  },
};
