<script lang="ts">
  import InfoTip from '../../InfoTip.svelte';
  /**
   * The building's outline and axes, for a building with no template to draw over: first the
   * outline (its two sides from the origin), then the axes in between, typed as bays or added one
   * by one. Axes are setting-out lines, captured while drawing; nothing is placed on them.
   */
  import { planNamesIn } from '../../../lib/axes/typed-frame';
  import { along, axisName } from '../../../lib/axes/display';
  import { modelStore, uiStore } from '../../../lib/store';
  import { t } from '../../../lib/i18n';
  import { axesFromBays, axesOf, parseBays, fmt, type AxisNaming, type GridAxis, type StructuralGrid } from '../../../lib/model/grid';
  import { toDisplay, fromDisplay, unitLabel } from '../../../lib/utils/units';
  import { unitQ } from '../../../lib/store/display-units.svelte';
  import QuantityInput from '../loads/QuantityInput.svelte';

  const grid = $derived<StructuralGrid>(modelStore.grid ?? { axes: [], levels: [] });
  const xs = $derived(axesOf(grid, 'x'));
  const ys = $derived(axesOf(grid, 'y'));
  const lenUnit = $derived(unitLabel('length', uiStore.unitSystem));
  const shownList = (vs: number[]) => vs.map((v) => fmt(toDisplay(v, 'length', uiStore.unitSystem))).join('; ');
  const readList = (s: string) => parseBays(s)?.map((v) => fromDisplay(v, 'length', uiStore.unitSystem)) ?? null;
  const sg = (axis: 'x' | 'y') => along(axis === 'x' ? 0 : 1).sign;
  const setGrid = (next: StructuralGrid) => modelStore.setGrid(next);

  let width = $state(12), depth = $state(10), ox = $state(0), oy = $state(0);
  /** The outline: an axis at each end of both sides, numbered along x and lettered along y. */
  function outline() {
    if (!(width > 0) || !(depth > 0)) return;
    const ax = axesFromBays([sg('x') * width], 'x', sg('x') * ox, 'numbers', '1');
    const ay = axesFromBays([sg('y') * depth], 'y', sg('y') * oy, 'letters', 'A');
    setGrid({ ...grid, axes: [...ax, ...ay] });
  }

  let bx = $state({ bays: shownList([6, 6]), naming: 'numbers' as AxisNaming, start: '1' });
  let by = $state({ bays: shownList([5, 5]), naming: 'letters' as AxisNaming, start: 'A' });
  /** Axes typed as bays from the first axis of that direction (or the origin), replacing that direction's. */
  function generate(axis: 'x' | 'y') {
    const d = axis === 'x' ? bx : by;
    const bays = readList(d.bays);
    if (!bays) return;
    const first = (axis === 'x' ? xs : ys)[0]?.at ?? 0;
    const axes = axesFromBays(bays.map((b) => sg(axis) * b), axis, first, d.naming, d.start.trim() || (d.naming === 'letters' ? 'A' : '1'));
    setGrid({ ...grid, axes: [...grid.axes.filter((a) => a.axis !== axis), ...axes] });
  }
  const editAxis = (a: GridAxis, patch: Partial<GridAxis>) => setGrid({ ...grid, axes: grid.axes.map((x) => (x.id === a.id ? { ...x, ...patch } : x)) });
  const removeAxis = (a: GridAxis) => setGrid({ ...grid, axes: grid.axes.filter((x) => x.id !== a.id) });
  /** An axis halfway between the last two, or 5 m past the only one. */
  function addAxis(axis: 'x' | 'y') {
    const list = axis === 'x' ? xs : ys;
    const a = list[list.length - 2], b = list[list.length - 1];
    const at = a && b ? (a.at + b.at) / 2 : (b?.at ?? 0) + sg(axis) * 5;
    const d = axis === 'x' ? bx : by;
    const [made] = axesFromBays([], axis, at, d.naming, `${b?.name ?? d.start}'`);
    setGrid({ ...grid, axes: [...grid.axes, made!] });
  }
</script>

