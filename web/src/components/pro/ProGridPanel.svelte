<script lang="ts">
  /**
   * The building's storeys, with what each is drawn over: the storeys' table beside the building
   * in section, the templates (a DXF, or the plans of a linked IFC) laid storey by storey, and, for
   * a building with no template, its outline and axes. The Building mode's first step, and the
   * ribbon's "Grid and levels".
   *
   * Every change is one undo step and none touches the analysis (`modelStore.setGrid`).
   */
  import { tick, untrack } from 'svelte';
  import { similarityIssues } from '../../lib/model/similar-storeys';
  import { freshLevelNames } from '../../lib/model/storeys';
  import { along } from '../../lib/axes/display';
  import { modelStore, uiStore } from '../../lib/store';
  import { t, tp } from '../../lib/i18n';
  import { gridFromModel, levelsFromHeights, parseBays, sortedLevels, fmt, type Level, type StructuralGrid } from '../../lib/model/grid';
  import { toDisplay, fromDisplay, unitLabel } from '../../lib/utils/units';
  import QuantityInput from './loads/QuantityInput.svelte';
  import UnderlayCard from './building/UnderlayCard.svelte';
  import LinkedModelsCard from './building/LinkedModelsCard.svelte';
  import StoreyTable from './building/StoreyTable.svelte';
  import StoreyAxes from './building/StoreyAxes.svelte';
  import { buildingUi } from '../../lib/store/building-ui.svelte';
  import { federation } from '../../lib/store/federation.svelte';

  /** Inside the Building mode, its first step: the way on is the next step, not the panel itself. */
  let { embedded = false }: { embedded?: boolean } = $props();

  const grid = $derived<StructuralGrid>(modelStore.grid ?? { axes: [], levels: [] });
  const levels = $derived(sortedLevels(grid));
  const activeZ = $derived(uiStore.workingPlane === 'XY' ? uiStore.nodeCreateZ : null);
  const lenUnit = $derived(unitLabel('length', uiStore.unitSystem));
  const shownList = (vs: number[]) => vs.map((v) => fmt(toDisplay(v, 'length', uiStore.unitSystem))).join('; ');
  const readList = (s: string) => parseBays(s)?.map((v) => fromDisplay(v, 'length', uiStore.unitSystem)) ?? null;
  const setGrid = (next: StructuralGrid) => modelStore.setGrid(next);

  let heights = $state(shownList([3, 3, 3]));
  let base = $state(0);
  let names = $state('');
  /** Storeys from their heights, replacing the levels there were. */
  function generateLevels() {
    const h = readList(heights);
    if (h) setGrid({ ...grid, levels: levelsFromHeights(h, along(2).sign * base, names.split(/[;,]/)) });
  }
  /** Storeys added over the top one, from their heights. */
  let more = $state(shownList([3]));
  function addOnTop() {
    const h = readList(more), top = levels[levels.length - 1];
    if (!h || !top) return;
    const added = levelsFromHeights(h, top.z).slice(1);
    const names = freshLevelNames(grid.levels, levels.length, added.length);
    const made = added.map((l, i) => ({ ...l, name: names[i]! }));
    setGrid({ ...grid, levels: [...grid.levels, ...made] });
  }

  /** The storeys the model's nodes suggest, offered when it has nodes and no storeys. */
  const fromModel = $derived(levels.length === 0 && modelStore.nodes.size > 0 ? gridFromModel(modelStore.nodes.values(), modelStore.elements.values()) : null);
  /** A linked IFC's storeys, offered when there are none yet. */
  const ifcStoreys = $derived.by(() => {
    void modelStore.designData;
    if (levels.length > 0) return [];
    const all = new Map<string, number>();
    for (const l of federation().links) for (const [name, z] of Object.entries(l.storeys ?? {})) if (Number.isFinite(z)) all.set(name, z);
    return [...all.entries()].sort((a, b) => a[1] - b[1]);
  });
  function takeIfc() {
    setGrid({ ...grid, levels: ifcStoreys.map(([name, z], i) => ({ ...levelsFromHeights([], z)[0]!, name: name || `N${i}` })) });
  }

  const similarIssues = $derived(similarityIssues(levels));
  const hasTemplate = $derived(modelStore.underlays.length > 0);
  let templateFor = $state<string | null>(null);
  /** Open while there is no template yet: it is what the storeys wait for. */
  let templatesOpen = $state(untrack(() => modelStore.underlays.length === 0));
  let templatesEl = $state<HTMLElement | null>(null);
  /** «Load» on a storey's row: the templates open on that storey, and the file is asked for at once. */
  async function onTemplate(l: Level) {
    templateFor = l.id;
    templatesOpen = true;
    uiStore.setActiveLevel(l.z);
    await tick();
    templatesEl?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    templatesEl?.querySelector<HTMLInputElement>('[data-testid="underlay-file"]')?.click();
  }
</script>

