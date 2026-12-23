<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import { modelStore, uiStore } from '../../lib/store';
  import { checkRows, type IdeaCheckReport } from '../../lib/interop/connect/idea-checks';

  let { report }: { report: IdeaCheckReport } = $props();

  const summary = $derived(checkRows(report, new Set(modelStore.nodes.keys())));
  const failing = $derived(summary.rows.filter((r) => r.status === 'fail' && r.node !== null).map((r) => r.node!));
  const value = (v: number) => (Number.isFinite(v) ? `${Math.round(v * 10) / 10}` : '–');

  function selectFailing() {
    failing.forEach((id, k) => uiStore.selectNode(id, k > 0));
  }
</script>

<div class="ic" data-testid="idea-checks">
  <p class="ic-head" data-testid="idea-checks-summary">{tp('interop.connect.checksSummary', { ok: summary.ok, fail: summary.fail, none: summary.none })}</p>
  {#if summary.rows.length === 0}
    <p class="ic-note">{t('interop.connect.checksEmpty')}</p>
  {:else}
    <ul class="ic-list">
      {#each summary.rows as r (r.name)}
        <li class={`ic-row ic-${r.status}`} data-testid={`idea-check-${r.name}`}>
          <span class="ic-dot" aria-hidden="true"></span>
          <strong>{r.name}</strong>
          {#if r.status === 'none'}
            <span>{t(r.problem === 'noChecks' ? 'interop.connect.checkNoChecks' : 'interop.connect.checkNotCalculated')}</span>
          {:else if r.governing}
            <span>{r.governing.name}: {value(r.governing.value)}{r.governing.message ? ` · ${r.governing.message}` : ''}</span>
          {/if}
          {#if r.node === null}<em>{t('interop.connect.checkNoNode')}</em>{/if}
        </li>
      {/each}
    </ul>
    {#if failing.length}
      <button type="button" onclick={selectFailing} data-testid="idea-checks-select">{tp('interop.connect.checksSelect', { n: failing.length })}</button>
    {/if}
  {/if}
</div>

<style>
  .ic { display: flex; flex-direction: column; gap: 8px; }
  .ic-head { margin: 0; font-size: 0.85rem; }
  .ic-note { margin: 0; font-size: 0.8rem; color: var(--st-text-2); }
  .ic-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; max-height: 280px; overflow: auto; }
  .ic-row { display: grid; grid-template-columns: 10px auto 1fr auto; align-items: center; gap: 8px; font-size: 0.8rem; padding: 4px 6px; border-radius: 4px; background: var(--st-surface-2); }
  .ic-row em { font-size: 0.72rem; color: var(--st-text-2); }
  .ic-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--st-text-2); }
  .ic-ok .ic-dot { background: var(--st-ok); }
  .ic-fail .ic-dot { background: var(--st-error, var(--st-danger)); }
  button { align-self: flex-start; }
</style>
