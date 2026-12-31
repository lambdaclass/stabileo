<script lang="ts">
  import { areaSaid, dimSaid } from '../../../lib/store/display-units.svelte';
  /**
   * The slabs of the building, level by level (the active storey's ceiling open), each a fold.
   * Folded: its name, typology, depth, area and free sides. Opened: its system (`SlabSystemFields`), what
   * rests it and its holes;
   * each change seats the slab's type again and fits the beams along it.
   */
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { physicalGroups } from '../../../lib/store/physical';
  import { elementFold } from '../../../lib/store/element-fold.svelte';
  import { sortedLevels } from '../../../lib/model/grid';
  import { storeyAt } from '../../../lib/model/storeys';
  import { slabOutlines } from '../../../lib/model/building/slab-outlines';
  import { slabSupport, type SlabSupport } from '../../../lib/model/building/slab-support';
  import { plateEntry } from '../../../lib/store/physical-plates';
  import { planDraw } from '../../../lib/store/plan-draw.svelte';
  import { deleteElements, removeSlabHoles, replaceSlab, selectPhysical } from '../../../lib/model/building/edit-physical';
  import { slabState, type SlabState } from '../../../lib/model/building/element-edits';
  import { slopePlateIds } from '../../../lib/model/building/plate-types';
  import SlabSystemFields from './SlabSystemFields.svelte';
  import { angleName, SPANNED_SLABS as SPANNED } from '../../../lib/model/building/slab-span';
  import ElementList from './elements/ElementList.svelte';
  import ElementItem from './elements/ElementItem.svelte';

  const levels = $derived(sortedLevels(modelStore.grid));
  const active = $derived.by(() => storeyAt(levels, uiStore.nodeCreateZ).ceiling?.id ?? null);
  const area = (ps: ReadonlyArray<{ x: number; y: number }>) => Math.abs(ps.reduce((s, p, i) => { const q = ps[(i + 1) % ps.length]!; return s + p.x * q.y - q.x * p.y; }, 0) / 2);
  const groups = $derived.by(() => {
    void modelStore.model.groups; void modelStore.modelVersion;
    const byId = new Map(physicalGroups().map((g) => [g.id, g]));
    // A plate typed a stair or ramp keeps the slab's data for Specifications but is listed in the stairs step.
    const slopes = slopePlateIds();
    const all = slabOutlines().filter((o) => !slopes.has(o.id)).flatMap((o) => {
      const g = byId.get(o.id), s = slabState(o.id);
      return g && s ? [{ g, o, s, rest: slabSupport(o, g.data), holes: Math.max(0, (plateEntry(o.id)?.surface.loops.length ?? 1) - 1) }] : [];
    });
    return levels.map((l) => ({ level: l, rows: all.filter((r) => Math.abs(r.o.z - l.z) < 1e-6).sort((a, b) => a.o.name.localeCompare(b.o.name, undefined, { numeric: true })) }))
      .filter((x) => x.rows.length);
  });
  const total = $derived(groups.reduce((n, x) => n + x.rows.length, 0));
  const fold = elementFold(() => groups.flatMap((x) => x.rows.map((r) => r.o.id)));
  const ribbed = (ty: string) => ty === 'joist' || ty === 'waffle';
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
</script>

<ElementList title={t('building.elements.slabs')} count={total} testid="building-slab-list">
  {#each groups as grp (grp.level.id)}
    <details class="sl-lv" open={grp.level.id === active} data-testid="slab-level-{grp.level.name}">
      <summary>{grp.level.name} <span>{grp.rows.length}</span></summary>
      {#each grp.rows as r (r.o.id)}
        {@const s = r.s}
        <ElementItem id={r.o.id} name={r.o.name} kind="slab"
          meta={`${t(`physical.typ.${s.typology}`)}${SPANNED.has(s.typology) ? ` ${angleName(s.angle)}` : ''} · h ${dimSaid(depth(s))} · ${areaSaid(area(r.o.pts), 1)}${r.rest.rest !== 'framed' ? ` · ${t(`building.slab.rest.${r.rest.rest}`)}` : ''}`}
          selected={fold.isPicked(r.o.id)} open={fold.open === r.o.id} ontoggle={(o) => fold.toggle(r.o.id, o)} onselect={() => selectPhysical([r.o.id])} ondelete={() => deleteElements([r.g])}>
          <SlabSystemFields id={r.o.id} name={r.o.name} {s} />
          <p class="ei-info sl-rest" class:bad={r.rest.rest === 'onNothing' || r.rest.rest === 'joistsLoose'} class:warn={r.rest.rest === 'cantilever'} data-testid="slab-rest-{r.o.name}" data-rest={r.rest.rest}>
            <b>{t(`building.slab.rest.${r.rest.rest}`)}</b> · {sides(r.rest)}{r.rest.rest === 'onColumns' ? ` · ${tp('building.slab.onColumnsN', { n: r.rest.columns })}` : ''}
          </p>
          <p class="ei-info">{t(`building.slab.restHint.${r.rest.rest}`)}</p>
          <div class="ei-row sl-acts">
            <button class="pk-btn" onclick={() => refit(r.o.id, r.o.pts)} title={t('building.slab.refitHint')} data-testid="slab-refit-{r.o.name}">{t('building.slab.refit')}</button>
            <button class="pk-btn" onclick={() => openHole(r.o.id)} title={t('building.slab.holeHint')} data-testid="slab-hole-{r.o.name}">{t('building.slab.hole')}</button>
            {#if r.holes}<button class="pk-btn" onclick={() => noHoles(r.o.id)} data-testid="slab-noholes-{r.o.name}">{tp('building.slab.noHoles', { n: r.holes })}</button>{/if}
          </div>
          <p class="ei-info">{areaSaid(area(r.o.pts))}</p>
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
  .sl-rest b { color: var(--st-ok); font-weight: 600; }
  .sl-rest.warn b { color: var(--st-warn); }
  .sl-rest.bad b { color: var(--st-danger, var(--st-accent)); }
  .sl-acts { flex-wrap: wrap; gap: 4px; }
  .sl-acts .pk-btn { font-size: 0.64rem; }
</style>
