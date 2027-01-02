import { beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../index';
import { applyLoadPlan } from '../apply-load-plan';
import { loadPlanModel } from '../load-plan-model';
import { buildLoadPlan, type LoadPlanInput } from '../../engine/loads/load-plan';
import { initSolver } from '../../engine/wasm-solver';
import { familyStack, OFFICES, SITE } from '../../code-differential/adapters/loads';
import { REGULATIONS_SCHEMA_VERSION } from '../../codes/roles';

beforeAll(async () => { await initSolver(); });

const A = 0.01, RHO = 78.5, H = 4, LX = 6.3, LY = 5.1;
type Vec = { x: number; y: number; z: number };
const both = (v: Vec) => ({ frame: 'global' as const, i: v, j: v });
const zones = { frame: 'local' as const, i: { x: 0.35, y: 0, z: 0 }, j: { x: -0.2, y: 0, z: 0 } };

/** One storey of four columns and four beams, turned in plan; the first beam takes the offset. */
function storey(turn: number, offset?: object) {
  modelStore.clear(); historyStore.clear(); resultsStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
  const mat = modelStore.addMaterial({ name: 'S', e: 200000, nu: 0.3, rho: RHO, fy: 250 } as never);
  const sec = modelStore.addSection({ name: 'S', a: A, iy: 1e-4, iz: 8e-5, j: 5e-5, b: 0.3, h: 0.3, shape: 'generic' } as never);
  const at = (x: number, y: number, z: number) => modelStore.addNode(x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn), z);
  const bar = (a: number, b: number) => { const e = modelStore.addElement(a, b, 'frame'); modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec); return e; };
  const plan = [[0, 0], [LX, 0], [LX, LY], [0, LY]] as const, top = plan.map(([x, y]) => at(x, y, H));
  plan.forEach(([x, y], k) => { const f = at(x, y, 0); modelStore.addSupport(f, 'fixed3d' as never); bar(f, top[k]!); });
  const beams = top.map((n, k) => bar(n, top[(k + 1) % 4]!));
  if (offset) (modelStore.elements.get(beams[0]!)! as { offset?: unknown }).offset = offset;
}

function generate(family: 'cirsoc' | 'brazil') {
  const site = SITE[family] as { codeInputs: Record<string, unknown>; seismic?: object }, roles = familyStack(family);
  modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles } as never;
  const plan = buildLoadPlan({ regulations: roles, model: loadPlanModel(), dead: [{ labelKey: 'a', q: 1.5 }], occupancyKey: family === 'cirsoc' ? 'vivienda' : OFFICES[family], tributaryWidth: 1, reductionElementKind: 'interiorBeam', floorsSupported: 1,
    applyLiveReduction: false, generateCombinations: true, codeInputs: site.codeInputs, gravity: { mode: 'width' },
    seismic: { enabled: true, coefficient: 0, liveParticipation: null, directions: { x: true, y: true }, vertical: false, ...site.seismic } } as unknown as LoadPlanInput);
  expect(plan.cases.some((c) => c.type === 'E'), plan.blockedKeys.map((k) => k.key).join(', ')).toBe(true);
  expect(applyLoadPlan(plan, { clearExisting: true, bothSenses: false, nameOf: (...k: unknown[]) => JSON.stringify(k) } as never)).toBeUndefined();
  return plan;
}

/** What the supports hold in each seismic case: the force, and its moment about the vertical through the origin. */
function held() {
  const r = modelStore.solveCombinations3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  return modelStore.model.loadCases.filter((c) => c.type === 'E').map((c) => r.perCase.get(c.id)!.reactions.reduce((a, q) => {
    const n = modelStore.nodes.get(q.nodeId)!;
    return { x: a.x + q.fx, y: a.y + q.fy, m: a.m + n.x * q.fy - n.y * q.fx + q.mz };
  }, { x: 0, y: 0, m: 0 }));
}

describe.each(['cirsoc', 'brazil'] as const)('%s: a storey with a beam off its nodes, generated, applied and solved', (family) => {
  it.each([0, 0.53].flatMap((turn) => ([['beside and over them', both({ x: 0.1, y: -0.45, z: 0.22 })], ['between rigid ends', zones]] as const).map(([name, offset]) => [name, turn, offset] as const)))('%s, turned %s rad', (_name, turn, offset) => {
    storey(turn); const plain = generate(family), before = held();
    storey(turn, offset); const plan = generate(family), after = held();
    const own = A * RHO, W0 = plain.factors.seismicWeight!.value, W = plan.factors.seismicWeight!.value, rigid = offset === zones;
    const line = (W0 - 4 * (H / 2) * own) / (2 * (LX + LY));
    expect(W0 - W).toBeCloseTo(rigid ? 0.55 * own : 0, 9);
    expect(after).toHaveLength(before.length);
    after.forEach((r) => expect(Math.hypot(r.x, r.y)).toBeCloseTo(plan.factors.baseShear!.value, 6));
    const shift = rigid ? null : { x: 0.1 * line * LX / W, y: -0.45 * line * LX / W };
    for (const axis of ['x', 'y'] as const) {
      const mean = (rows: typeof after, k: 'x' | 'y' | 'm') => {
        const along = rows.filter((r) => Math.abs(r[axis]) > 1e-3 && Math.abs(r[axis === 'x' ? 'y' : 'x']) < 1e-6 * Math.abs(r[axis]));
        expect(along.length).toBeGreaterThan(0);
        return along.reduce((sum, r) => sum + r[k], 0) / along.length;
      };
      if (shift) expect(mean(after, 'm') - mean(before, 'm')).toBeCloseTo(shift.x * mean(after, 'y') - shift.y * mean(after, 'x'), 6);
    }
  });
});
