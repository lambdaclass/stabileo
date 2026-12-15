<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { ENGINEER_STRINGS } from './engineer-copy';
  import { auditLocale, fill } from './i18n';
  import { loadPublicAutoresearch, type PublicAutoresearchSummary } from './live-status';

  let {
    refreshKey = 0,
    onOpenProofLab,
    onJumpHelp,
  }: {
    refreshKey?: number;
    onOpenProofLab?: () => void;
    onJumpHelp?: () => void;
  } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const live = $derived(ENGINEER_STRINGS[locale].liveEngine);

  let data = $state<PublicAutoresearchSummary | null>(null);
  let refreshing = $state(false);
  let destroyed = false;

  async function refresh(force = false) {
    refreshing = true;
    const next = await loadPublicAutoresearch(force);
    if (destroyed) return;
    if (next) data = next;
    refreshing = false;
  }

  onMount(() => {
    void refresh(false);
  });

  $effect(() => {
    if (refreshKey > 0) {
      void refresh(true);
    }
  });

  onDestroy(() => {
    destroyed = true;
  });
</script>

{#if data}
  <aside class="leb" aria-label={live.ariaLabel} data-testid="live-engine-bar">
    <div class="leb-top">
      <div class="leb-status-group">
        <span
          class="leb-pill"
          class:leb-pill-on={data.engine_enabled || data.queue.running_count > 0}
          data-testid="leb-state"
        >
          <span class="leb-dot" aria-hidden="true"></span>
          {data.engine_enabled || data.queue.running_count > 0 ? live.stateActive : live.stateStandby}
        </span>
        <span class="leb-workers" data-testid="leb-workers">
          {#if data.workers_online > 0}
            {fill(live.workersOnline, { n: data.workers_online })}
            {#if data.workers_gpus.length > 0}
              · {data.workers_gpus.slice(0, 2).join(', ')}
            {/if}
          {:else}
            {live.workersIdle}
          {/if}
        </span>
      </div>

      <button
        type="button"
        class="leb-refresh"
        disabled={refreshing}
        onclick={() => refresh(true)}
        data-testid="leb-refresh"
      >
        {refreshing ? live.refreshing : live.refresh}
      </button>
    </div>

    <dl class="leb-metrics">
      <div>
        <dt>{live.runningLabel}</dt>
        <dd data-testid="leb-running">{data.queue.running_count}</dd>
      </div>
      <div>
        <dt>{live.queuedLabel}</dt>
        <dd data-testid="leb-queued">{data.queue.queued_count}</dd>
      </div>
      <div>
        <dt>{live.provedLabel}</dt>
        <dd data-testid="leb-proved">{data.queue.proved_count}</dd>
      </div>
      <div>
        <dt>{live.reportsLabel}</dt>
        <dd data-testid="leb-reports">{data.queue.pending_submissions}</dd>
      </div>
    </dl>

    {#if data.active_runs.length > 0 || data.queued_runs.length > 0 || data.recent_proved.length > 0}
      <div class="leb-chips">
        {#each data.active_runs.slice(0, 3) as run (run.id)}
          <span class="leb-chip leb-chip-run" data-live-run={run.problem}>
            <strong>{run.problem}</strong> · {live.runningTag} ({run.attempts})
          </span>
        {/each}
        {#each data.queued_runs.slice(0, 3) as run (run.id)}
          <span class="leb-chip" data-live-queued={run.problem}>
            <strong>{run.problem}</strong> · {live.queuedTag}
          </span>
        {/each}
        {#each data.recent_proved.slice(0, 2) as run (run.id)}
          <span class="leb-chip leb-chip-ok" data-live-proved={run.problem}>
            <strong>{run.problem}</strong> · {live.provedTag}
          </span>
        {/each}
      </div>
    {/if}

    <div class="leb-foot">
      <button type="button" class="leb-link" onclick={() => onOpenProofLab?.()}>
        {live.inspectLabCta} <span aria-hidden="true">↓</span>
      </button>
      <button type="button" class="leb-link" onclick={() => onJumpHelp?.()}>
        {live.submitReportCta} <span aria-hidden="true">↓</span>
      </button>
    </div>
  </aside>
{/if}

<style>
  .leb {
    display: grid;
    gap: 0.7rem;
    min-width: 0;
    margin-top: 1rem;
    padding: 0.9rem 1.05rem;
    border: 1px solid var(--card-hair);
    border-left: 3px solid var(--lp-accent);
    border-radius: 6px;
    background: var(--card);
  }
  .leb-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 0.85rem;
  }
  .leb-status-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.75rem;
    min-width: 0;
  }
  .leb-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.2rem 0.6rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: var(--st-surface);
    color: var(--fg);
    font: 700 0.76rem/1.3 var(--lp-mono);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .leb-pill-on {
    border-color: var(--lp-accent);
    color: var(--accent-text);
  }
  .leb-dot {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 999px;
    background: var(--fg-2);
  }
  .leb-pill-on .leb-dot {
    background: var(--lp-accent);
  }
  .leb-workers {
    font: 500 0.82rem/1.35 var(--lp-sans);
    color: var(--fg-2);
    overflow-wrap: anywhere;
  }
  .leb-refresh {
    min-height: 44px;
    min-width: 44px;
    padding: 0.3rem 0.85rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: var(--st-surface);
    color: var(--fg);
    font: 600 0.82rem/1.2 var(--lp-sans);
    cursor: pointer;
  }
  .leb-refresh:hover {
    border-color: var(--lp-accent);
  }
  .leb-refresh:disabled {
    opacity: 0.6;
    cursor: wait;
  }
  .leb-metrics {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr));
    gap: 0.55rem 0.85rem;
    margin: 0;
    padding: 0.55rem 0;
    border-top: 1px solid var(--card-hair);
    border-bottom: 1px solid var(--card-hair);
  }
  .leb-metrics div {
    display: flex;
    flex-direction: column-reverse;
    gap: 0.12rem;
    min-width: 0;
  }
  .leb-metrics dt {
    font: 500 0.78rem/1.3 var(--lp-sans);
    color: var(--fg-2);
  }
  .leb-metrics dd {
    margin: 0;
    font: 700 1.25rem/1.1 var(--lp-display);
    color: var(--fg);
    font-variant-numeric: tabular-nums;
  }
  .leb-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .leb-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.22rem 0.55rem;
    border: 1px solid var(--card-hair);
    border-radius: 4px;
    background: var(--st-surface);
    color: var(--fg);
    font: 500 0.78rem/1.35 var(--lp-mono);
    overflow-wrap: anywhere;
  }
  .leb-chip-run {
    border-color: var(--lp-accent);
    color: var(--accent-text);
  }
  .leb-chip-ok {
    border-color: var(--ok);
    color: var(--fg);
  }
  .leb-foot {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem 1.1rem;
  }
  .leb-link {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--fg);
    font: 600 0.84rem/1.3 var(--lp-sans);
    text-decoration: underline;
    text-decoration-color: var(--lp-accent);
    text-underline-offset: 4px;
    cursor: pointer;
  }
  .leb-link:hover {
    color: var(--lp-accent);
  }
  .leb-refresh:focus-visible,
  .leb-link:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
</style>