<div class="sa" data-testid="storey-axes">
  {#if grid.axes.length === 0}
    <div class="sa-row" data-testid="grid-outline-row">
      <label class="sa-f">{planNamesIn(t('building.storeys.width'))} <QuantityInput bind:value={width} quantity="length" testid="grid-outline-width" /></label>
      <label class="sa-f">{planNamesIn(t('building.storeys.depth'))} <QuantityInput bind:value={depth} quantity="length" testid="grid-outline-depth" /></label>
      <label class="sa-f">{t('building.storeys.origin')} <span class="sa-pair"><QuantityInput bind:value={ox} quantity="length" showUnit={false} /><QuantityInput bind:value={oy} quantity="length" showUnit={false} /></span></label>
      <button class="pk-btn pk-btn-primary" onclick={outline} data-testid="grid-outline">{t('building.storeys.makeOutline')}</button>
      <InfoTip text={t('building.storeys.orBays')} />
    </div>
  {/if}
    {#each [{ axis: 'x' as const, d: bx, list: xs }, { axis: 'y' as const, d: by, list: ys }] as row (row.axis)}
      <div class="sa-dir" data-testid="grid-dir-{row.axis}">
        <div class="sa-head">{planNamesIn(t(`grid.dir.${row.axis}`))}{#if row.list.length} · {row.list.map((a) => a.name).join(' ')}{/if}</div>
        <div class="sa-row">
          <label class="sa-f sa-grow">{t('grid.bays')}
            <span class="sa-pair"><input bind:value={row.d.bays} placeholder="6; 7,5; 6" data-testid="grid-bays-{row.axis}" /> {lenUnit}</span>
          </label>
          <label class="sa-f">{t('grid.naming')}
            <select bind:value={row.d.naming}><option value="letters">A, B, C…</option><option value="numbers">1, 2, 3…</option></select>
          </label>
          <button class="pk-btn" disabled={!parseBays(row.d.bays)} onclick={() => generate(row.axis)} data-testid="grid-generate-{row.axis}">{t('grid.generate')}</button>
          {#if row.list.length}<button class="pk-btn" onclick={() => addAxis(row.axis)} data-testid="grid-add-{row.axis}">{t('grid.addAxis')}</button>{/if}
        </div>
        <table class="sa-table">
          <tbody>
            {#each row.list as a (a.id)}
              <tr data-testid="grid-axis-{a.name}">
                <td><input class="sa-cell" value={a.name} onchange={(e) => editAxis(a, { name: e.currentTarget.value.trim() || a.name })} aria-label={t('grid.name')} /></td>
                <td><QuantityInput cls="sa-cell sa-num" showUnit={false} value={sg(a.axis) * a.at} quantity="length" onchange={(v) => editAxis(a, { at: sg(a.axis) * v })} /></td>
                <td class="sa-unit">{axisName(row.axis === 'x' ? 0 : 1).toLowerCase()} ({unitQ('length')})</td>
                <td><button class="sa-x" title={t('grid.remove')} aria-label={t('grid.remove')} onclick={() => removeAxis(a)}>×</button></td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/each}
    {#if grid.axes.length}<label class="sa-check"><input type="checkbox" bind:checked={uiStore.snapToAxes} data-testid="grid-snap" /> {t('grid.snap')}</label>{/if}
</div>

<style>
  .sa { display: flex; flex-direction: column; gap: 6px; font-size: 0.68rem; }
  .sa-row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 6px; }
  .sa-f { display: flex; flex-direction: column; gap: 2px; font-size: 0.62rem; color: var(--st-text-3); }
  .sa-f :global(input) { width: 4.5rem; }
  .sa-grow { flex: 1 1 120px; }
  .sa-grow input { width: 100%; }
  .sa-pair { display: flex; gap: 4px; align-items: center; }
  .sa-dir { display: flex; flex-direction: column; gap: 4px; padding-top: 4px; border-top: 1px solid var(--st-hair); }
  .sa-dir:first-child { border-top: none; }
  .sa-head { font-weight: 600; color: var(--st-text-2); }
  .sa-table { border-collapse: collapse; }
  .sa-table td { padding: 0 3px; }
  .sa-cell, .sa-table :global(input.sa-cell) { width: 4rem; font-size: 0.66rem; background: transparent; border: 1px solid transparent; color: var(--st-text); }
  .sa-table :global(input.sa-cell:focus) { border-color: var(--st-interactive); background: var(--st-surface); }
  .sa-table :global(input.sa-num) { text-align: right; font-family: var(--st-mono); }
  .sa-unit { color: var(--st-text-3); }
  .sa-x { border: none; background: none; color: var(--st-text-3); cursor: pointer; }
  .sa-check { display: flex; gap: 6px; align-items: center; }
</style>
