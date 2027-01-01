<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import { FLANGES, type Flange } from '../../../lib/engine/steel/flange-bracing';
  import { everyPoints, openFlanges, pieceRuns, presetOf, presetPoints, readFlange, type BracingPreset, type FlangeSpec } from '../../../lib/steel-sheets/bracing';

  /** `lb`: each flange's unbraced length as the last check read it, when there is one. */
  let { ids, lb }: { ids: readonly number[]; lb?: Record<Flange, { Lb: number; source: string }> } = $props();

  const runs = $derived(pieceRuns(modelStore.model as never, ids));
  const first = $derived(runs[0]);
  const open = $derived(first ? openFlanges(modelStore.model as never, first) : undefined);
  const bracingOf = (id: number) => modelStore.elements.get(id)?.bracing;
  const now = $derived(Object.fromEntries(FLANGES.map((f) => [f, first ? readFlange(first, bracingOf, f, open) : { kind: 'joints' }])) as Record<Flange, FlangeSpec>);
  const fmt = (xs: readonly number[]) => xs.map((x) => +x.toFixed(3)).join('; ');
  let typed = $state<Record<Flange, string>>({ top: '', bottom: '' });
  let every = $state<Record<Flange, number | null>>({ top: null, bottom: null });
  $effect(() => { const n = now; typed = { top: n.top.kind === 'points' ? fmt(n.top.at) : '', bottom: n.bottom.kind === 'points' ? fmt(n.bottom.at) : '' }; });
  const first0 = $derived(first ? modelStore.elements.get(first.ids[0]!)?.bracing : undefined);
  let lx = $state<number | null>(null), ly = $state<number | null>(null);
  $effect(() => { lx = first0?.Lx ?? null; ly = first0?.Ly ?? null; });
  let more = $state(false);

  const PRESETS: readonly BracingPreset[] = ['ends', 2, 3, 4];
  const presetLabel = (p: BracingPreset) => (p === 'ends' ? t('steelSheet.bracing.ends') : `L/${p}`);
  const active = (f: Flange, kind: string, p?: BracingPreset) => {
    const s = now[f];
    if (kind === 'preset') return !!first && presetOf(first.total, s) === p;
    return s.kind === kind;
  };
  const parse = (s: string) => s.split(/[;\s]+/).map((x) => Number(x.replace(',', '.'))).filter((x) => Number.isFinite(x) && x > 0);

  const write = (f: Flange, spec: (total: number) => FlangeSpec) => steelSheets.setBracing(ids, { [f]: spec });
  const setPreset = (f: Flange, p: BracingPreset) => write(f, (total) => ({ kind: 'points', at: presetPoints(total, p) }));
  const setEvery = (f: Flange) => { const s = every[f]; if (s && s > 0) write(f, (total) => ({ kind: 'points', at: everyPoints(total, s) })); };
  const setPoints = (f: Flange) => write(f, () => ({ kind: 'points', at: parse(typed[f]) }));
  const setLengths = () => steelSheets.setBracing(ids, { Lx: lx, Ly: ly });
</script>

