<script lang="ts">
  import { untrack } from 'svelte';
  import { planDraw, PLAN_DRAW_KINDS, TOP, type BeamMode, type ColumnMode, type LoadMode, type PlanDrawKind, type SlabMode } from '../../lib/store/plan-draw.svelte';
  import { t, tp } from '../../lib/i18n';
  import { uiStore } from '../../lib/store/ui.svelte';
  import { modelStore } from '../../lib/store/model.svelte';
  import { caseNameShown } from '../../lib/axes/case-names';
  import { axisName } from '../../lib/axes/display';

  import ProfilePick from './ProfilePick.svelte';
  import { TYPED_KEY } from '../../lib/model/building/drafting-input';
  import { COMPOSITE_FAMILIES, COMPOSITE_KINDS, encased, type CompositeKind } from '../../lib/model/building/catalogue-section';
  import { TYPOLOGIES } from '../../lib/model/physical/types';
  import { profileByName } from '../../lib/data/steel-profiles';
  import { DECKS } from '../../lib/model/building/slab-catalogue';
  import { SUBGRADE_PRESETS } from '../../lib/model/building/subgrade';

  /** The ways a column of each typology is drawn: steel and filled tubes are placed by their fixed point. */
  const columnModes = (tp: string, kind: CompositeKind): ColumnMode[] => tp === 'steel' || (tp === 'composite' && !encased(kind)) ? ['point']
    : tp === 'composite' ? ['corners', 'capture', 'side'] : tp === 'timber' ? ['corners', 'capture', 'point', 'side'] : ['corners', 'capture', 'polyline', 'point', 'side'];
  const STEEL_FAMILIES = ['HEB', 'HEA', 'HEM', 'IPE', 'IPN', 'W', 'HP', 'UPN', 'RHS', 'SHS', 'CHS'];
  const BEAM_FAMILIES = ['IPE', 'IPN', 'HEA', 'HEB', 'W', 'UPN', 'C', 'RHS'];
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
  const SLAB_MODES: SlabMode[] = ['panel', 'rect', 'polygon', 'hole'];
  const LOAD_MODES: LoadMode[] = ['point', 'line', 'rect', 'polygon'];
  const keyOf = (k: PlanDrawKind) => t(`planDraw.key.${k}`).toLowerCase();
  const ALIGN = [[1, '◧'], [0, '◫'], [-1, '◨']] as const;
  const cm = (m: number) => Math.round(m * 1000) / 10;
  const toM = (v: string) => { const n = parseFloat(v.replace(',', '.')); return Number.isFinite(n) && n > 0 ? n / 100 : null; };
  const c = planDraw.column, b = planDraw.beam, sl = planDraw.slab, ld = planDraw.load;
  const defaultCase = $derived(modelStore.model.loadCases.find((x) => x.type === 'L')?.id ?? modelStore.model.loadCases[0]?.id);
  const levels = $derived(planDraw.levels);

  $effect(() => { void uiStore.nodeCreateZ; untrack(() => planDraw.drop()); });
  $effect(() => { if (!uiStore.planView3D || (uiStore.currentTool !== 'pan' && uiStore.currentTool !== 'select')) planDraw.stop(); });

  const sectionName = (id: number | null) => (id === null ? null : modelStore.sections.get(id)?.name ?? null);

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Shift') planDraw.ortho = e.type === 'keydown';
    if (e.type !== 'keydown' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'F3') { e.preventDefault(); e.stopPropagation(); planDraw.setSnap('on', !planDraw.snap.on); uiStore.toast(t(planDraw.snap.on ? 'osnap.on' : 'planDraw.snapsOff'), 'info'); return; }
    if (e.key === 'F8') { e.preventDefault(); e.stopPropagation(); planDraw.orthoLock = !planDraw.orthoLock; return; }
    if (e.key === 'F10') { e.preventDefault(); e.stopPropagation(); planDraw.setAid('polar', !planDraw.aids.polar); return; }
    if (e.key === 'F11') { e.preventDefault(); e.stopPropagation(); planDraw.setAid('track', !planDraw.aids.track); return; }
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) {
      if (e.key === 'Escape' || e.key === 'Enter') el.blur();
      return;
    }
    // A dialog, a menu or a focused button keeps its own keys.
    if (el && (el.tagName === 'BUTTON' || el.tagName === 'A' || el.closest('[role="dialog"], [role="menu"], [role="listbox"]'))) return;
    const take = () => { e.preventDefault(); e.stopPropagation(); };
    const pending = planDraw.points.length > 0 || planDraw.typed !== '' || planDraw.picking !== null;
    if (TYPED_KEY.test(e.key)) { if (planDraw.typing) { planDraw.type(e.key); take(); } }
    else if (e.key === 'Enter') { if (planDraw.typed) { planDraw.enter(); take(); } else if (!planDraw.picking && planDraw.finish()) take(); }
    else if (e.key === 'Backspace') { planDraw.back(); take(); }
    else if (e.key === 'Escape') { planDraw.cancel(); if (pending) take(); }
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
    <span class="pd-hint">{t('buildEdit.pickHint')}</span>
    <span class="pd-grow"></span>
    <button class="pd-x" onclick={() => planDraw.endPick()} aria-label={t('buildEdit.pickCancel')} title={t('buildEdit.pickCancel')} data-testid="plan-pick-cancel">×</button>
  </div>
