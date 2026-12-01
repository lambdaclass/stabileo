<script lang="ts">
  /**
   * The slabs of the building, level by level (the active storey's ceiling open), each a fold.
   * Folded: its name, typology, depth, area and free sides. Opened: its name, typology, thickness or
   * ribs, the direction it spans, its rise, deck or soil and material, as the drawing asks for them;
   * each change seats the slab's type again and fits the beams along it.
   */
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { physicalGroups } from '../../../lib/store/physical';
  import { elementFold } from '../../../lib/store/element-fold.svelte';
  import { sortedLevels } from '../../../lib/model/grid';
  import { storeyAt } from '../../../lib/model/storeys';
  import { TYPOLOGIES } from '../../../lib/model/physical';
  import { axisName } from '../../../lib/axes/display';
  import { slabOutlines } from '../../../lib/model/building/slab-outlines';
  import { slabSupport, type SlabSupport } from '../../../lib/model/building/slab-support';
  import { plateEntry } from '../../../lib/store/physical-plates';
  import { planDraw } from '../../../lib/store/plan-draw.svelte';
  import { DECKS } from '../../../lib/model/building/slab-catalogue';
  import { SUBGRADE_PRESETS } from '../../../lib/model/building/subgrade';
  import { deleteElements, removeSlabHoles, replaceSlab, selectPhysical } from '../../../lib/model/building/edit-physical';
  import { editSlab, slabState, type SlabState } from '../../../lib/model/building/element-edits';
  import ElementList from './elements/ElementList.svelte';
  import ElementItem from './elements/ElementItem.svelte';
  import MaterialSelect from './elements/MaterialSelect.svelte';

  const levels = $derived(sortedLevels(modelStore.grid));
  const active = $derived.by(() => storeyAt(levels, uiStore.nodeCreateZ).ceiling?.id ?? null);
  const cm = (m: number) => Math.round(m * 1000) / 10;
  const area = (ps: ReadonlyArray<{ x: number; y: number }>) => Math.abs(ps.reduce((s, p, i) => { const q = ps[(i + 1) % ps.length]!; return s + p.x * q.y - q.x * p.y; }, 0) / 2);
  const groups = $derived.by(() => {
    void modelStore.model.groups; void modelStore.modelVersion;
    const byId = new Map(physicalGroups().map((g) => [g.id, g]));
    const all = slabOutlines().flatMap((o) => {
      const g = byId.get(o.id), s = slabState(o.id);
      return g && s ? [{ g, o, s, rest: slabSupport(o, g.data), holes: Math.max(0, (plateEntry(o.id)?.surface.loops.length ?? 1) - 1) }] : [];
    });
    return levels.map((l) => ({ level: l, rows: all.filter((r) => Math.abs(r.o.z - l.z) < 1e-6).sort((a, b) => a.o.name.localeCompare(b.o.name, undefined, { numeric: true })) }))
      .filter((x) => x.rows.length);
  });
  const total = $derived(groups.reduce((n, x) => n + x.rows.length, 0));
  const fold = elementFold(() => groups.flatMap((x) => x.rows.map((r) => r.o.id)));
  const ribbed = (ty: string) => ty === 'joist' || ty === 'waffle';
  const oneWay = (ty: string) => ty === 'joist' || ty === 'hollowCore' || ty === 'composite';
  const depth = (s: SlabState) => (ribbed(s.typology) ? s.ribs.h : s.thickness);

  /** What carries its sides, counted by kind, in the order the drawing reads them. */
  function sides(r: SlabSupport): string {
    const n = (k: string) => r.sides.filter((e) => e.support === k).length;
    return (['beam', 'wall', 'slab', 'free'] as const).filter((k) => n(k)).map((k) => tp(`building.slab.side.${k}`, { n: n(k) })).join(' · ');
  }
  /** Fit its sides again to what is drawn under them now: a beam drawn later under a free side carries it. */
  function refit(id: number, pts: ReadonlyArray<{ x: number; y: number }>) {
    const next = replaceSlab(id, [...pts]);
    if (next === null) uiStore.toast(t('building.elements.refused.slab'), 'error');
    else selectPhysical([next]);
  }
  function noHoles(id: number) {
    if (!removeSlabHoles(id)) uiStore.toast(t('building.elements.refused.slab'), 'error');
  }
  function openHole(id: number) {
    selectPhysical([id]);
    planDraw.start('slab');
    planDraw.setMode('holeRect');
  }
  function edit(id: number, patch: Partial<SlabState>) {
    if (!editSlab(id, patch)) uiStore.toast(t('building.elements.refused.slab'), 'error');
  }
  const num = (e: Event & { currentTarget: HTMLInputElement }) => Number(e.currentTarget.value);
  function rib(id: number, s: SlabState, k: keyof SlabState['ribs'], e: Event & { currentTarget: HTMLInputElement }) {
    const v = num(e) / 100;
    if (v > 0) edit(id, { ribs: { ...s.ribs, [k]: v } });
  }
