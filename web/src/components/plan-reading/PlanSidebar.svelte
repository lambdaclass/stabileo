<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import { flagShown } from '../../lib/plan-reading/flags';
  import type { PlanReading } from '../../lib/plan-reading/types';
  import type { CanvasLayer } from './PlanCanvas.svelte';

  let {
    reading,
    sheetId,
    layers = $bindable(),
    onSheet,
    onFlag,
    onResolve,
    onCadLayers,
    view,
  }: {
    reading: PlanReading;
    sheetId: string | null;
    layers: Record<CanvasLayer, boolean>;
    onSheet: (id: string) => void;
    onFlag: (sheetId: string, itemIds: string[]) => void;
    onResolve: (sheetId: string, flagId: string) => void;
    onCadLayers: (sheetId: string, hidden: string[]) => void;
    view: 'overlay' | 'drawing' | 'reading' | 'align';
  } = $props();

  const LAYERS: CanvasLayer[] = ['rooms', 'walls', 'openings', 'regions', 'columns', 'dimensions', 'grids'];
  const open = $derived(reading.sheets.flatMap((s) => s.flags.filter((f) => !f.resolved).map((f) => ({ sheet: s, flag: f }))));
  const current = $derived(reading.sheets.find((s) => s.id === sheetId) ?? null);
  /** The drawing's own layers that have lines on this sheet, with how many each. */
  const cadLayers = $derived.by(() => {
    const src = current?.source;
    if (!src?.lineLayers || !src.layerNames) return [];
    const counts = new Map<number, number>();
    for (const i of src.lineLayers) counts.set(i, (counts.get(i) ?? 0) + 1);
    return [...counts].map(([i, n]) => ({ name: src.layerNames![i] ?? '?', n })).sort((a, b) => b.n - a.n);
  });
  const hidden = $derived(new Set(current?.source.hiddenLayers ?? []));
  function toggleCad(name: string, on: boolean) {
    if (!current) return;
    const next = new Set(hidden);
    if (on) next.delete(name); else next.add(name);
    onCadLayers(current.id, [...next]);
  }
  const levelsOf = (id: string) => reading.levels.filter((l) => l.sheetId === id).map((l) => (l.repeats > 1 ? `${l.name} ×${l.repeats}` : l.name));
</script>