<div class="pk gr" data-testid="grid-panel">
  <section class="pk-card">
    <h4 class="pk-heading">{t('building.storeys.title')}</h4>
    {#if levels.length === 0}
      {#if fromModel && fromModel.levels.length > 0}
        <div class="gr-offer" data-testid="grid-from-model-offer">
          <span>{tp('building.storeys.fromModel', { n: fromModel.levels.length })}</span>
          <button class="pk-btn" onclick={() => setGrid(fromModel!)} data-testid="grid-from-model">{t('building.storeys.fromModelTake')}</button>
        </div>
      {/if}
      {#if ifcStoreys.length > 0}
        <div class="gr-offer" data-testid="grid-from-ifc-offer">
          <span>{tp('building.storeys.fromIfc', { n: ifcStoreys.length })}</span>
          <button class="pk-btn" onclick={takeIfc} data-testid="grid-from-ifc">{t('building.storeys.fromIfcTake')}</button>
        </div>
      {/if}
      <div class="pk-row gr-wrap">
        <label class="gr-field gr-grow">{t('grid.heights')}
          <span class="gr-unit"><input bind:value={heights} placeholder="3; 3; 3" data-testid="grid-heights" /> {lenUnit}</span>
        </label>
        <label class="gr-field gr-narrow">{t('grid.base')}<QuantityInput bind:value={base} quantity="length" /></label>
        <label class="gr-field gr-grow">{t('grid.levelNames')}<input bind:value={names} placeholder={t('grid.levelNamesPlaceholder')} /></label>
        <button class="pk-btn pk-btn-primary" disabled={!parseBays(heights)} onclick={generateLevels} data-testid="grid-generate-levels">{t('grid.generate')}</button>
      </div>
    {:else}
      <div class="gr-storeys">
        <StoreyTable {levels} {activeZ} ontemplate={onTemplate} />
      </div>
      <div class="pk-row gr-wrap gr-more">
        <label class="gr-field gr-grow">{t('building.storeys.addOnTop')}
          <span class="gr-unit"><input bind:value={more} placeholder="3; 3" data-testid="grid-add-heights" /> {lenUnit}</span>
        </label>
        <button class="pk-btn" disabled={!parseBays(more)} onclick={addOnTop} data-testid="grid-add-levels">{t('building.storeys.add')}</button>
        <button class="pk-btn gr-del" onclick={() => setGrid({ axes: grid.axes, levels: [] })} data-testid="grid-clear">{t('building.storeys.clear')}</button>
      </div>
      {#each similarIssues as i (i.level + i.issue)}<p class="pk-warn" data-testid="grid-similar-issue">{tp(`storeys.issue.${i.issue}`, { name: levels.find((l) => l.id === i.level)?.name ?? i.level })}</p>{/each}
    {/if}
  </section>

  <details class="pk-card gr-sec" bind:open={templatesOpen} data-testid="grid-templates">
    <summary class="pk-heading">{t('building.storeys.templates')} <span class="gr-sum">· {hasTemplate ? tp('building.storeys.templatesN', { n: modelStore.underlays.length }) : t('building.storeys.templatesNone')}</span></summary>
    <div bind:this={templatesEl}>
      <UnderlayCard level={templateFor} />
      <LinkedModelsCard embedded />
    </div>
  </details>

  <details class="pk-card gr-sec" open={grid.axes.length > 0 || !hasTemplate} data-testid="grid-axes">
    <summary class="pk-heading">{t('building.storeys.axes')} <span class="gr-sum">· {grid.axes.length ? tp('building.storeys.axesN', { n: grid.axes.length }) : hasTemplate ? t('building.storeys.axesNotNeeded') : t('building.storeys.axesNone')}</span></summary>
    <StoreyAxes />
  </details>

  {#if levels.length >= 2}
    <button class="pk-btn" onclick={() => { buildingUi.tool = 'columns'; if (!embedded) uiStore.proActiveTab = 'building'; }} data-testid="grid-open-building">{t(embedded ? 'building.next.columns' : 'building.open')}</button>
  {/if}
</div>

<style>
  .gr-storeys { display: flex; gap: 6px; align-items: flex-start; }
  .gr-offer { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 4px 6px; margin-bottom: 6px; font-size: 0.68rem;
    border-left: 2px solid var(--st-interactive, var(--st-accent)); background: var(--st-surface-2); }
  .gr-wrap { flex-wrap: wrap; align-items: flex-end; }
  .gr-more { margin-top: 6px; }
  .gr-field { display: flex; flex-direction: column; gap: 2px; font-size: 0.62rem; color: var(--st-text-3); }
  .gr-field input, .gr-field :global(input) { min-width: 0; }
  .gr-unit { display: flex; align-items: center; gap: 4px; }
  .gr-unit input { flex: 1; }
  .gr-grow { flex: 1 1 120px; }
  .gr-narrow { width: 72px; }
  .gr-narrow :global(input) { width: 100%; }
  .gr-sec > summary { cursor: pointer; list-style: revert; }
  .gr-sum { font-weight: 400; color: var(--st-text-3); text-transform: none; letter-spacing: 0; font-size: 0.66rem; }
  :global(.gr .gr-del) { margin-left: auto; }
</style>
