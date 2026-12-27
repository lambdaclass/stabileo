<script lang="ts">
  import { t, tp, tpn } from '../../lib/i18n';
  import { uiStore } from '../../lib/store';
  import type { Footprint } from '../../lib/ai/flow/footprint';

  let { footprint, pending, onOnlyAsked }: {
    footprint: Footprint & { whole: boolean };
    pending: boolean;
    /** Leaves this draft and asks for the change alone. */
    onOnlyAsked?: () => void;
  } = $props();

  const parts = $derived([
    ...(['added', 'changed', 'removed'] as const).filter((k) => footprint[k] > 0).map((k) => tpn(`ai.foot.${k}`, footprint[k])),
    ...(footprint.same > 0 ? [tpn('ai.foot.same', footprint.same)] : []),
  ]);
</script>

<div class="foot" class:whole={footprint.whole} data-testid="ai-footprint">
  <span>{footprint.whole ? tp('ai.foot.whole', { n: footprint.removed + footprint.changed + footprint.same }) : parts.length ? parts.join(' · ') : t('ai.foot.none')}</span>
  {#if pending}
    {#if footprint.whole && onOnlyAsked}
      <button type="button" onclick={onOnlyAsked} data-testid="ai-only-asked">{t('ai.scope.modify')}</button>
    {:else if !footprint.whole && footprint.touched.length}
      <button type="button" onclick={() => uiStore.setSelection(new Set(), new Set(footprint.touched))} data-testid="ai-show-touched">{t('ai.foot.show')}</button>
    {/if}
  {/if}
</div>

<style>
  .foot { align-self: stretch; display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-top: 4px; padding: 6px 9px; border-radius: var(--st-radius); background: var(--st-surface-3); font-size: 0.68rem; line-height: 1.4; color: var(--st-text-2); font-variant-numeric: tabular-nums; }
  .foot.whole { background: var(--st-warn-bg); color: var(--st-warn); }
  button { flex: none; background: none; border: 0; padding: 0; font: inherit; color: var(--st-interactive); cursor: pointer; }
  button:hover { text-decoration: underline; }
  @media (max-width: 767px) { .foot { font-size: 0.78rem; } button { min-height: 32px; } }
</style>
