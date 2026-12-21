import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore, resultsStore, uiStore } from '../../../store';
import { historyStore } from '../../../store/history.svelte';
import { runGlobalSolve } from '../../../engine/live-calc';
import { liveCaseId } from '../../../store/use-zones';
import { draftBuilding } from '../draft';
import { parsePlanBuildingSpec } from '../plan-spec';
import { slabOutlines } from '../../../model/building/slab-outlines';
import type { ConfirmedReading } from '../../../plan-reading/stair-study';
import type { Pt } from '../../../plan-reading/types';
import { flight, reading } from './reading-fixture';

/** A stairwell 2 × 1.5 m on the edge of a 6 × 4 m floor. */
const HOLE: Pt[] = [[2, 2.5], [4, 2.5], [4, 4], [2, 4]];
const CORNERS: Array<[number, number]> = [[0, 0], [6, 0], [6, 4], [0, 4]];
/** A straight flight 1 m wide up a slot 1.2 × 4 m in a 6 × 5 m floor, from the ground by the back wall to a beam across the floor at y = 1, where it steps off on to the floor in front. */
const SLOT: Pt[] = [[2.4, 1], [3.6, 1], [3.6, 5], [2.4, 5]];
const SLOT_CORNERS: Array<[number, number]> = [[0, 0], [6, 0], [6, 5], [0, 5]];
const STAIR_PATH: Array<[number, number]> = [[3, 4.9], [3, 1.1]];

function house(o: { stair?: boolean; plates?: boolean }) {
  const corners = o.stair ? SLOT_CORNERS : CORNERS;
  const ring: Array<[number, number]> = o.stair ? [[0, 0], [6, 0], [6, 1], [6, 5], [0, 5], [0, 1]] : corners;
  return {
    levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }],
    columns: ring.map((at) => ({ at, b: 0.3, h: 0.3, from: 'PB', to: 'P1' })),
    beams: [...ring.map((from, k) => ({ level: 'P1', from, to: ring[(k + 1) % ring.length], b: 0.2, h: 0.5 })), ...(o.stair ? [{ level: 'P1', from: [0, 1], to: [6, 1], b: 0.2, h: 0.5 }] : [])],
    slabs: [{ level: 'P1', outline: corners, thickness: 0.15 }],
    stairs: o.stair ? [{ path: STAIR_PATH, width: 1, bottom: 'PB', top: 'P1', plates: o.plates ?? false }] : [],
    dead_load: 0, live_load: 2,
  };
}

const confirmed = (): ConfirmedReading => reading([['PB', 0], ['P1', 3]], [flight('PB', 0, 'P1', { wellShape: [HOLE], path: [[2.5, 3], [3.5, 3]], width: 0.9, risers: null, landingRun: null })]);
const slotted = (): ConfirmedReading => reading([['PB', 0], ['P1', 3]], [flight('PB', 0, 'P1', { wellShape: [SLOT], path: STAIR_PATH.map((p) => [p[0], p[1]] as Pt), width: 1, risers: null, landingRun: null })]);

/** The reactions of one load case summed: the vertical force, and the point the load must act at for the reactions' moments about the origin (their forces' and their own) to balance it. */
function resultant(caseId: number) {
  const r = resultsStore.perCase3D.get(caseId);
  if (!r) throw new Error(`no results for case ${caseId}`);
  let fz = 0, mx = 0, my = 0;
  for (const x of r.reactions) {
    const n = modelStore.nodes.get(x.nodeId)!;
    const z = n.z ?? 0;
    fz += x.fz;
    mx += n.y * x.fz - z * x.fy + x.mx;
    my += z * x.fx - n.x * x.fz + x.my;
  }
  // A load W downwards at (x, y) has moments (−W·y, W·x) about the origin; the reactions' cancel them.
  return { W: fz, x: -my / fz, y: mx / fz };
}

/** What the stair put as loads carries on its supports, in one case, kN. */
function stairLoad(caseId: number): number {
  let total = 0;
  for (const g of modelStore.model.groups.values()) {
    const ids = (g.data as { circulation?: { asLoads?: { loads: number[] } } } | undefined)?.circulation?.asLoads?.loads ?? [];
    for (const l of modelStore.model.loads.filter((x) => { const d = x.data as { id?: number; caseId?: number }; return ids.includes(d.id ?? -1) && d.caseId === caseId; })) {
      const d = l.data as unknown as { qZI: number; qZJ?: number; a?: number; b?: number };
      total -= ((d.qZI + (d.qZJ ?? d.qZI)) / 2) * ((d.b ?? 0) - (d.a ?? 0));
    }
  }
  return total;
}

const netArea = (z: number) => {
  const a = (pts: Array<{ x: number; y: number }>) => Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]!; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;
  return slabOutlines().filter((o) => Math.abs(o.z - z) < 1e-6).reduce((s, o) => s + a(o.pts) - o.holes.reduce((h, l) => h + a(l), 0), 0);
};

describe('the loads of a floor cut round a confirmed stairwell, solved', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro'; });

  it('carries 2 kN/m² on the 21 m² left, 42 kN in all, acting where the floor\'s own first moments put it', async () => {
    draftBuilding(parsePlanBuildingSpec(house({})), { reading: confirmed() });
    expect(netArea(3)).toBeCloseTo(21, 6);
    const outcome = await runGlobalSolve();
    expect(outcome.ok, JSON.stringify(outcome)).toBe(true);
    const live = resultant(liveCaseId()!);
    expect(live.W).toBeCloseTo(42, 3);
    expect(live.x).toBeCloseTo((24 * 3 - 3 * 3) / 21, 2);
    expect(live.y).toBeCloseTo((24 * 2 - 3 * 3.25) / 21, 2);
  });

  it('counts the floor\'s live load and the stair\'s once each: the stair carries the well, the floor does not', async () => {
    const placed = draftBuilding(parsePlanBuildingSpec(house({ stair: true })), { reading: slotted() }) as unknown as { problems: string[] };
    expect(placed.problems).toEqual([]);
    expect(netArea(3)).toBeCloseTo(30 - 1.2 * 4, 6);
    const own = stairLoad(liveCaseId()!);
    expect(own).toBeGreaterThan(0);
    expect((await runGlobalSolve()).ok).toBe(true);
    expect(resultant(liveCaseId()!).W).toBeCloseTo(2 * (30 - 4.8) + own, 3);
  });

  it('without the reading, as written, the floor runs over the well and carries 2 kN/m² there besides the stair (the case kept off production for now)', async () => {
    draftBuilding(parsePlanBuildingSpec(house({ stair: true })));
    expect(netArea(3)).toBeCloseTo(30, 6);
    const own = stairLoad(liveCaseId()!);
    expect(own).toBeGreaterThan(0);
    expect((await runGlobalSolve()).ok).toBe(true);
    expect(resultant(liveCaseId()!).W).toBeCloseTo(2 * 30 + own, 3);
  });
});