<div class="sbe" data-testid="steel-bracing-editor">
  {#each FLANGES as f (f)}
    <div class="sbe-row" data-testid="steel-bracing-{f}">
      <span class="sbe-name">{t(`steelSheet.bracing.${f}`)}</span>
      <div class="sbe-chips" role="group" aria-label={t(`steelSheet.bracing.${f}`)}>
        <button type="button" class:on={active(f, 'joints')} onclick={() => write(f, () => ({ kind: 'joints' }))} data-testid="steel-bracing-{f}-joints">{t('steelSheet.bracing.joints')}</button>
        <button type="button" class:on={active(f, 'continuous')} onclick={() => write(f, () => ({ kind: 'continuous' }))} data-testid="steel-bracing-{f}-continuous">{t('steelSheet.bracing.continuous')}</button>
        {#if now[f].kind === 'stays'}<button type="button" class="on" aria-pressed="true" data-testid="steel-bracing-{f}-stays">{t('steelSheet.bracing.stays')}</button>{/if}
        {#each PRESETS as p (p)}
          <button type="button" class:on={active(f, 'preset', p)} onclick={() => setPreset(f, p)} data-testid="steel-bracing-{f}-{p}">{presetLabel(p)}</button>
        {/each}
      </div>
      {#if lb}<span class="sbe-lb" data-testid="steel-bracing-lb-{f}">{tp('steelSheet.bracing.lb', { lb: lb[f].Lb.toFixed(2), source: t(`steelSheet.bracing.source.${lb[f].source}`) })}</span>{/if}
    </div>
  {/each}
  <button type="button" class="sbe-more" aria-expanded={more} onclick={() => (more = !more)} data-testid="steel-bracing-more">{more ? '▾' : '▸'} {t('steelSheet.bracing.other')}</button>
  {#if more}
    {#each FLANGES as f (f)}
      <div class="sbe-inputs">
        <span class="sbe-name">{t(`steelSheet.bracing.${f}`)}</span>
        <label>{t('steelSheet.bracing.every')}
          <input type="number" min="0" step="0.1" bind:value={every[f]} onkeydown={(e) => { if (e.key === 'Enter') setEvery(f); }} data-testid="steel-bracing-{f}-every" />
        </label>
        <button type="button" class="sbe-apply" onclick={() => setEvery(f)} disabled={!(every[f]! > 0)}>{t('steelSheet.bracing.apply')}</button>
        {#if runs.length === 1}
          <label class="sbe-grow">{t('steelSheet.bracing.points')}
            <input bind:value={typed[f]} placeholder="2; 4,5" onkeydown={(e) => { if (e.key === 'Enter') setPoints(f); }} data-testid="steel-bracing-{f}-points" />
          </label>
          <button type="button" class="sbe-apply" onclick={() => setPoints(f)} data-testid="steel-bracing-{f}-points-apply">{t('steelSheet.bracing.apply')}</button>
        {/if}
      </div>
    {/each}
    <div class="sbe-inputs">
      <span class="sbe-name">{t('steelSheet.bracing.buckling')}</span>
      <label>Lx (m)<input type="number" min="0" step="0.1" bind:value={lx} data-testid="steel-bracing-lx" /></label>
      <label>Ly (m)<input type="number" min="0" step="0.1" bind:value={ly} data-testid="steel-bracing-ly" /></label>
      <button type="button" class="sbe-apply" onclick={setLengths} data-testid="steel-bracing-lengths-apply">{t('steelSheet.bracing.apply')}</button>
    </div>
  {/if}
</div>

<style>
  .sbe { display: flex; flex-direction: column; gap: 6px; font-size: 0.72rem; }
  .sbe-row { display: grid; grid-template-columns: 76px 1fr; align-items: center; gap: 2px 8px; }
  .sbe-name { font-weight: 600; color: var(--st-text-2); }
  .sbe-lb { grid-column: 2; color: var(--st-text-3); font-variant-numeric: tabular-nums; }
  .sbe-chips { display: flex; flex-wrap: wrap; gap: 4px; }
  .sbe-chips button, .sbe-apply { font: inherit; font-size: 0.7rem; padding: 2px 8px; border: 1px solid var(--st-hair-strong); border-radius: 10px; background: var(--st-surface); color: var(--st-text-2); cursor: pointer; }
  .sbe-chips button.on { border-color: var(--st-accent-fill); background: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .sbe-apply:disabled { opacity: 0.5; cursor: default; }
  .sbe-more { align-self: flex-start; background: none; border: 0; padding: 0; font: inherit; font-size: 0.7rem; color: var(--st-text-2); cursor: pointer; }
  .sbe-chips button:focus-visible, .sbe-apply:focus-visible, .sbe-more:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .sbe-inputs { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 6px; }
  .sbe-inputs .sbe-name { width: 76px; align-self: center; }
  label { display: flex; flex-direction: column; gap: 2px; color: var(--st-text-3); font-size: 0.66rem; }
  .sbe-grow { flex: 1; min-width: 110px; }
  input { font: inherit; font-size: 0.72rem; padding: 2px 4px; width: 64px; }
  .sbe-grow input { width: 100%; }
</style>
