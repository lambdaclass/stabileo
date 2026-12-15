<script lang="ts">
  /**
   * Grips on what is selected, in the plan view, as AutoCAD has them: a beam's two ends and its
   * middle, a column's centre. A click on a grip takes the next point on the plan with the snaps and
   * aids of the drawing: an end goes there (the beam placed again, framing into what it meets), the
   * middle or the centre moves the element by as much. What carries it is marked too: a slab's sides
   * on beams or walls drawn solid and its free sides dashed, a beam's supports at its ends outlined.
   */
  import { t, tp } from '../../lib/i18n';
  import { modelStore } from '../../lib/store/model.svelte';
  import { uiStore } from '../../lib/store/ui.svelte';
  import { planDraw } from '../../lib/store/plan-draw.svelte';
  import { columnsAtLevel, type P2 } from '../../lib/model/building/draw-on-plan';
  import { slabSides } from '../../lib/model/building/slab-on-plan';
  import { isCorner, slabSupport } from '../../lib/model/building/slab-support';
  import { supportCorners, supportsAtLevel } from '../../lib/model/building/plan-supports';
  import { slabOutlines } from '../../lib/model/building/slab-outlines';
  import { beamShape, moveElements, replaceBeam, replaceSlab, restSideOn, selectPhysical, selectedPhysical, type Picked } from '../../lib/model/building/edit-physical';
  import { buildingUi } from '../../lib/store/building-ui.svelte';
  import { storeyAt } from '../../lib/model/storeys';

  let { project }: { project: (x: number, y: number, z: number) => { x: number; y: number } } = $props();

  type Grip = { key: string; at: P2; z: number; run: () => void };
  const levelZ = (g: Picked) => modelStore.grid?.levels.find((l) => l.id === (g.physical.levelTo ?? g.physical.levelFrom))?.z ?? uiStore.nodeCreateZ;

  function stretch(g: Picked, end: 0 | 1, from: P2, z: number) {
    planDraw.startPick({ action: 'extend', from, z, run: (p) => {
      const id = replaceBeam(g, end === 0 ? { a: p } : { b: p });
      if (id === null) { uiStore.toast(t('buildEdit.refused.extend'), 'error'); return null; }
      selectPhysical([id]);
      return tp('buildEdit.done.extend', { name: g.name });
    } });
  }
  function move(g: Picked, from: P2, z: number) {
    planDraw.startPick({ action: 'moveTo', from, z, run: (p) => {
      const before = new Set(modelStore.model.groups.keys());
      const n = moveElements([g], { x: p.x - from.x, y: p.y - from.y });
      selectPhysical([...modelStore.model.groups.keys()].filter((id) => id === g.id || !before.has(id)));
      return tp('buildEdit.done.move', { n });
    } });
  }

  /** A slab's corner taken to another point: the slab placed again over the new outline, its sides fitted to what carries them. */
  function reshape(id: number, name: string, pts: readonly P2[], k: number, z: number) {
    planDraw.startPick({ action: 'slabCorner', from: pts[k]!, z, self: id, outline: (p) => pts.map((q, i) => (i === k ? p : q)), run: (p) => {
      const next = replaceSlab(id, pts.map((q, i) => (i === k ? p : q)));
      if (next === null) { uiStore.toast(t('buildEdit.refused.slabCorner'), 'error'); return null; }
      selectPhysical([next]);
      return tp('buildEdit.done.slabCorner', { name });
    } });
  }

  /** The one physical element selected, if one is. */
  const picked = $derived.by((): Picked | null => {
    void modelStore.modelVersion; void uiStore.selectedElements; void uiStore.selectedPlates;
    const list = selectedPhysical();
    return list.length === 1 ? list[0]! : null;
  });
  const grips = $derived.by((): Grip[] => {
    const g = picked;
    if (!g || planDraw.active) return [];
    if (g.physical.kind === 'beam') {
      const sh = beamShape(g);
      if (!sh) return [];
      const mid = { x: (sh.a.x + sh.b.x) / 2, y: (sh.a.y + sh.b.y) / 2 };
      return [
        { key: 'end-0', at: sh.a, z: sh.z, run: () => stretch(g, 0, sh.b, sh.z) },
        { key: 'end-1', at: sh.b, z: sh.z, run: () => stretch(g, 1, sh.a, sh.z) },
        { key: 'mid', at: mid, z: sh.z, run: () => move(g, mid, sh.z) },
      ];
    }
    if (g.physical.kind === 'column') {
      const z = levelZ(g);
      const els = new Set(g.members.elements ?? []);
      const c = columnsAtLevel(z).find((x) => els.has(x.element)) ?? columnsAtLevel(uiStore.nodeCreateZ).find((x) => els.has(x.element));
      return c ? [{ key: 'center', at: c.footprint.center, z, run: () => move(g, c.footprint.center, z) }] : [];
    }
    if (g.physical.kind === 'slab') {
      const o = slabOutlines().find((x) => x.id === g.id);
      if (!o) return [];
      const n = o.pts.length;
      const corners = o.pts.flatMap((p, k) => (isCorner(o.pts[(k + n - 1) % n]!, p, o.pts[(k + 1) % n]!) ? [{ key: `corner-${k}`, at: p, z: o.z, run: () => reshape(g.id, g.name, o.pts, k, o.z) }] : []));
      // A free side's middle: a click rests it on the beam or wall running nearest it.
      const rest = slabSupport(o, g.data).sides.flatMap((e, k) => (e.support === 'free' ? [{ key: `rest-${k}`, at: { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }, z: o.z, run: () => {
        const next = restSideOn(g.id, e.a, e.b);
        if (next === null) { uiStore.toast(t('buildEdit.refused.restSide'), 'error'); return; }
        selectPhysical([next]);
        uiStore.toast(tp('buildEdit.done.restSide', { name: g.name }), 'info');
      } }] : []));
      return [...corners, ...rest];
    }
    return [];
  });
  /** The ceiling the plan shows, where its slabs are drawn. */
  const ceilingZ = $derived(storeyAt(modelStore.grid?.levels ?? [], uiStore.nodeCreateZ).ceiling?.z ?? null);
  type Mark = { pts: P2[]; z: number; kind: 'held' | 'free' | 'support' };
  const marks = $derived.by((): Mark[] => {
    const g = picked;
    // In the slabs step, every slab of the ceiling shows what carries its sides, solid, and its free sides, dashed.
    if (!g && buildingUi.tool === 'slabs' && uiStore.proActiveTab === 'building' && ceilingZ !== null) {
      void modelStore.modelVersion;
      return slabOutlines().filter((o) => Math.abs(o.z - ceilingZ) < 1e-6).flatMap((o) => slabSides(o).map((ed) => ({ pts: [ed.a, ed.b], z: o.z, kind: ed.support === 'free' ? 'free' as const : 'held' as const })));
    }
    if (!g) return [];
    if (g.physical.kind === 'slab') {
      const o = slabOutlines().find((x) => x.id === g.id);
      if (!o) return [];
      const z = o.z;
      return slabSides(o).map((ed) => ({ pts: [ed.a, ed.b], z, kind: ed.support === 'free' ? 'free' as const : 'held' as const }));
    }
    if (g.physical.kind === 'beam') {
      const sh = beamShape(g);
      if (!sh) return [];
      const own = new Set(g.members.elements ?? []);
      const inside = (s: ReturnType<typeof supportsAtLevel>[number], p: P2) => {
        const v = { x: -s.u.y, y: s.u.x }, dx = p.x - s.center.x, dy = p.y - s.center.y;
        return Math.abs(dx * s.u.x + dy * s.u.y) <= s.hu + 0.05 && Math.abs(dx * v.x + dy * v.y) <= s.hv + 0.05;
      };
      return supportsAtLevel(sh.z).filter((s) => !(s.bar && own.has(s.bar.id)) && (inside(s, sh.a) || inside(s, sh.b)))
        .map((s) => ({ pts: supportCorners(s), z: sh.z, kind: 'support' as const }));
    }
    return [];
  });
  const gripTip = (key: string) => (key.startsWith('end') ? 'buildEdit.gripEnd' : key.startsWith('corner') ? 'buildEdit.gripCorner' : key.startsWith('rest') ? 'buildEdit.gripRest' : 'buildEdit.gripMove');
  /** On screen, so they follow the camera. */
  const screen = $derived.by(() => {
    void uiStore.cameraPosition3D; void uiStore.cameraTarget3D; void uiStore.cameraOrthoZoom3D;
    return {
      marks: marks.map((m) => ({ ...m, d: m.pts.map((p) => { const q = project(p.x, p.y, m.z); return `${q.x},${q.y}`; }).join(' ') })),
      grips: grips.map((g) => ({ ...g, s: project(g.at.x, g.at.y, g.z) })),
    };
  });
