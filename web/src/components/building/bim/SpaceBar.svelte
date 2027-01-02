<script lang="ts">
  import { sayLength } from '../../../lib/building/format';
  import { spanOf, type CutWay } from '../../../lib/building/space/cut';
  import { ALL_SHOWN } from '../../../lib/building/space/seen';
  import type { SpaceTools } from '../../../lib/building/space/tools.svelte';
  import type { Bounds } from '../../../lib/building/solids';
  import { t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store/ui.svelte';

  interface Props { tools: SpaceTools; extent: () => Bounds | null; oncut: (way: CutWay) => void; onclimb: (up: boolean) => void; onall: () => void }
  let { tools, extent, oncut, onclimb, onall }: Props = $props();
  const WAYS: CutWay[] = ['level', 'long', 'cross'];
  const cut = $derived(tools.cuts.find((c) => c.id === tools.cut)), box = $derived(cut ? extent() : null), span = $derived(cut && box ? spanOf(cut, box) : null);
  const hint = $derived(tools.mode === 'select' ? '' : tools.mode === 'cut' ? (tools.cuts.length ? '' : 'cut') : tools.mode === 'measure' ? (tools.from ? 'measure2' : 'measure') : !tools.walker ? 'walk' : uiStore.isMobile ? 'walkTouch' : 'walkKeys');
</script>

<div class="bar" data-testid="space-bar">
  {#if tools.mode === 'cut'}
    <div class="row">{#each WAYS as w (w)}<button onclick={() => oncut(w)} data-testid="cut-{w}">{t(`bim.space.cut.${w}`)}</button>{/each}</div>
    {#if cut && span}
      <div class="row">
        {#if tools.cuts.length > 1}<select value={tools.cut} onchange={(e) => (tools.cut = +e.currentTarget.value)} aria-label={t('bim.space.tool.cut')}>{#each tools.cuts as c, i (c.id)}<option value={c.id}>{tp('bim.space.cutN', { n: i + 1 })}</option>{/each}</select>{/if}
        <input type="range" min={span.from} max={span.to} step={Math.max(0.005, (span.to - span.from) / 1000)} value={span.at} oninput={(e) => tools.moveCut(+e.currentTarget.value)} aria-label={t('bim.space.moveCut')} data-testid="cut-at" /><output>{sayLength(span.at - (Math.abs(cut.n[2]) > 0.99 ? 0 : span.from))}</output>
      </div>
      <div class="row"><button onclick={() => tools.turnCut()} data-testid="cut-turn">{t('bim.space.turnCut')}</button><button onclick={() => tools.dropCut()} data-testid="cut-drop">{t('bim.space.dropCut')}</button></div>
    {/if}
  {:else if tools.mode === 'measure' && tools.measures.length}
    <div class="row"><button onclick={() => (tools.measures = tools.measures.slice(0, -1))} data-testid="measure-undo">{t('bim.space.dropLast')}</button><button onclick={() => (tools.measures = [])} data-testid="measure-clear">{t('bim.space.dropAll')}</button></div>
  {:else if tools.mode === 'walk' && tools.walker}
    <div class="row"><button onclick={() => onclimb(true)} data-testid="walk-up">▲ {t('bim.space.up')}</button><button onclick={() => onclimb(false)} data-testid="walk-down">▼ {t('bim.space.down')}</button><button onclick={() => tools.use('walk')} data-testid="walk-leave">{t('bim.space.leave')}</button></div>
  {/if}
  {#if hint}<p aria-live="polite">{t(`bim.space.hint.${hint}`)}</p>{/if}
  {#if tools.showing !== ALL_SHOWN}<div class="row"><span>{t(tools.showing.only ? 'bim.space.onlySome' : 'bim.space.someHidden')}</span><button onclick={onall} data-testid="space-all-back">{t('bim.space.act.all')}</button></div>{/if}
  {#if tools.mode !== 'cut' && tools.cuts.length}<div class="row"><span>{tp('bim.space.cutsOn', { n: tools.cuts.length })}</span><button onclick={() => { tools.cuts = []; tools.cut = 0; }} data-testid="cuts-clear">{t('bim.space.dropAll')}</button></div>{/if}
</div>

<style>
  .bar { position: absolute; left: 10px; top: 10px; max-width: calc(100% - 62px); display: flex; flex-direction: column; align-items: flex-start; gap: 6px; pointer-events: none; font-size: 0.77rem; }
  .row, p { pointer-events: auto; display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin: 0; padding: 5px; background: color-mix(in srgb, var(--st-surface) 92%, transparent); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); color: var(--st-text-2); }
  p { padding: 6px 9px; line-height: 1.4; max-width: 420px; pointer-events: none; } .row span { padding: 0 4px; }
  button, select { height: 28px; padding: 0 10px; font: inherit; color: var(--st-text); background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; } button:hover { background: var(--st-surface-3); }
  button:focus-visible, select:focus-visible, input:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  input { width: 190px; accent-color: var(--st-accent); } output { min-width: 58px; text-align: right; font-variant-numeric: tabular-nums; color: var(--st-text); }
  @media (max-width: 767px) { button, select { height: 40px; } input { width: 150px; height: 40px; } }
</style>
