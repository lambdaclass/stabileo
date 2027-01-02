import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../model.svelte';
import { uiStore } from '../index';
import type { DistributedLoad3D } from '../model.svelte';
import { expandDefinition } from '../../model/loads/floor-definitions';
import { toSectionFields } from '../../section/section-choice';
import { computeSectionProperties } from '../../data/section-shapes';
import { initSolver, solveBuckling3D, solveModal3D, solvePDelta3D } from '../../engine/wasm-solver';
import { buildSolverInput3D, validateAndSolve3D } from '../../engine/solver-service';
import { pdeltaOnModelNodes } from '../../engine/member-offsets';
import { amplification } from '../../engine/pdelta-amplification';
import { centerlineInput, dynamicInput, meshedAnalysisInput, meshedDynamicInput } from '../dynamic-input';
import { capture } from '../../results-snapshot/capture';
import { CORPUS } from '../../results-snapshot/corpus';
import { onMembers } from '../../engine/eigen-mesh';
import { analysisTakesOffsets } from '../pro-analyses.svelte';
import { windFrequenciesForPlan } from '../seismic-modes';
import type { MassSource } from '../../engine/dynamics/mass-source';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false; });

type V = { x: number; y: number; z: number };
const DROP: V = { x: 0, y: 0, z: -0.3 }, AWAY: V = { x: 0.2, y: 0.1, z: -0.3 };
const DIVISIONS = [1, 2, 4];

/** A 6 × 4 m storey 3 m high, its beams off their nodes by `off`. */
function storey(off: V | null) {
  const xy = [[0, 0], [6, 0], [6, 4], [0, 4]] as const;
  const foot = xy.map(([x, y]) => modelStore.addNode(x, y, 0)), top = xy.map(([x, y]) => modelStore.addNode(x, y, 3));
  const columns = foot.map((n, k) => { modelStore.addSupport(n, 'fixed3d'); return modelStore.addElement(n, top[k]!, 'frame'); });
  const beams = top.map((n, k) => modelStore.addElement(n, top[(k + 1) % 4]!, 'frame'));
  if (off) for (const b of beams) modelStore.setElementOffset(b, { frame: 'global', i: off, j: off });
  return { foot, top, columns, beams, dead: modelStore.model.loadCases[0]!.id };
}

const cut = (n: number) => { modelStore.model.analysis = { ...modelStore.model.analysis, eigenDivisions: n } as never; };
const massOf = (input: unknown, densities: Map<number, number>): number => {
  const r = solveModal3D(input as never, densities, 4) as unknown as { totalMass: number } | string;
  if (typeof r === 'string') throw new Error(r);
  return r.totalMass;
};
/** The total mass at each number of divisions, and the one of the input with no cut. */
function masses(source?: MassSource): number[] {
  if (source) modelStore.model.massSource = source;
  const whole = dynamicInput();
  return [massOf(whole.input, whole.densities), ...DIVISIONS.map((n) => { cut(n); const m = meshedDynamicInput(); return massOf(m.input, m.densities); })];
}
const same = (got: number[], want: number) => got.forEach((m, k) => expect(Math.abs(m / want - 1), `mass ${k}: ${m} against ${want}`).toBeLessThan(1e-9));
const only = (weight: number, region: object, on = 'members'): MassSource => ({ kind: 'custom', factors: [], weights: [{ on, w: weight, region }] } as never);
const G = 9.80665;

describe('the mass does not depend on how many pieces a member is cut into', () => {
  for (const [name, off] of [['on their nodes', null], ['under their nodes', DROP], ['aside of their nodes', AWAY]] as const) {
    it(`for weights stated on a region, beams ${name}`, () => {
      storey(off);
      const got = masses(only(5, { kind: 'box', z: [3, 3] }));
      same(got, got[0]!);
      const bare = masses({ kind: 'custom', factors: [] } as never)[0]!;
      expect((got[0]! - bare) * G).toBeCloseTo(5 * 20, 1);
    });

    it(`for weights on the members of a region that holds one bay, beams ${name}`, () => {
      storey(off);
      const got = masses(only(5, { kind: 'box', x: [0, 3], z: [3, 3] }));
      same(got, got[0]!);
    });

    it(`for weights on the members of a group and of a zone, beams ${name}`, () => {
      const { top, beams } = storey(off);
      const bare = masses({ kind: 'custom', factors: [] } as never)[0]!;
      const group = modelStore.addGroup('two beams', 'group' as never, { elements: [beams[0]!, beams[1]!] });
      const ofGroup = masses(only(5, { kind: 'group', groupId: group }));
      same(ofGroup, ofGroup[0]!);
      expect((ofGroup[0]! - bare) * G).toBeCloseTo(5 * 10, 1);
      const zone = modelStore.addGroup('floor', 'loadZone' as never, { nodes: top });
      const ofZone = masses(only(2, { kind: 'zone', zoneId: zone }, 'floor'));
      same(ofZone, ofZone[0]!);
      expect((ofZone[0]! - bare) * G).toBeCloseTo(2 * 24, 1);
    });

    it(`for a floor's weight carried to its beams, beams ${name}`, () => {
      storey(off);
      const got = masses(only(2, { kind: 'box', z: [3, 3] }, 'floor'));
      same(got, got[0]!);
      expect((got[0]! - masses({ kind: 'custom', factors: [] } as never)[0]!) * G).toBeCloseTo(2 * 24, 1);
    });

    it.each(['I', 'J'] as const)(`for a floor's share that a beam carries at its end %s, beams ${name}`, (end) => {
      const { top, beams, dead } = storey(off);
      const share = modelStore.addNodalLoad3D(top[end === 'I' ? 0 : 1]!, 0, 0, -40, 0, 0, 0, dead);
      const load = modelStore.loads.find((l) => l.data.id === share)!;
      (load.data as { carrier?: number }).carrier = beams[0]!;
      const source = { kind: 'custom', factors: [{ caseId: dead, factor: 1 }] } as never;
      const got = masses(source);
      same(got, got[0]!);
      expect((got[0]! - masses({ kind: 'custom', factors: [] } as never)[0]!) * G).toBeCloseTo(40, 1);
    });
  }
});

