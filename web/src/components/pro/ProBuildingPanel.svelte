<script lang="ts">
  /**
   * The building, modelled step by step over each storey's template: the building's data, its
   * storeys and templates, then columns and walls, beams, slabs, stairs and ramps, and a review
   * before solving. The steps show their order and state without locking any; a step that needs an
   * earlier one says what is missing. What is drawn becomes the analysis model and a declared
   * physical element (`model/building`); every placement is one undo step.
   */
  import { modelStore } from '../../lib/store';
  import { t, tp } from '../../lib/i18n';
  import { buildingUi, BUILDING_TOOLS, type BuildingTool } from '../../lib/store/building-ui.svelte';
  import BuildingSite from './building/BuildingSite.svelte';
  import BuildingColumns from './building/BuildingColumns.svelte';
  import BuildingBeams from './building/BuildingBeams.svelte';
  import BuildingSlabs from './building/BuildingSlabs.svelte';
  import BuildingStairs from './building/BuildingStairs.svelte';
  import BuildingReview from './building/BuildingReview.svelte';
  import ProGridPanel from './ProGridPanel.svelte';
  import BuildingStorey from './building/BuildingStorey.svelte';
  import BuildingSelection from './building/BuildingSelection.svelte';
  import HelpTip from '../HelpTip.svelte';
  import { untrack } from 'svelte';
  import { physicalGroups } from '../../lib/store/physical';
  import { designData } from '../../lib/store/design-data';
  import { buildingIssues } from '../../lib/model/building/review';

  const levels = $derived(modelStore.grid?.levels ?? []);
  const ready = $derived(levels.length >= 2);
  /** Opened with no storeys, the panel starts on them: nothing else can be drawn yet. */
  if (untrack(() => !ready && buildingUi.tool !== 'site')) buildingUi.tool = 'storeys';
  const tool = $derived<BuildingTool>(buildingUi.tool);
  const DRAWN: ReadonlySet<BuildingTool> = new Set(['columns', 'beams', 'slabs', 'stairs']);

  const done = $derived.by(() => {
    void modelStore.model.groups; void modelStore.designData;
    const kinds = new Set(physicalGroups().map((g) => g.physical.kind));
    return {
      site: !!designData().buildingMaterials, storeys: ready, columns: kinds.has('column') || kinds.has('wall'), beams: kinds.has('beam'),
      slabs: kinds.has('slab'), stairs: (designData().stairs?.length ?? 0) > 0 || kinds.has('stair') || kinds.has('ramp'), review: false,
    } as Record<BuildingTool, boolean>;
  });
  const issues = $derived.by(() => { void modelStore.model.groups; void modelStore.modelVersion; return tool === 'review' || done.columns ? buildingIssues() : []; });
  /** What a step needs that an earlier one has not given, said on it. */
  const missing = $derived<string | null>(
    DRAWN.has(tool) && !ready ? t('building.needLevels')
      : (tool === 'beams' || tool === 'slabs') && !done.columns ? t('building.steps.needColumns')
        : tool === 'slabs' && !done.beams ? t('building.steps.needBeams') : null,
  );
  const next = $derived(BUILDING_TOOLS[BUILDING_TOOLS.indexOf(tool) + 1] ?? null);
  let last = $state<string | null>(null);
  const report = (text: string) => (last = text);
  $effect(() => { void tool; last = null; });
</script>

<div class="pk bd" data-testid="building-panel">
  <nav class="bd-steps" aria-label={t('building.title')}>
    <ol role="tablist">
      {#each BUILDING_TOOLS as k, i (k)}
        <li>
          <button role="tab" class="bd-step" class:on={tool === k} class:done={done[k]} aria-selected={tool === k}
                  onclick={() => (buildingUi.tool = k)} data-testid="building-tab-{k}" title={t(`building.tab.${k}.hint`)}>
            <b class="bd-n">{done[k] ? '✓' : k === 'review' && issues.length ? '!' : i}</b>
            <span>{t(`building.tab.${k}`)}</span>
          </button>
        </li>
      {/each}
    </ol>
    <HelpTip text={t('building.explain')} side="left"><span class="bd-help" aria-label={t('building.explain')}>?</span></HelpTip>
  </nav>

  {#if missing}<p class="pk-warn bd-need" role="status" data-testid={DRAWN.has(tool) && !ready ? 'building-need-levels' : 'building-need'}>{missing}</p>{/if}
  {#if last}<p class="pk-hint bd-result" data-testid="building-result" role="status">{last}</p>{/if}
  {#if DRAWN.has(tool) && ready}<BuildingStorey />{/if}
  <BuildingSelection />

  {#if tool === 'site'}
    <BuildingSite />
  {:else if tool === 'storeys'}
    <ProGridPanel embedded />
  {:else if tool === 'columns'}
    <BuildingColumns {report} />
  {:else if tool === 'beams'}
    <BuildingBeams {report} />
  {:else if tool === 'slabs'}
    <BuildingSlabs {report} />
  {:else if tool === 'stairs'}
    <BuildingStairs {report} />
  {:else}
    <BuildingReview {issues} />
  {/if}

  {#if next && done[tool] && tool !== 'storeys'}
    <button class="pk-btn bd-next" onclick={() => (buildingUi.tool = next)} data-testid="building-next-step">{tp('building.step.next', { step: t(`building.tab.${next}`) })}</button>
  {/if}
</div>

<style>
  .bd-steps { display: flex; align-items: flex-start; gap: 4px; margin: 0 0 6px; }
  .bd-steps ol { display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px; margin: 0; padding: 0; list-style: none; flex: 1; min-width: 0; }
  .bd-step { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 4px 1px; font-size: 0.6rem; line-height: 1.15;
    background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); color: var(--st-text-2); cursor: pointer; text-align: center; }
  .bd-step:hover { background: var(--st-surface-3); color: var(--st-text); }
  .bd-step.on { border-color: var(--st-accent); color: var(--st-text); background: var(--st-surface-3); }
  .bd-n { display: inline-grid; place-items: center; width: 16px; height: 16px; border-radius: 50%; font-size: 0.6rem; font-weight: 600;
    border: 1px solid var(--st-hair-strong); color: var(--st-text-3); }
  .bd-step.on .bd-n { border-color: var(--st-accent); color: var(--st-accent); }
  .bd-step.done .bd-n { border-color: var(--st-ok); color: var(--st-ok); }
  .bd-help { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; border: 1px solid var(--st-hair-strong);
    font-size: 0.66rem; color: var(--st-text-3); cursor: help; margin-top: 8px; }
  .bd-need { margin: 0 0 6px; font-size: 0.72rem; }
  .bd-next { align-self: flex-start; font-size: 0.7rem; margin: 6px 0; }
  .bd-result { position: sticky; top: 0; z-index: 1; background: var(--st-surface); padding: 4px 6px; border-left: 2px solid var(--st-hair-strong); }
</style>
