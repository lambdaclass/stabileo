<script lang="ts">
  import InfoTip from '../InfoTip.svelte';
  import { t, tp } from '../../lib/i18n';
  import { runEngineAction } from '../../lib/store/engine-action';
  import { confirmWindByHand, useCodeCombinations } from '../../lib/store/code-combinations';
  import { combinationGaps, gapText, windNote, windNoteText } from '../../lib/store/combination-gaps.svelte';

  const note = $derived(windNote());
</script>

{#each combinationGaps() as g (g.kind)}
  <div class="sc" role="status" data-testid="code-combinations" data-kind={g.kind}>
    <p>{gapText(g)}{#if g.kind !== 'none' && g.kind !== 'off' && g.kind !== 'uncombined'} <InfoTip text={t(g.kind === 'wind' ? 'codeCombos.windWhy' : 'codeCombos.why')} />{/if}</p>
    {#if (g.kind === 'missing' || g.kind === 'none') && g.code}
      <button type="button" class="sc-btn" onclick={() => runEngineAction(useCodeCombinations)} data-testid="code-combinations-use">{tp('codeCombos.use', { code: g.code })}</button>
    {:else if g.kind === 'wind'}
      <button type="button" class="sc-btn" onclick={confirmWindByHand} data-testid="wind-by-hand-confirm">{t('codeCombos.windOk')}</button>
    {/if}
  </div>
{/each}
{#if note}
  <div class="sc note" role="status" data-testid="code-combinations" data-kind="windNote">
    <p>{windNoteText(note)} <InfoTip text={t('codeCombos.windWhy')} /></p>
    <button type="button" class="sc-btn" onclick={confirmWindByHand} data-testid="wind-by-hand-confirm">{t('codeCombos.windOk')}</button>
  </div>
{/if}

<style>
  .sc { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin: 0 0 6px; padding: 6px 10px; border: 1px solid var(--st-warn); border-radius: 4px; font-size: 0.72rem; line-height: 1.45; color: var(--st-text); background: color-mix(in srgb, var(--st-warn) 10%, transparent); max-width: 120ch; }
  .note { border-color: var(--st-hair); background: var(--st-surface); }
  p { margin: 0; flex: 1 1 40ch; font-variant-numeric: tabular-nums; }
  .sc-btn { font-size: 0.72rem; border: 1px solid var(--st-hair); background: var(--st-surface); color: var(--st-text); border-radius: 4px; padding: 3px 8px; cursor: pointer; }
</style>
