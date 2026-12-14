import {
  adminApi,
  type AutoresearchConfig,
  type AutoresearchKeyStatus,
  type AutoresearchKeyVerifyResult,
  type AutoresearchOverview,
  type AutoresearchProviderId,
  type AutoresearchRun,
  type AutoresearchRunProof,
  type AutoresearchSubmission,
  type EnqueueAutoresearchBatchInput,
  type EnqueueAutoresearchBatchResult,
  type EnqueueAutoresearchRunInput,
  type ListMeta,
  type PromoteAutoresearchSubmissionInput,
  type TriageAutoresearchSubmissionInput,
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
let queuedRuns = $state<AutoresearchRun[]>([]);
let runningRuns = $state<AutoresearchRun[]>([]);
let enqueueing = $state(false);
let batchBusy = $state(false);
let enqueueError = $state<unknown>(null);
let cancellingIds = $state<Record<string, boolean>>({});
let busyRunIds = $state<Record<string, boolean>>({});
let inspectingProof = $state<AutoresearchRunProof | null>(null);
let proofLoading = $state(false);
let proofError = $state<unknown>(null);

let submissions = $state<AutoresearchSubmission[]>([]);
let submissionsMeta = $state<ListMeta>({ total: 0, limit: 20, offset: 0 });
let submissionsLoading = $state(false);
let submissionsError = $state<unknown>(null);
let submissionStatusFilter = $state<string>('pending');
let busySubmissionIds = $state<Record<string, boolean>>({});

let loadSeq = 0;
let runsSeq = 0;
let lanesSeq = 0;
let proofSeq = 0;
let submissionsSeq = 0;
let sessionSeq = 0;
let refreshingLive = false;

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
  get queuedRuns() { return queuedRuns; },
  get runningRuns() { return runningRuns; },
  get enqueueing() { return enqueueing; },
  get batchBusy() { return batchBusy; },
  get enqueueError() { return enqueueError; },
  get cancellingIds() { return cancellingIds; },
  get busyRunIds() { return busyRunIds; },
  get inspectingProof() { return inspectingProof; },
  get proofLoading() { return proofLoading; },
  get proofError() { return proofError; },
  get submissions() { return submissions; },
  get submissionsMeta() { return submissionsMeta; },
  get submissionsLoading() { return submissionsLoading; },
  get submissionsError() { return submissionsError; },
  get submissionStatusFilter() { return submissionStatusFilter; },
  get busySubmissionIds() { return busySubmissionIds; },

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
      queuedRuns = queuedRuns.filter((r) => r.id !== id);
      runningRuns = runningRuns.filter((r) => r.id !== id);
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

  async loadQueueLanes(): Promise<void> {
    const seq = ++lanesSeq;
    try {
      const [runningPage, queuedPage] = await Promise.all([
        adminAuth.call(() => adminApi.listAutoresearchRuns({ status: 'running', limit: 25, offset: 0 })),
        adminAuth.call(() => adminApi.listAutoresearchRuns({ status: 'queued', limit: 50, offset: 0 })),
      ]);
      if (seq !== lanesSeq) return;
      runningRuns = runningPage.data;
      queuedRuns = queuedPage.data;
    } catch {
      // Keep last known lanes during background refresh errors.
    }
  },

  async refreshLive(): Promise<void> {
    if (refreshingLive) return;
    refreshingLive = true;
    const sSeq = sessionSeq;
    const seq = ++loadSeq;
    const rSeq = ++runsSeq;
    const lSeq = ++lanesSeq;
    try {
      const [ov, page, runningPage, queuedPage] = await Promise.all([
        adminAuth.call(() => adminApi.getAutoresearch()),
        adminAuth.call(() => adminApi.listAutoresearchRuns({ status: runStatusFilter || undefined, limit: runsMeta.limit || 25, offset: runsMeta.offset || 0 })),
        adminAuth.call(() => adminApi.listAutoresearchRuns({ status: 'running', limit: 25, offset: 0 })),
        adminAuth.call(() => adminApi.listAutoresearchRuns({ status: 'queued', limit: 50, offset: 0 })),
      ]);
      if (sSeq !== sessionSeq) return;
      if (seq === loadSeq) {
        overview = ov;
        loadError = null;
      }
      if (rSeq === runsSeq) {
        runs = page.data;
        runsMeta = page.meta;
        runsError = null;
      }
      if (lSeq === lanesSeq) {
        runningRuns = runningPage.data;
        queuedRuns = queuedPage.data;
      }
    } catch {
      // Keep UI steady on transient background poll failure.
    } finally {
      refreshingLive = false;
    }
  },

  async enqueueBatch(input: EnqueueAutoresearchBatchInput): Promise<EnqueueAutoresearchBatchResult | null> {
    if (batchBusy) return null;
    batchBusy = true;
    enqueueError = null;
    try {
      const res = await adminAuth.call(() => adminApi.enqueueAutoresearchBatch(input));
      await this.load();
      await this.loadQueueLanes();
      return res;
    } catch (e) {
      enqueueError = e;
      return null;
    } finally {
      batchBusy = false;
    }
  },

  async updatePriority(id: string, priority: number): Promise<AutoresearchRun | null> {
    if (busyRunIds[id]) return null;
    busyRunIds = { ...busyRunIds, [id]: true };
    try {
      const updated = await adminAuth.call(() => adminApi.updateAutoresearchRunPriority(id, priority));
      runs = runs.map((r) => (r.id === id ? updated : r));
      await this.loadQueueLanes();
      return updated;
    } catch (e) {
      runsError = e;
      return null;
    } finally {
      const { [id]: _, ...rest } = busyRunIds;
      busyRunIds = rest;
    }
  },

  async requeueRun(id: string): Promise<AutoresearchRun | null> {
    if (busyRunIds[id]) return null;
    busyRunIds = { ...busyRunIds, [id]: true };
    try {
      const created = await adminAuth.call(() => adminApi.requeueAutoresearchRun(id));
      await this.load();
      await this.loadQueueLanes();
      return created;
    } catch (e) {
      runsError = e;
      return null;
    } finally {
      const { [id]: _, ...rest } = busyRunIds;
      busyRunIds = rest;
    }
  },

  async loadProof(id: string): Promise<AutoresearchRunProof | null> {
    const pSeq = ++proofSeq;
    const sSeq = sessionSeq;
    proofLoading = true;
    proofError = null;
    try {
      const proof = await adminAuth.call(() => adminApi.getAutoresearchRunProof(id));
      if (pSeq !== proofSeq || sSeq !== sessionSeq) return null;
      inspectingProof = proof;
      return proof;
    } catch (e) {
      if (pSeq === proofSeq && sSeq === sessionSeq) proofError = e;
      return null;
    } finally {
      if (pSeq === proofSeq && sSeq === sessionSeq) proofLoading = false;
    }
  },

  closeProof(): void {
    proofSeq++;
    inspectingProof = null;
    proofLoading = false;
    proofError = null;
  },

  async loadSubmissions(opts: { status?: string; offset?: number } = {}): Promise<void> {
    if (opts.status !== undefined) submissionStatusFilter = opts.status;
    const offset = opts.offset ?? 0;
    const seq = ++submissionsSeq;
    const sSeq = sessionSeq;
    submissionsLoading = true;
    try {
      const page = await adminAuth.call(() =>
        adminApi.listAutoresearchSubmissions({
          status: submissionStatusFilter || undefined,
          limit: submissionsMeta.limit || 20,
          offset,
        }),
      );
      if (seq !== submissionsSeq || sSeq !== sessionSeq) return;
      submissions = page.data;
      submissionsMeta = page.meta;
      submissionsError = null;
    } catch (e) {
      if (seq !== submissionsSeq || sSeq !== sessionSeq) return;
      submissionsError = e;
    } finally {
      if (seq === submissionsSeq && sSeq === sessionSeq) submissionsLoading = false;
    }
  },

  async triageSubmission(
    id: string,
    input: TriageAutoresearchSubmissionInput,
  ): Promise<AutoresearchSubmission | null> {
    if (busySubmissionIds[id]) return null;
    busySubmissionIds = { ...busySubmissionIds, [id]: true };
    submissionsError = null;
    try {
      const updated = await adminAuth.call(() => adminApi.triageAutoresearchSubmission(id, input));
      await Promise.all([this.loadSubmissions({ offset: submissionsMeta.offset }), this.load()]);
      return updated;
    } catch (e) {
      submissionsError = e;
      return null;
    } finally {
      const { [id]: _, ...rest } = busySubmissionIds;
      busySubmissionIds = rest;
    }
  },

  async promoteSubmission(
    id: string,
    input: PromoteAutoresearchSubmissionInput,
  ): Promise<{ submission: AutoresearchSubmission; run: AutoresearchRun } | null> {
    if (busySubmissionIds[id]) return null;
    busySubmissionIds = { ...busySubmissionIds, [id]: true };
    submissionsError = null;
    try {
      const result = await adminAuth.call(() => adminApi.promoteAutoresearchSubmission(id, input));
      await Promise.all([
        this.loadSubmissions({ offset: submissionsMeta.offset }),
        this.load(),
        this.loadQueueLanes(),
      ]);
      return result;
    } catch (e) {
      submissionsError = e;
      return null;
    } finally {
      const { [id]: _, ...rest } = busySubmissionIds;
      busySubmissionIds = rest;
    }
  },

  reset(): void {
    loadSeq++;
    runsSeq++;
    lanesSeq++;
    proofSeq++;
    submissionsSeq++;
    sessionSeq++;
    refreshingLive = false;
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
    queuedRuns = [];
    runningRuns = [];
    enqueueing = false;
    batchBusy = false;
    enqueueError = null;
    cancellingIds = {};
    busyRunIds = {};
    inspectingProof = null;
    proofLoading = false;
    proofError = null;
    submissions = [];
    submissionsMeta = { total: 0, limit: 20, offset: 0 };
    submissionsLoading = false;
    submissionsError = null;
    submissionStatusFilter = 'pending';
    busySubmissionIds = {};
  },
};
