<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { i18n, t } from '../lib/i18n';
  import { API_URL, ApiError } from '../lib/api/client';
  import type {
    AutoresearchConfig,
    AutoresearchKeyStatus,
    AutoresearchProviderId,
    AutoresearchRunStatus,
    AutoresearchSubmission,
    AutoresearchSubmissionStatus,
  } from '../lib/api/admin';
  import { adminAutoresearch } from './admin-autoresearch.svelte';
  import { adminToast } from './admin-toast.svelte';
  import { autoresearchCopy, fillCopy } from './autoresearch-copy';
  import { adminErrorText } from './error-text';
  import { formatDateTime } from './format';
  import AutoresearchCharts from './AutoresearchCharts.svelte';
  import AutoresearchProofModal from './AutoresearchProofModal.svelte';

  const copy = $derived(autoresearchCopy(i18n.locale));
  const ov = $derived(adminAutoresearch.overview);

  // Per-provider write-only input drafts
  let keyDrafts = $state<Record<AutoresearchProviderId, string>>({
    openrouter_api_key: '',
    vast_api_key: '',
    hf_token: '',
    openai_compat_api_key: '',
  });

  // Editable config draft initialized from loaded overview
  let cfgDraft = $state<AutoresearchConfig | null>(null);
  let lastSyncedCfg = '';

  $effect(() => {
    if (!ov) return;
    const snap = JSON.stringify(ov.config);
    if (snap !== lastSyncedCfg) {
      lastSyncedCfg = snap;
      cfgDraft = { ...ov.config };
    }
  });

  // Run launcher & queue composer state
  let launchPreset = $state('openrouter-qwen-coder');
  let launchProblem = $state('OP-07');
  let launchDryRun = $state(false);
  let launchPriority = $state(0);
  let launchWorkers = $state(1);
  let launchRetries = $state(1);
  let launchNotes = $state('');
  let launchInit = false;

  // Live auto-refresh polling (0 = off, 5 or 10 seconds)
  let pollSeconds = $state<0 | 5 | 10>(10);

  $effect(() => {
    if (ov && !launchInit) {
      launchPreset = ov.config.default_preset;
      launchProblem = ov.config.default_problem;
      launchInit = true;
    }
  });

  $effect(() => {
    if (pollSeconds <= 0) return;
    const handle = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void adminAutoresearch.refreshLive();
      void adminAutoresearch.loadSubmissions({ offset: adminAutoresearch.submissionsMeta.offset });
    }, pollSeconds * 1000);
    return () => clearInterval(handle);
  });

  let copiedId = $state<string | null>(null);

  onMount(() => {
    void adminAutoresearch.load().then(() => Promise.all([
      adminAutoresearch.loadQueueLanes(),
      adminAutoresearch.loadSubmissions(),
    ]));
  });

  onDestroy(() => {
    adminAutoresearch.dismissMintedToken();
    adminAutoresearch.closeProof();
  });

  const selectedPreset = $derived(ov?.presets.find((p) => p.name === launchPreset) ?? null);
  const requiredKeyStatus = $derived.by<AutoresearchKeyStatus | null>(() => {
    if (!ov || !selectedPreset?.required_key) return null;
    return ov.keys.find((k) => k.provider === selectedPreset.required_key) ?? null;
  });

  const canQueueRun = $derived.by(() => {
    if (!ov || adminAutoresearch.enqueueing || adminAutoresearch.batchBusy) return false;
    if (launchDryRun) return true;
    if (!ov.config.enabled) return false;
    if (requiredKeyStatus && !requiredKeyStatus.configured) return false;
    return true;
  });

  const resolvedApiUrl = $derived(API_URL || (typeof location !== 'undefined' ? location.origin : 'https://stabileo.com'));

  const workerCommand = $derived(
    `export AUTORESEARCH_WORKER_TOKEN="${adminAutoresearch.mintedWorkerToken ?? '<paste-token-here>'}"\ncd lean && python3 -m tools.autoresearch worker --api-url ${resolvedApiUrl} --poll-interval 10`,
  );

  const gpuWorkerCommand = $derived(
    `export AUTORESEARCH_WORKER_TOKEN="${adminAutoresearch.mintedWorkerToken ?? '<paste-token-here>'}"\ncd lean && python3 -m tools.autoresearch worker --api-url ${resolvedApiUrl} --providers vast,openai_compat --gpu-label "Vast-RTX6000Ada" --max-workers 4 --poll-interval 10`,
  );

  const cliCommand = $derived.by(() => {
    const envLine =
      selectedPreset?.required_key === 'vast_api_key'
        ? 'export VAST_API_KEY="vast-..."\n'
        : selectedPreset?.required_key === 'openrouter_api_key'
          ? 'export OPENROUTER_API_KEY="sk-or-..."\n'
          : '';
    const maxRun = ov?.config.max_usd_per_run ?? 2;
    const maxDay = ov?.config.max_usd_per_day ?? 5;
    const dry = launchDryRun ? ' --dry-run' : '';
    return `${envLine}cd lean && python3 -m tools.autoresearch on && python3 -m tools.autoresearch run --preset ${launchPreset} --problem ${launchProblem} --max-usd-per-run ${maxRun} --max-usd-per-day ${maxDay}${dry}`;
  });

  function formatApiError(e: unknown): string {
    if (e instanceof ApiError) {
      if (e.details && Object.keys(e.details).length > 0) {
        return Object.entries(e.details)
          .map(([k, msgs]) => `${k}: ${msgs.join(', ')}`)
          .join(' · ');
      }
      if (e.message) return e.message;
    }
    return adminErrorText(e);
  }

  function formatUsd(n: number): string {
    return `$${n.toFixed(n > 0 && n < 0.01 ? 4 : 2)}`;
  }

  async function saveKey(provider: AutoresearchProviderId) {
    const val = keyDrafts[provider].trim();
    if (!val) return;
    if (await adminAutoresearch.setKey(provider, val)) {
      keyDrafts = { ...keyDrafts, [provider]: '' };
    }
  }

  async function saveGuardrails(e: SubmitEvent) {
    e.preventDefault();
    if (!cfgDraft) return;
    await adminAutoresearch.updateConfig({
      default_preset: cfgDraft.default_preset,
      default_problem: cfgDraft.default_problem,
      model_override: cfgDraft.model_override,
      base_url_override: cfgDraft.base_url_override,
      max_usd_per_run: Number(cfgDraft.max_usd_per_run),
      max_usd_per_day: Number(cfgDraft.max_usd_per_day),
      max_gpu_minutes_per_day: Math.round(Number(cfgDraft.max_gpu_minutes_per_day)),
      max_attempts_per_problem: Math.round(Number(cfgDraft.max_attempts_per_problem)),
      rounds: Math.round(Number(cfgDraft.rounds)),
      samples_per_round: Math.round(Number(cfgDraft.samples_per_round)),
      lean_timeout_s: Math.round(Number(cfgDraft.lean_timeout_s)),
      forward_hf_token: cfgDraft.forward_hf_token,
    });
  }

  async function queueRun(e: SubmitEvent) {
    e.preventDefault();
    if (!canQueueRun) return;
    const run = await adminAutoresearch.enqueueRun({
      preset: launchPreset,
      problem: launchProblem,
      dry_run: launchDryRun,
      priority: Math.max(-10, Math.min(100, Math.round(Number(launchPriority) || 0))),
      workers: Math.max(1, Math.min(8, Math.round(Number(launchWorkers) || 1))),
      max_retries: Math.max(0, Math.min(5, Math.round(Number(launchRetries) || 0))),
      notes: launchNotes.trim(),
    });
    if (run) {
      void adminAutoresearch.loadQueueLanes();
      adminToast.push(`Queued ${run.problem} (${run.preset})`, 'ok');
    }
  }

  async function queueAllRemaining() {
    if (!canQueueRun) return;
    const rawPriority = Number(launchPriority);
    const res = await adminAutoresearch.enqueueBatch({
      preset: launchPreset,
      dry_run: launchDryRun,
      skip_active_or_proved: true,
      priority: Math.max(-10, Math.min(100, Math.round(Number.isFinite(rawPriority) ? rawPriority : 0))),
      workers: Math.max(1, Math.min(8, Math.round(Number(launchWorkers) || 1))),
      max_retries: Math.max(0, Math.min(5, Math.round(Number(launchRetries) || 0))),
      notes: launchNotes.trim(),
    });
    if (res) {
      adminToast.push(
        fillCopy(copy.queueBatchResult, { enqueued: res.enqueued.length, skipped: res.skipped.length }),
        res.enqueued.length > 0 ? 'ok' : 'info',
      );
    }
  }

  async function bumpPriority(id: string, current: number, delta: number) {
    const next = Math.max(-10, Math.min(100, current + delta));
    if (next === current) return;
    const updated = await adminAutoresearch.updatePriority(id, next);
    if (updated) adminToast.push(`${updated.problem} → P${updated.priority ?? next}`, 'info');
  }

  async function requeue(id: string) {
    const created = await adminAutoresearch.requeueRun(id);
    if (created) adminToast.push(`Requeued ${created.problem}`, 'ok');
  }

  function budgetPct(used: number, cap: number): number {
    if (cap <= 0) return 0;
    return Math.min(100, Math.round((used / cap) * 100));
  }

  const onlineWorkersCount = $derived((ov?.workers ?? []).filter((w) => w.status === 'online').length);

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard?.writeText(text);
      copiedId = id;
      setTimeout(() => {
        if (copiedId === id) copiedId = null;
      }, 1800);
    } catch {
      copiedId = null;
    }
  }

  const RUN_FILTERS: ('' | AutoresearchRunStatus)[] = ['', 'queued', 'running', 'completed', 'failed', 'cancelled'];
  const SUBMISSION_FILTERS: (AutoresearchSubmissionStatus | '')[] = [
    'pending',
    'triaged',
    'queued',
    'resolved',
    'dismissed',
    '',
  ];
  const runsHasPrev = $derived(adminAutoresearch.runsMeta.offset > 0);
  const runsHasNext = $derived(
    adminAutoresearch.runsMeta.offset + adminAutoresearch.runs.length < adminAutoresearch.runsMeta.total,
  );
  const subsHasPrev = $derived(adminAutoresearch.submissionsMeta.offset > 0);
  const subsHasNext = $derived(
    adminAutoresearch.submissionsMeta.offset + adminAutoresearch.submissions.length <
      adminAutoresearch.submissionsMeta.total,
  );

  // Per-submission triage note & promote drafts
  let subNotes = $state<Record<string, string>>({});
  let subProblem = $state<Record<string, string>>({});
  let subPreset = $state<Record<string, string>>({});

  function noteFor(s: AutoresearchSubmission): string {
    return subNotes[s.id] ?? s.admin_notes ?? '';
  }

  function problemFor(s: AutoresearchSubmission): string {
    const picked = subProblem[s.id];
    if (picked) return picked;
    const matched = s.target.toUpperCase().match(/\bOP-(0[1-9]|1[0-2])\b/);
    if (matched) return matched[0];
    return ov?.config.default_problem ?? 'OP-07';
  }

  function presetFor(s: AutoresearchSubmission): string {
    return subPreset[s.id] ?? ov?.config.default_preset ?? 'openrouter-qwen-coder';
  }

  async function triageSub(s: AutoresearchSubmission, status: AutoresearchSubmissionStatus) {
    const updated = await adminAutoresearch.triageSubmission(s.id, {
      status,
      admin_notes: noteFor(s).trim(),
    });
    if (updated) {
      adminToast.push(`${copy.submissionStatuses[updated.status]}: ${updated.target.slice(0, 48)}`, 'info');
    }
  }

  async function promoteSub(s: AutoresearchSubmission) {
    const problem = problemFor(s);
    const preset = presetFor(s);
    const res = await adminAutoresearch.promoteSubmission(s.id, {
      problem,
      preset,
      priority: 15,
    });
    if (res) {
      adminToast.push(fillCopy(copy.submissionPromotedToast, { problem: res.run.problem }), 'ok');
    }
  }
