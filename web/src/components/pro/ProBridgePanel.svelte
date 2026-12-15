<script lang="ts">
  import InfoTip from '../InfoTip.svelte';
  /**
   * Bridge mode: a bridge described the way it is designed (its axis, the spans over their
   * supports, the deck section, the strands, the loads), generated into the model as ordinary
   * members and checked girder by girder. What it writes stays editable with every other tool;
   * applying again replaces only what it wrote (`lib/bridge/apply.ts`).
   */
  import { untrack } from 'svelte';
  import { modelStore } from '../../lib/store';
  import { t, tp } from '../../lib/i18n';
  import { bridgeUi, BRIDGE_STEPS, type BridgeStep } from '../../lib/store/bridge.svelte';
  import { bridgeData, missingFromModel } from '../../lib/bridge/apply';
  import BridgeAxis from './bridge/BridgeAxis.svelte';
  import BridgeSpans from './bridge/BridgeSpans.svelte';
  import BridgeDeck from './bridge/BridgeDeck.svelte';
  import BridgeStrands from './bridge/BridgeStrands.svelte';
  import BridgeTendons from './bridge/BridgeTendons.svelte';
  import BridgeLoads from './bridge/BridgeLoads.svelte';
  import BridgeResultsPanel from './bridge/BridgeResultsPanel.svelte';
  import BridgeRebarPanel from './bridge/BridgeRebarPanel.svelte';

  const stored = $derived(JSON.stringify(bridgeData()?.spec ?? null));
  $effect(() => { void stored; untrack(() => bridgeUi.sync()); });

  const girders = $derived(bridgeUi.draft.deck.type === 'girders');
  const steps = $derived(BRIDGE_STEPS.filter((s) => (s === 'strands' ? girders : s === 'tendons' ? !girders : true)));
  const issues = $derived(bridgeUi.issues);
  /** Members or nodes of the bridge deleted by hand: the model needs the bridge written again. */
  const edited = $derived.by(() => { void modelStore.model.elements; const d = bridgeData(); if (!d) return false; const m = missingFromModel(d.map); return m.elements + m.nodes > 0; });
  const next = $derived(steps[steps.indexOf(bridgeUi.step) + 1] ?? null);
  $effect(() => { if (!steps.includes(bridgeUi.step)) bridgeUi.step = 'deck'; });

  function generate() { bridgeUi.apply(); }
  async function run() { bridgeUi.step = 'results'; await bridgeUi.run(); }
</script>