describe("a floor's share at the end of a beam the user changed", () => {
  const share = { kind: 'custom', factors: [] as Array<{ caseId: number; factor: number }> };
  function shared(end: 'I' | 'J') {
    const built = storey(null);
    const id = modelStore.addNodalLoad3D(built.top[end === 'I' ? 0 : 1]!, 0, 0, -40, 0, 0, 0, built.dead);
    (modelStore.loads.find((l) => l.data.id === id)!.data as { carrier?: number }).carrier = built.beams[0]!;
    return { ...built, source: { ...share, factors: [{ caseId: built.dead, factor: 1 }] } as never };
  }
  it.each(['I', 'J'] as const)('keeps its mass when the beam is cut by hand, at its end %s', (end) => {
    const { beams, source } = shared(end);
    const before = masses(source)[0]!;
    cut(1);
    modelStore.splitMember(beams[0]!, [0.3, 0.7]);
    same(masses(source), before);
  });
  it('keeps it when the beam changes its section along its length', () => {
    const { beams, source } = shared('J');
    const weightOfShare = () => masses(source)[0]! - masses({ kind: 'custom', factors: [] } as never)[0]!;
    const [shallow, deep] = [0.3, 0.6].map((h) => {
      const params = { b: 0.3, h };
      return modelStore.addSection(toSectionFields({ kind: 'built', name: `h ${h}`, shapeType: 'concrete-rect', params, props: computeSectionProperties('concrete-rect', params)!, rotationDeg: 0 }, 0) as never);
    });
    modelStore.updateElement(beams[0]!, { sectionId: shallow, variableSection: { sectionJ: deep, segments: 3 } } as never);
    expect(modelStore.buildSolverInput3D()!.elements.size).toBeGreaterThan(modelStore.elements.size);
    expect(weightOfShare() * G).toBeCloseTo(40, 1);
  });
});

it('a floor whose loads end where a beam is cut buckles with its beams aside of their nodes', () => {
  const { top, dead } = storey(AWAY);
  const floor = expandDefinition(modelStore.model as never, { caseId: dead, q: 5, target: { by: 'level', z: 3 }, distribution: 'twoWay' }, {}, -1, { leftHand: false });
  for (const { data: d } of floor.loads as Array<{ data: DistributedLoad3D }>) modelStore.addDistributedLoad3D(d.elementId, d.qYI, d.qYJ, d.qZI, d.qZJ, d.a, d.b, d.caseId);
  for (const n of top) modelStore.addNodalLoad3D(n, 0, 0, -50, 0, 0, 0, dead);
  const factors = DIVISIONS.map((n) => {
    cut(n);
    const b = meshedAnalysisInput(), r = solveBuckling3D(b.input, 1) as unknown as { modes: Array<{ loadFactor: number }> } | string;
    if (typeof r === 'string') throw new Error(r);
    return r.modes[0]!.loadFactor;
  });
  expect(Math.abs(factors[2]! / factors[1]! - 1)).toBeLessThan(0.01);
});

describe('a member out of the analysis, with offsets', () => {
  it('leaves no arm behind, and the frame buckles and vibrates as without it', () => {
    const { top } = storey(DROP);
    cut(4);
    const run = () => {
      const b = meshedAnalysisInput(), m = meshedDynamicInput();
      const buckling = onMembers(solveBuckling3D(b.input, 2) as never, b.sub) as unknown, modal = onMembers(solveModal3D(m.input, m.densities, 3) as never, m.sub) as unknown;
      if (typeof buckling === 'string' || typeof modal === 'string') throw new Error(String(typeof buckling === 'string' ? buckling : modal));
      return [...(buckling as { modes: Array<{ loadFactor: number }> }).modes.map((x) => x.loadFactor), ...(modal as { modes: Array<{ frequency: number }> }).modes.map((x) => x.frequency)];
    };
    for (const n of top) modelStore.addNodalLoad3D(n, 1, 1, -100, 0, 0, 0);
    const before = run();
    const away = modelStore.addNode(9, 0, 3), idle = modelStore.addElement(top[1]!, away, 'frame');
    modelStore.updateElement(idle, { behaviour: 'inactive', offset: { frame: 'global', i: DROP, j: DROP } } as never);
    expect(typeof modelStore.solve3D(false, false, true)).not.toBe('string');
    run().forEach((v, k) => expect(Math.abs(v / before[k]! - 1)).toBeLessThan(1e-9));
  });
});

