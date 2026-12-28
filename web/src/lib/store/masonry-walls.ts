/** The walls declared masonry, read from the model for a set of results: one reading for the masonry sheets and the design desk. */
import { modelStore } from './model.svelte';
import { physicalGroups } from './physical';
import { memberAxes } from './rc-sheets-piers';
import { storeyElevations, storeyNamer } from './storey-levels';
import type { DemandInput, DemandSet } from '../rc-sheets/demands';
import type { AnalysisResults3D } from '../engine/types-3d';
import { baseForces, joinedInLine, readMasonryWalls, type WallReading } from '../masonry-sheets/walls';

export const isMasonry = (g: ReturnType<typeof physicalGroups>[number]) => g.physical.kind === 'wall' && g.physical.typology === 'masonry';

/** `joined`, the pieces a wall was cut into where others meet it are read together. */
export function masonryWalls(sets: DemandSet[], joined = false): WallReading[] {
  const shells = { nodes: modelStore.nodes, quads: modelStore.quads, plates: modelStore.plates };
  const groups: DemandInput['groups'] = physicalGroups().filter(isMasonry).map((g) => ({ id: g.id, name: g.name, kind: 'wall', elements: [], quads: [...(g.members.quads ?? [])], plates: [...(g.members.plates ?? [])], ...(g.physical.openings?.length ? { openings: g.physical.openings } : {}) }));
  return readMasonryWalls({
    nodes: modelStore.nodes, elements: modelStore.elements as never, sections: modelStore.sections as never,
    supportNodes: new Set([...modelStore.supports.values()].map((s) => s.nodeId)),
    shells,
    groups: joined ? joinedInLine(groups, shells) : groups,
    sets, levelZs: storeyElevations(), levelAt: storeyNamer(),
  });
}

export const wallForces = (r: WallReading, set: string, result: AnalysisResults3D) => baseForces(r, set, result, memberAxes);

export interface WholeWallForces { nMin: number; vu: number; mu: number; nu: number; muOut: number }
/** Each wall as one piece at its base, its piers together about their middle, over the sets: the least axial load, the largest shear, the largest moment and the axial load with it. */
export function wholeWallForces(sets: readonly AnalysisResults3D[]): Map<number, WholeWallForces> {
  const named = sets.map((result, i) => ({ name: `s${i}`, result })), byGroup = new Map<number, WallReading[]>();
  for (const r of named.length ? masonryWalls(named) : []) byGroup.set(r.wall.groupId, [...(byGroup.get(r.wall.groupId) ?? []), r]);
  const out = new Map<number, WholeWallForces>();
  for (const [id, all] of byGroup) {
    const z = Math.min(...all.map((r) => r.wall.z)), piers = all.filter((r) => r.wall.z < z + 0.05), first = piers[0]!.wall;
    const ux = (first.plan.x2 - first.plan.x1) / first.axis, uy = (first.plan.y2 - first.plan.y1) / first.axis;
    const span = piers.map(({ wall: w }) => { const a = w.plan.x1 * ux + w.plan.y1 * uy, b = w.plan.x2 * ux + w.plan.y2 * uy; return { lo: Math.min(a, b), hi: Math.max(a, b), mid: (a + b) / 2, sign: b >= a ? 1 : -1 }; });
    const centre = (Math.min(...span.map((s) => s.lo)) + Math.max(...span.map((s) => s.hi))) / 2;
    const f: WholeWallForces = { nMin: Infinity, vu: 0, mu: 0, nu: 0, muOut: 0 };
    let read = false;
    for (const s of named) {
      const parts = piers.map((r) => wallForces(r, s.name, s.result));
      if (parts.some((x) => !x)) continue;
      read = true;
      let n = 0, v = 0, m = 0;
      parts.forEach((x, i) => { n += x!.n; v += span[i]!.sign * x!.v; m += span[i]!.sign * x!.m + x!.n * (span[i]!.mid - centre); f.muOut = Math.max(f.muOut, Math.abs(x!.across)); });
      f.nMin = Math.min(f.nMin, Math.max(0, n));
      f.vu = Math.max(f.vu, Math.abs(v));
      if (Math.abs(m) > f.mu) { f.mu = Math.abs(m); f.nu = Math.max(0, n); }
    }
    if (read) out.set(id, f);
  }
  return out;
}
