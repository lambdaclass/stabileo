<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { i18n, t } from '../lib/i18n';
  import { API_URL, ApiError } from '../lib/api/client';
  import type {
    AutoresearchConfig,
    AutoresearchKeyStatus,
    AutoresearchProviderId,
    AutoresearchRunStatus,
  } from '../lib/api/admin';
  import { adminAutoresearch } from './admin-autoresearch.svelte';
  import { autoresearchCopy, fillCopy } from './autoresearch-copy';
  import { adminErrorText } from './error-text';
  import { formatDateTime } from './format';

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

  // Run launcher state
  let launchPreset = $state('openrouter-qwen-coder');
  let launchProblem = $state('OP-07');
  let launchDryRun = $state(false);
  let launchInit = false;

  $effect(() => {
    if (ov && !launchInit) {
      launchPreset = ov.config.default_preset;
      launchProblem = ov.config.default_problem;
      launchInit = true;
    }
  });

  let copiedId = $state<string | null>(null);

  onMount(() => {
    void adminAutoresearch.load();
  });

  onDestroy(() => {
    adminAutoresearch.dismissMintedToken();
  });

  const selectedPreset = $derived(ov?.presets.find((p) => p.name === launchPreset) ?? null);
  const requiredKeyStatus = $derived.by<AutoresearchKeyStatus | null>(() => {
    if (!ov || !selectedPreset?.required_key) return null;
    return ov.keys.find((k) => k.provider === selectedPreset.required_key) ?? null;
  });

  const canQueueRun = $derived.by(() => {
    if (!ov || adminAutoresearch.enqueueing) return false;
    if (launchDryRun) return true;
    if (!ov.config.enabled) return false;
    if (requiredKeyStatus && !requiredKeyStatus.configured) return false;
    return true;
  });

  const resolvedApiUrl = $derived(API_URL || (typeof location !== 'undefined' ? location.origin : 'https://api.stabileo.com'));

  const workerCommand = $derived(
    `export AUTORESEARCH_WORKER_TOKEN="${adminAutoresearch.mintedWorkerToken ?? '<paste-token-here>'}"\ncd lean && python3 -m tools.autoresearch worker --api-url ${resolvedApiUrl} --poll-interval 10`,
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
    await adminAutoresearch.enqueueRun({
      preset: launchPreset,
      problem: launchProblem,
      dry_run: launchDryRun,
    });
  }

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
  const runsHasPrev = $derived(adminAutoresearch.runsMeta.offset > 0);
  const runsHasNext = $derived(
    adminAutoresearch.runsMeta.offset + adminAutoresearch.runs.length < adminAutoresearch.runsMeta.total,
  );
</script>

<section class="ins ar-page" aria-labelledby="ar-title" data-testid="admin-autoresearch">
  <div class="ins-head ar-head">
    <h1 id="ar-title" class="ins-h1">{copy.title}</h1>
    <button
      type="button"
      class="ins-btn"
      onclick={() => adminAutoresearch.load()}
      disabled={adminAutoresearch.loading}
      data-testid="ar-refresh"
    >{copy.refresh}</button>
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
      </div>
      <div class="ins-card">
        <span class="ins-card-value">{formatUsd(ov.summary.usd_total)}</span>
        <span class="ins-card-label">{copy.kpiSpendTotal}</span>
      </div>
      <div class="ins-card">
        <span class="ins-card-value">{ov.summary.gpu_minutes_today.toFixed(1)}m</span>
        <span class="ins-card-label">{copy.kpiGpuToday} / {ov.config.max_gpu_minutes_per_day}m</span>
      </div>
      <div class="ins-card">
        <span class="ins-card-value">{ov.summary.proved_count} / {ov.summary.attempts_total}</span>
        <span class="ins-card-label">{copy.kpiProved}</span>
      </div>
      <div class="ins-card">
        <span class="ins-card-value">{ov.summary.queued_count} / {ov.summary.running_count}</span>
        <span class="ins-card-label">{copy.kpiQueue}</span>
      </div>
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
                    {:else}
                      <span class="ar-subtle">—</span>
                    {/if}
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

  @media (max-width: 720px) {
    .ar-key-grid, .ar-two-col { grid-template-columns: 1fr; }
  }
</style>
