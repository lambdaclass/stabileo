<script lang="ts">
  /**
   * Grips on what is selected, in the plan view, as AutoCAD has them: a beam's two ends and its
   * middle, a column's centre. A click on a grip takes the next point on the plan with the snaps and
   * aids of the drawing: an end goes there (the beam placed again, framing into what it meets), the
   * middle or the centre moves the element by as much.
   */
  import { t, tp } from '../../lib/i18n';
  import { modelStore } from '../../lib/store/model.svelte';
  import { uiStore } from '../../lib/store/ui.svelte';
  import { planDraw } from '../../lib/store/plan-draw.svelte';
  import { columnsAtLevel, type P2 } from '../../lib/model/building/draw-on-plan';
  import { beamShape, moveElements, replaceBeam, selectPhysical, selectedPhysical, type Picked } from '../../lib/model/building/edit-physical';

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

  const grips = $derived.by((): Grip[] => {
    void modelStore.modelVersion; void uiStore.selectedElements; void uiStore.selectedPlates;
    const picked = selectedPhysical();
    if (picked.length !== 1 || planDraw.active) return [];
    const g = picked[0]!;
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
    return [];
  });
  const shown = $derived.by(() => {
    void uiStore.cameraPosition3D; void uiStore.cameraTarget3D; void uiStore.cameraOrthoZoom3D;
    return grips.map((g) => ({ ...g, s: project(g.at.x, g.at.y, g.z) }));
  });
</script>

{#each shown as g (g.key)}
  <button class="pg" class:mid={g.key === 'mid' || g.key === 'center'} style="left: {g.s.x}px; top: {g.s.y}px"
          onpointerdown={(e) => e.stopPropagation()} onmousedown={(e) => e.stopPropagation()} onclick={(e) => { e.stopPropagation(); g.run(); }}
          title={t(g.key.startsWith('end') ? 'buildEdit.gripEnd' : 'buildEdit.gripMove')} aria-label={t(g.key.startsWith('end') ? 'buildEdit.gripEnd' : 'buildEdit.gripMove')}
          data-testid="plan-grip-{g.key}"></button>
{/each}

<style>
  .pg { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; padding: 0; border: 1.5px solid var(--st-accent); background: var(--st-surface); border-radius: 1px; cursor: pointer; z-index: 6; }
  .pg.mid { border-radius: 50%; }
  .pg:hover { background: var(--st-accent); }
</style>