</div>
{:else}
<div class="pd" role="toolbar" aria-label={t(`planDraw.${planDraw.kind}`)} data-testid="plan-draw-bar">
  <div class="pd-row">
    <div class="pd-seg pd-kinds" role="radiogroup" aria-label={t('planDraw.kinds')}>
      {#each PLAN_DRAW_KINDS as k (k)}
        <button class:on={planDraw.kind === k} role="radio" aria-checked={planDraw.kind === k} onclick={() => planDraw.switchTo(k)}
                title="{t(`planDraw.kind.${k}`)} ({t(`planDraw.key.${k}`)})" data-testid="plan-draw-kind-{k}">{t(`planDraw.kind.${k}`)}<kbd>{t(`planDraw.key.${k}`)}</kbd></button>
      {/each}
    </div>
    {#if planDraw.kind === 'column'}
      <span class="pd-sep"></span>
      <div class="pd-seg" role="radiogroup">
        {#each columnModes(c.typology, c.composite.kind) as m (m)}<button class:on={c.mode === m} role="radio" aria-checked={c.mode === m} disabled={m === 'capture' && !planDraw.canCapture}
          title={t(m === 'capture' ? (planDraw.canCapture ? 'planDraw.captureColumnHint' : 'planDraw.captureNeedsTemplate') : `planDraw.mode.${m}`)} onclick={() => planDraw.setMode(m)} data-testid="plan-draw-mode-{m}">{t(`planDraw.mode.${m}`)}</button>{/each}
      </div>
    {:else if planDraw.kind === 'slab'}
      <span class="pd-sep"></span>
      <div class="pd-seg" role="radiogroup">
        {#each SLAB_MODES as m (m)}<button class:on={sl.mode === m} role="radio" aria-checked={sl.mode === m} onclick={() => planDraw.setMode(m)} title={t(`planDraw.slabMode.${m}Hint`)} data-testid="plan-draw-mode-{m}">{t(`planDraw.slabMode.${m}`)}</button>{/each}
      </div>
    {:else if planDraw.kind === 'load'}
      <span class="pd-sep"></span>
      <div class="pd-seg" role="radiogroup">
        {#each LOAD_MODES as m (m)}<button class:on={ld.mode === m} role="radio" aria-checked={ld.mode === m} onclick={() => planDraw.setMode(m)} title={t(`planDraw.loadMode.${m}Hint`)} data-testid="plan-draw-mode-{m}">{t(`planDraw.loadMode.${m}`)}</button>{/each}
      </div>
    {:else if planDraw.kind === 'beam'}
      <span class="pd-sep"></span>
      <div class="pd-seg" role="radiogroup">
        {#each BEAM_MODES as m (m)}<button class:on={b.mode === m} role="radio" aria-checked={b.mode === m} disabled={m === 'capture' && !planDraw.canCapture}
          title={t(m === 'capture' ? (planDraw.canCapture ? 'planDraw.captureBeamHint' : 'planDraw.captureNeedsTemplate') : `planDraw.mode.${m}`)} onclick={() => planDraw.setMode(m)} data-testid="plan-draw-mode-{m}">{t(`planDraw.mode.${m}`)}</button>{/each}
      </div>
    {/if}
    <span class="pd-grow"></span>
    <button class="pd-x" onclick={() => planDraw.stop()} aria-label={t('planDraw.exit')} title={t('planDraw.exit')} data-testid="plan-draw-exit">×</button>
  </div>
  <div class="pd-row pd-params">
    {#if planDraw.kind === 'column'}
      <label class="pd-size" title={t('planDraw.typologyHint')}>
        <select value={c.typology} onchange={(e) => planDraw.setTypology(e.currentTarget.value)} data-testid="plan-draw-typology">
          {#each TYPOLOGIES.column ?? [] as tp (tp)}<option value={tp}>{t(`physical.typ.${tp}`)}</option>{/each}
        </select>
      </label>
      {#if c.typology === 'steel'}
        <ProfilePick value={c.profile} families={STEEL_FAMILIES} onpick={profile} testid="plan-draw-profile" />
      {:else if c.typology === 'composite'}
        <label class="pd-size" title={t('planDraw.compositeKind')}>
          <select class="pd-wide" value={c.composite.kind} onchange={(e) => compositeKind(e.currentTarget.value as CompositeKind)} aria-label={t('planDraw.compositeKind')} data-testid="plan-draw-composite">
            {#each COMPOSITE_KINDS as k (k)}<option value={k}>{t(`planDraw.composite.${k}`)}</option>{/each}
          </select>
        </label>
        <ProfilePick value={c.composite.profile} families={COMPOSITE_FAMILIES[c.composite.kind]} onpick={profile} testid="plan-draw-profile" />
      {:else if c.mode === 'polyline'}
        <label class="pd-size" title={t('planDraw.wallThicknessHint')}>{t('planDraw.thickness')} <input value={cm(c.wallThickness)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) c.wallThickness = v; }} data-testid="plan-draw-wall-thickness" /> cm</label>
        <div class="pd-seg" role="radiogroup" aria-label={t('planDraw.align')} title={t('planDraw.align')}>
          {#each ALIGN as [v, g] (v)}<button class:on={c.wallAlign === v} role="radio" aria-checked={c.wallAlign === v} onclick={() => (c.wallAlign = v)} title={t(`planDraw.wallAlign.${v}`)} data-testid="plan-draw-wall-align-{v}">{g}</button>{/each}
        </div>
      {:else if c.mode === 'point'}
        <label class="pd-size" title={t('planDraw.columnSizeHint')}>b <input value={cm(c.b)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) c.b = v; }} data-testid="plan-draw-b" />
          × h <input value={cm(c.h)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) c.h = v; }} data-testid="plan-draw-h" /> cm</label>
      {/if}
      {#if c.mode === 'point'}
        <label class="pd-size" title={t('planDraw.angleHint')}>∠ <input value={c.angle} onchange={(e) => { const v = parseFloat(e.currentTarget.value.replace(',', '.')); if (Number.isFinite(v)) c.angle = v; }} data-testid="plan-draw-angle" />°</label>
      {/if}
      {#if c.mode !== 'polyline'}
        <div class="pd-fp" role="radiogroup" aria-label={t('building.fixedPoint')} title={t('building.fixedPoint')}>
          {#each [1, 0, -1] as fy}{#each [-1, 0, 1] as fx}
            <button type="button" class:on={c.fixedPoint[0] === fx && c.fixedPoint[1] === fy} role="radio" aria-checked={c.fixedPoint[0] === fx && c.fixedPoint[1] === fy}
                    aria-label="{fx},{fy}" onclick={() => (c.fixedPoint = [fx, fy])} data-testid="plan-draw-fp-{fx}-{fy}"></button>
          {/each}{/each}
        </div>
      {/if}
      {#if c.typology === 'concrete' && c.mode !== 'polyline'}
        <div class="pd-seg" role="radiogroup" aria-label={t('planDraw.becomes')} title={t('planDraw.becomesHint')}>
          {#each ['auto', 'column', 'wall'] as const as v (v)}<button class:on={c.as === v} role="radio" aria-checked={c.as === v} onclick={() => (c.as = v)} data-testid="plan-draw-as-{v}">{t(`planDraw.as.${v}`)}</button>{/each}
        </div>
      {/if}
      <span class="pd-sep"></span>
      <label class="pd-size">{t('planDraw.from')} <select bind:value={c.levelFrom} data-testid="plan-draw-from"><option value="">{t('planDraw.thisLevel')}</option>{#each levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select></label>
      <label class="pd-size">{t('planDraw.to')} <select bind:value={c.levelTo} data-testid="plan-draw-to"><option value="">{t('planDraw.nextLevel')}</option><option value={TOP}>{t('planDraw.toTop')}</option>{#each levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select></label>
    {:else if planDraw.kind === 'stair'}
      {@const st = planDraw.stair}
      <div class="pd-seg" role="radiogroup" aria-label={t('planDraw.stairNext')} title={t('planDraw.stairNextHint')}>
        {#each ['stairs', 'ramp'] as const as k (k)}<button class:on={st.next === k} role="radio" aria-checked={st.next === k} onclick={() => { if (st.next !== k) planDraw.toggleNextPiece(); }} data-testid="plan-draw-piece-{k}">{t(`planDraw.piece.${k}`)}</button>{/each}
      </div>
      <label class="pd-size" title={t('planDraw.stairWidthHint')}>{t('planDraw.stairWidth')} <input value={cm(st.width)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) st.width = v; }} data-testid="plan-draw-stair-width" /> cm</label>
      <label class="pd-size" title={t('planDraw.riserHint')}>{t('planDraw.riser')} <input value={cm(st.riserTarget)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) st.riserTarget = v; }} data-testid="plan-draw-riser" /> cm</label>
      <label class="pd-size">{t('planDraw.from')} <select bind:value={st.from} data-testid="plan-draw-stair-from"><option value="">{t('planDraw.thisLevel')}</option>{#each levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select></label>
      <label class="pd-size">{t('planDraw.to')} <select bind:value={st.to} data-testid="plan-draw-stair-to"><option value="">{t('planDraw.nextLevel')}</option>{#each levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select></label>
    {:else if planDraw.kind === 'load'}
      <label class="pd-size" title={t('planDraw.loadValueHint')}><input value={ld.value} onchange={(e) => { const n = parseFloat(e.currentTarget.value.replace(',', '.')); if (Number.isFinite(n) && n !== 0) ld.value = n; }} data-testid="plan-draw-load-value" /> {ld.mode === 'point' ? 'kN' : ld.mode === 'line' ? 'kN/m' : 'kN/m²'}</label>
      <label class="pd-size" title={t('planDraw.loadCaseHint')}>
        <select value={ld.caseId ?? defaultCase} onchange={(e) => (ld.caseId = Number(e.currentTarget.value))} data-testid="plan-draw-load-case">
          {#each modelStore.model.loadCases as lc (lc.id)}<option value={lc.id}>{caseNameShown(lc)}</option>{/each}
        </select>
      </label>
      {#if ld.mode === 'line'}
        <label class="pd-size" title={t('planDraw.loadWidthHint')}>{t('planDraw.loadWidth')} <input value={cm(ld.width)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) ld.width = v; }} data-testid="plan-draw-load-width" /> cm</label>
      {:else if ld.mode === 'point'}
        <label class="pd-size" title={t('planDraw.loadSizeHint')}>{t('planDraw.loadSize')} <input value={cm(ld.size)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) ld.size = v; }} data-testid="plan-draw-load-size" /> cm</label>
      {/if}
      {#if planDraw.beamLevel}<span class="pd-size" title={t('planDraw.onLevelHint')} data-testid="plan-draw-level">{tp('planDraw.onLevel', { level: planDraw.beamLevel.name })}</span>{/if}
    {:else if planDraw.kind === 'slab'}
      <label class="pd-size" title={t('planDraw.slabTypologyHint')}>
        <select bind:value={sl.typology} data-testid="plan-draw-slab-typology">
          {#each (TYPOLOGIES.slab ?? []).filter((x) => x !== 'ramp') as tp (tp)}<option value={tp}>{t(`physical.typ.${tp}`)}</option>{/each}
        </select>
      </label>
      {#if sl.typology === 'joist' || sl.typology === 'waffle'}
        <label class="pd-size" title={t('planDraw.ribsHint')}>h <input value={cm(sl.ribs.h)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) sl.ribs.h = v; }} data-testid="plan-draw-ribs-h" />
          · {t('planDraw.ribSpacing')} <input value={cm(sl.ribs.spacing)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) sl.ribs.spacing = v; }} data-testid="plan-draw-ribs-spacing" />
          · {t('planDraw.ribWidth')} <input value={cm(sl.ribs.rib)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) sl.ribs.rib = v; }} data-testid="plan-draw-ribs-width" />
          · {t('planDraw.topping')} <input value={cm(sl.ribs.c)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) sl.ribs.c = v; }} data-testid="plan-draw-ribs-c" /> cm</label>
        {#if sl.typology === 'joist'}
          <div class="pd-seg" role="radiogroup" aria-label={t('planDraw.direction')} title={t('planDraw.direction')}>
            {#each ['x', 'y'] as const as d (d)}<button class:on={sl.direction === d} role="radio" aria-checked={sl.direction === d} onclick={() => (sl.direction = d)} data-testid="plan-draw-slab-dir-{d}">{axisName(d === 'x' ? 0 : 1)}</button>{/each}
          </div>
        {/if}
      {:else}
        <label class="pd-size" title={t('planDraw.slabThicknessHint')}>{t('planDraw.thickness')} <input value={cm(sl.thickness)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) sl.thickness = v; }} data-testid="plan-draw-thickness" /> cm</label>
        {#if sl.typology === 'onGrade'}
          <label class="pd-size" title={t('planDraw.subgradeHint')}>k <input value={sl.subgrade} onchange={(e) => { const v = Number(e.currentTarget.value); if (v > 0) sl.subgrade = v; }} data-testid="plan-draw-subgrade" /> kN/m³
            <select value="" onchange={(e) => { const p = SUBGRADE_PRESETS.find((x) => x.key === e.currentTarget.value); if (p) sl.subgrade = p.k; e.currentTarget.value = ''; }} aria-label={t('planDraw.subgradeSoil')} data-testid="plan-draw-subgrade-soil">
              <option value="">{t('planDraw.subgradeSoil')}</option>
              {#each SUBGRADE_PRESETS as p (p.key)}<option value={p.key}>{t(`subgrade.${p.key}`)} · {p.range[0] / 1000}–{p.range[1] / 1000} MN/m³</option>{/each}
            </select>
          </label>
        {/if}
        {#if sl.typology === 'composite'}
          <label class="pd-size" title={t('planDraw.deckHint')}>{t('planDraw.deck')} <select bind:value={sl.deck} data-testid="plan-draw-deck">{#each DECKS as d (d.key)}<option value={d.key}>{d.key.replace('x', '×')}</option>{/each}</select></label>
        {/if}
        {#if sl.typology === 'hollowCore' || sl.typology === 'composite'}
          <div class="pd-seg" role="radiogroup" aria-label={t('planDraw.direction')} title={t('planDraw.direction')}>
            {#each ['x', 'y'] as const as d (d)}<button class:on={sl.direction === d} role="radio" aria-checked={sl.direction === d} onclick={() => (sl.direction = d)} data-testid="plan-draw-slab-dir-{d}">{axisName(d === 'x' ? 0 : 1)}</button>{/each}
          </div>
        {/if}
      {/if}
      <label class="pd-size" title={t('planDraw.riseHint')}>{t('planDraw.rise')} <input value={cm(sl.rise) || ''} placeholder="0" onchange={(e) => { const n = parseFloat(e.currentTarget.value.replace(',', '.')); sl.rise = Number.isFinite(n) ? n / 100 : 0; }} data-testid="plan-draw-rise" /> cm</label>
      {#if planDraw.beamLevel}<span class="pd-size" title={t('planDraw.onLevelHint')} data-testid="plan-draw-level">{tp('planDraw.onLevel', { level: planDraw.beamLevel.name })}</span>{/if}
    {:else}
      <label class="pd-size" title={t('planDraw.beamTypologyHint')}>
        <select bind:value={b.typology} data-testid="plan-draw-beam-typology">
          {#each TYPOLOGIES.beam ?? [] as tp (tp)}<option value={tp}>{t(`physical.typ.${tp}`)}</option>{/each}
        </select>
      </label>
      {#if b.mode === 'diagonal'}
        <ProfilePick value={b.braceProfile} families={BRACE_FAMILIES} onpick={(n) => (b.braceProfile = n)} testid="plan-draw-brace-profile" />
        <span class="pd-size">{t('planDraw.diagonalHint')}</span>
      {:else if b.typology === 'steel'}
        <ProfilePick value={b.profile} families={BEAM_FAMILIES} onpick={(n) => (b.profile = n)} testid="plan-draw-beam-profile" />
      {:else if sectionName(b.sectionId)}
        <span class="pd-size" data-testid="plan-draw-section">{sectionName(b.sectionId)} <button class="pd-x" onclick={() => (b.sectionId = null)} aria-label={t('planDraw.rectangular')} title={t('planDraw.rectangular')}>×</button></span>
      {:else}
        {#if b.mode === 'axis'}<label class="pd-size" title={t('planDraw.beamWidthHint')}>b <input value={cm(b.width)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) b.width = v; }} data-testid="plan-draw-width" /> cm</label>{/if}
        {#if b.typology === 'flat'}<span class="pd-size" title={t('planDraw.flatHint')} data-testid="plan-draw-height-flat">h = {cm(sl.typology === 'joist' || sl.typology === 'waffle' ? sl.ribs.h : sl.thickness)} cm</span>
        {:else}<label class="pd-size" title={t('planDraw.beamDepthHint')}>h <input value={cm(b.height)} onchange={(e) => { const v = toM(e.currentTarget.value); if (v) b.height = v; }} data-testid="plan-draw-height" /> cm</label>{/if}
      {/if}
      {#if b.mode === 'axis'}
        <div class="pd-seg" role="radiogroup" aria-label={t('planDraw.align')} title={t('planDraw.align')}>
          {#each ALIGN as [v, g] (v)}<button class:on={b.align === v} role="radio" aria-checked={b.align === v} onclick={() => (b.align = v)} title={t(`planDraw.align.${v}`)} data-testid="plan-draw-align-{v}">{g}</button>{/each}
        </div>
      {/if}
      {#if planDraw.beamLevel}<span class="pd-size" title={t('planDraw.onLevelHint')} data-testid="plan-draw-level">{tp('planDraw.onLevel', { level: planDraw.beamLevel.name })}</span>{/if}
    {/if}
  </div>
    <p class="pd-step">{#if planDraw.last}<span class="pd-last" role="status" data-testid="plan-draw-last">{planDraw.last}</span> · {/if}<span class="pd-now" data-testid="plan-draw-step">{t(`planDraw.step.${planDraw.step}`)}</span> · {t('planDraw.keys')} · <span class="pd-stop" data-testid="plan-draw-right-click">{t('planDraw.rightClickStops')}</span></p>
</div>
{/if}

<style>
  .pd-pick { font-size: 0.72rem; color: var(--st-text); }
  .pd-hint { font-size: 0.66rem; color: var(--st-text-3); white-space: normal; }
  .pd { padding: 4px 8px; font-size: 0.72rem; color: var(--st-text); background: color-mix(in srgb, var(--st-surface) 94%, transparent);
        border: 1px solid color-mix(in srgb, var(--st-accent) 45%, transparent); border-radius: var(--st-radius); box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3); }
  .pd-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; white-space: nowrap; }
  .pd-params { margin-top: 3px; }
  .pd-grow { flex: 1; }
  .pd-sep { width: 1px; align-self: stretch; margin: 2px 0; background: var(--st-hair-strong); }
  .pd-seg { display: inline-flex; gap: 2px; padding: 2px; border-radius: 4px; background: var(--st-surface-2); }
  .pd-seg button { border: none; background: none; color: var(--st-text-2); font-size: 0.7rem; padding: 2px 7px; border-radius: 3px; cursor: pointer; }
  .pd-seg button:disabled { opacity: 0.4; cursor: default; }
  .pd-kinds button { font-weight: 600; }
  .pd-kinds kbd { margin-left: 4px; font: inherit; font-size: 0.6rem; font-weight: 400; color: var(--st-text-3); }
  .pd-seg button.on { background: var(--st-surface-3); color: var(--st-text); box-shadow: inset 0 0 0 1px var(--st-hair-strong); }
  .pd-kinds button.on { color: var(--st-accent); box-shadow: inset 0 0 0 1px var(--st-accent); }
  .pd-size { display: inline-flex; align-items: center; gap: 3px; color: var(--st-text-2); }
  .pd-size input { width: 3.2em; font: inherit; text-align: right; color: var(--st-text); background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: 4px; padding: 1px 4px; }
  .pd-size select { font: inherit; color: var(--st-text); background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: 4px; max-width: 9em; }
  .pd-size select.pd-wide { max-width: 16em; }
  .pd-fp { display: grid; grid-template-columns: repeat(3, 9px); gap: 2px; }
  .pd-fp button { width: 9px; height: 9px; padding: 0; border: 1px solid var(--st-hair-strong); background: var(--st-surface); border-radius: 2px; cursor: pointer; }
  .pd-fp button.on { background: var(--st-accent); border-color: var(--st-accent); }
  .pd-x { border: none; background: none; color: var(--st-text-2); cursor: pointer; font-size: 0.95rem; padding: 0 4px; }
  .pd-x:hover { color: var(--st-text); }
  .pd-step { margin: 3px 0 0; font-size: 0.66rem; color: var(--st-text-3); }
  .pd-now { color: var(--st-text-2); }
  .pd-stop { color: var(--st-text-2); }
  .pd-last { color: var(--st-ok); }
</style>
