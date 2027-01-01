<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { copyStorey } from '../../../lib/building/copy-storey';
  import { currentBuilding } from '../../../lib/building/project';
  import { sayForce } from '../../../lib/building/format';
  import { countOwnWeight, ownWeightOn, setWeightsOn, weightReport, weightsOn } from '../../../lib/building/weights';
  import { bimUi } from '../../../lib/building/ui.svelte';
  import { modelStore } from '../../../lib/store';
  import { architecture } from '../../../lib/store/architecture';
  import { addPicture, readPages, removePicture, scalePicture, spanOf, updatePicture, type ReadPage } from '../../../lib/building/pictures';
  import { setStoreyHeight, storeyHeight } from '../../../lib/building/storey-height';
  import UnitInput from '../../UnitInput.svelte';
  import UnderlayImport from '../../pro/building/UnderlayImport.svelte';
  import UnderlayRow from '../../pro/building/UnderlayRow.svelte';

  let { which, onclose }: { which: 'background' | 'copy' | 'weights' | 'storey'; onclose: () => void } = $props();
  const b = $derived(currentBuilding()), from = $derived(b.levels.find((l) => l.id === bimUi.levelId));
  const pictures = $derived((architecture().pictures ?? []).filter((p) => p.levelId === bimUi.levelId)), lay = $derived(bimUi.lay);
  let pages = $state.raw<ReadPage[]>([]), busy = $state(false), real = $state(0);
  async function read(e: Event) {
    const input = e.currentTarget as HTMLInputElement, file = input.files?.[0];
    if (!file) return;
    busy = true; pages = [];
    const r = await readPages(file); busy = false; input.value = '';
    if (typeof r === 'string') { uiStore.toast(t(`bim.picture.${r}`), 'error'); return; }
    if (r.length === 1) put(r[0]!); else pages = r;
  }
  function put(p: ReadPage) { const r = addPicture(bimUi.levelId, p); pages = []; if ('problem' in r) uiStore.toast(t(`bim.picture.${r.problem}`), 'error'); else start(r.id, 'scale'); }
  function start(id: string, what: 'scale' | 'move') { bimUi.use('select'); real = 0; bimUi.lay = { id, what, a: null, b: null }; }
  function scale() { const l = bimUi.lay; if (l?.a && l.b && scalePicture(l.id, l.a, l.b, real || spanOf(l.a, l.b))) bimUi.lay = null; else uiStore.toast(t('bim.picture.needLength'), 'error'); }
  $effect(() => () => { bimUi.lay = null; });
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
  <header><strong>{t(which === 'copy' ? 'bim.copyStorey' : which === 'weights' ? 'bim.weights' : which === 'storey' ? 'bim.storeyHeight' : 'bim.background')}</strong><button class="x" onclick={onclose} aria-label={t('account.close')}>×</button></header>
  {#if which === 'copy'}
    <p class="sub">{tp('bim.copyText', { name: from?.name ?? '' })}</p>
    {#each b.levels.filter((l) => l.id !== bimUi.levelId) as l (l.id)}<label class="ck"><input type="checkbox" value={l.id} bind:group={to} data-testid="copy-to" />{l.name}</label>{/each}
    <button class="go" onclick={copy} disabled={!to.length} data-testid="copy-run">{t('bim.copyRun')}</button>
  {:else if which === 'storey'}
    <p class="sub">{t('bim.storeyHeightText')}</p>
    {#each b.levels.slice(0, -1) as l (l.id)}<label class="storey" class:now={l.id === bimUi.levelId}>{l.name}<span><UnitInput value={storeyHeight(l.id) ?? 0} qty="length" onchange={(v) => { if (!setStoreyHeight(l.id, v)) uiStore.toast(t('bim.refused.size'), 'error'); }} testid="storey-height" /></span></label>{/each}
  {:else if which === 'weights'}
    <p class="sub">{t('bim.weightsText')}</p>
    <label class="ck"><input type="checkbox" checked={weightsOn()} onchange={(e) => setWeightsOn(e.currentTarget.checked)} data-testid="weights-on" />{t('bim.weightsKeep')}</label>
    {#if !ownWeightOn()}<div class="warn" data-testid="own-weight-off">{t('bim.ownWeightOff')} <button onclick={countOwnWeight} data-testid="own-weight-add">{t('bim.ownWeightAdd')}</button></div>{/if}
    {#if report}
      <dl data-testid="weights-report">{#each ['beam', 'slab', 'both', 'ground'] as const as k (k)}{@const list = report.sent.filter((s) => s.on === k)}{#if list.length}<dt>{t(`bim.weighOn.${k}`)} ({list.length})</dt><dd>{sayForce(list.reduce((n, s) => n + s.weight, 0))}</dd>{/if}{/each}<dt><b>{t('bim.weightsTotal')}</b></dt><dd><b data-testid="weights-total">{sayForce(report.total)}</b></dd></dl>
      {#if report.left.length}<p class="lb">{t('bim.weightsLeft')}</p><ul>{#each report.left.slice(0, 60) as l (l.uid)}<li><button onclick={() => bimUi.pick([l.uid])}>{l.mark}</button> {t(`bim.left.${l.why}`)}</li>{/each}</ul>{/if}
    {/if}
  {:else}
    <p class="sub">{t('bim.backgroundText')}</p>
    <label class="ck"><input type="checkbox" bind:checked={bimUi.underlays} />{t('bim.backgroundShow')}</label>
    <label class="file">{busy ? '…' : t('bim.picture.add')}<input type="file" accept=".pdf,image/*" onchange={read} disabled={busy} data-testid="picture-file" /></label>
    {#if pages.length > 1}<p class="lb">{t('bim.picture.which')}</p><div class="pages">{#each pages as p, i (i)}<button onclick={() => put(p)} title={p.name} data-testid="picture-page"><img src={p.image} alt={p.name} /></button>{/each}</div>{/if}
    {#each pictures as p (p.id)}
      <div class="pic" data-testid="picture-row"><div class="row"><strong>{p.name}</strong><button class="x" onclick={() => removePicture(p.id)} aria-label={t('bim.delete')}>×</button></div>
        {#if !p.scaled}<p class="warn">{t('bim.picture.unscaled')}</p>{/if}
        {#if lay?.id === p.id}
          <p class="sub" role="status">{t(`bim.picture.${lay.what}.${!lay.a ? 1 : !lay.b ? 2 : 3}`)}</p>
          {#if lay.what === 'scale' && lay.a && lay.b}<div class="row"><UnitInput value={spanOf(lay.a, lay.b)} qty="length" onchange={(v) => (real = v)} testid="picture-real" /><button class="go small" onclick={scale} data-testid="picture-apply">{t('bim.picture.apply')}</button></div>{/if}
          <button onclick={() => (bimUi.lay = null)}>{t('bim.picture.cancel')}</button>
        {:else}<div class="row"><button onclick={() => start(p.id, 'scale')} data-testid="picture-scale">{t('bim.picture.scaleIt')}</button><button onclick={() => start(p.id, 'move')}>{t('bim.picture.moveIt')}</button><label class="ck"><input type="checkbox" checked={!p.hidden} onchange={(e) => updatePicture(p.id, { ...(e.currentTarget.checked ? { hidden: undefined } : { hidden: true as const }) } as never)} />{t('bim.picture.show')}</label></div>{/if}
      </div>
    {/each}
    <div class="wide"><UnderlayImport levels={b.levels} level={bimUi.levelId} onlaid={(n) => uiStore.toast(n, 'success')} />
      {#if plans.length}<table data-testid="background-list"><thead><tr><th></th><th>{t('underlay.name')}</th><th>{t('underlay.level')}</th><th></th><th>{t('underlay.opacity')}</th><th></th></tr></thead><tbody>{#each plans as u (u.id)}<UnderlayRow {u} levels={b.levels} />{/each}</tbody></table>{/if}</div>
  {/if}
</aside>

<style>
  dl { margin: 0; display: grid; grid-template-columns: 1fr auto; gap: 6px 12px; font-size: 0.8rem; } dt { color: var(--st-text-2); } dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; } .lb { margin: 4px 0 0; font-size: 0.8rem; font-weight: 600; } ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 5px; font-size: 0.78rem; color: var(--st-text-2); } li button { border: none; background: none; padding: 0; font: inherit; font-weight: 600; color: var(--st-interactive); cursor: pointer; }
  .file { align-self: flex-start; padding: 7px 12px; font-size: 0.79rem; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: var(--st-surface-2); cursor: pointer; } .file input { position: absolute; width: 1px; height: 1px; opacity: 0; } .file:focus-within { outline: 2px solid var(--st-interactive); }
  .pages { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; } .pages button { padding: 3px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: white; cursor: pointer; } .pages img { width: 100%; display: block; }
  .pic { display: grid; gap: 8px; padding: 10px; border: 1px solid var(--st-hair); border-radius: var(--st-radius); background: var(--st-surface-2); font-size: 0.79rem; } .row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; } .row strong { flex: 1; font-family: inherit; font-size: 0.8rem; } .pic button:not(.x):not(.go) { min-height: 30px; padding: 3px 11px; font: inherit; color: var(--st-text); background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; } .pic :global(input[type='number']), .pic :global(input[type='text']) { width: 100px; height: 32px; padding: 0 8px; box-sizing: border-box; font: inherit; color: var(--st-text); background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); } .small { min-height: 32px; padding: 0 12px; } .warn { margin: 0; padding: 7px 9px; font-size: 0.76rem; background: var(--st-warn-bg); color: var(--st-warn); border-radius: var(--st-radius); }
  .storey { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 0; font-size: 0.82rem; border-bottom: 1px solid var(--st-hair); } .storey.now { font-weight: 600; } .storey :global(input) { width: 92px; height: 34px; padding: 0 8px; box-sizing: border-box; font: inherit; color: var(--st-text); background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  .warn button { min-height: 32px; margin-left: 4px; padding: 3px 11px; font: inherit; color: var(--st-text); background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; }
  .wide { overflow-x: auto; } table { width: 100%; border-collapse: collapse; font-size: 0.72rem; margin-top: 8px; } .wide :global(th), .wide :global(td) { text-align: left; font-weight: 500; padding: 3px 4px; }
  aside { width: 430px; max-width: 100%; box-sizing: border-box; flex: none; overflow: auto; padding: 0 14px 16px; border-left: 1px solid var(--st-hair); background: var(--st-surface); display: flex; flex-direction: column; gap: 10px; }
  header { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; justify-content: space-between; padding: 11px 0 9px; background: var(--st-surface); border-bottom: 1px solid var(--st-hair); } strong { font-family: var(--st-display); font-size: 0.92rem; }
  .sub { margin: 0; font-size: 0.77rem; line-height: 1.45; color: var(--st-text-2); } .ck { display: flex; align-items: center; gap: 8px; font-size: 0.82rem; min-height: 26px; } .x { border: none; background: none; color: var(--st-text-2); font-size: 1.2rem; width: 30px; height: 30px; cursor: pointer; }
  .go { min-height: 36px; font: inherit; font-size: 0.84rem; font-weight: 600; border: none; border-radius: var(--st-radius); background: var(--st-accent-fill); color: var(--st-text-on-accent); cursor: pointer; } .go:disabled { opacity: 0.45; cursor: default; }
  @media (max-width: 767px) { aside { position: absolute; inset: 0; width: auto; z-index: 12; border: none; } .ck { min-height: 40px; } .go { min-height: 46px; } .x { width: 44px; height: 44px; } }
</style>
