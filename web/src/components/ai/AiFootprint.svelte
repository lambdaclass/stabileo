<script lang="ts">
  import { t, tp, tpn } from '../../lib/i18n';
  import { uiStore } from '../../lib/store';
  import { idRanges } from '../../lib/ai/capabilities/model-summary';
  import { reachesBeyond, type Beyond, type Footprint, type Tally } from '../../lib/ai/flow/footprint';

  let { footprint, beyond, pending, onOnlyAsked, onOnlySelection }: {
    footprint: Footprint & { whole: boolean };
    /** What the draft changes outside the selection it was asked with. */
    beyond?: Beyond;
    pending: boolean;
    /** Leaves this draft and asks for the change alone. */
    onOnlyAsked?: () => void;
    /** Leaves this draft and asks for the change of the selection alone. */
    onOnlySelection?: () => void;
  } = $props();

  const tallied = (key: string, x: Tally): string[] => (x.added + x.changed + x.removed > 0
    ? [[t(key), x.added && `+${x.added}`, x.changed && `~${x.changed}`, x.removed && `−${x.removed}`].filter(Boolean).join(' ')] : []);
  const members = $derived([
    ...(['added', 'changed', 'removed'] as const).filter((k) => footprint[k] > 0).map((k) => tpn(`ai.foot.${k}`, footprint[k])),
    ...(footprint.same > 0 ? [tpn('ai.foot.same', footprint.same)] : []),
  ]);
  const others = $derived([...tallied('interop.diff.kind.support', footprint.supports), ...tallied('interop.diff.kind.loads', footprint.loads)]);
  const parts = $derived([...(members.length ? members : others.length ? [] : [t('ai.foot.none')]), ...others]);
  const past = $derived(beyond && reachesBeyond(beyond) ? [
    ...(beyond.members.length ? [`${t('interop.diff.kind.member')} ${idRanges(beyond.members)}`] : []),
    ...(beyond.supports ? [`${t('interop.diff.kind.support')} ${beyond.supports}`] : []),
    ...(beyond.loads ? [`${t('interop.diff.kind.loads')} ${beyond.loads}`] : []),
  ].join(' · ') : '');
</script>

<div class="foot" class:whole={footprint.whole} data-testid="ai-footprint">
  <span>{footprint.whole ? tp('ai.foot.whole', { n: footprint.removed + footprint.changed + footprint.same }) : parts.join(' · ')}</span>
  {#if pending}
    {#if footprint.whole && onOnlyAsked}
      <button type="button" onclick={onOnlyAsked} data-testid="ai-only-asked">{t('ai.scope.modify')}</button>
    {:else if !footprint.whole && footprint.touched.length}
      <button type="button" onclick={() => uiStore.setSelection(new Set(), new Set(footprint.touched))} data-testid="ai-show-touched">{t('ai.foot.show')}</button>
    {/if}
  {/if}
</div>
{#if past && !footprint.whole}
  <div class="foot whole" role="status" data-testid="ai-beyond-selection">
    <span>{tp('ai.foot.beyond', { what: past })}</span>
    {#if pending && onOnlySelection}
      <button type="button" onclick={onOnlySelection} data-testid="ai-only-selection">{t('ai.foot.onlySelection')}</button>
    {/if}
  </div>
{/if}

<style>
  .foot { align-self: stretch; display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-top: 4px; padding: 6px 9px; border-radius: var(--st-radius); background: var(--st-surface-3); font-size: 0.68rem; line-height: 1.4; color: var(--st-text-2); font-variant-numeric: tabular-nums; }
  .foot.whole { background: var(--st-warn-bg); color: var(--st-warn); }
  button { flex: none; background: none; border: 0; padding: 0; font: inherit; color: var(--st-interactive); cursor: pointer; }
  button:hover { text-decoration: underline; }
  @media (max-width: 767px) { .foot { font-size: 0.78rem; } button { min-height: 32px; } }
</style>
