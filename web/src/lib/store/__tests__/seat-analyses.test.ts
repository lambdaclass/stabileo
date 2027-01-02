import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../model.svelte';
import { uiStore } from '../index';
import { seatMembers } from '../member-seats';
import { initSolver, solveBuckling3D, solveModal3D, solvePDelta3D } from '../../engine/wasm-solver';
import { centerlineInput, meshedAnalysisInput, meshedDynamicInput } from '../dynamic-input';
import { pdeltaOnModelNodes } from '../../engine/member-offsets';
import type { AnalysisResults3D } from '../../engine/types-3d';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false; });

const bars = (b: number, h: number) => ({ name: `${b}x${h}`, a: b * h, iy: b * h ** 3 / 12, iz: h * b ** 3 / 12, j: 2e-5, b, h });
const ARM = 0.25;

/** Two portals 6 m apart with a purlin over the middle of their beams, turned in plan, their beams hung `drop` under their nodes; seated, or modelled by hand with a node of its own and its tie. */
function portals(how: 'seated' | 'by hand', turn = 0, drop = 0) {
  const [c, s] = [Math.cos(turn * Math.PI / 180), Math.sin(turn * Math.PI / 180)], node = (x: number, y: number, z: number) => modelStore.addNode(c * x - s * y, s * x + c * y, z);
  const frame = modelStore.addSection(bars(0.15, 0.3)), purlin = modelStore.addSection(bars(0.08, 0.2)), dead = modelStore.model.loadCases[0]!.id;
  const member = (i: number, j: number, sectionId: number) => { const id = modelStore.addElement(i, j, 'frame'); modelStore.updateElement(id, { sectionId }); return id; };
  const mids = [0, 6].map((y) => {
    const feet = [-3, 3].map((x) => node(x, y, 0)), heads = [-3, 3].map((x) => node(x, y, 4)), mid = node(0, y, 4);
    feet.forEach((f, k) => { modelStore.addSupport(f, 'fixed3d'); modelStore.updateElement(member(f, heads[k]!, frame), { localYx: -s, localYy: c, localYz: 0 }); modelStore.addNodalLoad3D(heads[k]!, 4 * c, 4 * s, -300, 0, 0, 0, dead); });
    for (const [i, j] of [[heads[0]!, mid], [mid, heads[1]!]] as const) { const beam = member(i, j, frame), down = { x: 0, y: 0, z: -drop }; if (drop) modelStore.setElementOffset(beam, { frame: 'global', i: down, j: down }); }
    return mid;
  });
  let id: number;
  if (how === 'seated') { id = member(mids[0]!, mids[1]!, purlin); seatMembers([id], [0, 0, 1]); } else {
    const ends = mids.map((m) => {
      const at = modelStore.nodes.get(m)!, top = modelStore.addNode(at.x, at.y, at.z! + ARM - drop);
      modelStore.addConstraint({ type: 'eccentricConnection', masterNode: m, slaveNode: top, offsetX: 0, offsetY: 0, offsetZ: ARM - drop, releases: [false, false, false, true, false, true] } as never);
      return top;
    });
    id = member(ends[0]!, ends[1]!, purlin);
  }
  modelStore.addDistributedLoad3D(id, 0, 0, -6, -6, undefined, undefined, dead);
  return id;
}

const fresh = <T>(build: () => void, run: () => T): T => { modelStore.clear(); build(); return run(); };
const RUNS = {
  'P-Delta': () => {
    const input = centerlineInput({ offsets: true }), r = solvePDelta3D(input, 60, 1e-9) as unknown as { converged: boolean; results: AnalysisResults3D; linearResults: AnalysisResults3D };
    expect(r.converged).toBe(true);
    return pdeltaOnModelNodes(r, input, modelStore.nodes).results.elementForces.flatMap((f) => [f.nStart, f.vyStart, f.vzStart, f.mxStart, f.myStart, f.mzStart, f.myEnd, f.mzEnd]);
  },
  buckling: () => (solveBuckling3D(meshedAnalysisInput().input, 3) as unknown as { modes: Array<{ loadFactor: number }> }).modes.map((m) => m.loadFactor),
  modal: () => {
    const { input, densities } = meshedDynamicInput();
    return (solveModal3D(input, densities, 5) as unknown as { modes: Array<{ frequency: number }> }).modes.map((m) => m.frequency);
  },
};

describe.each(Object.entries(RUNS))('a member resting on two frames, in %s', (_, run) => {
  it.each([0, 0.15])('works as the same one modelled by hand, whichever way the frames look, with their beams %s m under their nodes', (drop) => {
    const want = fresh(() => portals('by hand', 0, drop), run), size = Math.max(...want.map(Math.abs));
    expect(size).toBeGreaterThan(0.1);
    for (const turn of [0, 30, 90]) {
      const got = fresh(() => portals('seated', turn, drop), run);
      expect(got).toHaveLength(want.length);
      got.forEach((v, k) => expect(Math.abs(v - want[k]!) / size, `turn ${turn}, value ${k}`).toBeLessThan(1e-7));
    }
  });
});