</script>

<section class="ins ar-page" aria-labelledby="ar-title" data-testid="admin-autoresearch">
  <div class="ins-head ar-head">
    <h1 id="ar-title" class="ins-h1">{copy.title}</h1>
    <div class="ar-head-controls">
      <div class="ar-poll-group" role="group" aria-label={copy.autoRefreshLabel}>
        <span class="ar-subtle">{copy.autoRefreshLabel}:</span>
        {#each [[0, copy.autoRefreshOff], [5, '5s'], [10, '10s']] as [sec, lbl] (sec)}
          <button
            type="button"
            class="ins-btn"
            class:on={pollSeconds === sec}
            onclick={() => (pollSeconds = sec as 0 | 5 | 10)}
            data-testid={`ar-poll-${sec}`}
          >{lbl}</button>
        {/each}
      </div>
      <button
        type="button"
        class="ins-btn"
        onclick={() => {
          void adminAutoresearch.load().then(() => Promise.all([
            adminAutoresearch.loadQueueLanes(),
            adminAutoresearch.loadSubmissions(),
          ]));
        }}
        disabled={adminAutoresearch.loading}
        data-testid="ar-refresh"
      >{copy.refresh}</button>
    </div>
  </div>
  <p class="ar-lede">{copy.lede}</p>

  {#if adminAutoresearch.loadError}
    <div class="ins-banner" role="alert" data-testid="ar-load-error">
      {formatApiError(adminAutoresearch.loadError)}
    </div>
  {/if}

  {#if !ov}
    {#if adminAutoresearch.loading}<p class="ins-muted">{t('admin.loading')}</p>{/if}
  {:else}
    <!-- Master Kill Switch -->
    <div class="ins-panel ar-kill" class:ar-kill-on={ov.config.enabled} data-testid="ar-kill-card">
      <div class="ar-kill-row">
        <label class="ar-toggle">
          <input
            type="checkbox"
            role="switch"
            checked={ov.config.enabled}
            disabled={adminAutoresearch.savingConfig}
            onchange={(e) => adminAutoresearch.updateConfig({ enabled: e.currentTarget.checked })}
            data-testid="ar-kill-switch"
          />
          <span class="ar-toggle-title">{copy.killSwitchTitle}</span>
        </label>
        <span class="ar-pill" class:ok={ov.config.enabled} class:off={!ov.config.enabled} data-testid="ar-kill-state">
          {ov.config.enabled ? copy.killSwitchOn : copy.killSwitchOff}
        </span>
      </div>
      <p class="ar-help">{copy.killSwitchHelp}</p>
    </div>

    <!-- Spend & Activity KPIs -->
    <div class="ins-cards" data-testid="ar-kpis">
      <div class="ins-card">
        <span class="ins-card-value">{formatUsd(ov.summary.usd_today)}</span>
        <span class="ins-card-label">{copy.kpiSpendToday} / {formatUsd(ov.config.max_usd_per_day)}</span>
        <div class="ar-meter" aria-hidden="true"><div class="ar-meter-fill" style={`width:${budgetPct(ov.summary.usd_today, ov.config.max_usd_per_day)}%`}></div></div>
      </div>
      <div class="ins-card">
        <span class="ins-card-value">{formatUsd(ov.summary.usd_total)}</span>
        <span class="ins-card-label">{copy.kpiSpendTotal}</span>
      </div>
      <div class="ins-card">
        <span class="ins-card-value">{ov.summary.gpu_minutes_today.toFixed(1)}m</span>
        <span class="ins-card-label">{copy.kpiGpuToday} / {ov.config.max_gpu_minutes_per_day}m</span>
        <div class="ar-meter" aria-hidden="true"><div class="ar-meter-fill" style={`width:${budgetPct(ov.summary.gpu_minutes_today, ov.config.max_gpu_minutes_per_day)}%`}></div></div>
      </div>
      <div class="ins-card">
        <span class="ins-card-value">{ov.summary.proved_count} / {ov.summary.attempts_total}</span>
        <span class="ins-card-label">{copy.kpiProved}</span>
      </div>
      <div class="ins-card">
        <span class="ins-card-value">{ov.summary.queued_count} / {ov.summary.running_count}</span>
        <span class="ins-card-label">{copy.kpiQueue} · {onlineWorkersCount} online</span>
      </div>
      <div class="ins-card" data-testid="ar-kpi-submissions">
        <span class="ins-card-value">{ov.summary.pending_submissions_count ?? 0}</span>
        <span class="ins-card-label">{copy.kpiPendingSubmissions}</span>
      </div>
    </div>

    <!-- Daily Spend/Proof Charts & Model Cost-Effectiveness -->
    <AutoresearchCharts
      daily={ov.daily_series ?? []}
      breakdown={ov.model_breakdown ?? []}
      labels={copy}
    />

    <!-- Connected Worker Fleet -->
    <div class="ins-panel" data-testid="ar-fleet">
      <div class="ar-runs-head">
        <h2>{copy.fleetHeading} ({ov.workers?.length ?? 0})</h2>
        <span class="ar-pill" class:ok={onlineWorkersCount > 0} class:muted={onlineWorkersCount === 0}>
          {onlineWorkersCount} {copy.fleetOnline}
        </span>
      </div>
      {#if !ov.workers || ov.workers.length === 0}
        <p class="ar-help">{copy.fleetEmpty}</p>
      {:else}
        <div class="ar-fleet-grid">
          {#each ov.workers as w (w.worker_id)}
            <div class="ar-worker-card" data-testid={`ar-worker-${w.worker_id}`}>
              <div class="ar-key-top">
                <strong class="ins-mono">{w.worker_id}</strong>
                <span class="ar-pill" class:ok={w.status === 'online'} class:muted={w.status !== 'online'}>
                  {w.status === 'online' ? copy.fleetOnline : copy.fleetStale}
                </span>
              </div>
              <div class="ar-key-meta">
                {#if w.gpu}<span class="ins-tag accent">{w.gpu}</span>{/if}
                <span class="ins-tag">{fillCopy(copy.fleetSlots, { n: w.max_workers })}</span>
                <span class="ins-tag">{fillCopy(copy.fleetClaims, { n: w.claims_count })}</span>
                <span class="ar-subtle">{fillCopy(copy.fleetSeenAgo, { s: w.age_seconds })}</span>
              </div>
              {#if w.providers.length > 0}
                <div class="ar-key-meta">
                  {#each w.providers as prov (prov)}
                    <code class="ins-mono">{prov}</code>
                  {/each}
                </div>
              {/if}
            </div>
          {/each}
        </div>
      {/if}
    </div>

    <!-- Live Job Queue Board (Active / Claimed + Prioritized Pending Queue) -->
    <div class="ar-two-col" data-testid="ar-queue-board">
      <div class="ins-panel ar-lane" data-testid="ar-lane-running">
        <div class="ar-runs-head">
          <h2>{copy.queueActiveLane} ({adminAutoresearch.runningRuns.length})</h2>
        </div>
        {#if adminAutoresearch.runningRuns.length === 0}
          <p class="ins-muted">{copy.queueActiveEmpty}</p>
        {:else}
          <div class="ar-lane-list">
            {#each adminAutoresearch.runningRuns as r (r.id)}
              <div class="ar-job-card is-running" data-testid={`ar-active-${r.id}`}>
                <div class="ar-key-top">
                  <div>
                    <strong>{r.problem}</strong>
                    <code class="ins-mono"> · {r.preset}</code>
                  </div>
                  <button
                    type="button"
                    class="ins-btn ar-btn-danger"
                    disabled={Boolean(adminAutoresearch.cancellingIds[r.id])}
                    onclick={() => adminAutoresearch.cancelRun(r.id)}
                  >{copy.cancelRun}</button>
                </div>
                <div class="ar-key-meta">
                  {#if r.worker_id}<span class="ins-tag ok">{r.worker_id}</span>{/if}
                  {#if (r.workers ?? 1) > 1}<span class="ins-tag accent">{r.workers}×</span>{/if}
                  <span class="ar-subtle">{r.attempts} att · {formatUsd(r.usd_spent)} / {formatUsd(r.max_usd_per_run)}</span>
                  {#if r.last_heartbeat_at}
                    <span class="ar-subtle">HB {formatDateTime(r.last_heartbeat_at)}</span>
                  {/if}
                </div>
                {#if r.notes}<p class="ar-subtle">{r.notes}</p>{/if}
              </div>
            {/each}
          </div>
        {/if}
      </div>

      <div class="ins-panel ar-lane" data-testid="ar-lane-queued">
        <div class="ar-runs-head">
          <h2>{copy.queuePendingLane} ({adminAutoresearch.queuedRuns.length})</h2>
        </div>
        {#if adminAutoresearch.queuedRuns.length === 0}
          <p class="ins-muted">{copy.queuePendingEmpty}</p>
        {:else}
          <div class="ar-lane-list">
            {#each adminAutoresearch.queuedRuns as r, idx (r.id)}
              <div class="ar-job-card" data-testid={`ar-queued-${r.id}`}>
                <div class="ar-key-top">
                  <div>
                    <span class="ar-pos">#{idx + 1}</span>
                    <strong>{r.problem}</strong>
                    <code class="ins-mono"> · {r.preset}</code>
                  </div>
                  <div class="ar-job-btns">
                    <button
                      type="button"
                      class="ins-btn"
                      title={copy.priorityUp}
                      aria-label={copy.priorityUp}
                      disabled={Boolean(adminAutoresearch.busyRunIds[r.id])}
                      onclick={() => bumpPriority(r.id, r.priority ?? 0, 5)}
                      data-testid={`ar-prio-up-${r.id}`}
                    >▲</button>
                    <button
                      type="button"
                      class="ins-btn"
                      title={copy.priorityDown}
                      aria-label={copy.priorityDown}
                      disabled={Boolean(adminAutoresearch.busyRunIds[r.id])}
                      onclick={() => bumpPriority(r.id, r.priority ?? 0, -5)}
                      data-testid={`ar-prio-down-${r.id}`}
                    >▼</button>
                    <button
                      type="button"
                      class="ins-btn ar-btn-danger"
                      disabled={Boolean(adminAutoresearch.cancellingIds[r.id])}
                      onclick={() => adminAutoresearch.cancelRun(r.id)}
                    >{copy.cancelRun}</button>
                  </div>
                </div>
                <div class="ar-key-meta">
                  <span class="ins-tag accent">P{r.priority ?? 0}</span>
                  {#if (r.workers ?? 1) > 1}<span class="ins-tag">{r.workers}×</span>{/if}
                  {#if (r.max_retries ?? 0) > 0}<span class="ins-tag">retry {r.retry_count ?? 0}/{r.max_retries}</span>{/if}
                  {#if r.dry_run}<span class="ins-tag">{copy.dryRunTag}</span>{/if}
                  <span class="ar-subtle">cap {formatUsd(r.max_usd_per_run)}</span>
                </div>
                {#if r.notes}<p class="ar-subtle">{r.notes}</p>{/if}
              </div>
            {/each}
          </div>
        {/if}
      </div>
    </div>

    <!-- Community Engineer Reports & Audit Requests Inbox -->
    <div class="ins-panel ar-runs" data-testid="ar-submissions">
      <div class="ar-runs-head">
        <div>
          <h2>{copy.submissionsHeading} ({adminAutoresearch.submissionsMeta.total})</h2>
          <p class="ar-help">{copy.submissionsIntro}</p>
        </div>
        <div class="ar-filters" role="group" aria-label={copy.submissionsHeading}>
          {#each SUBMISSION_FILTERS as st (st)}
            <button
              type="button"
              class="ins-btn"
              class:on={adminAutoresearch.submissionStatusFilter === st}
              onclick={() => adminAutoresearch.loadSubmissions({ status: st, offset: 0 })}
              data-testid={`ar-sub-filter-${st || 'all'}`}
            >
              {st ? copy.submissionStatuses[st] : copy.submissionsFilterAll}
            </button>
          {/each}
        </div>
      </div>

      {#if adminAutoresearch.submissionsError}
        <p class="ar-err" role="alert">{formatApiError(adminAutoresearch.submissionsError)}</p>
      {/if}

      {#if adminAutoresearch.submissions.length === 0}
        <p class="ar-help" data-testid="ar-submissions-empty">{copy.submissionsEmpty}</p>
      {:else}
        <div class="ar-sub-list">
          {#each adminAutoresearch.submissions as sub (sub.id)}
            {@const busy = Boolean(adminAutoresearch.busySubmissionIds[sub.id])}
            <article class="ar-sub-card" data-testid={`ar-sub-${sub.id}`}>
              <div class="ar-key-top">
                <div class="ar-sub-title">
                  <span class="ins-tag accent">{copy.submissionCategories[sub.category]}</span>
                  <strong>{sub.target}</strong>
                </div>
                <div class="ar-key-meta">
                  <span class="ins-tag">{sub.locale.toUpperCase()}</span>
                  <span class="ar-pill" class:ok={sub.status === 'resolved' || sub.status === 'queued'} class:muted={sub.status === 'dismissed'}>
                    {copy.submissionStatuses[sub.status]}
                  </span>
                  <span class="ar-subtle">{formatDateTime(sub.inserted_at)}</span>
                </div>
              </div>

              {#if sub.inputs}
                <p class="ar-sub-detail"><strong>{copy.submissionInputsLabel}:</strong> {sub.inputs}</p>
              {/if}
              {#if sub.expected_vs_actual}
                <p class="ar-sub-detail"><strong>{copy.submissionExpectedLabel}:</strong> {sub.expected_vs_actual}</p>
              {/if}

              <div class="ar-key-meta">
                {#if sub.contact_email}
                  <span class="ar-subtle">
                    {copy.submissionContactLabel}: <code class="ins-mono">{sub.contact_email}</code>
                  </span>
                {/if}
                {#if sub.linked_run}
                  <span class="ins-tag accent">
                    {fillCopy(copy.submissionLinkedRun, {
                      problem: sub.linked_run.problem,
                      status: copy.statuses[sub.linked_run.status] ?? sub.linked_run.status,
                    })}
                  </span>
                {/if}
              </div>

              <div class="ar-sub-controls">
                <input
                  type="text"
                  class="ins-input ar-sub-note-input"
                  maxlength="1000"
                  aria-label={copy.submissionNotesLabel}
                  placeholder={copy.submissionNotesPlaceholder}
                  value={noteFor(sub)}
                  oninput={(e) => (subNotes = { ...subNotes, [sub.id]: e.currentTarget.value })}
                  disabled={busy}
                  data-testid={`ar-sub-note-${sub.id}`}
                />

                <div class="ar-job-btns">
                  {#if sub.status !== 'triaged'}
                    <button
                      type="button"
                      class="ins-btn"
                      disabled={busy}
                      onclick={() => triageSub(sub, 'triaged')}
                      data-testid={`ar-sub-triage-${sub.id}`}
                    >{copy.submissionMarkTriaged}</button>
                  {/if}
                  {#if sub.status !== 'resolved'}
                    <button
                      type="button"
                      class="ins-btn"
                      disabled={busy}
                      onclick={() => triageSub(sub, 'resolved')}
                      data-testid={`ar-sub-resolve-${sub.id}`}
                    >{copy.submissionMarkResolved}</button>
                  {/if}
                  {#if sub.status !== 'dismissed'}
                    <button
                      type="button"
                      class="ins-btn ar-btn-danger"
                      disabled={busy}
                      onclick={() => triageSub(sub, 'dismissed')}
                      data-testid={`ar-sub-dismiss-${sub.id}`}
                    >{copy.submissionDismiss}</button>
                  {/if}
                </div>
              </div>

              {#if !sub.linked_run_id && sub.status !== 'dismissed'}
                <div class="ar-sub-promote">
                  <select
                    class="ins-select"
                    aria-label={copy.submissionPromoteProblem}
                    value={problemFor(sub)}
                    onchange={(e) => (subProblem = { ...subProblem, [sub.id]: e.currentTarget.value })}
                    disabled={busy}
                    data-testid={`ar-sub-problem-${sub.id}`}
                  >
                    {#each ov.problems as pid (pid)}
                      <option value={pid}>{pid}</option>
                    {/each}
                  </select>
                  <select
                    class="ins-select"
                    aria-label={copy.submissionPromotePreset}
                    value={presetFor(sub)}
                    onchange={(e) => (subPreset = { ...subPreset, [sub.id]: e.currentTarget.value })}
                    disabled={busy}
                    data-testid={`ar-sub-preset-${sub.id}`}
                  >
                    {#each ov.presets as p (p.name)}
                      <option value={p.name}>{p.name}</option>
                    {/each}
                  </select>
                  <button
                    type="button"
                    class="ins-btn ar-btn-primary"
                    disabled={busy || !ov.config.enabled}
                    onclick={() => promoteSub(sub)}
                    data-testid={`ar-sub-promote-${sub.id}`}
                  >{copy.submissionPromoteBtn}</button>
                </div>
              {/if}
            </article>
          {/each}
        </div>

        {#if subsHasPrev || subsHasNext}
          <div class="ins-pager" data-testid="ar-submissions-pager">
            <button
              type="button"
              class="ins-btn"
              disabled={!subsHasPrev || adminAutoresearch.submissionsLoading}
              onclick={() =>
                adminAutoresearch.loadSubmissions({
                  offset: Math.max(0, adminAutoresearch.submissionsMeta.offset - adminAutoresearch.submissionsMeta.limit),
                })}
            >{copy.prev}</button>
            <span>
              {adminAutoresearch.submissionsMeta.offset + 1}–{adminAutoresearch.submissionsMeta.offset + adminAutoresearch.submissions.length} / {adminAutoresearch.submissionsMeta.total}
            </span>
            <button
              type="button"
              class="ins-btn"
              disabled={!subsHasNext || adminAutoresearch.submissionsLoading}
              onclick={() =>
                adminAutoresearch.loadSubmissions({
                  offset: adminAutoresearch.submissionsMeta.offset + adminAutoresearch.submissionsMeta.limit,
                })}
            >{copy.next}</button>
          </div>
        {/if}
      {/if}
    </div>

    <!-- Encrypted Provider Keys Vault -->
    <div class="ins-panel" data-testid="ar-keys">
      <h2>{copy.keysHeading}</h2>
      <p class="ar-help">{copy.keysIntro}</p>
      <div class="ar-key-grid">
        {#each ov.keys as k (k.provider)}
          {@const meta = copy.providers[k.provider]}
          {@const busy = adminAutoresearch.busyKey[k.provider]}
          {@const err = adminAutoresearch.keyErrors[k.provider]}
          {@const verify = adminAutoresearch.verifyResults[k.provider]}
          <div class="ar-key-card" data-testid={`ar-key-${k.provider}`}>
            <div class="ar-key-top">
              <div>
                <div class="ar-key-name">{meta.name}</div>
                <code class="ar-env">{k.env_var}</code>
              </div>
              <span
                class="ar-pill"
                class:ok={k.source === 'db'}
                class:accent={k.source === 'env'}
                class:muted={k.source === 'none'}
                data-testid={`ar-key-source-${k.provider}`}
              >
                {k.source === 'db' ? copy.keySourceDb : k.source === 'env' ? copy.keySourceEnv : copy.keySourceNone}
              </span>
            </div>
            <p class="ar-help">{meta.desc}</p>

            {#if k.configured}
              <div class="ar-key-meta">
                {#if k.hint}<code class="ar-hint" data-testid={`ar-key-hint-${k.provider}`}>{k.hint}</code>{/if}
                {#if k.updated_at && k.updated_by}
                  <span class="ar-subtle">
                    {fillCopy(copy.keyUpdated, { when: formatDateTime(k.updated_at), who: k.updated_by })}
                  </span>
                {/if}
              </div>
            {/if}

            <form
              class="ar-key-form"
              onsubmit={(e) => {
                e.preventDefault();
                void saveKey(k.provider);
              }}
            >
              <input
                type="password"
                class="ins-input ar-key-input"
                autocomplete="off"
                spellcheck="false"
                placeholder={copy.keyPlaceholder}
                value={keyDrafts[k.provider]}
                oninput={(e) => (keyDrafts = { ...keyDrafts, [k.provider]: e.currentTarget.value })}
                disabled={Boolean(busy)}
                data-testid={`ar-key-input-${k.provider}`}
              />
              <button
                type="submit"
                class="ins-btn ar-btn-primary"
                disabled={Boolean(busy) || !keyDrafts[k.provider].trim()}
                data-testid={`ar-key-save-${k.provider}`}
              >
                {k.source === 'db' ? copy.keyRotate : copy.keySave}
              </button>
              {#if k.verifiable && k.configured}
                <button
                  type="button"
                  class="ins-btn"
                  disabled={Boolean(busy)}
                  onclick={() => adminAutoresearch.verifyKey(k.provider)}
                  data-testid={`ar-key-verify-${k.provider}`}
                >
                  {busy === 'verify' ? copy.keyTesting : copy.keyTest}
                </button>
              {/if}
              {#if k.source === 'db'}
                <button
                  type="button"
                  class="ins-btn ar-btn-danger"
                  disabled={Boolean(busy)}
                  onclick={() => adminAutoresearch.clearKey(k.provider)}
                  data-testid={`ar-key-clear-${k.provider}`}
                >
                  {copy.keyClear}
                </button>
              {/if}
            </form>

            {#if verify}
              <p
                class="ar-verify"
                class:ok={verify.ok}
                class:err={!verify.ok}
                role="status"
                data-testid={`ar-key-verify-result-${k.provider}`}
              >
                {verify.detail}
              </p>
            {/if}
            {#if err}
              <p class="ar-err" role="alert">{formatApiError(err)}</p>
            {/if}
          </div>
        {/each}
      </div>
    </div>

    <!-- Defaults & Hard Spend Guardrails -->
    {#if cfgDraft}
      <form class="ins-panel ar-form" onsubmit={saveGuardrails} data-testid="ar-config">
        <h2>{copy.configHeading}</h2>
        <p class="ar-help">{copy.configIntro}</p>

        <div class="ar-fields">
          <label class="ar-field">
            <span>{copy.defaultPreset}</span>
            <select class="ins-select" bind:value={cfgDraft.default_preset} disabled={adminAutoresearch.savingConfig}>
              {#each ov.presets as p (p.name)}
                <option value={p.name}>{p.name} ({p.provider})</option>
              {/each}
            </select>
          </label>
          <label class="ar-field">
            <span>{copy.defaultProblem}</span>
            <select class="ins-select" bind:value={cfgDraft.default_problem} disabled={adminAutoresearch.savingConfig}>
              {#each ov.problems as pid (pid)}
                <option value={pid}>{pid}</option>
              {/each}
            </select>
          </label>
          <label class="ar-field">
            <span>{copy.modelOverride}</span>
            <input
              type="text"
              class="ins-input"
              placeholder={copy.modelOverridePlaceholder}
              bind:value={cfgDraft.model_override}
              disabled={adminAutoresearch.savingConfig}
            />
          </label>
          <label class="ar-field">
            <span>{copy.baseUrlOverride}</span>
            <input
              type="text"
              class="ins-input"
              placeholder={copy.baseUrlOverridePlaceholder}
              bind:value={cfgDraft.base_url_override}
              disabled={adminAutoresearch.savingConfig}
            />
          </label>
          <label class="ar-field">
            <span>{copy.maxUsdRun}</span>
            <input
              type="number"
              class="ins-input"
              min="0.05"
              max="500"
              step="0.05"
              bind:value={cfgDraft.max_usd_per_run}
              disabled={adminAutoresearch.savingConfig}
              data-testid="ar-max-usd-run"
            />
          </label>
          <label class="ar-field">
            <span>{copy.maxUsdDay}</span>
            <input
              type="number"
              class="ins-input"
              min="0.05"
              max="2000"
              step="0.05"
              bind:value={cfgDraft.max_usd_per_day}
              disabled={adminAutoresearch.savingConfig}
              data-testid="ar-max-usd-day"
            />
          </label>
          <label class="ar-field">
            <span>{copy.maxGpuMinDay}</span>
            <input
              type="number"
              class="ins-input"
              min="1"
              max="1440"
              step="1"
              bind:value={cfgDraft.max_gpu_minutes_per_day}
              disabled={adminAutoresearch.savingConfig}
            />
          </label>
          <label class="ar-field">
            <span>{copy.maxAttempts}</span>
            <input
              type="number"
              class="ins-input"
              min="1"
              max="200"
              step="1"
              bind:value={cfgDraft.max_attempts_per_problem}
              disabled={adminAutoresearch.savingConfig}
            />
          </label>
          <label class="ar-field">
            <span>{copy.rounds}</span>
            <input
              type="number"
              class="ins-input"
              min="1"
              max="20"
              step="1"
              bind:value={cfgDraft.rounds}
              disabled={adminAutoresearch.savingConfig}
            />
          </label>
          <label class="ar-field">
            <span>{copy.samplesPerRound}</span>
            <input
              type="number"
              class="ins-input"
              min="1"
              max="16"
              step="1"
              bind:value={cfgDraft.samples_per_round}
              disabled={adminAutoresearch.savingConfig}
            />
          </label>
          <label class="ar-field">
            <span>{copy.leanTimeout}</span>
            <input
              type="number"
              class="ins-input"
              min="15"
              max="600"
              step="1"
              bind:value={cfgDraft.lean_timeout_s}
              disabled={adminAutoresearch.savingConfig}
            />
          </label>
        </div>

        <label class="ar-check">
          <input type="checkbox" bind:checked={cfgDraft.forward_hf_token} disabled={adminAutoresearch.savingConfig} />
          <span>{copy.forwardHfToken}</span>
        </label>
        <p class="ar-help">{copy.forwardHfHelp}</p>

        <div class="ar-actions">
          <button
            type="submit"
            class="ins-btn ar-btn-primary"
            disabled={adminAutoresearch.savingConfig}
            data-testid="ar-save-config"
          >
            {adminAutoresearch.savingConfig ? copy.saving : copy.saveConfig}
          </button>
          {#if adminAutoresearch.configError}
            <span class="ar-err" role="alert" data-testid="ar-config-error">
              {formatApiError(adminAutoresearch.configError)}
            </span>
          {:else if adminAutoresearch.configSavedAt}
            <span class="ar-ok" role="status" data-testid="ar-config-saved">{copy.saved}</span>
          {/if}
        </div>
      </form>
    {/if}

    <!-- Launch Run & Worker / CLI Bridge -->
    <div class="ar-two-col" data-testid="ar-launch">
      <form class="ins-panel ar-form" onsubmit={queueRun}>
        <h2>{copy.launchHeading}</h2>
        <p class="ar-help">{copy.launchIntro}</p>

        <label class="ar-field">
          <span>{copy.launchPreset}</span>
          <select class="ins-select" bind:value={launchPreset} data-testid="ar-launch-preset">
            {#each ov.presets as p (p.name)}
              <option value={p.name}>{p.name} — {p.cost_label}</option>
            {/each}
          </select>
        </label>

        {#if selectedPreset}
          <p class="ar-subtle"><code>{selectedPreset.model}</code> · {selectedPreset.cost_label}</p>
        {/if}

        <label class="ar-field">
          <span>{copy.launchProblem}</span>
          <select class="ins-select" bind:value={launchProblem} data-testid="ar-launch-problem">
            {#each ov.problems as pid (pid)}
              <option value={pid}>{pid}</option>
            {/each}
          </select>
        </label>

        <div class="ar-fields">
          <label class="ar-field">
            <span>{copy.queuePriorityLabel}</span>
            <input class="ins-input" type="number" min="-10" max="100" step="1" bind:value={launchPriority} data-testid="ar-launch-priority" />
          </label>
          <label class="ar-field">
            <span>{copy.queueWorkersLabel}</span>
            <input class="ins-input" type="number" min="1" max="8" step="1" bind:value={launchWorkers} data-testid="ar-launch-workers" />
          </label>
          <label class="ar-field">
            <span>{copy.queueRetriesLabel}</span>
            <input class="ins-input" type="number" min="0" max="5" step="1" bind:value={launchRetries} data-testid="ar-launch-retries" />
          </label>
        </div>

        <label class="ar-field">
          <span>{copy.queueNotesLabel}</span>
          <input class="ins-input" type="text" maxlength="500" placeholder={copy.queueNotesPlaceholder} bind:value={launchNotes} data-testid="ar-launch-notes" />
        </label>

        <label class="ar-check">
          <input type="checkbox" bind:checked={launchDryRun} data-testid="ar-launch-dry-run" />
          <span>{copy.launchDryRun}</span>
        </label>
        <p class="ar-help">{copy.launchDryRunHelp}</p>

        {#if !launchDryRun && !ov.config.enabled}
          <p class="ar-warn" data-testid="ar-launch-off-hint">{copy.launchDisabledHint}</p>
        {:else if !launchDryRun && requiredKeyStatus && !requiredKeyStatus.configured}
          <p class="ar-warn" data-testid="ar-launch-key-hint">
            {fillCopy(copy.launchMissingKey, { env: requiredKeyStatus.env_var })}
          </p>
        {/if}

        <div class="ar-actions">
          <button
            type="submit"
            class="ins-btn ar-btn-primary"
            disabled={!canQueueRun}
            data-testid="ar-launch-submit"
          >
            {copy.launchButton}
          </button>
          <button
            type="button"
            class="ins-btn"
            disabled={!canQueueRun}
            onclick={queueAllRemaining}
            data-testid="ar-launch-batch"
          >
            {adminAutoresearch.batchBusy ? copy.queueBatchRunning : copy.queueBatchBtn}
          </button>
          {#if adminAutoresearch.enqueueError}
            <span class="ar-err" role="alert">{formatApiError(adminAutoresearch.enqueueError)}</span>
          {/if}
        </div>
      </form>

      <div class="ins-panel ar-form" data-testid="ar-worker">
        <div class="ar-key-top">
          <h2>{copy.workerHeading}</h2>
          <span class="ar-pill" class:ok={ov.worker.configured} class:muted={!ov.worker.configured}>
            {ov.worker.configured ? `${ov.worker.source === 'db' ? copy.keySourceDb : copy.keySourceEnv} ${ov.worker.hint ?? ''}`.trim() : copy.keySourceNone}
          </span>
        </div>
        <p class="ar-help">{copy.workerIntro}</p>

        <div class="ar-actions">
          <button
            type="button"
            class="ins-btn ar-btn-primary"
            disabled={adminAutoresearch.workerBusy}
            onclick={() => adminAutoresearch.generateWorkerToken()}
            data-testid="ar-worker-generate"
          >
            {ov.worker.configured ? copy.workerRotate : copy.workerGenerate}
          </button>
          {#if ov.worker.source === 'db'}
            <button
              type="button"
              class="ins-btn ar-btn-danger"
              disabled={adminAutoresearch.workerBusy}
              onclick={() => adminAutoresearch.revokeWorkerToken()}
              data-testid="ar-worker-revoke"
            >
              {copy.workerRevoke}
            </button>
          {/if}
        </div>

        {#if adminAutoresearch.workerError}
          <p class="ar-err" role="alert">{formatApiError(adminAutoresearch.workerError)}</p>
        {/if}

        {#if adminAutoresearch.mintedWorkerToken}
          <div class="ar-minted" data-testid="ar-worker-minted">
            <p class="ar-help">{copy.workerOnceNotice}</p>
            <div class="ar-cmd-row">
              <code>{adminAutoresearch.mintedWorkerToken}</code>
              <button
                type="button"
                class="ins-btn"
                onclick={() => copyText('token', adminAutoresearch.mintedWorkerToken ?? '')}
              >
                {copiedId === 'token' ? copy.workerCopied : copy.workerCopy}
              </button>
              <button type="button" class="ins-btn" onclick={() => adminAutoresearch.dismissMintedToken()}>
                {copy.workerDismiss}
              </button>
            </div>
          </div>
        {/if}

        <div class="ar-cmd-block">
          <div class="ar-cmd-head">
            <span>{copy.workerCmdLabel}</span>
            <button type="button" class="ins-btn" onclick={() => copyText('worker-cmd', workerCommand)}>
              {copiedId === 'worker-cmd' ? copy.workerCopied : copy.workerCopy}
            </button>
          </div>
          <pre class="ar-pre">{workerCommand}</pre>
        </div>

        <div class="ar-cmd-block">
          <div class="ar-cmd-head">
            <span>{copy.gpuWorkerCmdLabel}</span>
            <button type="button" class="ins-btn" onclick={() => copyText('gpu-worker-cmd', gpuWorkerCommand)}>
              {copiedId === 'gpu-worker-cmd' ? copy.workerCopied : copy.workerCopy}
            </button>
          </div>
          <pre class="ar-pre">{gpuWorkerCommand}</pre>
        </div>

        <div class="ar-cmd-block">
          <div class="ar-cmd-head">
            <span>{copy.cliCmdLabel}</span>
            <button type="button" class="ins-btn" onclick={() => copyText('cli-cmd', cliCommand)}>
              {copiedId === 'cli-cmd' ? copy.workerCopied : copy.workerCopy}
            </button>
          </div>
          <pre class="ar-pre">{cliCommand}</pre>
        </div>
      </div>
    </div>

    <!-- Runs Ledger -->
    <div class="ins-panel ar-runs" data-testid="ar-runs">
      <div class="ar-runs-head">
        <h2>{copy.runsHeading} ({adminAutoresearch.runsMeta.total})</h2>
        <div class="ins-toolbar">
          {#each RUN_FILTERS as f (f || 'all')}
            <button
              type="button"
              class="ins-btn"
              class:on={adminAutoresearch.runStatusFilter === f}
              onclick={() => adminAutoresearch.loadRuns({ status: f, offset: 0 })}
            >
              {f === '' ? copy.runsFilterAll : copy.statuses[f]}
            </button>
          {/each}
        </div>
      </div>

      {#if adminAutoresearch.runsError}
        <div class="ins-banner" role="alert">{formatApiError(adminAutoresearch.runsError)}</div>
      {/if}

      {#if adminAutoresearch.runs.length === 0}
        <p class="ins-muted">{copy.runsEmpty}</p>
      {:else}
        <div class="ins-table-wrap">
          <table class="ins-table">
            <thead>
              <tr>
                <th>{copy.colStatus}</th>
                <th>{copy.colPreset}</th>
                <th>{copy.colProblem}</th>
                <th class="num">{copy.colSpend}</th>
                <th class="num">{copy.colGpu}</th>
                <th class="num">{copy.colAttempts}</th>
                <th>{copy.colOutcome}</th>
                <th>{copy.colBy}</th>
                <th>{copy.colWhen}</th>
                <th>{copy.colAction}</th>
              </tr>
            </thead>
            <tbody>
              {#each adminAutoresearch.runs as r (r.id)}
                <tr data-testid={`ar-run-${r.id}`}>
                  <td>
                    <span
                      class="ar-pill"
                      class:ok={r.status === 'completed' && r.proved}
                      class:accent={r.status === 'running' || r.status === 'queued'}
                      class:off={r.status === 'failed' || r.status === 'cancelled'}
                    >{copy.statuses[r.status]}</span>
                    {#if r.dry_run}<span class="ins-tag">{copy.dryRunTag}</span>{/if}
                  </td>
                  <td><code class="ins-mono">{r.preset}</code></td>
                  <td><strong>{r.problem}</strong></td>
                  <td class="num">{formatUsd(r.usd_spent)} / {formatUsd(r.max_usd_per_run)}</td>
                  <td class="num">{r.gpu_minutes.toFixed(1)}</td>
                  <td class="num">{r.attempts}</td>
                  <td>
                    {#if r.proved}<span class="ar-pill ok">{copy.provedTag}</span>{/if}
                    {#if r.stop_reason && !(r.proved && r.stop_reason === 'proved')}<span class="ar-subtle">{r.stop_reason}</span>{/if}
                    {#if r.error_message}<div class="ar-err">{r.error_message}</div>{/if}
                  </td>
                  <td class="ar-subtle">{r.requested_by?.email ?? '—'}</td>
                  <td class="ar-subtle">{formatDateTime(r.inserted_at)}</td>
                  <td>
                    <div class="ar-row-actions">
                      {#if r.status === 'queued' || r.status === 'running'}
                        <button
                          type="button"
                          class="ins-btn ar-btn-danger"
                          disabled={Boolean(adminAutoresearch.cancellingIds[r.id])}
                          onclick={() => adminAutoresearch.cancelRun(r.id)}
                          data-testid={`ar-cancel-${r.id}`}
                        >
                          {copy.cancelRun}
                        </button>
                      {/if}
                      {#if r.status === 'failed' || r.status === 'cancelled'}
                        <button
                          type="button"
                          class="ins-btn"
                          disabled={Boolean(adminAutoresearch.busyRunIds[r.id])}
                          onclick={() => requeue(r.id)}
                          data-testid={`ar-requeue-${r.id}`}
                        >
                          {copy.requeueRun}
                        </button>
                      {/if}
                      {#if r.proved || r.has_proof}
                        <button
                          type="button"
                          class="ins-btn"
                          onclick={() => adminAutoresearch.loadProof(r.id)}
                          data-testid={`ar-proof-${r.id}`}
                        >
                          {copy.viewProof}
                        </button>
                      {/if}
                      {#if r.status === 'completed' && !r.proved && !r.has_proof}
                        <span class="ar-subtle">—</span>
                      {/if}
                    </div>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>

        {#if runsHasPrev || runsHasNext}
          <div class="ins-pager">
            <button
              type="button"
              class="ins-btn"
              disabled={!runsHasPrev || adminAutoresearch.runsLoading}
              onclick={() =>
                adminAutoresearch.loadRuns({
                  offset: Math.max(0, adminAutoresearch.runsMeta.offset - adminAutoresearch.runsMeta.limit),
                })}
            >{copy.prev}</button>
            <span>
              {adminAutoresearch.runsMeta.offset + 1}–{adminAutoresearch.runsMeta.offset + adminAutoresearch.runs.length} / {adminAutoresearch.runsMeta.total}
            </span>
            <button
              type="button"
              class="ins-btn"
              disabled={!runsHasNext || adminAutoresearch.runsLoading}
              onclick={() =>
                adminAutoresearch.loadRuns({
                  offset: adminAutoresearch.runsMeta.offset + adminAutoresearch.runsMeta.limit,
                })}
            >{copy.next}</button>
          </div>
        {/if}
      {/if}
    </div>
  {/if}
  <AutoresearchProofModal
    proof={adminAutoresearch.inspectingProof}
    onClose={() => adminAutoresearch.closeProof()}
    labels={copy}
  />
</section>

<style>
  .ar-page { gap: 16px; min-width: 0; }
  .ar-page :global(.ins-panel) { min-width: 0; }
  .ar-head { justify-content: space-between; align-items: center; }
  .ar-lede { margin: -8px 0 0; font-size: 0.8rem; line-height: 1.5; color: var(--st-text-2); max-width: 85ch; }
  .ar-help { margin: 0; font-size: 0.76rem; line-height: 1.48; color: var(--st-text-2); }
  .ar-subtle { font-size: 0.72rem; color: var(--st-text-2); }
  .ar-err { margin: 4px 0 0; font-size: 0.74rem; color: var(--st-danger); }
  .ar-ok { font-size: 0.76rem; color: var(--st-ok); font-weight: 600; }
  .ar-warn {
    margin: 0;
    padding: 7px 10px;
    border-left: 2px solid var(--st-warn, var(--st-accent));
    background: color-mix(in srgb, var(--st-warn, var(--st-accent)) 12%, transparent);
    font-size: 0.76rem;
    color: var(--st-text);
  }

  .ar-kill { display: flex; flex-direction: column; gap: 6px; border-left: 3px solid var(--st-danger); }
  .ar-kill-on { border-left-color: var(--st-ok); }
  .ar-kill-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .ar-toggle { display: flex; align-items: center; gap: 10px; cursor: pointer; }
  .ar-toggle input { width: 17px; height: 17px; accent-color: var(--st-accent); }
  .ar-toggle-title { font-size: 0.92rem; font-weight: 600; color: var(--st-text); }

  .ar-pill {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 999px;
    border: 1px solid var(--st-hair-strong);
    font-size: 0.66rem;
    font-weight: 600;
    color: var(--st-text-2);
    white-space: nowrap;
  }
  .ar-pill.ok {
    border-color: color-mix(in srgb, var(--st-ok) 55%, transparent);
    background: color-mix(in srgb, var(--st-ok) 14%, transparent);
    color: var(--st-ok);
  }
  .ar-pill.off {
    border-color: color-mix(in srgb, var(--st-danger) 55%, transparent);
    background: var(--st-danger-bg);
    color: var(--st-danger);
  }
  .ar-pill.accent {
    border-color: color-mix(in srgb, var(--st-accent) 55%, transparent);
    background: color-mix(in srgb, var(--st-accent) 12%, transparent);
    color: var(--st-text);
  }
  .ar-pill.muted { color: var(--st-text-2); }

  .ar-key-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 10px; }
  .ar-key-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
  }
  .ar-key-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
  .ar-key-name { font-size: 0.84rem; font-weight: 600; color: var(--st-text); }
  .ar-env, .ar-hint {
    font-family: var(--st-mono);
    font-size: 0.68rem;
    color: var(--st-text-2);
  }
  .ar-hint {
    padding: 2px 6px;
    border-radius: 3px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair);
    color: var(--st-text);
  }
  .ar-key-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .ar-key-form { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .ar-key-input { flex: 1 1 170px; background: var(--st-surface); }

  .ar-btn-primary {
    background: var(--st-accent-fill);
    border-color: var(--st-accent-fill);
    color: var(--st-text-on-accent);
    font-weight: 600;
  }
  .ar-btn-primary:hover:not(:disabled) { opacity: 0.92; background: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .ar-btn-danger { border-color: color-mix(in srgb, var(--st-danger) 50%, transparent); color: var(--st-danger); }
  .ar-btn-danger:hover:not(:disabled) { background: var(--st-danger-bg); color: var(--st-danger); }

  .ar-verify {
    margin: 0;
    padding: 6px 8px;
    border-radius: 3px;
    font-size: 0.74rem;
    border-left: 2px solid var(--st-hair-strong);
    background: var(--st-surface);
  }
  .ar-verify.ok { border-left-color: var(--st-ok); color: var(--st-ok); }
  .ar-verify.err { border-left-color: var(--st-danger); color: var(--st-danger); }

  .ar-form { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .ar-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; }
  .ar-field { display: flex; flex-direction: column; gap: 4px; font-size: 0.74rem; color: var(--st-text-2); min-width: 0; }
  .ar-field span { font-weight: 600; color: var(--st-text); }
  .ar-field :global(.ins-input),
  .ar-field :global(.ins-select) { width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box; flex: 0 0 auto; }
  .ar-check { display: flex; align-items: center; gap: 8px; font-size: 0.8rem; color: var(--st-text); cursor: pointer; }
  .ar-check input { width: 15px; height: 15px; accent-color: var(--st-accent); }
  .ar-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }

  .ar-two-col { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 14px; }

  .ar-minted {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px;
    background: color-mix(in srgb, var(--st-ok) 10%, transparent);
    border: 1px solid color-mix(in srgb, var(--st-ok) 45%, transparent);
    border-radius: var(--st-radius);
  }
  .ar-cmd-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .ar-cmd-row code {
    flex: 1 1 200px;
    font-family: var(--st-mono);
    font-size: 0.7rem;
    padding: 5px 8px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair);
    border-radius: 3px;
    word-break: break-all;
    color: var(--st-text);
  }
  .ar-cmd-block { display: flex; flex-direction: column; gap: 4px; }
  .ar-cmd-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 0.74rem; font-weight: 600; color: var(--st-text); }
  .ar-pre {
    margin: 0;
    padding: 8px 10px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    font-family: var(--st-mono);
    font-size: 0.68rem;
    line-height: 1.5;
    color: var(--st-text);
    overflow-x: auto;
    white-space: pre-wrap;
    word-break: break-all;
  }

  .ar-runs { display: flex; flex-direction: column; gap: 10px; }
  .ar-runs-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
  .ar-runs-head h2 { margin: 0; }

  .ar-head-controls { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .ar-poll-group { display: inline-flex; align-items: center; gap: 4px; }
  .ar-meter { height: 4px; width: 100%; border-radius: 999px; background: var(--st-surface-2); overflow: hidden; margin-top: 4px; }
  .ar-meter-fill { height: 100%; background: var(--st-accent); border-radius: 999px; }

  .ar-fleet-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 10px; margin-top: 10px; }
  .ar-worker-card {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 12px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
  }
  .ar-lane { display: flex; flex-direction: column; gap: 10px; }
  .ar-lane-list { display: flex; flex-direction: column; gap: 8px; }
  .ar-job-card {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 12px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-left: 3px solid var(--st-accent);
    border-radius: var(--st-radius);
  }
  .ar-job-card.is-running { border-left-color: var(--st-ok); }
  .ar-pos {
    display: inline-block;
    margin-right: 6px;
    font-family: var(--st-mono);
    font-size: 0.74rem;
    font-weight: 700;
    color: var(--st-accent);
  }
  .ar-job-btns, .ar-row-actions { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }

  .ar-sub-list { display: flex; flex-direction: column; gap: 10px; }
  .ar-sub-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 14px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
  }
  .ar-sub-title { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .ar-sub-detail { margin: 0; font-size: 0.78rem; line-height: 1.48; color: var(--st-text); white-space: pre-wrap; }
  .ar-sub-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .ar-sub-note-input { flex: 1 1 220px; min-width: 180px; }
  .ar-sub-promote { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding-top: 6px; border-top: 1px solid var(--st-hair); }

  @media (max-width: 720px) {
    .ar-key-grid, .ar-two-col { grid-template-columns: 1fr; }
  }
</style>
