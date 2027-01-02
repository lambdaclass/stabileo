import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { modelStore, uiStore } from '../index';
import { addPositionCases } from '../moving-cases';
import { buildPath3D, movingLoadBase3D, sweepMovingLoad3D, ENVELOPE_COMPONENTS, type EnvelopeComponent } from '../../engine/moving-loads-3d';
import { criticalForceStations, extractForcesAtStation } from '../../engine/station-forces';
import { initSolver } from '../../engine/wasm-solver';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); });

type Vec = { x: number; y: number; z: number };
const both = (v: Vec) => ({ frame: 'global' as const, i: v, j: v });
const TRUCK = { name: 'truck', axles: [{ offset: 0, weight: 60 }, { offset: 2, weight: 40 }] };

/** Beams of 6 m in line on fixed columns, each with its offset. */
function beamsInLine(offsets: ReadonlyArray<object | undefined>): number[] {
  modelStore.clear();
  const heads = [...offsets, undefined].map((_, k) => { const foot = modelStore.addNode(6 * k, 0, 0), head = modelStore.addNode(6 * k, 0, 3); modelStore.addElement(foot, head); modelStore.addSupport(foot, 'fixed3d'); return head; });
  return offsets.map((offset, k) => { const e = modelStore.addElement(heads[k]!, heads[k + 1]!); if (offset) modelStore.updateElement(e, { offset } as never); return e; });
}
const pathOf = (ids: number[]) => { const base = movingLoadBase3D(modelStore.model as never, false)!; return { base, path: buildPath3D(base, ids) }; };

/** The largest and smallest of each force over the vehicle's positions, each solved as a load case of its own. */
function caseByCase(beams: number[]) {
  expect(addPositionCases('truck', [TRUCK], beams, [], 1)).toHaveProperty('cases');
  const solved = modelStore.solveCombinations3D(false, false, true);
  if (!solved || typeof solved === 'string') throw new Error(String(solved));
  const out = new Map<string, number>();
  for (const c of modelStore.model.loadCases.filter((x) => x.alternatives?.startsWith('move:'))) {
    for (const ef of solved.perCase.get(c.id)!.elementForces) for (const t of criticalForceStations(ef)) {
      const f = extractForcesAtStation(ef, t);
      for (const k of ENVELOPE_COMPONENTS) for (const [side, pick] of [['max', Math.max], ['min', Math.min]] as const) {
        const key = `${ef.elementId} ${k} ${side}`;
        out.set(key, pick(out.get(key) ?? 0, f[k]));
      }
    }
  }
  return out;
}

describe('a vehicle over beams set off from their nodes', () => {
  it.each([
    ['hung under the slab', [both({ x: 0, y: 0, z: -0.3 }), both({ x: 0, y: 0, z: -0.3 })]],
    ['of two depths', [both({ x: 0, y: 0, z: -0.3 }), both({ x: 0, y: 0, z: -0.2 })]],
    ['one of them on its nodes', [both({ x: 0, y: 0, z: -0.3 }), undefined]],
    ['beside their columns', [both({ x: 0, y: 0.1, z: 0 }), both({ x: 0, y: 0.1, z: 0 })]],
  ] as const)('%s: the sweep runs along them in line, and finds what its positions give one by one', async (_what, offsets) => {
    const beams = beamsInLine(offsets), { base, path } = pathOf(beams);
    expect(path?.map((p) => [p.elementId, p.cumStart, p.length])).toEqual([[beams[0], 0, 6], [beams[1], 6, 6]]);
    const swept = await sweepMovingLoad3D(base, path!, TRUCK, { step: 1 });
    expect(swept.failed).toBe(0);
    const cases = caseByCase(beams);
    for (const e of beams) for (const k of ['my', 'torsion', 'mz', 'n'] as EnvelopeComponent[]) for (const side of ['max', 'min'] as const) {
      const got = swept.elements.get(e)![k][side].value;
      expect(Math.abs(got - cases.get(`${e} ${k} ${side}`)!), `${e} ${k} ${side}: ${got}`).toBeLessThan(1e-5);
    }
    expect(swept.elements.get(beams[0]!)!.my.max.value - swept.elements.get(beams[0]!)!.my.min.value).toBeGreaterThan(50);
  }, 60_000);

  it('runs the other way from the far beam', () => {
    const beams = beamsInLine([both({ x: 0, y: 0, z: -0.3 }), both({ x: 0, y: 0, z: -0.3 })]), { path } = pathOf([...beams].reverse());
    expect(path?.map((p) => [p.elementId, p.reversed])).toEqual([[beams[1], true], [beams[0], true]]);
  });

  it('two beams with a rigid end between them are not in line for the sweep, which would skip it', () => {
    const rigid = { frame: 'local' as const, i: { x: 0.5, y: 0, z: 0 }, j: { x: -0.5, y: 0, z: 0 } };
    expect(pathOf(beamsInLine([rigid, rigid])).path).toBeNull();
  });

  it('an axle over the column weighs on the beam beside it, with its moment about the node', () => {
    const beams = beamsInLine([both({ x: 0, y: 0.1, z: 0 })]);
    addPositionCases('axle', [{ name: 'axle', axles: [{ offset: 0, weight: 100 }] }], beams, [], 6);
    const atNodes = modelStore.loads.filter((l) => l.type === 'nodal3d').map((l) => l.data as unknown as Record<string, number>);
    expect(atNodes).toHaveLength(2);
    for (const l of atNodes) { expect(l.fz).toBe(-100); expect(l.mx).toBeCloseTo(-10, 9); expect(l.my).toBeCloseTo(0, 9); expect(l.mz).toBeCloseTo(0, 9); }
  });
});