describe('a column held at both its joints and loaded aside of them', () => {
  const aside = { x: 0.15, y: 0, z: 0.2 };
  const pushed = (load: number) => {
    const foot = modelStore.addNode(0, 0, 0), head = modelStore.addNode(0, 0, 6);
    const column = modelStore.addElement(foot, head, 'frame');
    modelStore.setElementOffset(column, { frame: 'global', i: aside, j: aside });
    modelStore.addSupport(foot, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: false, ry: false, rz: true } } as never);
    modelStore.addSupport(head, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: false, rx: false, ry: false, rz: false } } as never);
    modelStore.addNodalLoad3D(head, 0, 0, -load, 0, 0, 0);
    const input = centerlineInput({ offsets: true }), solved = solvePDelta3D(input) as never;
    return { all: amplification(solved), kept: amplification(pdeltaOnModelNodes(solved as object, input, modelStore.nodes) as never) };
  };
  it('has its second-order amplification read where it moves, at the far end of its offsets', () => {
    const { all, kept } = pushed(100);
    expect(all.b2).toBeGreaterThan(1.01);
    expect(kept).toEqual(all);
  });
});

describe('a flat model solved standing up, where offsets are not read', () => {
  function flat(off: boolean) {
    const n = [[0, 0], [0, 3], [5, 3], [5, 0]].map(([x, y]) => modelStore.addNode(x!, y!));
    const e = [0, 1, 2].map((k) => modelStore.addElement(n[k]!, n[k + 1]!, 'frame'));
    modelStore.addSupport(n[0]!, 'fixed'); modelStore.addSupport(n[3]!, 'fixed');
    if (off) modelStore.setElementOffset(e[1]!, { frame: 'global', i: { x: 0, y: -0.3, z: 0 }, j: { x: 0, y: -0.3, z: 0 } });
    return e;
  }
  const plan = (beam: number) => ({ distributed: [{ elementId: beam, q: -20, caseType: 'D', frame: 'global' }], surface: [] } as never);

  it('gives no wind frequency with offsets, and says why', () => {
    const e = flat(true), r = windFrequenciesForPlan(plan(e[1]!), 0.25);
    expect('error' in r && r.error).toMatch(/plane.*eccentricities/);
  });
  it('gives one without them', () => {
    const e = flat(false);
    expect('error' in windFrequenciesForPlan(plan(e[1]!), 0.25)).toBe(false);
  });
  it('runs no modal, buckling or dynamic analysis with offsets', () => {
    flat(true);
    expect(() => meshedAnalysisInput()).toThrow(/plane.*eccentricities/);
    expect(() => dynamicInput()).toThrow(/plane.*eccentricities/);
  });
});

it('moving loads are solved with the offsets, and the panel does not say otherwise', () => {
  const { beams } = storey(AWAY);
  modelStore.addDistributedLoad3D(beams[0]!, 0, 0, -10, -10);
  const arms = buildSolverInput3D(modelStore.model as never, false, false)!.constraints ?? [];
  expect(arms.length).toBe(8);
  expect(typeof validateAndSolve3D(modelStore.model as never, false, false)).not.toBe('string');
  expect(analysisTakesOffsets('movingLoads', 'pdelta')).toBe(true);
});

it('a recorded project with offsets records its advanced analyses, on its own nodes', async () => {
  const project = CORPUS.find((c) => c.name === 'pro-3d-portal-frame')!;
  const { values } = await capture(project, { afterOpen: () => {
    for (const e of [...modelStore.elements.values()]) {
      if (modelStore.nodes.get(e.nodeI)!.z === modelStore.nodes.get(e.nodeJ)!.z) modelStore.setElementOffset(e.id, { frame: 'global', i: DROP, j: DROP });
    }
  } });
  expect(Object.entries(values).filter(([k]) => /^(pdelta|modal|spectral|buckling)\b.*refusal$/.test(k))).toEqual([]);
  const moved = (run: string) => new Set(Object.keys(values).filter((k) => k.startsWith(run)).flatMap((k) => /\.displacements\[n(\d+)\]/.exec(k)?.[1] ?? []).map(Number));
  const nodes = [...modelStore.nodes.keys()].sort((a, b) => a - b);
  for (const run of ['pdelta.results', 'spectral.']) expect([...moved(run)].sort((a, b) => a - b), run).toEqual(nodes);
}, 120_000);
