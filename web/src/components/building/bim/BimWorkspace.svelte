<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { i18n, t, tp } from '../../../lib/i18n';
  import { historyStore, modelStore, uiStore } from '../../../lib/store';
  import { architecture } from '../../../lib/store/architecture';
  import { downloadText } from '../../../lib/store/file';
  import { constructionProps } from '../../../lib/engine/architecture/architecture';
  import { sayForce, saySize } from '../../../lib/building/format';
  import { buildingStarted, currentBuilding, startBuilding, storeysOfModel } from '../../../lib/building/project';
  import { addRoomsEverywhere, removeArchitecture } from '../../../lib/building/edit-architecture';
  import { removeStructure } from '../../../lib/building/edit-structure';
  import { FACADES, facadeLine, sectionDrawing, type Facade } from '../../../lib/building/views';
  import { ownWeightOn, weightReport, weightsOn } from '../../../lib/building/weights';
  import { bimUi, type BimTool, type BimView } from '../../../lib/building/ui.svelte';
  import { buildingMode } from '../../../lib/building/mode.svelte';
  import UnitInput from '../../UnitInput.svelte';
  import BuildingPlan from '../BuildingPlan.svelte';
  import BimSpace from './BimSpace.svelte';
  import SpaceRail from './SpaceRail.svelte';
  import ModeBar from '../ModeBar.svelte';
  import BimInspector from './BimInspector.svelte';
  import BimPermit from './permit/BimPermit.svelte';
  import BimPlanEditor from './BimPlanEditor.svelte';
  import BimSheets from './BimSheets.svelte';
  import BimSide from './BimSide.svelte';
  import BimTables from './BimTables.svelte';
  import BimTypes from './BimTypes.svelte';
  import BimToolIcon from './BimToolIcon.svelte';
  import { currentNetwork } from '../../../lib/building/network/current';
  import { COLOUR } from '../../../lib/building/network/look';
  import { isSteel } from '../../../lib/building/steel/bars';
  import { pen } from '../../../lib/building/network/pen.svelte';
  import NetworkPanel from './network/NetworkPanel.svelte';
  import NetworkStrip from './network/NetworkStrip.svelte';
  import RunInspector from './network/RunInspector.svelte';

  const started = $derived(buildingStarted());
  const known = $derived.by(() => { const n = modelStore.grid?.levels.length ?? 0; return n > 1 ? n : storeysOfModel().length; });
  const b = $derived(currentBuilding());
  const a = $derived(architecture());
  let editor = $state<BimPlanEditor>(), space = $state<BimSpace>(), rail = $state<SpaceRail>();
  let storeys = $state(2), height = $state(3);
  let upTo = $state('');
  let menu = $state(false);
  let busy = $state('');
  let report = $state<{ text: string; left: string[] } | null>(null);

  const TOOLS: Array<{ id: BimTool; key: string; group: number }> = [
    { id: 'select', key: 'V', group: 0 }, { id: 'wall', key: 'W', group: 1 }, { id: 'door', key: 'D', group: 1 }, { id: 'window', key: 'N', group: 1 }, { id: 'room', key: 'R', group: 1 }, { id: 'floor', key: 'F', group: 1 }, { id: 'roof', key: 'T', group: 1 },
    { id: 'column', key: 'C', group: 2 }, { id: 'beam', key: 'B', group: 2 }, { id: 'slab', key: 'L', group: 2 }, { id: 'stair', key: 'E', group: 2 }, { id: 'run', key: 'I', group: 4 }, { id: 'separator', key: 'P', group: 3 }, { id: 'section', key: 'S', group: 3 }, { id: 'measure', key: 'M', group: 3 }, { id: 'dimension', key: 'K', group: 3 },
  ];
  const VIEWS: BimView[] = ['plan', 'section', 'space', 'tables', 'sheets', 'types', 'permit'];

  $effect(() => { if (started && !b.levels.some((l) => l.id === bimUi.levelId)) bimUi.levelId = b.levels[0]?.id ?? ''; });
  $effect(() => {
    const first = (kind: string) => a.constructions.find((c) => c.kind === kind)?.id ?? '', has = (id: string) => a.constructions.some((c) => c.id === id);
    if (!has(bimUi.wall.type)) bimUi.wall.type = first('wall');
    if (!has(bimUi.floor.type)) bimUi.floor.type = first('floor');
    if (!has(bimUi.roof.type)) bimUi.roof.type = first('roof');
    for (const k of ['door', 'window'] as const) if (!a.openingTypes?.some((o) => o.id === bimUi[k])) bimUi[k] = a.openingTypes?.find((o) => o.kind === k && (k === 'window' || o.width >= 0.85))?.id ?? a.openingTypes?.find((o) => o.kind === k)?.id ?? '';
    if (!bimUi.sectionId.startsWith('facade:') && !a.sections?.some((s) => s.id === bimUi.sectionId)) bimUi.sectionId = a.sections?.[0]?.id ?? 'facade:front';
  });
  $effect(() => { void b; const gone = [...bimUi.selected].filter((id) => !b.byUid.has(id) && !nets.runs.has(id) && !a.separators?.some((s) => s.id === id) && !a.sections?.some((s) => s.id === id) && !a.dimensions?.some((s) => s.id === id)); if (gone.length) bimUi.pick([...bimUi.selected].filter((id) => !gone.includes(id))); });

  const nets = $derived(currentNetwork()), runPaint = (uid: string) => { const r = nets.runs.get(uid); return r && COLOUR[r.system.service]; };
  const onlyRuns = $derived(bimUi.selected.size > 0 && [...bimUi.selected].every((id) => nets.runs.has(id)));
  const index = $derived(b.levels.findIndex((l) => l.id === bimUi.levelId));
  const go = (d: 1 | -1) => { const l = b.levels[index + d]; if (l) bimUi.levelId = l.id; };
  const section = $derived(bimUi.sectionId.startsWith('facade:') ? facadeLine(b, bimUi.sectionId.slice(7) as Facade) : a.sections?.find((s) => s.id === bimUi.sectionId));
  const cut = $derived(bimUi.view === 'section' && section ? sectionDrawing(nets.shown.length ? { ...b, elements: [...b.elements, ...nets.shown] } : b, section) : null);
  const shown = $derived.by(() => { const z = b.levels.find((l) => l.id === upTo)?.z; return [...b.elements, ...nets.shown].filter((e) => e.kind !== 'room' && (z === undefined || (b.levels.find((l) => l.id === e.levelId)?.z ?? 0) <= z + 1e-6)); });
  const steely = $derived(b.elements.some((e) => e.piece?.materialId !== undefined && isSteel(e.piece.materialId)));
  const toolName = (id: BimTool) => t(`bim.tool.${id}`);

  function begin() {
    startBuilding({ storeys, height, baseName: t('bim.groundFloor'), storeyName: (n) => tp('bim.storeyN', { n }) }, t);
    bimUi.levelId = currentBuilding().levels[0]!.id;
    bimUi.view = 'plan'; bimUi.use('wall');
  }
  async function example() {
    busy = 'example';
    try { const { exampleHouse } = await import('../../../lib/building/examples'); await tick(); exampleHouse(tp); bimUi.levelId = currentBuilding().levels[0]!.id; bimUi.use('select'); bimUi.view = 'space'; }
    finally { busy = ''; }
  }
  async function flats() {
    busy = 'example';
    try { const { exampleFlats } = await import('../../../lib/building/examples-flats'); await tick(); exampleFlats(tp); bimUi.levelId = currentBuilding().levels[1]!.id; bimUi.use('select'); bimUi.view = 'permit'; bimUi.permit.tab = 'review'; bimUi.permit.show = ''; }
    finally { busy = ''; }
  }
  async function steelExample(which: 'exampleShed' | 'exampleSteel') {
    busy = 'example';
    try { const all = await import('../../../lib/building/examples-steel'); await tick(); await all[which](tp); bimUi.levelId = currentBuilding().levels[0]!.id; bimUi.use('select'); bimUi.view = 'space'; }
    finally { busy = ''; }
  }
  const fileName = () => (modelStore.model.name || 'project').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'project';
  async function exportIfc() {
    menu = false; busy = 'ifc';
    try { const { exportBuildingIfc } = await import('../../../lib/building/ifc/export'); downloadText(exportBuildingIfc(tp, i18n.locale, fileName()), `${fileName()}.ifc`, 'application/x-step'); }
    catch (e) { uiStore.toast((e as Error).message, 'error'); } finally { busy = ''; }
  }
  async function importIfc(e: Event) {
    const input = e.currentTarget as HTMLInputElement, file = input.files?.[0];
    menu = false;
    if (!file) return;
    busy = 'ifc';
    try {
      const { importBuilding } = await import('../../../lib/building/ifc/import');
      const { counts: n, structure, unread } = await importBuilding(await file.arrayBuffer());
      report = { text: [tp('bim.ifcRead', { w: n.walls, o: n.openings, r: n.rooms, f: n.floors + n.roofs }), ...(structure ? [tp('bim.ifcStructure', { n: structure })] : [])].join(' '), left: unread.map((u) => `${u.type} ${u.name}: ${t(`bim.unread.${u.reason}`)}`) };
    } catch (x) { uiStore.toast((x as Error).message === 'IFC' ? t('bim.notIfc') : (x as Error).message, 'error'); } finally { busy = ''; input.value = ''; }
  }
  const weight = $derived(started && a.walls.length + (a.floors?.length ?? 0) > 0 ? { on: weightsOn(), total: weightReport().total } : null);
  const openSide = (side: typeof bimUi.side) => { menu = false; bimUi.view = 'plan'; bimUi.pick([]); bimUi.side = side; };
  function rooms() { const n = addRoomsEverywhere(bimUi.levelId, t('bim.roomName')); uiStore.toast(tp('bim.roomsAdded', { n }), n ? 'success' : 'info'); }

  function removeSelected() {
    const chosen = [...bimUi.selected], built = chosen.map((id) => b.byUid.get(id)).filter((x): x is NonNullable<typeof x> => !!x?.piece);
    const n = removeArchitecture(chosen) + (built.length ? removeStructure(built) : 0);
    bimUi.pick([]);
    if (n) uiStore.toast(tp('bim.removed', { n }), 'info');
  }

  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input:not([type=checkbox]), select, textarea')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.stopPropagation(); if (e.shiftKey) historyStore.redo(); else historyStore.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); e.stopPropagation(); historyStore.redo(); return; }
      if (e.key === 'Escape' && (menu || report)) { menu = false; report = null; e.stopPropagation(); return; }
      if (!started) return;
      if (bimUi.view === 'plan' && editor?.key(e)) { e.preventDefault(); e.stopPropagation(); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && bimUi.selected.size) { removeSelected(); e.preventDefault(); e.stopPropagation(); return; }
      if (bimUi.view === 'space' && !mod && !e.altKey) {
        if (e.key === 'Escape' ? bimUi.space.back() : !bimUi.space.walker && rail?.key(e.key.toUpperCase())) { e.preventDefault(); e.stopPropagation(); }
        return;
      }
      if (bimUi.view !== 'plan') return;
      const tool = !mod && !e.altKey && TOOLS.find((x) => x.key === e.key.toUpperCase());
      if (tool) { bimUi.use(tool.id); e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });
</script>

<ModeBar mode="bim">
  {#if started}
    <div class="seg" role="tablist" aria-label={t('bim.views')}>{#each VIEWS as v (v)}<button role="tab" aria-selected={bimUi.view === v} class:on={bimUi.view === v} onclick={() => { bimUi.view = v; if (uiStore.isMobile) bimUi.inspectorOpen = false; }} data-testid="bim-view-{v}">{t(`bim.view.${v}`)}</button>{/each}</div>
    <div class="grow"></div>
    {#if weight && !uiStore.isMobile}<button class="weight" class:off={!weight.on || !ownWeightOn()} onclick={() => openSide('weights')} title={t('bim.weightsTip')} data-testid="weight-chip">{t('bim.weights')}: <b>{weight.on ? sayForce(weight.total) : t('bim.weightsOff')}</b></button>{/if}
    {#if uiStore.isMobile}<button class="ic" onclick={() => historyStore.undo()} disabled={!historyStore.canUndo} aria-label={t('toolbar.undo')} title={t('toolbar.undo')}>↶</button>
    <button class="ic" onclick={() => historyStore.redo()} disabled={!historyStore.canRedo} aria-label={t('toolbar.redo')} title={t('toolbar.redo')}>↷</button>{/if}
    <div class="menu">
      <button class="main" onclick={() => (menu = !menu)} aria-expanded={menu} disabled={!!busy} data-testid="bim-menu">{busy ? '…' : t('bim.actions')} ▾</button>
      {#if menu}
        <div class="pop" role="menu">
          <button role="menuitem" onclick={exportIfc} data-testid="bim-export-ifc">{t('bim.exportIfc')}</button>
          <label class="item">{t('bim.importIfc')}<input type="file" accept=".ifc" onchange={importIfc} data-testid="bim-import-ifc" /></label>
          <hr />
          <button role="menuitem" onclick={() => openSide('weights')} data-testid="bim-weights">{t('bim.weights')}</button>
          <button role="menuitem" onclick={() => buildingMode.leave('pro')} data-testid="bim-to-pro">{t('bim.toPro')}</button>
          <hr />
          {#if b.levels.length > 1}<button role="menuitem" onclick={() => openSide('copy')} data-testid="bim-copy">{t('bim.copyStorey')}</button>{/if}
<button role="menuitem" onclick={() => openSide('storey')} data-testid="bim-storey">{t('bim.storeyHeight')}</button>
          <button role="menuitem" onclick={() => openSide('background')} data-testid="bim-background">{t('bim.background')}</button>
        </div>
      {/if}
    </div>
  {/if}
</ModeBar>

{#if !started}
  <div class="start">
    <div class="card" data-testid="bim-start">
      <h2>{t('bim.startTitle')}</h2>
      <p>{t('bim.startText')}</p>
      {#if !known}
        <label>{t('bim.storeys')}<input type="number" min="1" max="60" bind:value={storeys} data-testid="bim-storeys" /></label>
        <label>{t('bim.storeyHeight')}<span><UnitInput value={height} qty="length" onchange={(v) => { if (v > 1) height = v; }} /></span></label>
      {:else}<p class="sub">{tp('bim.usesLevels', { n: known })}</p>{/if}
      <button class="go" onclick={begin} disabled={!(storeys >= 1 && storeys <= 60)} data-testid="bim-begin">{t('bim.begin')}</button>
      <button onclick={example} disabled={!!busy} data-testid="bim-example">{busy ? '…' : t('bim.example.open')}</button>
      <button onclick={flats} disabled={!!busy} data-testid="bim-example-flats">{busy ? '…' : t('bim.permit.example')}</button>
      <button onclick={() => steelExample('exampleShed')} disabled={!!busy} data-testid="bim-example-shed">{busy ? '…' : t('bim.steel.exampleShed')}</button>
      <button onclick={() => steelExample('exampleSteel')} disabled={!!busy} data-testid="bim-example-steel">{busy ? '…' : t('bim.steel.exampleFrame')}</button>
    </div>
  </div>
{:else}
  <div class="body">
    {#if bimUi.view === 'plan'}
      <nav class="rail" aria-label={t('bim.tools')}>
        {#each TOOLS as x, i (x.id)}
          {#if i && TOOLS[i - 1]!.group !== x.group}<i></i>{/if}
          <button class:on={bimUi.tool === x.id} onclick={() => bimUi.use(x.id)} title="{toolName(x.id)} ({x.key})" aria-pressed={bimUi.tool === x.id} data-testid="tool-{x.id}"><BimToolIcon name={x.id} /><span>{toolName(x.id)}</span></button>
        {/each}
      </nav>
    {:else if bimUi.view === 'space'}<SpaceRail bind:this={rail} onact={(act) => space?.[act]()} />
    {/if}
    <div class="centre">
      {#if bimUi.view === 'plan' || bimUi.view === 'section' || bimUi.view === 'space'}
        <div class="strip">
          {#if bimUi.view === 'plan'}
            <div class="level"><button class="ic" onclick={() => go(-1)} disabled={index <= 0} aria-label={t('bim.levelDown')}>▾</button><select bind:value={bimUi.levelId} aria-label={t('bim.level')} data-testid="bim-level">{#each b.levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select><button class="ic" onclick={() => go(1)} disabled={index >= b.levels.length - 1} aria-label={t('bim.levelUp')}>▴</button></div>
            {#if bimUi.tool === 'wall'}
              <select bind:value={bimUi.wall.type} aria-label={t('bim.typeLabel')} data-testid="opt-wall-type">{#each a.constructions.filter((c) => c.kind === 'wall') as c (c.id)}<option value={c.id}>{c.name} · {saySize(constructionProps(c).thickness)}</option>{/each}</select>
              <select bind:value={bimUi.wall.side} aria-label={t('bim.side')}>{#each ['centre', 'left', 'right'] as s (s)}<option value={s}>{t(`bim.side.${s}`)}</option>{/each}</select>
              <label class="ck"><input type="checkbox" bind:checked={bimUi.wall.exterior} data-testid="opt-exterior" />{t('bim.exterior')}</label>
            {:else if bimUi.tool === 'door' || bimUi.tool === 'window'}
              {@const k = bimUi.tool}
              <select value={bimUi[k]} onchange={(e) => (bimUi[k] = e.currentTarget.value)} aria-label={t('bim.typeLabel')} data-testid="opt-opening-type">{#each (a.openingTypes ?? []).filter((o) => o.kind === k) as o (o.id)}<option value={o.id}>{o.name} · {saySize(o.width)} × {saySize(o.height)}</option>{/each}</select>
            {:else if bimUi.tool === 'room'}<button onclick={rooms} data-testid="rooms-all">{t('bim.allRooms')}</button>
            {:else if bimUi.tool === 'floor'}
              <select bind:value={bimUi.floor.role} aria-label={t('bim.kindLabel')}><option value="floor">{t('bim.kind.floor')}</option><option value="ceiling">{t('bim.kind.ceiling')}</option></select>
              <select bind:value={bimUi.floor.type} aria-label={t('bim.typeLabel')}>{#each a.constructions.filter((c) => c.kind === 'floor') as c (c.id)}<option value={c.id}>{c.name}</option>{/each}</select>
            {:else if bimUi.tool === 'roof'}
              <select bind:value={bimUi.roof.shape} aria-label={t('bim.shape')} data-testid="opt-roof-shape">{#each ['gable', 'hip', 'shed', 'flat'] as s (s)}<option value={s}>{t(`bim.roof.${s}`)}</option>{/each}</select>
              {#if bimUi.roof.shape !== 'flat'}<label class="nf">{t('bim.slope')}<input type="number" min="1" max="75" bind:value={bimUi.roof.slope} />°</label>{/if}
              <label class="nf">{t('bim.overhang')}<UnitInput value={bimUi.roof.overhang} qty="length" onchange={(v) => (bimUi.roof.overhang = Math.max(0, v))} /></label>
            {:else if bimUi.tool === 'column' || bimUi.tool === 'beam'}
              {@const s = bimUi[bimUi.tool]}
              <label class="nf">{t('bim.width')}<UnitInput value={s.b} qty="sectionDim" onchange={(v) => { if (v > 0) s.b = v; }} /></label><label class="nf">{t('bim.depthOf')}<UnitInput value={s.h} qty="sectionDim" onchange={(v) => { if (v > 0) s.h = v; }} /></label>
            {:else if bimUi.tool === 'slab'}<label class="nf">{t('bim.thickness')}<UnitInput value={bimUi.slab.t} qty="sectionDim" onchange={(v) => { if (v > 0) bimUi.slab.t = v; }} /></label>
            {:else if bimUi.tool === 'stair'}
              <label class="nf">{t('bim.width')}<UnitInput value={bimUi.stair.width} qty="length" onchange={(v) => { if (v >= 0.5) bimUi.stair.width = v; }} /></label><label class="nf">{t('bim.waist')}<UnitInput value={bimUi.stair.waist} qty="sectionDim" onchange={(v) => { if (v > 0) bimUi.stair.waist = v; }} /></label><label class="nf">{t('bim.stairLive')}<UnitInput value={bimUi.stair.live} qty="areaLoad" onchange={(v) => { if (v >= 0) bimUi.stair.live = v; }} /></label>
              <button onclick={() => editor?.finish()} data-testid="stair-finish">{t('bim.finishStair')}</button>
            {:else if bimUi.tool === 'run'}<NetworkStrip onstop={() => (editor ? editor.finish() : pen.stop())} />
            {/if}
            <div class="grow"></div>
            {#if !(uiStore.isMobile && bimUi.tool === 'run')}<label class="ck"><input type="checkbox" bind:checked={bimUi.dimensions} data-testid="opt-dimensions" />{t('bim.showDimensions')}</label>{/if}
            <label class="ck"><input type="checkbox" bind:checked={bimUi.ortho} />{t('bim.ortho')}</label>
            {#if !(uiStore.isMobile && bimUi.tool === 'run')}<label class="ck"><input type="checkbox" bind:checked={bimUi.beams} />{t('bim.showBeams')}</label>{/if}
          {:else if bimUi.view === 'section'}
            <select bind:value={bimUi.sectionId} aria-label={t('bim.kind.section')} data-testid="bim-section">{#each a.sections ?? [] as s (s.id)}<option value={s.id}>{t('bim.kind.section')} {s.name}</option>{/each}{#each FACADES as f (f)}<option value="facade:{f}">{t(`bim.facade.${f}`)}</option>{/each}</select>
            <button onclick={() => { bimUi.view = 'plan'; bimUi.use('section'); }}>{t('bim.newSection')}</button>
          {:else}
            <label class="nf">{t('bim.upTo')}<select bind:value={upTo}><option value="">{t('bim.wholeBuilding')}</option>{#each b.levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select></label>
            {#if nets.shown.length}<label class="ck"><input type="checkbox" bind:checked={bimUi.through} data-testid="opt-through" />{t('bim.net.through')}</label>{/if}
            {#if steely}
              <label class="ck"><input type="checkbox" bind:checked={bimUi.steel.on} data-testid="opt-steel" />{t('bim.steel.on')}</label>
              {#if bimUi.steel.on}
                <label class="nf">{t('bim.steel.colours')}<select bind:value={bimUi.steel.colours} data-testid="opt-steel-colours">{#each ['part', 'state'] as c (c)}<option value={c}>{t(`bim.steel.colours.${c}`)}</option>{/each}</select></label>
                <label class="ck"><input type="checkbox" bind:checked={bimUi.steel.alone} data-testid="opt-steel-alone" />{t('bim.steel.alone')}</label>
                <button onclick={() => (bimUi.steel.list = !bimUi.steel.list)} aria-pressed={bimUi.steel.list} data-testid="steel-open">{t('bim.steel.joints')}</button>
              {/if}
            {/if}
          {/if}
        </div>
      {/if}
      <div class="stage">
        {#if bimUi.view === 'plan'}
          <BimPlanEditor bind:this={editor} />
          <p class="hint" aria-live="polite">{bimUi.lay ? t(`bim.picture.${bimUi.lay.what}.${!bimUi.lay.a ? 1 : !bimUi.lay.b ? 2 : 3}`) : t(bimUi.tool === 'run' && !pen.system() ? 'bim.net.choose' : bimUi.tool === 'run' && pen.from ? 'bim.net.hintOn' : `bim.hint.${bimUi.tool}`)}</p>
        {:else if bimUi.view === 'section'}
          {#if cut}<BuildingPlan drawing={cut} selected={bimUi.selected} frame={bimUi.sectionId} paint={runPaint} label={t('bim.view.section')} onrelease={(_p, uid, e, moved) => { if (!moved) { if (uid) { if (e.shiftKey) bimUi.toggle(uid); else bimUi.pick([uid]); } else bimUi.pick([]); } }} />
          {:else}<p class="empty">{t('bim.noSection')}</p>{/if}
        {:else if bimUi.view === 'space'}<BimSpace bind:this={space} elements={shown} paint={runPaint} faint={bimUi.through && nets.shown.length ? (uid) => !nets.runs.has(uid) : undefined} />
        {:else if bimUi.view === 'tables'}<BimTables />
        {:else if bimUi.view === 'sheets'}<BimSheets />
        {:else if bimUi.view === 'permit'}<BimPermit />
        {:else}<BimTypes />{/if}
      </div>
    </div>
    {#if (bimUi.view === 'plan' || bimUi.view === 'section' || bimUi.view === 'space') && bimUi.selected.size && bimUi.inspectorOpen}
      {#if onlyRuns}<RunInspector onremove={removeSelected} onclose={() => bimUi.pick([])} />{:else}<BimInspector onremove={removeSelected} onclose={() => bimUi.pick([])} />{/if}
    {:else if bimUi.view === 'plan' && bimUi.side === 'network'}<NetworkPanel onclose={() => (bimUi.side = '')} />
    {:else if bimUi.view === 'plan' && bimUi.side && bimUi.side !== 'network'}<BimSide which={bimUi.side} onclose={() => (bimUi.side = '')} />
    {/if}
  </div>
{/if}

{#if report}
  <div class="report" role="status" data-testid="bim-report">
    <button class="x" onclick={() => (report = null)} aria-label={t('account.close')}>×</button>
    <p>{report.text}</p>
    {#if report.left.length}<details><summary>{tp('bim.leftOut', { n: report.left.length })}</summary><ul>{#each report.left.slice(0, 200) as l, i (i)}<li>{l}</li>{/each}</ul></details>{/if}
  </div>
{/if}

<style>
  .grow { flex: 1; }
  .seg { display: flex; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; flex: none; }
  button, select, .strip :global(input:not([type='checkbox'])) { height: 30px; padding: 0 11px; font: inherit; font-size: 0.78rem; color: var(--st-text); background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; white-space: nowrap; }
  button:hover:not(:disabled) { background: var(--st-surface-3); } button:disabled { opacity: 0.4; cursor: default; }
  button:focus-visible, select:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  .seg button { border: none; border-radius: 0; color: var(--st-text-2); } .seg button + button { border-left: 1px solid var(--st-hair); }
  .seg .on { background: var(--st-selected-bg); color: var(--st-accent); font-weight: 600; }
  .ic { width: 32px; padding: 0; font-size: 1rem; }
  .menu { position: relative; flex: none; }
  .main { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); font-weight: 600; } .main:hover:not(:disabled) { background: var(--st-accent-fill-hover); }
  .pop { position: absolute; right: 0; top: 36px; z-index: 20; min-width: 250px; max-height: 70vh; overflow: auto; padding: 6px; display: flex; flex-direction: column; background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius-lg); box-shadow: 0 12px 30px rgba(0, 0, 0, 0.3); }
  .pop button, .item { border: none; background: none; text-align: left; height: auto; min-height: 34px; padding: 7px 10px; display: flex; align-items: center; font-size: 0.8rem; color: var(--st-text); cursor: pointer; border-radius: var(--st-radius); } .item:hover { background: var(--st-surface-3); }
  .item input { position: absolute; width: 1px; height: 1px; opacity: 0; }
  .pop hr { width: 100%; border: none; border-top: 1px solid var(--st-hair); margin: 5px 0; } .cap { padding: 4px 10px; font-size: 0.72rem; color: var(--st-text-2); }
  .body { flex: 1; display: flex; min-height: 0; position: relative; }
  .rail { width: 74px; flex: none; overflow-y: auto; border-right: 1px solid var(--st-hair); background: var(--st-surface); padding: 6px; display: flex; flex-direction: column; gap: 2px; }
  .rail button { height: auto; padding: 6px 2px 5px; display: flex; flex-direction: column; align-items: center; gap: 2px; border-color: transparent; background: none; color: var(--st-text-2); }
  .rail button span { font-size: 0.63rem; max-width: 62px; overflow: hidden; text-overflow: ellipsis; }
  .rail .on { background: var(--st-selected-bg); color: var(--st-accent); } .rail i { height: 1px; background: var(--st-hair); margin: 4px 6px; flex: none; }
  .centre { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
  .strip { display: flex; align-items: center; gap: 8px; padding: 7px 12px; border-bottom: 1px solid var(--st-hair); background: var(--st-surface); overflow-x: auto; flex: none; }
  .level { display: flex; } .level select { border-radius: 0; border-left: none; border-right: none; min-width: 110px; } .level .ic:first-child { border-radius: var(--st-radius) 0 0 var(--st-radius); } .level .ic:last-child { border-radius: 0 var(--st-radius) var(--st-radius) 0; }
  .ck, .nf { display: flex; align-items: center; gap: 6px; font-size: 0.77rem; color: var(--st-text-2); white-space: nowrap; } .nf :global(input) { width: 66px; cursor: text; } .nf :global(.unit-label) { margin: 0; }
  .stage { flex: 1; min-height: 0; display: flex; position: relative; }
  .hint { position: absolute; left: 12px; bottom: 10px; margin: 0; padding: 5px 9px; max-width: min(70%, 640px); font-size: 0.74rem; color: var(--st-text-2); background: color-mix(in srgb, var(--st-surface) 88%, transparent); border: 1px solid var(--st-hair); border-radius: var(--st-radius); pointer-events: none; }
  .empty { margin: auto; color: var(--st-text-2); font-size: 0.85rem; text-align: center; padding: 20px; max-width: 420px; }
  .start { flex: 1; display: grid; place-items: center; padding: 20px; overflow: auto; }
  .card { width: min(420px, 100%); box-sizing: border-box; padding: 24px; background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius-lg); display: flex; flex-direction: column; gap: 13px; }
  .card h2 { margin: 0; font-family: var(--st-display); font-size: 1.25rem; } .card p { margin: 0; color: var(--st-text-2); font-size: 0.84rem; line-height: 1.5; }
  .card label { display: flex; justify-content: space-between; align-items: center; font-size: 0.84rem; } .card label span { display: flex; align-items: center; }
  .card :global(input) { width: 90px; height: 34px; padding: 0 9px; box-sizing: border-box; font: inherit; color: var(--st-text); background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  .go { height: 40px; margin-top: 4px; font-size: 0.88rem; font-weight: 600; background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); } .go:hover:not(:disabled) { background: var(--st-accent-fill-hover); }
  .report { position: absolute; right: 16px; bottom: 60px; z-index: 30; width: min(380px, calc(100% - 32px)); box-sizing: border-box; padding: 12px 40px 12px 14px; background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-left: 3px solid var(--st-ok); border-radius: var(--st-radius-lg); font-size: 0.8rem; box-shadow: 0 10px 26px rgba(0, 0, 0, 0.3); }
  .report p { margin: 0; line-height: 1.45; } .report summary { margin-top: 7px; cursor: pointer; color: var(--st-warn); } .report ul { margin: 6px 0 0; padding-left: 18px; max-height: 180px; overflow: auto; color: var(--st-text-2); }
  .x { position: absolute; right: 6px; top: 6px; width: 28px; height: 28px; padding: 0; border: none; background: none; font-size: 1.1rem; }
  @media (max-width: 767px) {
    button, select, .strip :global(input:not([type='checkbox'])) { height: 40px; font-size: 0.82rem; } .strip :global(input:not([type='checkbox'])), .card :global(input) { font-size: 16px; }
    .ic { width: 40px; } .seg { overflow-x: auto; flex: 1 1 100%; order: 5; } .seg button { flex: 1; padding: 0 8px; }
    .body { flex-direction: column-reverse; } .rail { width: auto; flex-direction: row; overflow-x: auto; overflow-y: hidden; border-right: none; border-top: 1px solid var(--st-hair); padding: 5px 6px calc(5px + env(safe-area-inset-bottom, 0px)); } .rail button { min-width: 60px; } .rail i { width: 1px; height: auto; margin: 6px 3px; }
    .strip { padding: 6px 8px; flex-wrap: wrap; overflow-x: visible; } .strip .grow { display: none; } .hint { left: 8px; bottom: 8px; right: 54px; max-width: none; }
  }
</style>