</script>

{#if screen.marks.length}
  <svg class="pg-marks" aria-hidden="true" data-testid="plan-supports">
    {#each screen.marks as m, i (i)}
      {#if m.kind === 'support'}<polygon class="pg-sup" points={m.d} data-testid="plan-support-outline" />
      {:else}<polyline class="pg-edge" class:free={m.kind === 'free'} points={m.d} data-testid="plan-slab-edge-{m.kind}" />{/if}
    {/each}
  </svg>
{/if}

{#each screen.grips as g (g.key)}
  <button class="pg" class:mid={g.key === 'mid' || g.key === 'center'} class:rest={g.key.startsWith('rest')} style="left: {g.s.x}px; top: {g.s.y}px"
          onpointerdown={(e) => e.stopPropagation()} onmousedown={(e) => e.stopPropagation()} onclick={(e) => { e.stopPropagation(); g.run(); }}
          title={t(gripTip(g.key))} aria-label={t(gripTip(g.key))}
          data-testid="plan-grip-{g.key}"></button>
{/each}

<style>
  .pg-marks { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 5; overflow: visible; }
  .pg-edge { fill: none; stroke: var(--st-ok); stroke-width: 3; stroke-linecap: round; }
  .pg-edge.free { stroke: var(--st-warn, #e0a030); stroke-dasharray: 6 4; }
  .pg-sup { fill: color-mix(in srgb, var(--st-ok) 25%, transparent); stroke: var(--st-ok); stroke-width: 1.5; }
  .pg { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; padding: 0; border: 1.5px solid var(--st-accent); background: var(--st-surface); border-radius: 1px; cursor: pointer; z-index: 6; }
  .pg.mid { border-radius: 50%; }
  .pg.rest { width: 14px; height: 14px; margin: -7px 0 0 -7px; border-color: var(--st-warn, #e0a030); border-radius: 50%; background: var(--st-surface); }
  .pg.rest::after { content: '+'; position: absolute; inset: 0; display: grid; place-items: center; font-size: 11px; line-height: 1; color: var(--st-warn, #e0a030); font-weight: 700; }
  .pg.rest:hover { background: var(--st-warn, #e0a030); }
  .pg.rest:hover::after { color: var(--st-surface); }
  .pg:hover { background: var(--st-accent); }
</style>
