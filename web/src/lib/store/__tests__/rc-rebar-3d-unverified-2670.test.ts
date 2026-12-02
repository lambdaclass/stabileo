import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { modelStore } from '../model.svelte';
import '../index';
import { markUnverified, sheetBars3d, unverifiedShown } from '../rc-rebar-3d.svelte';
import { buildRebarGroup, UNVERIFIED_REBAR } from '../../three/rebar-3d-layer';
import type { Rebar3d } from '../../rc-sheets/rebar-3d';
import type { SheetRows } from '../rc-sheets.svelte';
import { columnStack, detachedFloor } from '../../rc-sheets/plans/__tests__/fixtures';

const rowsOf = (failing: readonly string[], adopted = false): SheetRows => {
  const { plan, rows } = detachedFloor();
  const slab = rows.map((r) => (failing.includes(r.key) ? { ...r, status: 'fail' as const, isAdopted: adopted } : { ...r, status: 'ok' as const }));
  return { beam: [], line: [], column: columnStack(), slab, slabPlan: [{ ...plan, panels: plan.panels.map((p) => ({ ...p, status: failing.includes(p.key) ? 'fail' as const : 'ok' as const })) }], wall: [], punching: [], footing: [], stair: [], code: 'CIRSOC 201-2025', basis: 'combinations', combos: 1 };
};
const bar = (rows: string[]): Rebar3d => ({ element: rows.join('+'), rows, family: 'slab', kind: 'slabBottom', tone: 'bottomX', dia: 10, mandrel: 40, segments: [[[0, 0, 0], [1, 0, 0]]] });
const bars = () => [bar(['L1']), bar(['L1', 'L2']), bar(['L2']), bar(['L3'])];
const meshes = (g: THREE.Group) => g.children.filter((o): o is THREE.InstancedMesh => (o as THREE.InstancedMesh).isInstancedMesh);

beforeEach(() => { modelStore.clear(); });

describe('the 3D bars of a proposal that does not verify', () => {
  it('stay drawn, in the unverified colour, and are named beside the view', () => {
    const rows = rowsOf(['L1']), marked = markUnverified(bars(), rows);
    expect(marked.map((b) => b.unverified === true)).toEqual([true, true, true, false]);
    expect(unverifiedShown(marked, rows)).toEqual(['L1', 'L2']);
    const g = buildRebarGroup(marked), flagged = meshes(g).filter((m) => m.userData.unverified);
    expect(flagged).toHaveLength(1);
    expect(flagged[0]!.count).toBe(3);
    expect(((flagged[0]!.material as THREE.MeshStandardMaterial).color.getHexString())).toBe(UNVERIFIED_REBAR.slice(1));
    expect(meshes(g).reduce((n, m) => n + m.count, 0)).toBe(4);
  });

  it('draws hand-set bars that fail in the unverified colour too', () => {
    const rows = rowsOf(['L1'], true), marked = markUnverified(bars(), rows);
    expect(marked.map((b) => b.unverified === true)).toEqual([true, true, false, false]);
    expect(unverifiedShown(marked, rows)).toEqual(['L1']);
  });

  it('names the failing hand-set panel when only its bars shared with a verified panel are shown', () => {
    const rows = rowsOf(['L1'], true), shared = markUnverified([bar(['L1', 'L2'])], rows);
    expect(shared[0]!.unverified).toBe(true);
    expect(unverifiedShown(shared, rows)).toEqual(['L1']);
    expect(meshes(buildRebarGroup(shared)).filter((m) => m.userData.unverified).reduce((n, m) => n + m.count, 0)).toBe(1);
  });

  it('leaves verified bars as they were', () => {
    for (const rows of [rowsOf([])]) {
      const marked = markUnverified(bars(), rows);
      expect(marked.some((b) => b.unverified)).toBe(false);
      expect(unverifiedShown(marked, rows)).toEqual([]);
      expect(meshes(buildRebarGroup(marked)).some((m) => m.userData.unverified)).toBe(false);
    }
  });

  it('are marked through the view\'s own bar list', () => {
    const rows = rowsOf(['L1']), all = sheetBars3d(rows);
    expect(all.some((b) => b.unverified)).toBe(true);
    expect(all.some((b) => !b.unverified)).toBe(true);
    for (const b of all) expect(b.unverified === true, b.rows.join(',')).toBe(b.rows.length > 0 && b.rows.every((k) => k === 'L1' || k === 'L2'));
  });
});
