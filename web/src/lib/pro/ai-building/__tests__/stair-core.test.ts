/**
 * A building the assistant drafts with a stair in a well over its storeys is analysed in PRO as
 * drafted: the slabs' meshes put nodes along the beams the flights bear on, the flights are meshed
 * again to share them, and each case's loads are what they were before.
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import * as wasmSolver from '../../../engine/wasm-solver';
import { historyStore, modelStore, uiStore } from '../../../store';
import { draftBuilding } from '../draft';
import { parsePlanBuildingSpec } from '../plan-spec';
import { ensurePlates } from '../../../store/plates-from-shells';
import { meshBeforeAnalysis, physicalPlates, plateStatus, preparePlatesForAnalysis, preparePlatesForAnalysisAsync } from '../../../store/physical-plates';
import { plateAnalysisIssue } from '../../../model/physical/plate-analysis';
import { syncDefinedLoadsForAnalysis } from '../../../store/defined-loads';
import { stairEntries } from '../../../store/stairs-pt';
import { stairPlates } from '../../../store/stair-link';
import { buildingIssues } from '../../../model/building/review';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});
beforeEach(() => { modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro'; meshBeforeAnalysis.value = true; });

const xs = [0, 4.2, 8.4], ys = [0, 4, 8];
const names = ['F', 'L1', 'L2', 'L3', 'Roof'];
const floors = names.slice(1);
/** A 2 × 2 bay frame of four 3 m storeys; the bay at x 4.2–8.4, y 4–8 is the stair's well on every floor. */
const spec = {
  levels: names.map((name, i) => ({ name, elevation: 3 * i })),
  columns: xs.flatMap((x) => ys.map((y) => ({ at: [x, y], b: 0.3, h: 0.3, from: 'F', to: 'Roof' }))),
  beams: floors.flatMap((level) => [
    ...ys.flatMap((y) => [0, 1].map((i) => ({ level, from: [xs[i]!, y], to: [xs[i + 1]!, y], b: 0.2, h: 0.5 }))),
    ...xs.flatMap((x) => [0, 1].map((i) => ({ level, from: [x, ys[i]!], to: [x, ys[i + 1]!], b: 0.2, h: 0.5 }))),
  ]),
  slabs: floors.flatMap((level) => [[2.1, 2], [6.3, 2], [2.1, 6], ...(level === 'Roof' ? [[6.3, 6]] : [])].map((at) => ({ level, at, thickness: 0.12 }))),
  stairs: [0, 1, 2].map((k) => ({
    path: [[5, 4.1], [5, 7.2], [7.6, 7.2], [7.6, 4.1]], width: 1.1, bottom: names[k]!, top: names[k + 1]!,
  })),
  dead_load: 2, live_load: 2,
};

const stairQuads = () => new Set(physicalPlates().filter((p) => p.physical.kind === 'stair').flatMap((p) => p.group.members.quads ?? []));

/** Σ q·A of the area loads, on the given quads or on every one, by case, kN. */
function areaLoad(quads?: ReadonlySet<number>): Map<number, number> {
  syncDefinedLoadsForAnalysis();
  const out = new Map<number, number>();
  for (const l of modelStore.loads) {
    if (l.type !== 'surface3d' || l.data.on === 'plate' || (quads && !quads.has(l.data.quadId))) continue;
    const P = modelStore.quads.get(l.data.quadId)!.nodes.map((n) => modelStore.nodes.get(n)!);
    const d1 = [P[2]!.x - P[0]!.x, P[2]!.y - P[0]!.y, (P[2]!.z ?? 0) - (P[0]!.z ?? 0)], d2 = [P[3]!.x - P[1]!.x, P[3]!.y - P[1]!.y, (P[3]!.z ?? 0) - (P[1]!.z ?? 0)];
    const A = Math.hypot(d1[1]! * d2[2]! - d1[2]! * d2[1]!, d1[2]! * d2[0]! - d1[0]! * d2[2]!, d1[0]! * d2[1]! - d1[1]! * d2[0]!) / 2;
    out.set(l.data.caseId ?? 1, (out.get(l.data.caseId ?? 1) ?? 0) + l.data.q * A);
  }
  return out;
}

describe('a building drafted with a stair in its well over three storeys', () => {
  it.each([['synchronous', preparePlatesForAnalysis], ['asynchronous', preparePlatesForAnalysisAsync]] as const)('is analysed as drafted (%s)', async (_mode, prepare) => {
    const placed = draftBuilding(parsePlanBuildingSpec(spec));
    expect((placed as { refused?: string[] }).refused).toEqual([]);
    expect(buildingIssues().filter((i) => i.severity === 'error'), 'every stair is carried').toEqual([]);
    ensurePlates();
    const stairs = physicalPlates().filter((p) => p.physical.kind === 'stair');
    expect(stairs.length).toBeGreaterThanOrEqual(6);
    const before = areaLoad(stairQuads());
    expect(before.size, 'the flights carry dead and live loads').toBe(2);
    const prep = await prepare();
    expect(prep, JSON.stringify(prep)).toMatchObject({ ok: true });
    for (const p of physicalPlates()) expect(plateStatus(p.id), p.name).toBe('current');
    expect(plateAnalysisIssue(modelStore.model as never), 'every joint shares its nodes').toBeNull();
    const onStairs = areaLoad(stairQuads());
    for (const [c, kN] of before) expect(onStairs.get(c), `case ${c}`).toBeCloseTo(kN, 9);
    const after = areaLoad();
    for (const e of stairEntries()) expect(stairPlates(e).length, e.name).toBe(e.analysisQuads!.length);
    const solved = modelStore.solveCombinations3D(false, false, true);
    expect(typeof solved === 'string' ? solved : null).toBeNull();
    const live = modelStore.model.loadCases.find((c) => c.type === 'L')!.id;
    const rz = (solved as Exclude<typeof solved, string | null>).perCase.get(live)!.reactions.reduce((s, x) => s + x.fz, 0);
    expect(rz, 'the live case\'s reactions balance its loads').toBeCloseTo(after.get(live)!, 4);
  });
});