<div class="pk bp" data-testid="bridge-panel" data-keeps-keys>
  <section class="pk-card">
    <h4 class="pk-heading">{t('bridge.title')}<InfoTip text={t('bridge.explain')} /></h4>
  </section>

  <div class="bp-tabs" role="tablist" aria-label={t('bridge.title')}>
    {#each steps as k, i (k)}
      <button role="tab" class="bp-tab" class:on={bridgeUi.step === k} aria-selected={bridgeUi.step === k}
              onclick={() => (bridgeUi.step = k as BridgeStep)} data-testid="bridge-tab-{k}" title={t(`bridge.step.${k}.hint`)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {#if k === 'axis'}<path d="M3 18 C 9 18, 11 6, 21 6" /><circle cx="3" cy="18" r="1.5" /><circle cx="21" cy="6" r="1.5" />
          {:else if k === 'spans'}<line x1="2" y1="8" x2="22" y2="8" /><line x1="4" y1="8" x2="4" y2="20" /><line x1="12" y1="8" x2="12" y2="20" /><line x1="20" y1="8" x2="20" y2="20" />
          {:else if k === 'deck'}<rect x="2" y="5" width="20" height="3" /><path d="M6 8v8h2V8M11 8v8h2V8M16 8v8h2V8" />
          {:else if k === 'strands'}<path d="M7 4h10v3h-3v9h4v4H6v-4h4V7H7z" /><circle cx="9" cy="18" r="0.9" class="dot" /><circle cx="12" cy="18" r="0.9" class="dot" /><circle cx="15" cy="18" r="0.9" class="dot" />
          {:else if k === 'tendons'}<rect x="2" y="6" width="20" height="10" /><path d="M2 9 Q 7 15 12 13 Q 17 15 22 9" class="tendon" />
          {:else if k === 'loads'}<rect x="3" y="9" width="12" height="6" /><circle cx="6" cy="17" r="1.6" /><circle cx="12" cy="17" r="1.6" /><path d="M15 11h4l2 3v1h-6" />
          {:else if k === 'rebar'}<rect x="4" y="4" width="16" height="16" rx="1" /><circle cx="7.5" cy="7.5" r="1" class="dot" /><circle cx="16.5" cy="7.5" r="1" class="dot" /><circle cx="7.5" cy="16.5" r="1" class="dot" /><circle cx="16.5" cy="16.5" r="1" class="dot" /><circle cx="12" cy="16.5" r="1" class="dot" />
          {:else}<polyline points="3,18 8,10 12,14 16,6 21,12" /><line x1="3" y1="21" x2="21" y2="21" />{/if}
        </svg>
        <span><b class="bp-n">{i + 1}</b> {t(`bridge.step.${k}`)}</span>
      </button>
    {/each}
  </div>

  {#if bridgeUi.step === 'axis'}
    <BridgeAxis />
  {:else if bridgeUi.step === 'spans'}
    <BridgeSpans />
  {:else if bridgeUi.step === 'deck'}
    <BridgeDeck />
  {:else if bridgeUi.step === 'strands'}
    <BridgeStrands />
  {:else if bridgeUi.step === 'tendons'}
    <BridgeTendons />
  {:else if bridgeUi.step === 'loads'}
    <BridgeLoads />
  {:else if bridgeUi.step === 'rebar'}
    <BridgeRebarPanel />
  {:else}
    <BridgeResultsPanel />
  {/if}

  <section class="pk-card bp-foot" data-testid="bridge-actions">
    {#if issues.length}
      <ul class="bp-issues" data-testid="bridge-issues">
        {#each issues as is (is.key + JSON.stringify(is.params ?? {}))}<li>{tp(`bridge.issue.${is.key}`, is.params ?? {})}</li>{/each}
      </ul>
    {/if}
    <div class="pk-row">
      {#if next}
        <button class="pk-btn" onclick={() => (bridgeUi.step = next)} data-testid="bridge-next">{tp('bridge.next', { step: t(`bridge.step.${next}`) })}</button>
      {/if}
      <span class="pk-grow"></span>
      <button class="pk-btn" onclick={generate} disabled={issues.length > 0 || bridgeUi.running || (!bridgeUi.dirty && !edited)} data-testid="bridge-generate"
              title={t('bridge.generate.hint')}>{bridgeUi.applied ? t('bridge.regenerate') : t('bridge.generate')}</button>
      <button class="pk-btn pk-btn-primary" onclick={run} disabled={issues.length > 0 || bridgeUi.running} data-testid="bridge-run">{t('bridge.run')}</button>
    </div>
    {#if bridgeUi.dirty && bridgeUi.applied}<p class="pk-hint" data-testid="bridge-dirty">{t('bridge.dirty')}</p>{/if}
  </section>
</div>

<style>
  .bp-tabs { display: grid; grid-template-columns: repeat(auto-fill, minmax(4.4rem, 1fr)); gap: 4px; margin: 2px 0 6px; }
  .bp-tab { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 5px 2px 4px; font-size: 0.64rem;
    background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); color: var(--st-text-2); cursor: pointer; }
  .bp-tab:hover { background: var(--st-surface-3); color: var(--st-text); }
  .bp-tab.on { border-color: var(--st-accent); color: var(--st-text); background: var(--st-surface-3); }
  .bp-tab svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.4; }
  .bp-tab svg :global(.dot) { fill: currentColor; stroke: none; }
  .bp-tab svg :global(.tendon) { stroke-width: 1.8; }
  .bp-n { font-weight: 600; color: var(--st-text-3); }
  .bp-foot { position: sticky; bottom: 0; z-index: 1; }
  .bp-issues { margin: 0 0 6px; padding-left: 1rem; font-size: 0.66rem; color: var(--st-warn); }
</style>
