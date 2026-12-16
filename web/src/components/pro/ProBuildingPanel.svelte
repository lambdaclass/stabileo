<script lang="ts">
  import InfoTip from '../InfoTip.svelte';
  /**
   * The building, modelled step by step over each storey's template: the building's data, its
   * storeys and templates, then columns and walls, beams, slabs, stairs and ramps, and a review
   * before solving. The steps show their order and state without locking any; a step that needs an
   * earlier one says what is missing. What is drawn becomes the analysis model and a declared
   * physical element (`model/building`); every placement is one undo step.
   */
  import { modelStore, uiStore } from '../../lib/store';
  import { t, tp } from '../../lib/i18n';
  import { buildingUi, BUILDING_TOOLS, STEP_DRAWS, type BuildingTool } from '../../lib/store/building-ui.svelte';
  import BuildingSite from './building/BuildingSite.svelte';
  import BuildingColumns from './building/BuildingColumns.svelte';
  import BuildingBeams from './building/BuildingBeams.svelte';
  import BuildingSlabs from './building/BuildingSlabs.svelte';
  import BuildingStairs from './building/BuildingStairs.svelte';
  import BuildingReview from './building/BuildingReview.svelte';
  import BuildingLoads from './building/BuildingLoads.svelte';
  import ProGridPanel from './ProGridPanel.svelte';
  import BuildingDrawButtons from './building/BuildingDrawButtons.svelte';
  import BuildingSelection from './building/BuildingSelection.svelte';
  import { untrack } from 'svelte';
  import { physicalGroups } from '../../lib/store/physical';
  import { designData } from '../../lib/store/design-data';
  import { buildingIssues } from '../../lib/model/building/review';
  import { slopePlateIds } from '../../lib/model/building/plate-types';
  import { adoptDrawnElsewhere } from '../../lib/model/building/organize-import';
  import { planDraw } from '../../lib/store/plan-draw.svelte';
  import { seatBuildingSelfWeight } from '../../lib/model/building/storey-loads';

  const levels = $derived(modelStore.grid?.levels ?? []);
  const ready = $derived(levels.length >= 2);
  /** Opened with no storeys, the panel starts on them: nothing else can be drawn yet. */
  if (untrack(() => !ready && buildingUi.tool !== 'site')) buildingUi.tool = 'storeys';
  const tool = $derived<BuildingTool>(buildingUi.tool);
  const DRAWN: ReadonlySet<BuildingTool> = new Set(['columns', 'beams', 'slabs', 'stairs']);

  const done = $derived.by(() => {
    void modelStore.model.groups; void modelStore.designData;
    const slopes = slopePlateIds();
    const kinds = new Set(physicalGroups().map((g) => (slopes.has(g.id) ? 'stair' : g.physical.kind)));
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
  /** The step that gives what `missing` asks for. */
  const needed = $derived(DRAWN.has(tool) && !ready ? BUILDING_TOOLS[1]! : !done.columns ? 'columns' : 'beams');
  const next = $derived(BUILDING_TOOLS[BUILDING_TOOLS.indexOf(tool) + 1] ?? null);
  // While the building is modelled its loads are not drawn, unless «Review and loads» turns them on; leaving puts them back as they were.
  $effect(() => {
    const before = untrack(() => uiStore.showLoads3D);
    untrack(() => { buildingUi.showLoads = false; });
    return () => { uiStore.showLoads3D = before; };
  });
  $effect(() => { uiStore.showLoads3D = buildingUi.showLoads; });
  // A building begun here weighs itself (`seatBuildingSelfWeight`): before its first element, while it has no self-weight rule.
  $effect(() => { void modelStore.modelVersion; untrack(() => seatBuildingSelfWeight()); });
  // Bars and shells drawn with the other tools join the building's lists as they are, inferred; a moment after the edit, not on every stroke of a drawing.
  $effect(() => {
    void modelStore.modelVersion; void modelStore.model.groups;
    if (planDraw.active) return;
    const wait = setTimeout(() => adoptDrawnElsewhere(), 300);
    return () => clearTimeout(wait);
  });
  // Another step opened while drawing: the drawing becomes that step's.
  let stepBefore = untrack(() => tool);
  $effect(() => {
    const now = tool;
    if (now === stepBefore) return;
    stepBefore = now;
    untrack(() => planDraw.followStep(STEP_DRAWS[now]));
  });
  /** Whether the row of steps is shown; kept for the next visit. */
  const STEPS_KEY = 'stabileo-building-steps';
  let stepsOpen = $state((() => { try { return localStorage.getItem(STEPS_KEY) !== 'closed'; } catch { return true; } })());
  const STEP_HINT: Partial<Record<string, string[]>> = {
    columns: ['building.col.drawHint'],
    beams: ['building.beam.drawHint'],
    slabs: ['building.slab.drawHint', 'building.slabs.meshAtSolveHint'],
    stairs: ['building.stairs.drawHint'],
  };
  const stepHint = $derived((STEP_HINT[tool] ?? []).map((k) => t(k)).join(' '));
  function toggleSteps() { stepsOpen = !stepsOpen; try { localStorage.setItem(STEPS_KEY, stepsOpen ? 'open' : 'closed'); } catch { /* not kept */ } }
</script>

<div class="pk bd" data-testid="building-panel">
  <div class="bd-head" class:closed={!stepsOpen}>
    <div class="bd-bar">
      <button class="bd-toggle" onclick={toggleSteps} aria-expanded={stepsOpen} title={t(stepsOpen ? 'building.steps.hide' : 'building.steps.show')} data-testid="building-steps-toggle">
        <span class="bd-chev">{stepsOpen ? '▾' : '▸'}</span>
        <span class="bd-now">{BUILDING_TOOLS.indexOf(tool)} · {t(`building.tab.${tool}`)}</span>
      </button>
      <InfoTip text={stepHint || t('building.explain')} testid={stepHint ? 'building-step-help' : 'building-help'} />
    </div>
    {#if stepsOpen}
      <nav class="bd-steps" aria-label={t('building.title')}>
        <ol role="tablist">
          {#each BUILDING_TOOLS as k, i (k)}
            <li>
              <button role="tab" class="bd-step" class:on={tool === k} class:done={done[k]} aria-selected={tool === k}
                      onclick={() => (buildingUi.tool = k)} data-testid="building-tab-{k}" title={t(`building.tab.${k}.hint`)}>
                <b class="bd-n">{done[k] ? '✓' : k === 'review' && issues.some((x) => x.severity !== 'info') ? '!' : i}</b>
                <span class="bd-label">{t(`building.tab.${k}`)}</span>
              </button>
            </li>
          {/each}
        </ol>
      </nav>
    {/if}
    {#if ready}<BuildingDrawButtons {tool} />{/if}
  </div>

  {#if missing}
    <div class="bd-need">
      <p class="pk-warn" role="status" data-testid={DRAWN.has(tool) && !ready ? 'building-need-levels' : 'building-need'}>{missing}</p>
      <button class="pk-btn" onclick={() => (buildingUi.tool = needed)} data-testid="building-go-needed">{t(`building.tab.${needed}`)} →</button>
    </div>
  {/if}
  <BuildingSelection />

  {#if tool === 'site'}
    <BuildingSite />
  {:else if tool === 'storeys'}
    <ProGridPanel embedded />
  {:else if tool === 'columns'}
    <BuildingColumns />
  {:else if tool === 'beams'}
    <BuildingBeams />
  {:else if tool === 'slabs'}
    <BuildingSlabs />
  {:else if tool === 'stairs'}
    <BuildingStairs />
  {:else}
    <BuildingLoads />
    <BuildingReview {issues} />
  {/if}

  {#if next && done[tool] && tool !== 'storeys'}
    <button class="pk-btn bd-next" onclick={() => (buildingUi.tool = next)} data-testid="building-next-step">{tp('building.step.next', { step: t(`building.tab.${next}`) })}</button>
  {/if}
</div>

<style>
  /* The panel's top inset is the head's own: with it outside, the head rode up that far before it stuck. */
  .bd { padding-top: 0; }
  .bd-head { position: sticky; top: 0; z-index: 3; margin: 0 0 6px; padding: 12px 0 6px; background: var(--st-surface); border-bottom: 1px solid var(--st-hair); }
  .bd-head.closed { padding-bottom: 4px; }
  .bd-bar { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; }
  .bd-head.closed .bd-bar { margin-bottom: 0; }
  .bd-toggle { display: inline-flex; align-items: center; gap: 6px; border: none; background: none; padding: 2px 0; color: var(--st-text-2); font-size: 0.68rem; cursor: pointer; text-transform: uppercase; letter-spacing: 0.04em; }
  .bd-toggle:hover { color: var(--st-text); }
  .bd-chev { color: var(--st-text-3); width: 0.8em; }
  .bd-steps ol { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; margin: 0; padding: 0; list-style: none; }
  .bd-step { width: 100%; height: 50px; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 3px; padding: 5px 2px 3px; font-size: 0.6rem; line-height: 1.15;
    background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); color: var(--st-text-2); cursor: pointer; text-align: center; overflow: hidden; }
  .bd-label { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .bd-step:hover { background: var(--st-surface-3); color: var(--st-text); }
  .bd-step.on { border-color: var(--st-accent); color: var(--st-text); background: var(--st-surface-3); }
  .bd-n { display: inline-grid; place-items: center; width: 16px; height: 16px; flex: none; border-radius: 50%; font-size: 0.6rem; font-weight: 600;
    border: 1px solid var(--st-hair-strong); color: var(--st-text-3); }
  .bd-step.on .bd-n { border-color: var(--st-accent); color: var(--st-accent); }
  .bd-step.done .bd-n { border-color: var(--st-ok); color: var(--st-ok); }
  .bd-need { display: flex; align-items: center; gap: 8px; margin: 0 0 6px; }
  .bd-need p { flex: 1; font-size: 0.72rem; }
  .bd-need .pk-btn { flex: none; }
  .bd-next { align-self: flex-start; font-size: 0.7rem; margin: 6px 0; }
</style>
