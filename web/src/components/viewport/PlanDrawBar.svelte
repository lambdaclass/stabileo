<script lang="ts">
  import UnitInput from '../UnitInput.svelte';
  import { fmtQ, fromQ, toQ, unitQ } from '../../lib/store/display-units.svelte';
  import { untrack } from 'svelte';
  import { planDraw, PLAN_DRAW_KINDS, TOP, type BeamMode, type ColumnMode, type LoadMode, type PlanDrawKind, type SlabMode } from '../../lib/store/plan-draw.svelte';
  import { t, tp } from '../../lib/i18n';
  import { LANDING_RESTS } from '../../lib/model/building/landing-rest';
  import { uiStore } from '../../lib/store/ui.svelte';
  import { modelStore } from '../../lib/store/model.svelte';
  import { caseNameShown } from '../../lib/axes/case-names';
  import { axisName } from '../../lib/axes/display';
  import { planPattern } from '../../lib/axes/plan-names';

  import ProfilePick from './ProfilePick.svelte';
  import { TYPED_KEY } from '../../lib/model/building/drafting-input';
  import { BEAM_PROFILE_FAMILIES, COLUMN_PROFILE_FAMILIES, COMPOSITE_FAMILIES, COMPOSITE_KINDS, encased, type CompositeKind } from '../../lib/model/building/catalogue-section';
  import { TYPOLOGIES } from '../../lib/model/physical/types';
  import { SLAB_TYPES } from '../../lib/model/building/plate-types';
  import { MASONRY_WALLS } from '../../lib/model/building/wall-systems';
  import { MASONRY_UNIT_KEYS } from '../../lib/model/building/masonry-units';
  import { profileByName } from '../../lib/data/steel-profiles';
  import { DECKS } from '../../lib/model/building/slab-catalogue';
  import { spanDegrees, SPANNED_SLABS as SPANNED } from '../../lib/model/building/slab-span';
  import { SUBGRADE_PRESETS } from '../../lib/model/building/subgrade';
  import { buildingUi } from '../../lib/store/building-ui.svelte';
  import { historyStore } from '../../lib/store/history.svelte';
  import { familyOfMaterial, typologyFamily, type TypologyFamily } from '../../lib/model/building/typology-defaults';
  import { drawGlyphOf } from '../../lib/viewport3d/draw-glyphs';
  import DrawGlyph from './DrawGlyph.svelte';

  /** The ways a column of each typology is drawn: steel and filled tubes are placed by their fixed point. */
  const columnModes = (tp: string, kind: CompositeKind): ColumnMode[] => tp === 'steel' || (tp === 'composite' && !encased(kind)) ? ['point']
    : tp === 'composite' ? ['corners', 'capture', 'side'] : tp === 'timber' ? ['corners', 'capture', 'point', 'side'] : ['corners', 'capture', 'polyline', 'point', 'side', 'opening'];
  const STEEL_FAMILIES = COLUMN_PROFILE_FAMILIES, BEAM_FAMILIES = BEAM_PROFILE_FAMILIES;
  const BRACE_FAMILIES = ['UPN', 'L', 'RHS', 'SHS', 'CHS', 'IPE'];
  function profile(name: string) {
    if (c.typology === 'steel') c.profile = name; else c.composite.profile = name;
    planDraw.setTypology(c.typology);
  }
  function compositeKind(k: CompositeKind) {
    c.composite.kind = k;
    if (!COMPOSITE_FAMILIES[k].includes(profileByName(c.composite.profile)?.family ?? '')) c.composite.profile = COMPOSITE_FAMILIES[k][0] === 'HEB' ? 'HEB 160' : '';
    planDraw.setTypology('composite');
  }
  const BEAM_MODES: BeamMode[] = ['rect', 'capture', 'axis', 'faces', 'diagonal'];
  const SLAB_MODES: SlabMode[] = ['panel', 'rect', 'polygon'];
  /** A hole in a slab of this ceiling, drawn as a slab is: by two corners, or corner by corner. */
  const HOLE_MODES: SlabMode[] = ['holeRect', 'hole'];
  const LOAD_MODES: LoadMode[] = ['point', 'line', 'rect', 'polygon'];
  const keyOf = (k: PlanDrawKind) => t(`planDraw.key.${k}`).toLowerCase();
  const ALIGN = [[1, '◧'], [0, '◫'], [-1, '◨']] as const;
  const dimU = $derived(unitQ('sectionDim'));
  /** A dimension as its field shows it: to the millimetre, or to a hundredth of an inch. */
  const dim = (m: number) => { const k = dimU === 'm' ? 1000 : dimU === 'mm' ? 1 : dimU === 'cm' ? 10 : 100; return Math.round(toQ(m, 'sectionDim') * k) / k; };
  const toM = (v: string) => { const n = parseFloat(v.replace(',', '.')); return Number.isFinite(n) && n > 0 ? fromQ(n, 'sectionDim') : null; };
  const c = planDraw.column, b = planDraw.beam, sl = planDraw.slab, ld = planDraw.load;
  const loadQ = $derived(ld.mode === 'point' ? 'force' as const : ld.mode === 'line' ? 'distributedLoad' as const : 'areaLoad' as const);
  const defaultCase = $derived(modelStore.model.loadCases.find((x) => x.type === 'L')?.id ?? modelStore.model.loadCases[0]?.id);
  const levels = $derived(planDraw.levels);

  $effect(() => { void uiStore.nodeCreateZ; untrack(() => planDraw.drop()); });
  $effect(() => { if (!uiStore.planView3D || (uiStore.currentTool !== 'pan' && uiStore.currentTool !== 'select')) planDraw.stop(); });

  const sectionName = (id: number | null) => (id === null ? null : modelStore.sections.get(id)?.name ?? null);

  /**
   * The material the next element is drawn in: the project's for its kind (stated in the Building
   * panel's first step), changed here for every element of that kind drawn after, as each one's list
   * changes it for that one.
   */
  const drawMaterial = $derived.by((): { fam: TypologyFamily | null; base: 'column' | 'wall' | 'beam' | 'slab'; kind: 'column' | 'wall' | 'beam' | 'slab' | 'steel' | 'timber' } | null => {
    const k = planDraw.kind;
    const pick = (fam: TypologyFamily | null, base: 'column' | 'wall' | 'beam' | 'slab') => ({ fam, base, kind: fam === 'steel' ? 'steel' as const : fam === 'timber' ? 'timber' as const : base });
    if (k === 'column' && c.mode === 'opening') return null;
    if (k === 'column') return c.mode === 'polyline' ? pick('concrete', 'wall') : pick(typologyFamily('column', c.typology), 'column');
    if (k === 'beam') return pick(b.mode === 'diagonal' ? 'steel' : typologyFamily('beam', b.typology), 'beam');
    if (k === 'slab' || k === 'stair') return pick('concrete', 'slab');
    return null;
  });
  const materialsOf = (fam: TypologyFamily | null) => { void modelStore.materials; return [...modelStore.materials.values()].filter((m) => !fam || familyOfMaterial(m) === fam); };
  const materialNow = $derived(drawMaterial ? buildingUi.materialFor(drawMaterial.fam, drawMaterial.base) : 0);

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Shift') planDraw.ortho = e.type === 'keydown';
    if (e.type !== 'keydown' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'F3') { e.preventDefault(); e.stopPropagation(); planDraw.setSnap('on', !planDraw.snap.on); uiStore.toast(t(planDraw.snap.on ? 'osnap.on' : 'planDraw.snapsOff'), 'info'); return; }
    if (e.key === 'F8') { e.preventDefault(); e.stopPropagation(); planDraw.orthoLock = !planDraw.orthoLock; return; }
    if (e.key === 'F10') { e.preventDefault(); e.stopPropagation(); planDraw.setAid('polar', !planDraw.aids.polar); return; }
    if (e.key === 'F11') { e.preventDefault(); e.stopPropagation(); planDraw.setAid('track', !planDraw.aids.track); return; }
    const el = e.target as HTMLElement | null;
    const typingIn = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    if (typingIn || el?.tagName === 'SELECT') {
      if (e.key === 'Escape' || e.key === 'Enter') el!.blur();
      if (typingIn || e.key !== 'Escape') return;
    }
    // A dialog or a menu keeps its own keys. A focused button keeps Space, and Enter while nothing is half drawn: the button that began a drawing stays focused, and its keys are the drawing's.
    if (el?.closest('[role="dialog"], [role="menu"], [role="listbox"]')) return;
    const pending = planDraw.points.length > 0 || planDraw.typed !== '' || planDraw.picking !== null;
    if (el && (el.tagName === 'BUTTON' || el.tagName === 'A') && (e.key === ' ' || (e.key === 'Enter' && !pending))) return;
    const take = () => { e.preventDefault(); e.stopPropagation(); };
    if (TYPED_KEY.test(e.key)) { if (planDraw.typing) { planDraw.type(e.key); take(); } }
    else if (e.key === 'Enter') { if (planDraw.typed) { planDraw.enter(); take(); } else if (!planDraw.picking && planDraw.finish()) take(); }
    else if (e.key === 'Backspace') { planDraw.back(); take(); }
    else if (e.key === 'Escape') { planDraw.pause(); if (el && el !== document.body) el.blur(); take(); }
    else if (planDraw.kind === 'stair' && e.key.toLowerCase() === 'r') { planDraw.toggleNextPiece(); take(); }
    else if (planDraw.kind === 'column' && c.mode === 'point' && e.key.toLowerCase() === 'r') { c.angle = (c.angle + 90) % 360; take(); }
    else if (e.key.length === 1 && !pending) {
      const k = PLAN_DRAW_KINDS.find((x) => keyOf(x) === e.key.toLowerCase());
      if (k) { planDraw.switchTo(k); take(); }
    }
  }
  $effect(() => {
    const keys = (e: KeyboardEvent) => onKey(e);
    window.addEventListener('keydown', keys, true);
    window.addEventListener('keyup', keys, true);
    return () => { window.removeEventListener('keydown', keys, true); window.removeEventListener('keyup', keys, true); };
  });
