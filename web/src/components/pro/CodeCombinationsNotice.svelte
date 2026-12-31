<script lang="ts">
  import InfoTip from '../InfoTip.svelte';
  import AnnexCountry from './load-codes/eurocode/AnnexCountry.svelte';
  import { t, tp } from '../../lib/i18n';
  import { runEngineAction } from '../../lib/store/engine-action';
  import { confirmWindByHand, useCodeCombinations } from '../../lib/store/code-combinations';
  import { stateBasis } from '../../lib/store/basis-input';
  import { combinationGaps, gapText, windNote, windNoteText } from '../../lib/store/combination-gaps.svelte';

  const note = $derived(windNote());
</script>

{#each combinationGaps() as g (g.kind)}
  <div class="sc" role="status" data-testid="code-combinations" data-kind={g.kind}>
    <span class="dot" aria-hidden="true"></span>
    <p>{gapText(g)}{#if g.kind !== 'none' && g.kind !== 'off' && g.kind !== 'uncombined'} <InfoTip text={t(g.kind === 'wind' ? 'codeCombos.windWhy' : g.kind === 'missing' && g.annex !== undefined ? 'loads.ec.annex.hint' : 'codeCombos.why')} />{/if}</p>
    {#if g.kind === 'missing' && g.annex === null}<AnnexCountry country="" label={t('loads.ec.annex.country')} onchange={(annex) => stateBasis({ annex })} />{/if}
    {#if (g.kind === 'missing' || g.kind === 'none') && g.code}
      <button type="button" class="sc-btn" onclick={() => runEngineAction(useCodeCombinations)} data-testid="code-combinations-use">{tp('codeCombos.use', { code: g.code })}</button>
    {:else if g.kind === 'wind'}
      <button type="button" class="sc-btn" onclick={confirmWindByHand} data-testid="wind-by-hand-confirm">{t('codeCombos.windOk')}</button>
    {/if}
  </div>
{/each}
{#if note}
  <div class="sc note" role="status" data-testid="code-combinations" data-kind="windNote">
    <span class="dot" aria-hidden="true"></span>
    <p>{windNoteText(note)} <InfoTip text={t('codeCombos.windWhy')} /></p>
    <button type="button" class="sc-btn" onclick={confirmWindByHand} data-testid="wind-by-hand-confirm">{t('codeCombos.windOk')}</button>
  </div>
{/if}

<style>
  .sc { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin: 0 0 6px; min-width: 0; padding: 5px 8px; border: 1px solid var(--st-hair); border-radius: 4px; font-size: 0.72rem; line-height: 1.45; color: var(--st-text); background: var(--st-surface-2); }
  .dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--st-warn); }
  .note .dot { background: var(--st-info); }
  p { margin: 0; flex: 1 1 0; min-width: min(40ch, calc(100% - 15px)); font-variant-numeric: tabular-nums; }
  .sc-btn { font-size: 0.72rem; border: 1px solid var(--st-hair); background: var(--st-surface); color: var(--st-text); border-radius: 4px; padding: 3px 8px; cursor: pointer; }
</style>
