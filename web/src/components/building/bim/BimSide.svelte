<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { copyStorey } from '../../../lib/building/copy-storey';
  import { currentBuilding } from '../../../lib/building/project';
  import { sayForce } from '../../../lib/building/format';
  import { setWeightsOn, weightReport, weightsOn } from '../../../lib/building/weights';
  import { bimUi } from '../../../lib/building/ui.svelte';
  import { modelStore } from '../../../lib/store';
  import UnderlayImport from '../../pro/building/UnderlayImport.svelte';
  import UnderlayRow from '../../pro/building/UnderlayRow.svelte';

  let { which, onclose }: { which: 'background' | 'copy' | 'weights'; onclose: () => void } = $props();
  const b = $derived(currentBuilding()), from = $derived(b.levels.find((l) => l.id === bimUi.levelId));
  const report = $derived(which === 'weights' ? weightReport() : null);
  const plans = $derived(modelStore.underlays.filter((u) => !u.id.startsWith('arch-')));
  let to = $state<string[]>([]);
  function copy() {
    const r = copyStorey(bimUi.levelId, to.filter((id) => id !== bimUi.levelId));
    if (!r.architecture && !r.structure) { uiStore.toast(t('bim.copyNothing'), 'info'); return; }
    uiStore.toast(tp('bim.copied', { n: r.architecture + r.structure }), 'success');
    if (r.other.length) uiStore.toast(tp('bim.copyOther', { list: r.other.join(', ') }), 'info');
    to = []; onclose();
  }
</script>

<aside data-testid="bim-side">
  <header><strong>{t(which === 'copy' ? 'bim.copyStorey' : which === 'weights' ? 'bim.weights' : 'bim.background')}</strong><button class="x" onclick={onclose} aria-label={t('account.close')}>×</button></header>
  {#if which === 'copy'}
    <p class="sub">{tp('bim.copyText', { name: from?.name ?? '' })}</p>
    {#each b.levels.filter((l) => l.id !== bimUi.levelId) as l (l.id)}<label class="ck"><input type="checkbox" value={l.id} bind:group={to} data-testid="copy-to" />{l.name}</label>{/each}
    <button class="go" onclick={copy} disabled={!to.length} data-testid="copy-run">{t('bim.copyRun')}</button>
  {:else if which === 'weights'}
    <p class="sub">{t('bim.weightsText')}</p>
    <label class="ck"><input type="checkbox" checked={weightsOn()} onchange={(e) => setWeightsOn(e.currentTarget.checked)} data-testid="weights-on" />{t('bim.weightsKeep')}</label>
    {#if report}
      <dl data-testid="weights-report">{#each ['beam', 'slab', 'both', 'ground'] as const as k (k)}{@const list = report.sent.filter((s) => s.on === k)}{#if list.length}<dt>{t(`bim.weighOn.${k}`)} ({list.length})</dt><dd>{sayForce(list.reduce((n, s) => n + s.weight, 0))}</dd>{/if}{/each}<dt><b>{t('bim.weightsTotal')}</b></dt><dd><b data-testid="weights-total">{sayForce(report.total)}</b></dd></dl>
      {#if report.left.length}<p class="lb">{t('bim.weightsLeft')}</p><ul>{#each report.left.slice(0, 60) as l (l.uid)}<li><button onclick={() => bimUi.pick([l.uid])}>{l.mark}</button> {t(`bim.left.${l.why}`)}</li>{/each}</ul>{/if}
    {/if}
  {:else}
    <p class="sub">{t('bim.backgroundText')}</p>
    <label class="ck"><input type="checkbox" bind:checked={bimUi.underlays} />{t('bim.backgroundShow')}</label>
    <div class="wide"><UnderlayImport levels={b.levels} level={bimUi.levelId} onlaid={(n) => uiStore.toast(n, 'success')} />
      {#if plans.length}<table data-testid="background-list"><thead><tr><th></th><th>{t('underlay.name')}</th><th>{t('underlay.level')}</th><th></th><th>{t('underlay.opacity')}</th><th></th></tr></thead><tbody>{#each plans as u (u.id)}<UnderlayRow {u} levels={b.levels} />{/each}</tbody></table>{/if}</div>
  {/if}
</aside>

<style>
  dl { margin: 0; display: grid; grid-template-columns: 1fr auto; gap: 6px 12px; font-size: 0.8rem; } dt { color: var(--st-text-2); } dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; } .lb { margin: 4px 0 0; font-size: 0.8rem; font-weight: 600; } ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 5px; font-size: 0.78rem; color: var(--st-text-2); } li button { border: none; background: none; padding: 0; font: inherit; font-weight: 600; color: var(--st-interactive); cursor: pointer; }
  .wide { overflow-x: auto; } table { width: 100%; border-collapse: collapse; font-size: 0.72rem; margin-top: 8px; } .wide :global(th), .wide :global(td) { text-align: left; font-weight: 500; padding: 3px 4px; }
  aside { width: 430px; max-width: 100%; box-sizing: border-box; flex: none; overflow: auto; padding: 0 14px 16px; border-left: 1px solid var(--st-hair); background: var(--st-surface); display: flex; flex-direction: column; gap: 10px; }
  header { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; justify-content: space-between; padding: 11px 0 9px; background: var(--st-surface); border-bottom: 1px solid var(--st-hair); } strong { font-family: var(--st-display); font-size: 0.92rem; }
  .sub { margin: 0; font-size: 0.77rem; line-height: 1.45; color: var(--st-text-2); } .ck { display: flex; align-items: center; gap: 8px; font-size: 0.82rem; min-height: 26px; } .x { border: none; background: none; color: var(--st-text-2); font-size: 1.2rem; width: 30px; height: 30px; cursor: pointer; }
  .go { min-height: 36px; font: inherit; font-size: 0.84rem; font-weight: 600; border: none; border-radius: var(--st-radius); background: var(--st-accent-fill); color: var(--st-text-on-accent); cursor: pointer; } .go:disabled { opacity: 0.45; cursor: default; }
  @media (max-width: 767px) { aside { position: absolute; inset: 0; width: auto; z-index: 12; border: none; } .ck { min-height: 40px; } .go { min-height: 46px; } .x { width: 44px; height: 44px; } }
</style>