</script>

{#if planDraw.picking}
<div class="pd" role="toolbar" aria-label={t(`buildEdit.pick.${planDraw.picking.action}`)} data-testid="plan-pick-bar">
  <div class="pd-row">
    <strong class="pd-pick">{t(`buildEdit.pick.${planDraw.picking.action}`)}</strong>
    <span class="pd-hint">{t('buildEdit.pickHint').replace('@dx;dy', `@${planPattern(';').replace(/[xyz]/g, 'd$&')}`)}</span>
    <span class="pd-grow"></span>
    <button class="pd-x" onclick={() => planDraw.endPick()} aria-label={t('buildEdit.pickCancel')} title={t('buildEdit.pickCancel')} data-testid="plan-pick-cancel">×</button>
  </div>
</div>
{:else}
<div class="pd" role="toolbar" aria-label={t(`planDraw.${planDraw.kind}`)} data-testid="plan-draw-bar">
  <div class="pd-row pd-head">
    <div class="pd-seg pd-kinds" role="radiogroup" aria-label={t('planDraw.kinds')}>
      {#each PLAN_DRAW_KINDS as k (k)}
        <button class:on={planDraw.kind === k} role="radio" aria-checked={planDraw.kind === k} onclick={() => planDraw.switchTo(k)}
                title="{t(`planDraw.kind.${k}`)} ({t(`planDraw.key.${k}`)})" data-testid="plan-draw-kind-{k}"><DrawGlyph glyph={drawGlyphOf(k, c)} size={13} />{t(`planDraw.kind.${k}`)}<kbd>{t(`planDraw.key.${k}`)}</kbd></button>
      {/each}
    </div>
    {#if planDraw.kind !== 'stair'}
      {#if planDraw.kind === 'column'}
        <span class="pd-grp"><span class="pd-sep"></span><span class="pd-cap">{t('planDraw.method')}</span><div class="pd-seg" role="radiogroup" aria-label={t('planDraw.method')}>
          {#each columnModes(c.typology, c.composite.kind) as m (m)}<button class:on={c.mode === m} role="radio" aria-checked={c.mode === m} disabled={m === 'capture' && !planDraw.canCapture}
            title={t(m === 'capture' ? (planDraw.canCapture ? 'planDraw.captureColumnHint' : 'planDraw.captureNeedsTemplate') : `planDraw.mode.${m}`)} onclick={() => planDraw.setMode(m)} data-testid="plan-draw-mode-{m}">{t(`planDraw.mode.${m}`)}</button>{/each}
        </div></span>
      {:else if planDraw.kind === 'slab'}
        <span class="pd-grp"><span class="pd-sep"></span><span class="pd-cap">{t('planDraw.method')}</span><div class="pd-seg" role="radiogroup" aria-label={t('planDraw.method')}>
          {#each SLAB_MODES as m (m)}<button class:on={sl.mode === m} role="radio" aria-checked={sl.mode === m} onclick={() => planDraw.setMode(m)} title={t(`planDraw.slabMode.${m}Hint`)} data-testid="plan-draw-mode-{m}">{t(`planDraw.slabMode.${m}`)}</button>{/each}
        </div></span>
        <span class="pd-grp"><span class="pd-sep"></span><span class="pd-cap">{t('planDraw.slabMode.hole')}</span>
        <div class="pd-seg" role="radiogroup" aria-label={t('planDraw.slabMode.hole')}>
          {#each HOLE_MODES as m (m)}<button class:on={sl.mode === m} role="radio" aria-checked={sl.mode === m} onclick={() => planDraw.setMode(m)} title={t(`planDraw.slabMode.${m}Hint`)} data-testid="plan-draw-mode-{m}">{t(m === 'hole' ? 'planDraw.slabMode.polygon' : 'planDraw.slabMode.rect')}</button>{/each}
        </div></span>
      {:else if planDraw.kind === 'load'}
        <span class="pd-grp"><span class="pd-sep"></span><span class="pd-cap">{t('planDraw.method')}</span><div class="pd-seg" role="radiogroup" aria-label={t('planDraw.method')}>
          {#each LOAD_MODES as m (m)}<button class:on={ld.mode === m} role="radio" aria-checked={ld.mode === m} onclick={() => planDraw.setMode(m)} title={t(`planDraw.loadMode.${m}Hint`)} data-testid="plan-draw-mode-{m}">{t(`planDraw.loadMode.${m}`)}</button>{/each}
        </div></span>
      {:else if planDraw.kind === 'beam'}
        <span class="pd-grp"><span class="pd-sep"></span><span class="pd-cap">{t('planDraw.method')}</span><div class="pd-seg" role="radiogroup" aria-label={t('planDraw.method')}>
          {#each BEAM_MODES as m (m)}<button class:on={b.mode === m} role="radio" aria-checked={b.mode === m} disabled={m === 'capture' && !planDraw.canCapture}
            title={t(m === 'capture' ? (planDraw.canCapture ? 'planDraw.captureBeamHint' : 'planDraw.captureNeedsTemplate') : `planDraw.mode.${m}`)} onclick={() => planDraw.setMode(m)} data-testid="plan-draw-mode-{m}">{t(`planDraw.mode.${m}`)}</button>{/each}
        </div></span>
      {/if}
    {/if}
    <span class="pd-grow"></span>
    <button class="pd-x" onclick={() => historyStore.undo()} disabled={!historyStore.canUndo} aria-label={t('planDraw.undoLast')} title="{t('planDraw.undoLast')} (Ctrl+Z)" data-testid="plan-draw-undo">⟲</button>
    <button class="pd-x" onclick={() => planDraw.stop()} aria-label={t('planDraw.exit')} title="{t('planDraw.exit')} ({t('planDraw.rightClickStops')})" data-testid="plan-draw-exit">×</button>
  </div>
  <div class="pd-row pd-params">
    {#if planDraw.kind === 'column' && c.mode === 'opening'}
      <div class="pd-g">
        <div class="pd-seg" role="radiogroup" aria-label={t('planDraw.opening')}>
          <button class:on={c.opening.sill <= 1e-6} role="radio" aria-checked={c.opening.sill <= 1e-6} onclick={() => (c.opening = { sill: 0, height: 2.1 })} data-testid="plan-draw-opening-door">{t('planDraw.door')}</button>
          <button class:on={c.opening.sill > 1e-6} role="radio" aria-checked={c.opening.sill > 1e-6} onclick={() => (c.opening = { sill: 1, height: 1.2 })} data-testid="plan-draw-opening-window">{t('planDraw.window')}</button>
        </div>
        {#if c.opening.sill > 1e-6}<label class="pd-size" title={t('planDraw.sillHint')}><span class="pd-cap">{t('planDraw.sill')}</span><input value={dim(c.opening.sill)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) c.opening.sill = v; }} data-testid="plan-draw-opening-sill" /> {dimU}</label>{/if}
        <label class="pd-size"><span class="pd-cap">{t('planDraw.openingHeight')}</span><input value={dim(c.opening.height)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) c.opening.height = v; }} data-testid="plan-draw-opening-height" /> {dimU}</label>
        <span class="pd-cap">{t('planDraw.openingHint')}</span>
      </div>
    {:else if planDraw.kind === 'column'}
      <div class="pd-g">
        <label class="pd-size" title={t('planDraw.typologyHint')}><span class="pd-cap">{t('physical.typology')}</span>
          <select value={c.typology} onchange={(e) => planDraw.setTypology(e.currentTarget.value)} data-testid="plan-draw-typology">
            {#each TYPOLOGIES.column ?? [] as tp (tp)}<option value={tp}>{t(`physical.typ.${tp}`)}</option>{/each}
          </select>
        </label>
        {#if c.typology === 'concrete' && c.mode !== 'polyline'}
          <div class="pd-seg" role="radiogroup" aria-label={t('planDraw.becomes')} title={t('planDraw.becomesHint')}>
            {#each ['auto', 'column', 'wall'] as const as v (v)}<button class:on={c.as === v} role="radio" aria-checked={c.as === v} onclick={() => (c.as = v)} data-testid="plan-draw-as-{v}">{t(`planDraw.as.${v}`)}</button>{/each}
          </div>
        {/if}
        {#if c.mode === 'polyline' || c.as === 'wall'}
          <label class="pd-size" title={t('building.col.wallTypology')}>
            <select bind:value={c.wallTypology} aria-label={t('building.col.wallTypology')} data-testid="plan-draw-wall-typology">
              {#each TYPOLOGIES.wall ?? [] as tp (tp)}<option value={tp}>{t(`physical.typ.${tp}`)}</option>{/each}
            </select>
          </label>
          {#if MASONRY_WALLS.has(c.wallTypology)}
            <label class="pd-size" title={t('wall.unitHint')}>
              <select bind:value={c.wallMasonry.unit} aria-label={t('wall.unit')} data-testid="plan-draw-wall-unit">
                {#each MASONRY_UNIT_KEYS as u (u)}<option value={u}>{t(`wall.unit.${u}`)}</option>{/each}
              </select>
            </label>
          {/if}
        {/if}
      </div>
      <div class="pd-g">
        {#if c.typology === 'steel'}
          <span class="pd-cap">{t('planDraw.profile')}</span><ProfilePick value={c.profile} families={STEEL_FAMILIES} onpick={profile} testid="plan-draw-profile" />
        {:else if c.typology === 'composite'}
          <label class="pd-size" title={t('planDraw.compositeKind')}>
            <select class="pd-wide" value={c.composite.kind} onchange={(e) => compositeKind(e.currentTarget.value as CompositeKind)} aria-label={t('planDraw.compositeKind')} data-testid="plan-draw-composite">
              {#each COMPOSITE_KINDS as k (k)}<option value={k}>{t(`planDraw.composite.${k}`)}</option>{/each}
            </select>
          </label>
          <ProfilePick value={c.composite.profile} families={COMPOSITE_FAMILIES[c.composite.kind]} onpick={profile} testid="plan-draw-profile" />
        {:else if c.mode === 'polyline'}
          <label class="pd-size" title={t('planDraw.wallThicknessHint')}><span class="pd-cap">{t('planDraw.thickness')}</span><input value={dim(c.wallThickness)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) c.wallThickness = v; }} data-testid="plan-draw-wall-thickness" /> {dimU}</label>
          <div class="pd-seg" role="radiogroup" aria-label={t('planDraw.align')} title={t('planDraw.align')}>
            {#each ALIGN as [v, g] (v)}<button class:on={c.wallAlign === v} role="radio" aria-checked={c.wallAlign === v} onclick={() => (c.wallAlign = v)} title={t(`planDraw.wallAlign.${v}`)} data-testid="plan-draw-wall-align-{v}">{g}</button>{/each}
          </div>
        {:else if c.mode === 'point'}
          <label class="pd-size" title={t('planDraw.columnSizeHint')}><span class="pd-cap pd-sym">b × h</span><input value={dim(c.b)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) c.b = v; }} data-testid="plan-draw-b" />
            × <input value={dim(c.h)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) c.h = v; }} data-testid="plan-draw-h" /> {dimU}</label>
        {:else}
          <span class="pd-size pd-from">{t('planDraw.sizeFromDrawing')}</span>
        {/if}
        {#if c.mode === 'point'}
          <label class="pd-size" title={t('planDraw.angleHint')}>∠ <input value={c.angle} onchange={(e) => { const v = parseFloat(e.currentTarget.value.replace(',', '.')); if (Number.isFinite(v)) c.angle = v; }} data-testid="plan-draw-angle" />°</label>
        {/if}
        {#if c.mode !== 'polyline'}
          <span class="pd-cap" title={t('building.fixedPoint')}>{t('building.fixedPointShort')}</span>
          <div class="pd-fp" role="radiogroup" aria-label={t('building.fixedPoint')} title={t('building.fixedPoint')}>
            {#each [1, 0, -1] as fy}{#each [-1, 0, 1] as fx}
              <button type="button" class:on={c.fixedPoint[0] === fx && c.fixedPoint[1] === fy} role="radio" aria-checked={c.fixedPoint[0] === fx && c.fixedPoint[1] === fy}
                      aria-label="{fx},{fy}" onclick={() => (c.fixedPoint = [fx, fy])} data-testid="plan-draw-fp-{fx}-{fy}"></button>
            {/each}{/each}
          </div>
        {/if}
      </div>
    {:else if planDraw.kind === 'stair'}
      {@const st = planDraw.stair}
      <div class="pd-g">
        <div class="pd-seg" role="radiogroup" aria-label={t('planDraw.stairNext')} title={t('planDraw.stairNextHint')}>
          {#each ['stairs', 'ramp'] as const as k (k)}<button class:on={st.next === k} role="radio" aria-checked={st.next === k} onclick={() => { if (st.next !== k) planDraw.toggleNextPiece(); }} data-testid="plan-draw-piece-{k}">{t(`planDraw.piece.${k}`)}</button>{/each}
        </div>
        <div class="pd-seg" role="radiogroup" aria-label={t('building.stairs.how')}>
          {#each [false, true] as v (v)}<button class:on={st.asLoads === v} role="radio" aria-checked={st.asLoads === v} onclick={() => (st.asLoads = v)} title={t(v ? 'building.stairs.asLoadsHint' : 'building.stairs.asPlatesHint')} data-testid="plan-draw-stair-as-{v ? 'loads' : 'plates'}">{t(v ? 'building.stairs.asLoads' : 'building.stairs.asPlates')}</button>{/each}
        </div>
        {#if !st.asLoads}
          <label class="pd-size" title={t('building.stairs.landingRestHint')}><span class="pd-cap">{t('building.stairs.landingRest')}</span>
            <select value={st.landing} onchange={(e) => (st.landing = e.currentTarget.value as typeof st.landing)} data-testid="plan-draw-stair-landing">
              {#each LANDING_RESTS as r (r)}<option value={r} title={r === 'free' ? '' : t(`building.stairs.landingRest.${r}Hint`)}>{t(`building.stairs.landingRest.${r}`)}</option>{/each}
            </select>
          </label>
        {/if}
      </div>
      <div class="pd-g">
        <label class="pd-size" title={t('planDraw.stairWidthHint')}><span class="pd-cap">{t('planDraw.stairWidth')}</span><input value={dim(st.width)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) st.width = v; }} data-testid="plan-draw-stair-width" /> {dimU}</label>
        <label class="pd-size" title={t('planDraw.riserHint')}><span class="pd-cap">{t('planDraw.riser')}</span><input value={dim(st.riserTarget)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) st.riserTarget = v; }} data-testid="plan-draw-riser" /> {dimU}</label>
      </div>
    {:else if planDraw.kind === 'load'}
      <div class="pd-g">
        <label class="pd-size" title={t('planDraw.loadValueHint')}><span class="pd-cap">{t('building.elements.value')}</span><UnitInput value={ld.value} qty={loadQ} onchange={(v) => { if (v !== 0) ld.value = v; }} testid="plan-draw-load-value" /></label>
        <label class="pd-size" title={t('planDraw.loadCaseHint')}><span class="pd-cap">{t('building.elements.case')}</span>
          <select value={ld.caseId ?? defaultCase} onchange={(e) => (ld.caseId = Number(e.currentTarget.value))} data-testid="plan-draw-load-case">
            {#each modelStore.model.loadCases as lc (lc.id)}<option value={lc.id}>{caseNameShown(lc)}</option>{/each}
          </select>
        </label>
        {#if ld.mode === 'line'}
          <label class="pd-size" title={t('planDraw.loadWidthHint')}><span class="pd-cap">{t('planDraw.loadWidth')}</span><input value={dim(ld.width)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) ld.width = v; }} data-testid="plan-draw-load-width" /> {dimU}</label>
        {:else if ld.mode === 'point'}
          <label class="pd-size" title={t('planDraw.loadSizeHint')}><span class="pd-cap">{t('planDraw.loadSize')}</span><input value={dim(ld.size)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) ld.size = v; }} data-testid="plan-draw-load-size" /> {dimU}</label>
        {/if}
      </div>
    {:else if planDraw.kind === 'slab' && (sl.mode === 'hole' || sl.mode === 'holeRect')}
      <div class="pd-g"><span class="pd-cap" data-testid="plan-draw-hole-hint">{t('planDraw.holeHint')}</span></div>
    {:else if planDraw.kind === 'slab'}
      <div class="pd-g">
        <label class="pd-size" title={t('planDraw.slabTypologyHint')}><span class="pd-cap">{t('physical.typology')}</span>
          <select bind:value={sl.typology} data-testid="plan-draw-slab-typology">
            {#each SLAB_TYPES as tp (tp)}<option value={tp}>{t(`physical.typ.${tp}`)}</option>{/each}
          </select>
        </label>
      </div>
      <div class="pd-g">
        {#if sl.typology === 'joist' || sl.typology === 'waffle'}
          <label class="pd-size" title={t('planDraw.ribsHint')}><span class="pd-cap pd-sym">h</span><input value={dim(sl.ribs.h)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) sl.ribs.h = v; }} data-testid="plan-draw-ribs-h" /></label>
          <label class="pd-size"><span class="pd-cap">{t('planDraw.ribSpacing')}</span><input value={dim(sl.ribs.spacing)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) sl.ribs.spacing = v; }} data-testid="plan-draw-ribs-spacing" /></label>
          <label class="pd-size"><span class="pd-cap">{t('planDraw.ribWidth')}</span><input value={dim(sl.ribs.rib)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) sl.ribs.rib = v; }} data-testid="plan-draw-ribs-width" /></label>
          <label class="pd-size"><span class="pd-cap">{t('planDraw.topping')}</span><input value={dim(sl.ribs.c)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) sl.ribs.c = v; }} data-testid="plan-draw-ribs-c" /> {dimU}</label>
        {:else}
          <label class="pd-size" title={t('planDraw.slabThicknessHint')}><span class="pd-cap">{t('planDraw.thickness')}</span><input value={dim(sl.thickness)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) sl.thickness = v; }} data-testid="plan-draw-thickness" /> {dimU}</label>
          {#if sl.typology === 'onGrade'}
            <label class="pd-size" title={t('planDraw.subgradeHint')}><span class="pd-cap pd-sym">k</span><UnitInput value={sl.subgrade} qty="density" onchange={(v) => { if (v > 0) sl.subgrade = v; }} testid="plan-draw-subgrade" />
              <select value="" onchange={(e) => { const p = SUBGRADE_PRESETS.find((x) => x.key === e.currentTarget.value); if (p) sl.subgrade = p.k; e.currentTarget.value = ''; }} aria-label={t('planDraw.subgradeSoil')} data-testid="plan-draw-subgrade-soil">
                <option value="">{t('planDraw.subgradeSoil')}</option>
                {#each SUBGRADE_PRESETS as p (p.key)}<option value={p.key}>{t(`subgrade.${p.key}`)} · {fmtQ(p.range[0], 'density')}–{fmtQ(p.range[1], 'density')} {unitQ('density')}</option>{/each}
              </select>
            </label>
          {/if}
          {#if sl.typology === 'composite'}
            <label class="pd-size" title={t('planDraw.deckHint')}><span class="pd-cap">{t('planDraw.deck')}</span><select bind:value={sl.deck} data-testid="plan-draw-deck">{#each DECKS as d (d.key)}<option value={d.key}>{d.key.replace('x', '×')}</option>{/each}</select></label>
          {/if}
        {/if}
        {#if sl.typology === 'hollowCore'}
          <label class="pd-size" title={t('planDraw.plankWidthHint')}><span class="pd-cap">{t('planDraw.plankWidth')}</span><input value={dim(sl.plankWidth)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v && v >= 0.3) sl.plankWidth = v; }} data-testid="plan-draw-plank-width" /> {dimU}</label>
        {/if}
        {#if SPANNED.has(sl.typology)}
          <div class="pd-seg" role="radiogroup" aria-label={t('planDraw.direction')} title={t('planDraw.directionHint')}>
            {#each [0, 90] as const as a (a)}<button class:on={sl.angle === a} role="radio" aria-checked={sl.angle === a} onclick={() => (sl.angle = a)} data-testid="plan-draw-slab-dir-{a === 0 ? 'x' : 'y'}">{axisName(a === 0 ? 0 : 1)}</button>{/each}
          </div>
          <label class="pd-size" title={t('planDraw.directionHint')}><span class="pd-cap pd-sym">∠</span><input value={Math.round(sl.angle * 10) / 10} onchange={(e) => { const n = parseFloat(e.currentTarget.value.replace(',', '.')); if (Number.isFinite(n)) sl.angle = spanDegrees(n); e.currentTarget.value = String(Math.round(sl.angle * 10) / 10); }} data-testid="plan-draw-slab-angle" />°</label>
        {/if}
        <label class="pd-size" title={t('planDraw.riseHint')}><span class="pd-cap">{t('planDraw.rise')}</span><input value={dim(sl.rise) || ''} placeholder="0" onchange={(e) => { const n = parseFloat(e.currentTarget.value.replace(',', '.')); sl.rise = Number.isFinite(n) ? fromQ(n, 'sectionDim') : 0; }} data-testid="plan-draw-rise" /> {dimU}</label>
      </div>
    {:else}
      <div class="pd-g">
        <label class="pd-size" title={t('planDraw.beamTypologyHint')}><span class="pd-cap">{t('physical.typology')}</span>
          <select bind:value={b.typology} data-testid="plan-draw-beam-typology">
            {#each TYPOLOGIES.beam ?? [] as tp (tp)}<option value={tp}>{t(`physical.typ.${tp}`)}</option>{/each}
          </select>
        </label>
      </div>
      <div class="pd-g">
        {#if b.mode === 'diagonal'}
          <span class="pd-cap">{t('planDraw.profile')}</span><ProfilePick value={b.braceProfile} families={BRACE_FAMILIES} onpick={(n) => (b.braceProfile = n)} testid="plan-draw-brace-profile" />
          <span class="pd-size pd-from">{t('planDraw.diagonalHint')}</span>
        {:else if b.typology === 'steel'}
          <span class="pd-cap">{t('planDraw.profile')}</span><ProfilePick value={b.profile} families={BEAM_FAMILIES} onpick={(n) => (b.profile = n)} testid="plan-draw-beam-profile" />
        {:else if sectionName(b.sectionId)}
          <span class="pd-size" data-testid="plan-draw-section">{sectionName(b.sectionId)} <button class="pd-x" onclick={() => (b.sectionId = null)} aria-label={t('planDraw.rectangular')} title={t('planDraw.rectangular')}>×</button></span>
        {:else}
          {#if b.mode === 'axis'}<label class="pd-size" title={t('planDraw.beamWidthHint')}><span class="pd-cap pd-sym">b</span><input value={dim(b.width)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) b.width = v; }} data-testid="plan-draw-width" /> {dimU}</label>
          {:else}<span class="pd-size pd-from" title={t('planDraw.beamWidthFromDrawing')}>b {t('planDraw.fromDrawing')}</span>{/if}
          {#if b.typology === 'flat'}<span class="pd-size" title={t('planDraw.flatHint')} data-testid="plan-draw-height-flat"><span class="pd-cap pd-sym">h</span>{dim(sl.typology === 'joist' || sl.typology === 'waffle' ? sl.ribs.h : sl.thickness)} {dimU}</span>
          {:else}<label class="pd-size" title={t('planDraw.beamDepthHint')}><span class="pd-cap pd-sym">h</span><input value={dim(b.height)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) b.height = v; }} data-testid="plan-draw-height" /> {dimU}</label>{/if}
        {/if}
        {#if b.mode === 'axis'}
          <div class="pd-seg" role="radiogroup" aria-label={t('planDraw.align')} title={t('planDraw.align')}>
            {#each ALIGN as [v, g] (v)}<button class:on={b.align === v} role="radio" aria-checked={b.align === v} onclick={() => (b.align = v)} title={t(`planDraw.align.${v}`)} data-testid="plan-draw-align-{v}">{g}</button>{/each}
          </div>
        {/if}
      </div>
    {/if}
    {#if drawMaterial}
      <div class="pd-g">
        <label class="pd-size" title={t('planDraw.materialHint')}><span class="pd-cap">{t('building.elements.material')}</span>
          <select class="pd-wide" value={materialNow} onchange={(e) => { const v = Number(e.currentTarget.value); if (v && drawMaterial) buildingUi.setMaterial(drawMaterial.kind, v); }} data-testid="plan-draw-material">
            {#each materialsOf(drawMaterial.fam) as m (m.id)}<option value={m.id}>{m.name}</option>{/each}
          </select>
        </label>
      </div>
    {/if}
    <div class="pd-g pd-where">
      {#if planDraw.kind === 'column' && c.mode === 'opening'}
        <span class="pd-cap">{t('building.storey')} · {t('planDraw.thisLevel')}</span>
      {:else if planDraw.kind === 'column'}
        <label class="pd-check" title={t('building.fixBaseHint')}><input type="checkbox" bind:checked={c.fixBase} data-testid="plan-draw-fix-base" /> {t('building.fixBase')}</label>
        <span class="pd-cap">{t('building.storey')}</span>
        <label class="pd-size">{t('planDraw.from')} <select bind:value={c.levelFrom} data-testid="plan-draw-from"><option value="">{t('planDraw.thisLevel')}</option>{#each levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select></label>
        <label class="pd-size">{t('planDraw.to')} <select bind:value={c.levelTo} data-testid="plan-draw-to"><option value="">{t('planDraw.nextLevel')}</option><option value={TOP}>{t('planDraw.toTop')}</option>{#each levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select></label>
      {:else if planDraw.kind === 'stair'}
        {@const st = planDraw.stair}
        <span class="pd-cap">{t('building.storey')}</span>
        <label class="pd-size">{t('planDraw.from')} <select bind:value={st.from} data-testid="plan-draw-stair-from"><option value="">{t('planDraw.thisLevel')}</option>{#each levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select></label>
        <label class="pd-size">{t('planDraw.to')} <select bind:value={st.to} data-testid="plan-draw-stair-to"><option value="">{t('planDraw.nextLevel')}</option>{#each levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select></label>
      {:else if planDraw.beamLevel}
        <span class="pd-size" title={t('planDraw.onLevelHint')} data-testid="plan-draw-level">{tp('planDraw.onLevel', { level: planDraw.beamLevel.name })}</span>
      {/if}
    </div>
  </div>
  <p class="pd-step">{#if planDraw.last}<span class="pd-last" role="status" data-testid="plan-draw-last">{planDraw.last}</span> · {/if}<span class="pd-now" data-testid="plan-draw-step">{t(`planDraw.step.${planDraw.step}`)}</span></p>
  <p class="pd-keys">{t('planDraw.keys')} · <span class="pd-stop" data-testid="plan-draw-right-click">{t('planDraw.rightClickStops')}</span> · <span class="pd-stop" data-testid="plan-draw-right-drag">{t('planDraw.rightDragPans')}</span></p>
</div>
{/if}

<style>
  .pd-pick { font-size: 0.72rem; color: var(--st-text); }
  .pd-hint { font-size: 0.66rem; color: var(--st-text-3); white-space: normal; }
  .pd { cursor: default; padding: 4px 8px; font-size: 0.72rem; color: var(--st-text); background: color-mix(in srgb, var(--st-surface) 94%, transparent);
        border: 1px solid color-mix(in srgb, var(--st-accent) 45%, transparent); border-radius: var(--st-radius); box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3); }
  .pd-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; white-space: nowrap; }
  .pd-head { padding-bottom: 4px; border-bottom: 1px solid var(--st-hair); }
  .pd-params { margin-top: 4px; gap: 4px 0; }
  .pd-g { display: inline-flex; align-items: center; gap: 6px; padding: 0 8px; border-left: 1px solid var(--st-hair); }
  .pd-g:first-child { padding-left: 0; border-left: none; }
  .pd-where { margin-left: auto; }
  .pd-cap { font-size: 0.6rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--st-text-3); }
  .pd-size .pd-cap { margin-right: 2px; }
  .pd-cap.pd-sym { text-transform: none; font-size: 0.66rem; }
  .pd-from { color: var(--st-text-3); font-style: italic; }
  .pd-check { display: inline-flex; align-items: center; gap: 4px; color: var(--st-text-2); }
  .pd-kinds button { display: inline-flex; align-items: center; gap: 4px; }
  .pd-grow { flex: 1; }
  .pd-grp { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
  .pd-sep { width: 1px; align-self: stretch; margin: 2px 0; background: var(--st-hair-strong); }
  .pd-seg { display: inline-flex; gap: 2px; padding: 2px; border-radius: 4px; background: var(--st-surface-2); }
  .pd-seg button { border: none; background: none; color: var(--st-text-2); font-size: 0.7rem; padding: 2px 7px; border-radius: 3px; cursor: pointer; }
  .pd-seg button:disabled { opacity: 0.4; cursor: default; }
  .pd-kinds button { font-weight: 600; }
  .pd-kinds kbd { margin-left: 4px; font: inherit; font-size: 0.6rem; font-weight: 400; color: var(--st-text-3); }
  .pd-seg button.on { background: var(--st-surface-3); color: var(--st-text); box-shadow: inset 0 0 0 1px var(--st-hair-strong); }
  .pd-kinds button.on { color: var(--st-accent); box-shadow: inset 0 0 0 1px var(--st-accent); }
  .pd-size { display: inline-flex; align-items: center; gap: 3px; color: var(--st-text-2); }
  .pd-size :global(input) { width: 3.2em; font: inherit; text-align: right; color: var(--st-text); background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: 4px; padding: 1px 4px; }
  .pd-size select { font: inherit; color: var(--st-text); background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: 4px; max-width: 9em; }
  .pd-size select.pd-wide { max-width: 16em; }
  .pd-fp { display: grid; grid-template-columns: repeat(3, 9px); gap: 2px; }
  .pd-fp button { width: 9px; height: 9px; padding: 0; border: 1px solid var(--st-hair-strong); background: var(--st-surface); border-radius: 2px; cursor: pointer; }
  .pd-fp button.on { background: var(--st-accent); border-color: var(--st-accent); }
  .pd-x { border: none; background: none; color: var(--st-text-2); cursor: pointer; font-size: 0.95rem; padding: 0 4px; }
  .pd-x:hover { color: var(--st-text); }
  .pd-x:disabled { opacity: 0.35; cursor: default; }
  .pd-step { margin: 4px 0 0; font-size: 0.68rem; color: var(--st-text-3); }
  .pd-keys { margin: 1px 0 0; font-size: 0.62rem; color: var(--st-text-3); }
  .pd-now { color: var(--st-text-2); }
  .pd-stop { color: var(--st-text-2); }
  .pd-last { color: var(--st-ok); }
</style>