</script>

<ElementList title={t('building.elements.slabs')} count={total} testid="building-slab-list">
  {#each groups as grp (grp.level.id)}
    <details class="sl-lv" open={grp.level.id === active} data-testid="slab-level-{grp.level.name}">
      <summary>{grp.level.name} <span>{grp.rows.length}</span></summary>
      {#each grp.rows as r (r.o.id)}
        {@const s = r.s}
        <ElementItem id={r.o.id} name={r.o.name} kind="slab"
          meta={`${t(`physical.typ.${s.typology}`)} · h ${cm(depth(s))} cm · ${area(r.o.pts).toFixed(1)} m²${r.rest.rest !== 'framed' ? ` · ${t(`building.slab.rest.${r.rest.rest}`)}` : ''}`}
          selected={fold.isPicked(r.o.id)} open={fold.open === r.o.id} ontoggle={(o) => fold.toggle(r.o.id, o)} onselect={() => selectPhysical([r.o.id])} ondelete={() => deleteElements([r.g])}>
          <div class="ei-grid">
            <label>{t('physical.typology')}
              <select value={s.typology} onchange={(e) => edit(r.o.id, { typology: e.currentTarget.value })} data-testid="slab-typology-{r.o.name}">
                {#each (TYPOLOGIES.slab ?? []).filter((x) => x !== 'ramp') as ty (ty)}<option value={ty}>{t(`physical.typ.${ty}`)}</option>{/each}
              </select>
            </label>
            {#if ribbed(s.typology)}
              <label title={t('planDraw.ribsHint')}>h (cm)<input type="number" min="5" step="1" value={cm(s.ribs.h)} onchange={(e) => rib(r.o.id, s, 'h', e)} data-testid="slab-ribs-h-{r.o.name}" /></label>
              <label>{t('planDraw.topping')} (cm)<input type="number" min="2" step="1" value={cm(s.ribs.c)} onchange={(e) => rib(r.o.id, s, 'c', e)} data-testid="slab-ribs-c-{r.o.name}" /></label>
              <label>{t('planDraw.ribSpacing')} (cm)<input type="number" min="20" step="1" value={cm(s.ribs.spacing)} onchange={(e) => rib(r.o.id, s, 'spacing', e)} data-testid="slab-ribs-spacing-{r.o.name}" /></label>
              <label>{t('planDraw.ribWidth')} (cm)<input type="number" min="5" step="1" value={cm(s.ribs.rib)} onchange={(e) => rib(r.o.id, s, 'rib', e)} data-testid="slab-ribs-width-{r.o.name}" /></label>
            {:else}
              <label>{t('planDraw.thickness')} (cm)<input type="number" min="5" step="1" value={cm(s.thickness)} onchange={(e) => { const v = num(e); if (v > 0) edit(r.o.id, { thickness: v / 100 }); }} data-testid="slab-thickness-{r.o.name}" /></label>
            {/if}
            <label title={t('planDraw.riseHint')}>{t('planDraw.rise')} (cm)<input type="number" step="1" value={cm(s.rise)} onchange={(e) => edit(r.o.id, { rise: num(e) / 100 })} data-testid="slab-rise-{r.o.name}" /></label>
            {#if s.typology === 'composite'}
              <label title={t('planDraw.deckHint')}>{t('planDraw.deck')}
                <select value={s.deck ?? DECKS[0]!.key} onchange={(e) => edit(r.o.id, { deck: e.currentTarget.value })} data-testid="slab-deck-{r.o.name}">
                  {#each DECKS as d (d.key)}<option value={d.key}>{d.key.replace('x', '×')}</option>{/each}
                </select>
              </label>
            {/if}
            {#if s.typology === 'onGrade'}
              <label title={t('planDraw.subgradeHint')}>k (kN/m³)<input type="number" min="1" step="1000" value={s.subgrade ?? ''} onchange={(e) => { const v = num(e); if (v > 0) edit(r.o.id, { subgrade: v }); }} data-testid="slab-subgrade-{r.o.name}" /></label>
              <label>{t('planDraw.subgradeSoil')}
                <select value="" onchange={(e) => { const p = SUBGRADE_PRESETS.find((x) => x.key === e.currentTarget.value); if (p) edit(r.o.id, { subgrade: p.k }); e.currentTarget.value = ''; }} data-testid="slab-soil-{r.o.name}">
                  <option value="">—</option>
                  {#each SUBGRADE_PRESETS as p (p.key)}<option value={p.key}>{t(`subgrade.${p.key}`)} · {p.range[0] / 1000}–{p.range[1] / 1000} MN/m³</option>{/each}
                </select>
              </label>
            {/if}
            <MaterialSelect value={s.materialId} family="concrete" onpick={(m) => edit(r.o.id, { materialId: m })} testid="slab-material-{r.o.name}" />
          </div>
          {#if oneWay(s.typology)}
            <div class="ei-row">{t('planDraw.direction')}
              <span class="sl-seg" role="radiogroup" aria-label={t('planDraw.direction')}>
                {#each ['x', 'y'] as const as d (d)}<button class:on={s.direction === d} role="radio" aria-checked={s.direction === d} onclick={() => edit(r.o.id, { direction: d })} data-testid="slab-dir-{r.o.name}-{d}">{axisName(d === 'x' ? 0 : 1)}</button>{/each}
              </span>
            </div>
          {/if}
          <p class="ei-info sl-rest" class:bad={r.rest.rest === 'onNothing' || r.rest.rest === 'joistsLoose'} class:warn={r.rest.rest === 'cantilever'} data-testid="slab-rest-{r.o.name}" data-rest={r.rest.rest}>
            <b>{t(`building.slab.rest.${r.rest.rest}`)}</b> · {sides(r.rest)}{r.rest.rest === 'onColumns' ? ` · ${tp('building.slab.onColumnsN', { n: r.rest.columns })}` : ''}
          </p>
          <p class="ei-info">{t(`building.slab.restHint.${r.rest.rest}`)}</p>
          <div class="ei-row sl-acts">
            <button class="pk-btn" onclick={() => refit(r.o.id, r.o.pts)} title={t('building.slab.refitHint')} data-testid="slab-refit-{r.o.name}">{t('building.slab.refit')}</button>
            <button class="pk-btn" onclick={() => openHole(r.o.id)} title={t('building.slab.holeHint')} data-testid="slab-hole-{r.o.name}">{t('building.slab.hole')}</button>
            {#if r.holes}<button class="pk-btn" onclick={() => noHoles(r.o.id)} data-testid="slab-noholes-{r.o.name}">{tp('building.slab.noHoles', { n: r.holes })}</button>{/if}
          </div>
          <p class="ei-info">{area(r.o.pts).toFixed(2)} m²</p>
        </ElementItem>
      {/each}
    </details>
  {/each}
</ElementList>

<style>
  .sl-lv { margin: 2px 0; }
  .sl-lv > summary { display: flex; align-items: center; gap: 6px; padding: 2px 0; font-size: 0.64rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--st-text-2); cursor: pointer; }
  .sl-lv > summary span { font-weight: 400; color: var(--st-text-3); }
  .sl-lv > :global(.ei) { margin-left: 6px; }
  .sl-seg { display: inline-flex; gap: 2px; padding: 2px; border-radius: 4px; background: var(--st-surface-2); }
  .sl-seg button { border: none; background: none; color: var(--st-text-2); font-size: 0.66rem; padding: 1px 8px; border-radius: 3px; cursor: pointer; }
  .sl-seg button.on { background: var(--st-surface-3); color: var(--st-text); }
  .sl-rest b { color: var(--st-ok); font-weight: 600; }
  .sl-rest.warn b { color: var(--st-warn); }
  .sl-rest.bad b { color: var(--st-danger, var(--st-accent)); }
  .sl-acts { flex-wrap: wrap; gap: 4px; }
  .sl-acts .pk-btn { font-size: 0.64rem; }
</style>
