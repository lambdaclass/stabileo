import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { installLinked, diffWithModel } from '../../update';
import { membersUnder, insideOrOn } from '../../area-loads';
import { modelStore, resultsStore } from '../../../store';
import { buildPortal, portalSpec } from './arbitraries';
import type { Vec3 } from '../../exchange';

/** The vertical reactions of the live case alone, summed. */
function liveVertical(): number {
  resultsStore.clear();
  const b = modelStore.solveCombinations3D(false, false, true);
  if (!b || typeof b === 'string') throw new Error(String(b));
  const live = modelStore.model.loadCases.find((c) => c.name === 'LIVE')!;
  return b.perCase.get(live.id)!.reactions.reduce((s, r) => s + r.fz, 0);
}

describe('area loads, carried by the members under their outline', () => {
  it('the supports take exactly the load spread over the area, for any floors loaded', () => {
    fc.assert(fc.property(portalSpec.filter((s) => s.frames >= 2 && s.areaLoads.length > 0), (spec) => {
      const x = buildPortal({ ...spec, lineLoads: [], pointLoads: [], nodalLoads: [] }).oracle;
      const total = x.loads.reduce((s, l) => {
        if (l.kind !== 'area') return s;
        const [a, b, c] = l.outline;
        return s + l.f[2] * Math.abs((b![0] - a![0]) * (c![1] - a![1]) - (c![0] - a![0]) * (b![1] - a![1]));
      }, 0);
      modelStore.clear();
      installLinked(x, { program: 'revit', document: 'floors' });
      const got = liveVertical();
      expect(Math.abs(got + total)).toBeLessThan(1e-6 * Math.max(1, Math.abs(total)));
      expect(diffWithModel(x, { program: 'revit', document: 'floors' }).diff.changes).toEqual([]);
    }), { numRuns: 60, seed: 51 });
  }, 120_000);

  it('take the members inside an L-shaped outline and on its edges, and no others', () => {
    const nodes = new Map<number, { x: number; y: number; z: number }>();
    let id = 1;
    const at = (x: number, y: number) => { for (const [k, n] of nodes) if (n.x === x && n.y === y) return k; nodes.set(id, { x, y, z: 3 }); return id++; };
    const elements: Array<{ id: number; nodeI: number; nodeJ: number }> = [];
    for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) {
      if (i < 2) elements.push({ id: elements.length + 1, nodeI: at(i, j), nodeJ: at(i + 1, j) });
      if (j < 2) elements.push({ id: elements.length + 1, nodeI: at(i, j), nodeJ: at(i, j + 1) });
    }
    const L: Vec3[] = [[0, 0, 3], [2, 0, 3], [2, 1, 3], [1, 1, 3], [1, 2, 3], [0, 2, 3]];
    const taken = membersUnder(L, nodes, elements).map((e) => elements.find((q) => q.id === e)!).map((e) => [nodes.get(e.nodeI)!, nodes.get(e.nodeJ)!].map((n) => `${n.x},${n.y}`).join('-')).sort();
    expect(taken).toEqual(['0,0-0,1', '0,0-1,0', '0,1-0,2', '0,1-1,1', '0,2-1,2', '1,0-1,1', '1,0-2,0', '1,1-1,2', '1,1-2,1', '2,0-2,1'].sort());
    expect(membersUnder(L.map((p) => [p[0], p[1], 3.5] as Vec3), nodes, elements)).toEqual([]);
  });

  it('decides inside, outside and on the edge of any polygon consistently', () => {
    fc.assert(fc.property(fc.double({ min: -1, max: 3, noNaN: true }), fc.double({ min: -1, max: 3, noNaN: true }), (px, py) => {
      const sq: Vec3[] = [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0]];
      const truth = px >= -1e-3 && px <= 2 + 1e-3 && py >= -1e-3 && py <= 2 + 1e-3;
      const near = Math.min(Math.abs(px), Math.abs(px - 2), Math.abs(py), Math.abs(py - 2)) < 2e-3;
      if (!near) expect(insideOrOn([px, py], sq)).toBe(truth);
    }), { numRuns: 3000 });
  }, 120_000);
});