<div class="side" data-testid="plan-sidebar">
  <section>
    <h3 class="pk-heading">{tp('planRead.sheets', { n: reading.sheets.length })}</h3>
    <ul class="sheets">
      {#each reading.sheets as s (s.id)}
        {@const unresolved = s.flags.filter((f) => !f.resolved).length}
        <li>
          <button type="button" class:on={s.id === sheetId} onclick={() => onSheet(s.id)} data-testid="plan-sheet">
            {#if s.source.image}<img src={s.source.image} alt="" />{:else}<span class="thumb" data-testid="plan-sheet-format">{s.source.format === 'dwg' ? 'DWG' : 'DXF'}</span>{/if}
            <span class="txt">
              <span class="nm">{s.name}</span>
              <span class="meta">
                {t(`planRead.role.${s.role}`)}
                {#if levelsOf(s.id).length} · {levelsOf(s.id).join(', ')}{/if}
              </span>
              <span class="badges">
                {#if s.role === 'plan' && !s.scale.metresPerUnit}<span class="badge warn">{t('planRead.noScaleShort')}</span>{/if}
                {#if unresolved}<span class="badge">{tp('planRead.flagsN', { n: unresolved })}</span>{/if}
              </span>
            </span>
          </button>
        </li>
      {/each}
    </ul>
  </section>

  <section>
    <h3 class="pk-heading">{t('planRead.layers')}</h3>
    <div class="layers" class:off={view === 'drawing'}>
      {#each LAYERS as l (l)}
        <label class="pk-check"><input type="checkbox" bind:checked={layers[l]} />{t(`planRead.layer.${l}`)}</label>
      {/each}
    </div>
    {#if view === 'drawing'}<p class="pk-hint">{t('planRead.layersInDrawing')}</p>{/if}
    {#if cadLayers.length}
      <details class="cad" data-testid="plan-cad-layers">
        <summary class="pk-label">{tp('planRead.cadLayers', { n: cadLayers.length })}</summary>
        <div class="cad-list">
          {#each cadLayers as l (l.name)}
            <label class="pk-check"><input type="checkbox" checked={!hidden.has(l.name)} onchange={(e) => toggleCad(l.name, e.currentTarget.checked)} /><span class="cad-name">{l.name}</span><span class="cad-n">{l.n}</span></label>
          {/each}
        </div>
      </details>
    {/if}
  </section>

  <section class="flags">
    <h3 class="pk-heading">{tp('planRead.toCheck', { n: open.length })}</h3>
    {#if !open.length}<p class="pk-ok">{t('planRead.nothingToCheck')}</p>{/if}
    <ul>
      {#each open as { sheet, flag } (flag.id)}
        <li>
          <button type="button" class="flag" onclick={() => onFlag(sheet.id, flag.itemIds)}>{flagShown(flag.text)}</button>
          <button type="button" class="pk-btn pk-btn-icon" title={t('planRead.resolve')} aria-label={t('planRead.resolve')} onclick={() => onResolve(sheet.id, flag.id)}>✓</button>
        </li>
      {/each}
    </ul>
  </section>
</div>

<style>
  .side { display: flex; flex-direction: column; gap: 0.9rem; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; }
  .sheets button { width: 100%; display: flex; gap: 0.5rem; align-items: center; padding: 0.3rem; border: 1px solid var(--st-hair); border-radius: var(--st-radius); background: var(--st-surface); color: var(--st-text-2); cursor: pointer; text-align: left; font: inherit; }
  .sheets button:hover { border-color: var(--st-hair-strong); }
  .sheets button.on { border-color: var(--st-accent); background: var(--st-selected-bg); color: var(--st-text); }
  img, .thumb { width: 44px; height: 34px; object-fit: cover; border-radius: 3px; background: var(--st-surface-3); flex: none; }
  .thumb { display: grid; place-items: center; font-size: 0.55rem; font-family: var(--st-mono); color: var(--st-text-3); }
  .txt { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
  .nm { font-size: 0.72rem; color: var(--st-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .meta { font-size: 0.62rem; color: var(--st-text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .badges { display: flex; gap: 3px; }
  .badge { font-size: 0.56rem; padding: 0 0.3rem; border-radius: 6px; background: var(--st-surface-3); color: var(--st-text-2); }
  .badge.warn { background: var(--st-warn-bg); color: var(--st-warn); }
  .layers { display: grid; grid-template-columns: 1fr 1fr; gap: 0.2rem 0.4rem; font-size: 0.7rem; color: var(--st-text-2); }
  .flags li { display: flex; gap: 0.3rem; align-items: flex-start; }
  .flag { flex: 1; text-align: left; font: inherit; font-size: 0.68rem; line-height: 1.35; color: var(--st-text-2); background: var(--st-warn-bg); border: 1px solid transparent; border-left: 2px solid var(--st-warn); border-radius: var(--st-radius); padding: 0.3rem 0.45rem; cursor: pointer; }
  .flag:hover { border-color: var(--st-warn); color: var(--st-text); }
  .layers.off { opacity: 0.5; }
  .cad { margin-top: 0.4rem; }
  .cad summary { cursor: pointer; }
  .cad-list { display: flex; flex-direction: column; gap: 0.1rem; max-height: 14rem; overflow: auto; margin-top: 0.3rem; font-size: 0.66rem; }
  .cad-list .pk-check { display: flex; gap: 0.3rem; align-items: center; }
  .cad-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cad-n { color: var(--st-text-3); font-family: var(--st-mono); }
</style>
