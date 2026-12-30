<script lang="ts">
  import QuantityInput from '../loads/QuantityInput.svelte';
  import { fmtBare, unitQ } from '../../../lib/store/display-units.svelte';
  import InfoTip from '../../InfoTip.svelte';
  /**
   * The building's loads, before the review: two ways that live together. The simple one, as
   * CYPECAD has it, a dead and a live load per storey over its slabs, where the live load can be
   * taken from the use of the floor (CIRSOC 101-2025, Tabla 4.1). The precise one, the loads by
   * code from the auto-generator, and the zones of each use and the loads drawn on the plan, all
   * of which add to the storey's.
   */
  import { t, tp } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store/model.svelte';
  import { sortedLevels, type Level } from '../../../lib/model/grid';
  import { buildingSelfWeight, setBuildingSelfWeight, setStoreyLoad, storeyLoad, type StoreyLoad } from '../../../lib/model/building/storey-loads';
  import { OCCUPANCY_TABLE_2025 } from '../../../lib/codes/cirsoc101/live-loads';
  import ProAutoLoadsDialog from '../ProAutoLoadsDialog.svelte';
  import BuildingLoadList from './BuildingLoadList.svelte';
  import { buildingUi } from '../../../lib/store/building-ui.svelte';
  import { deadCaseId } from '../../../lib/store/use-zones';
  import { layerSegments, placeFacades, wallLines } from '../../../lib/model/building/facades';
  import { onMount } from 'svelte';
  import { prepareAnalysisModel } from '../../../lib/store/prepare-analysis-model';
  import { syncDefinedLoads } from '../../../lib/store/defined-loads';

  const storeys = $derived(sortedLevels(modelStore.grid).slice(1).reverse());
  const uses = OCCUPANCY_TABLE_2025.filter((o) => o.uniformKNm2 !== null);
  let autoOpen = $state(false);
  let note = $state<string | null>(null);

  const loadOf = (l: Level, k: StoreyLoad) => { void modelStore.model.groups; return storeyLoad(l, k); };
  function set(l: Level, k: StoreyLoad, v: number | null) {
    note = setStoreyLoad(l, k, v) ? null : t(`building.storeys.noCase.${k}`);
  }
  function byUse(l: Level, key: string) {
    const row = uses.find((o) => o.key === key);
    if (row?.uniformKNm2 != null) set(l, 'live', row.uniformKNm2);
  }
  /** The same dead and live load on every storey, from the top one's row. */
  const selfWeight = $derived.by(() => { void modelStore.modelVersion; return buildingSelfWeight(); });
  function sameForAll() {
    const top = storeys[0];
    if (!top) return;
    const d = loadOf(top, 'dead'), q = loadOf(top, 'live');
    modelStore.batch(() => { for (const l of storeys.slice(1)) { setStoreyLoad(l, 'dead', d); setStoreyLoad(l, 'live', q); } });
  }
  const templated = $derived(modelStore.underlays.filter((u) => (u.layers?.length ?? 0) > 0));
  let facTpl = $state(''), facLayer = $state(''), facLoad = $state(6), facWidth = $state(0.15), facNote = $state<string | null>(null);
  $effect(() => { if (!templated.some((u) => u.id === facTpl)) facTpl = templated[0]?.id ?? ''; });
  const facUnderlay = $derived(templated.find((u) => u.id === facTpl));
  const facLayers = $derived(facUnderlay?.layers ?? []);
  $effect(() => { if (!facLayers.includes(facLayer)) facLayer = facLayers.find((l) => /mur|wall|tab|par/i.test(l)) ?? facLayers[0] ?? ''; });
  const facWalls = $derived(facUnderlay && facLayer ? wallLines(layerSegments(facUnderlay, facLayer), facWidth > 0 ? facWidth : 0.15) : []);
  function placeWalls() {
    const u = facUnderlay, w = facLoad;
    const dead = deadCaseId() ?? modelStore.model.loadCases[0]?.id;
    if (!u || !(w > 0) || dead === undefined) return;
    const r = placeFacades(facWalls, u.z, w, dead);
    facNote = tp('building.facades.placed', { n: r.placed, missing: r.noSlab });
  }
  const drawn = $derived.by(() => { void modelStore.model.groups; return [...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad' && (g.data as { drawn?: unknown } | undefined)?.drawn).length; });

  /*
   * Every load on the shells it acts on, as the solve will have it: the slabs meshed and the loads
   * stated as definitions written onto them, beside those put on shells and beams at once (a
   * stair's, a partition's on its beam). When the loads are shown, and not before: it meshes.
   */
  let ready = $state<string | null>(null);
  function prepare() {
    const r = prepareAnalysisModel();
    syncDefinedLoads();
    const p = r.plates;
    ready = p.ok ? null : 'error' in p ? p.error
      : tp({ needsMesh: 'plates.analysisNeedsMesh', invalid: 'plates.analysisInvalid', localLoads: 'plates.analysisLocalLoads', refused: 'plates.analysisMeshRefused' }[p.reason], { names: p.plates.join(', ') });
  }
  onMount(() => { if (buildingUi.showLoads) prepare(); });
  function show(v: boolean) {
    if (v) prepare();
    buildingUi.showLoads = v;
  }
</script>

<section class="pk-card bl" data-testid="building-loads">
  <h4 class="pk-heading">{t('building.loads.title')}<InfoTip text={t('building.loads.hint')} /></h4>
  <label class="bl-show" title={t('building.loads.showHint')}><input type="checkbox" bind:checked={() => buildingUi.showLoads, show} data-testid="building-loads-show" /> {t('building.loads.show')}</label>
  {#if ready}<p class="pk-warn" role="status" data-testid="building-loads-unready">{ready}</p>{/if}

  <h5 class="bl-h">{t('building.loads.simple')}</h5>
  <label class="bl-show" title={t('building.loads.selfWeightHint')}><input type="checkbox" checked={selfWeight} onchange={(e) => { if (!setBuildingSelfWeight(e.currentTarget.checked)) e.currentTarget.checked = false; }} data-testid="building-self-weight" /> {t('building.loads.selfWeight')}</label>
  <table class="bl-t">
    <thead><tr><th>{t('building.storeys.name')}</th><th title={t('building.loads.deadHint')}>CM <span class="bl-u">{unitQ('areaLoad')}</span></th><th title={t('building.loads.liveHint')}>Q <span class="bl-u">{unitQ('areaLoad')}</span></th><th>{t('building.loads.use')}</th></tr></thead>
    <tbody>
      {#each storeys as l (l.id)}
        <tr data-testid="storey-loads-{l.name}">
          <td>{l.name}</td>
          <td><QuantityInput nullable showUnit={false} cls="bl-num" value={loadOf(l, 'dead')} quantity="areaLoad" placeholder="0" onchange={(v) => set(l, 'dead', v)} ariaLabel={tp('building.storeys.deadOf', { name: l.name })} testid="storey-dead-{l.name}" /></td>
          <td><QuantityInput nullable showUnit={false} cls="bl-num" value={loadOf(l, 'live')} quantity="areaLoad" placeholder="0" onchange={(v) => set(l, 'live', v)} ariaLabel={tp('building.storeys.liveOf', { name: l.name })} testid="storey-live-{l.name}" /></td>
          <td><select value="" onchange={(e) => { byUse(l, e.currentTarget.value); e.currentTarget.value = ''; }} aria-label={tp('building.loads.useOf', { name: l.name })} data-testid="storey-use-{l.name}">
            <option value="">{t('building.loads.byUse')}</option>
            {#each uses as o (o.key)}<option value={o.key}>{t(o.labelKey)} · {fmtBare(o.uniformKNm2 ?? 0, 'areaLoad', 3)}</option>{/each}
          </select></td>
        </tr>
      {/each}
    </tbody>
  </table>
  {#if storeys.length > 1}<button class="pk-btn bl-all" onclick={sameForAll} data-testid="storey-loads-same">{t('building.loads.sameForAll')}</button>{/if}
  {#if note}<p class="pk-warn" role="status">{note}</p>{/if}

  <h5 class="bl-h">{t('building.loads.precise')}<InfoTip text={t('building.loads.preciseHint')} /></h5>
  <div class="bl-row">
    <button class="pk-btn" onclick={() => (autoOpen = true)} data-testid="building-loads-auto">{t('autoLoad.autoGenBtn')}</button>
    {#if drawn}<span class="pk-hint">{tp('building.loads.drawnN', { n: drawn })}</span>{/if}
  </div>

  {#if templated.length}
    <details class="bl-fac" data-testid="building-facades">
      <summary>{t('building.facades.title')}<InfoTip text={t('building.facades.hint')} /></summary>
      <div class="bl-row">
        <label>{t('building.storeys.template')} <select bind:value={facTpl} data-testid="facade-template">{#each templated as u (u.id)}<option value={u.id}>{u.name}</option>{/each}</select></label>
        <label>{t('building.facades.layer')} <select bind:value={facLayer} data-testid="facade-layer">{#each facLayers as l (l)}<option value={l}>{l}</option>{/each}</select></label>
      </div>
      <div class="bl-row">
        <label>{t('building.facades.load')} <QuantityInput cls="bl-num" bind:value={facLoad} quantity="distributedLoad" testid="facade-load" /></label>
        <label>{t('planDraw.loadWidth')} <QuantityInput cls="bl-num" bind:value={facWidth} quantity="sectionDim" testid="facade-width" /></label>
        <button class="pk-btn" disabled={!facWalls.length} onclick={placeWalls} data-testid="facade-place">{tp('building.facades.place', { n: facWalls.length })}</button>
      </div>
      {#if facNote}<p class="pk-hint" role="status" data-testid="facade-note">{facNote}</p>{/if}
    </details>
  {/if}
</section>

<BuildingLoadList />

<ProAutoLoadsDialog open={autoOpen} onclose={() => (autoOpen = false)} />

<style>
  .bl-show { display: flex; align-items: center; gap: 4px; font-size: 0.7rem; color: var(--st-text-2); margin: 0 0 4px; }
  .bl-h { margin: 8px 0 4px; font-size: 0.66rem; font-weight: 600; color: var(--st-text-2); text-transform: uppercase; letter-spacing: 0.04em; }
  .bl-t { width: 100%; border-collapse: collapse; font-size: 0.68rem; }
  .bl-t th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 1px 3px; }
  .bl-t td { padding: 1px 3px; }
  .bl-t select { font: inherit; max-width: 9rem; }
  .bl-u { font-weight: 400; color: var(--st-text-3); }
  :global(.bl-num) { width: 3.6em; text-align: right; font: inherit; }
  .bl-all { margin-top: 4px; font-size: 0.66rem; }
  .bl-row { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin: 3px 0; font-size: 0.68rem; color: var(--st-text-2); }
  .bl-fac { margin-top: 8px; }
  .bl-fac summary { cursor: pointer; font-size: 0.68rem; color: var(--st-text-2); }
  .bl-row select { font: inherit; max-width: 9rem; }
</style>
