/**
 * Issue #758: the collapse factor of a plane frame is a property of the structure, so it cannot
 * depend on how its nodes and members are numbered, which way each member is drawn, or the units.
 * The collapse factor is released only where the exact certificate confirms it: the portal of the
 * Basic course ("Portal Frame") is, at its hand value, under every transform; the metamorphic
 * reproductions of the issue (fuzz_rich_2d seeds 20843 and 20832) are not, and stay withheld under
 * every transform.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { initSolver, callCertify, solve } from '../wasm-solver';
import { certifyJobOf } from '../certify-tags';
import { historyStore, modelStore, uiStore, resultsStore } from '../../store';
import { plasticCourse } from '../../store/plastic-course.svelte';
import { dot } from '../plastic/kinematics';
import { runPlasticCollapse, PlasticWithheld } from '../../actions/plastic';
import { plasticCollapse2D } from '../plastic-collapse';
import type { SolverInput, SolverLoad } from '../types';
import f20843c from './fixtures/plastic-758/fuzz-rich-2d-20843-1.json';
import f20843 from './fixtures/plastic-758/fuzz-rich-2d-20843-0.json';
import f20832 from './fixtures/plastic-758/fuzz-rich-2d-20832-0.json';

type Fixture = { solver: Record<string, any>; materials: Record<string, { fy: number }>; sections: Record<string, { b: number; h: number; a: number }> };
type Model = { input: SolverInput; mp: Map<number, number>; np: Map<number, number> };

const FY = 250;
const REL = 1e-9;

function fromFixture(f: Fixture): Model {
  const toMap = (o: Record<string, any>) => new Map(Object.values(o ?? {}).map((v: any) => {
    const copy = { ...v };
    for (const k of Object.keys(copy)) if (copy[k] === null) delete copy[k];
    return [v.id, copy];
  }));
  const s = f.solver;
  const input = {
    nodes: toMap(s.nodes), materials: toMap(s.materials), sections: toMap(s.sections),
    elements: toMap(s.elements), supports: toMap(s.supports), loads: structuredClone(s.loads),
    constraints: structuredClone(s.constraints ?? []), connectors: new Map(),
  } as unknown as SolverInput;
  const mp = new Map([...input.elements.values()].map((e) => {
    const sec = f.sections[String(e.sectionId)];
    return [e.id, f.materials[String(e.materialId)].fy * 1000 * sec.b * sec.h * sec.h / 4];
  }));
  const np = new Map([...input.elements.values()].map(e => [e.id, f.materials[String(e.materialId)].fy * 1000 * f.sections[String(e.sectionId)].a]));
  return { input, mp, np };
}

/** The Basic course's portal-frame example: fixed bases, columns 0.3×0.3, beam 0.2×0.5, q = 15 kN/m, H = 10 kN. */
function coursePortal(): Model {
  const input = {
    nodes: new Map([[1, { id: 1, x: 0, z: 0 }], [2, { id: 2, x: 0, z: 4 }], [3, { id: 3, x: 6, z: 4 }], [4, { id: 4, x: 6, z: 0 }]]),
    materials: new Map([[2, { id: 2, e: 30000, nu: 0.2 }]]),
    sections: new Map([[2, { id: 2, a: 0.09, iz: 0.000675 }], [3, { id: 3, a: 0.1, iz: 0.002083 }]]),
    elements: new Map([
      [1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 2, sectionId: 2, hingeStart: false, hingeEnd: false }],
      [2, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, materialId: 2, sectionId: 3, hingeStart: false, hingeEnd: false }],
      [3, { id: 3, type: 'frame', nodeI: 4, nodeJ: 3, materialId: 2, sectionId: 2, hingeStart: false, hingeEnd: false }],
    ]),
    supports: new Map([[1, { id: 1, nodeId: 1, type: 'fixed' }], [2, { id: 2, nodeId: 4, type: 'fixed' }]]),
    loads: [
      { type: 'distributed', data: { elementId: 2, qI: -15, qJ: -15 } },
      { type: 'nodal', data: { nodeId: 2, fx: 10, fz: 0, my: 0 } },
    ],
  } as unknown as SolverInput;
  const mpc = FY * 1000 * 0.3 * 0.3 ** 2 / 4;
  const mpb = FY * 1000 * 0.2 * 0.5 ** 2 / 4;
  return { input, np: new Map([...input.elements.values()].map(e => [e.id, FY * 1000 * input.sections.get(e.sectionId)!.a])), mp: new Map([[1, mpc], [2, mpb], [3, mpc]]) };
}

function lengthOf(input: SolverInput, id: number): number {
  const e = input.elements.get(id)!;
  const a = input.nodes.get(e.nodeI)!, b = input.nodes.get(e.nodeJ)!;
  return Math.hypot(b.x - a.x, b.z - a.z);
}

function reversed({ input, mp, np }: Model, pick: (id: number) => boolean): Model {
  const out = structuredClone(input);
  for (const e of out.elements.values()) {
    if (!pick(e.id)) continue;
    [e.nodeI, e.nodeJ] = [e.nodeJ, e.nodeI];
    [e.hingeStart, e.hingeEnd] = [e.hingeEnd, e.hingeStart];
  }
  out.loads = input.loads.map((l): SolverLoad => {
    if (!('elementId' in l.data) || !pick(l.data.elementId)) return structuredClone(l);
    const d = { ...l.data } as any, len = lengthOf(input, d.elementId);
    if (l.type === 'distributed' || l.type === 'axialDistributed') {
      const a = d.a ?? 0, b = d.b ?? len;
      [d.qI, d.qJ] = [-d.qJ, -d.qI];
      d.a = len - b;
      d.b = len - a;
    } else if (l.type === 'pointOnElement') {
      d.a = len - d.a;
      d.p = -d.p;
      if (d.px !== undefined) d.px = -d.px;
    } else if (l.type === 'thermal') {
      d.dtGradient = -d.dtGradient;
    }
    return { type: l.type, data: d } as SolverLoad;
  });
  return { input: out, mp: new Map(mp), np: new Map(np) };
}

function relabelled({ input, mp, np }: Model, seed: number): Model {
  const shuffle = (ids: number[]) => {
    const out = [...ids];
    let x = seed * 2654435761 + 1;
    for (let i = out.length - 1; i > 0; i--) {
      x = (x * 1103515245 + 12345) % 2147483648;
      const j = x % (i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return new Map(ids.map((id, k) => [id, 100 + out.indexOf(ids[k]) * 3 + seed]));
  };
  const nodeId = shuffle([...input.nodes.keys()]);
  const elemId = shuffle([...input.elements.keys()]);
  const n = (id: number) => nodeId.get(id)!;
  const reorder = <T>(m: Map<number, T>, key: (v: T) => number) => new Map([...m.values()].reverse().map((v) => [key(v), v]));
  const nodes = reorder(new Map([...input.nodes].map(([k, v]) => [k, { ...v, id: n(v.id) }])), (v) => v.id);
  const elements = reorder(new Map([...input.elements].map(([k, e]) => [k, { ...e, id: elemId.get(e.id)!, nodeI: n(e.nodeI), nodeJ: n(e.nodeJ) }])), (v) => v.id);
  const supports = new Map([...input.supports.values()].reverse().map((s, k) => [k + 1, { ...s, id: k + 1, nodeId: n(s.nodeId) }]));
  const loads = input.loads.map((l): SolverLoad => {
    const d = { ...l.data } as any;
    if ('elementId' in d) d.elementId = elemId.get(d.elementId);
    if ('nodeId' in d) d.nodeId = n(d.nodeId);
    return { type: l.type, data: d } as SolverLoad;
  }).reverse();
  const constraints = (input.constraints ?? []).map((c: any) => ({ ...c, masterNode: n(c.masterNode), slaveNode: n(c.slaveNode) }));
  return {
    input: { ...input, nodes, elements, supports, loads, constraints } as SolverInput,
    np: new Map([...np].map(([id, v]) => [elemId.get(id)!, v])),
    mp: new Map([...mp].map(([id, v]) => [elemId.get(id)!, v])),
  };
}

/** Lengths × s and forces × f: E, A, I, loads, springs and Mp take their units. */
function rescaled({ input, mp, np }: Model, s: number, f: number): Model {
  const out = structuredClone(input);
  for (const nd of out.nodes.values()) { nd.x *= s; nd.z *= s; }
  for (const m of out.materials.values()) m.e *= f / (s * s);
  for (const sec of out.sections.values()) {
    sec.a *= s * s;
    sec.iz *= s ** 4;
    if (sec.asY !== undefined) sec.asY *= s * s;
  }
  for (const sp of out.supports.values()) {
    if (sp.kx !== undefined) sp.kx *= f / s;
    if (sp.ky !== undefined) sp.ky *= f / s;
    if (sp.kz !== undefined) sp.kz *= f * s;
    if (sp.dx !== undefined) sp.dx *= s;
    if (sp.dz !== undefined) sp.dz *= s;
  }
  out.loads = out.loads.map((l): SolverLoad => {
    const d = { ...l.data } as any;
    if (l.type === 'nodal') { d.fx *= f; d.fz *= f; d.my *= f * s; }
    if (l.type === 'distributed' || l.type === 'axialDistributed') {
      d.qI *= f / s; d.qJ *= f / s;
      if (d.a !== undefined) d.a *= s;
      if (d.b !== undefined) d.b *= s;
    }
    if (l.type === 'pointOnElement') {
      d.a *= s; d.p *= f;
      if (d.px !== undefined) d.px *= f;
      if (d.my !== undefined) d.my *= f * s;
    }
    if (l.type === 'thermal' && d.depth !== undefined) d.depth *= s;
    return { type: l.type, data: d } as SolverLoad;
  });
  return { input: out, np: new Map([...np].map(([k, v]) => [k, v * f])), mp: new Map([...mp].map(([k, v]) => [k, v * f * s])) };
}

it('preserves translation per applied force and rotation per applied moment at a planar spring', () => {
  const fixture = coursePortal();
  fixture.input.supports = new Map([[1, { id: 1, nodeId: 1, type: 'spring', kx: 200, ky: 400, kz: 800 }]]);
  fixture.input.loads = [{ type: 'nodal', data: { nodeId: 1, fx: 0, fz: 2, my: 3 } }];
  for (const [length, force] of [[1, 1], [8, 2]]) {
    const response = solve(rescaled(fixture, length, force).input);
    const displacement = response.displacements.find(d => d.nodeId === 1)!;
    close(displacement.uz, length * 2 / 400, 'vertical spring displacement');
    close(displacement.ry, 3 / 800, 'rotational spring displacement');
  }
});

const run = ({ input, mp, np }: Model) => plasticCollapse2D(input, { mp: (id) => mp.get(id) ?? Infinity, np: id => np.get(id)! });

const close = (a: number, b: number, what: string) =>
  expect(Math.abs(a - b) <= REL * Math.abs(b), `${what}: ${a} vs ${b}`).toBe(true);

const MPC = FY * 1000 * 0.3 * 0.3 ** 2 / 4;
const MPB = FY * 1000 * 0.2 * 0.5 ** 2 / 4;

function variants(base: Model): Array<[string, Model]> {
  const out: Array<[string, Model]> = [['base', base]];
  for (let seed = 0; seed < 3; seed++) {
    out.push([`reversal/${seed}`, reversed(base, (id) => (id + seed) % 3 !== 0)]);
    out.push([`relabel/${seed}`, relabelled(base, seed)]);
  }
  for (const [s, f] of [[1000, 1000], [0.3048, 4.448], [1e-3, 1e3]]) out.push([`units ${s}/${f}`, rescaled(base, s, f)]);
  return out;
}

beforeAll(async () => { await initSolver(); });

describe('#758: the certified plastic collapse factor is invariant under renumbering, member direction and units', () => {
  it('the Basic "Portal Frame": its beam mechanism, 8(Mp,col + Mp,beam)/(qL²) = 1925/27, under every transform', () => {
    const beam = (8 * (MPC + MPB)) / (15 * 36);
    const sway = (4 * MPC) / (10 * 4);
    const combined = Math.min(...Array.from({ length: 6000 }, (_, k) => {
      const x = (6 * (k + 1)) / 6001;
      return (2 * MPC + ((MPB + MPC) * 6) / (6 - x)) / (10 * 4 + (15 * 6 * x) / 2);
    }));
    expect(beam).toBeCloseTo(1925 / 27, 12);
    expect(sway).toBeCloseTo(168.75, 12);
    expect(combined).toBeGreaterThan(beam);
    for (const [what, m] of variants(coursePortal())) {
      const r = run(m);
      close(r.collapseFactor, 1925 / 27, what);
      expect(r.isMechanism && !r.unresolved && !r.withheld, what).toBe(true);
      const beamId = [...m.input.elements.values()].find(e => e.sectionId === 3)!.id;
      const span = r.limitHinges!.filter((h) => h.kind === 'bending' && h.elementId === beamId).map((h) => h.position);
      expect(span.some((t) => Math.abs(t - 0.5) < 1e-6), `${what}: a hinge at midspan of the beam`).toBe(true);
    }
  });

  const refused: Array<[string, () => Model]> = [
    ['fuzz_rich_2d/20843 (equalDOF constraint)', () => fromFixture(f20843c as Fixture)],
    ['fuzz_rich_2d/20843', () => fromFixture(f20843 as Fixture)],
    ['fuzz_rich_2d/20832 (springs, settlements, temperatures)', () => fromFixture(f20832 as Fixture)],
  ];
  for (const [name, make] of refused) {
    it(`${name}: not confirmed by the exact certificate, withheld under every transform`, () => {
      for (const [what, m] of variants(make())) {
        const r = run(m);
        expect(r.withheld && r.unresolved && !r.isMechanism, `${name} ${what}`).toBe(true);
      }
    });
  }
});

describe('the Basic "Portal Frame" example through the Plastic collapse action', () => {
  it('collapses at 1925/27 = 71.296 by its beam mechanism, the history ending there too', async () => {
    historyStore.clear(); uiStore.analysisMode = '2d'; modelStore.clear();
    await modelStore.loadExample('portal-frame');
    const run = runPlasticCollapse()!;
    expect(run.mps.map((m) => m.mp).sort((a, b) => a - b)).toEqual([MPC, MPB].map((x) => expect.closeTo(x, 9)));
    const r = run.result;
    close(r.collapseFactor, 1925 / 27, 'Portal Frame');
    expect(r.collapseFactor.toFixed(3)).toBe('71.296');
    expect(r.isMechanism && !r.unresolved && !r.limit && !r.withheld).toBe(true);
    expect(Math.abs(r.steps.at(-1)!.loadFactor / r.collapseFactor - 1)).toBeLessThan(1e-9);
    expect(r.hinges.map((h) => `${h.elementId}@${(h.position ?? 0).toFixed(3)}`)).toEqual(['3@1.000', '2@0.500', '3@0.000', '1@1.000']);
    expect(r.hinges.every((h) => h.unloadedAt === undefined) && r.hinges.length <= r.degree + 1).toBe(true);
    resultsStore.setPlasticResult(r);
    const view = plasticCourse.collapse!;
    const turning = view.hinges.filter((h) => h.theta !== 0).map((h) => `${h.member}@${h.t.toFixed(3)}`).sort();
    expect(turning).toEqual(['1@1.000', '2@0.500', '3@1.000']);
    const internal = view.hinges.reduce((sum, h) => sum + plasticCourse.mpOf(h.member) * Math.abs(h.theta), 0);
    close(internal / dot(view.km.work, view.d), 1925 / 27, 'virtual work of the drawn mechanism');
    resultsStore.clearPlastic();
  });

  it('its certificate job is released and encloses λc', async () => {
    historyStore.clear(); uiStore.analysisMode = '2d'; modelStore.clear();
    await modelStore.loadExample('portal-frame');
    const run = runPlasticCollapse()!;
    const job = certifyJobOf(run.result)!;
    expect(job.name).toBe('certify_plastic_2d');
    const { certificate: c } = callCertify(job.name, job.args) as { certificate: { certified: boolean; lambdaLower: number; lambdaUpper: number } };
    expect(c.certified).toBe(true);
    checkPortalEnclosure(job.args[0] as string, c, 540n, 1925n, 27n);
    expect(c.lambdaUpper - c.lambdaLower).toBeLessThanOrEqual(1e-6 * c.lambdaUpper);
  });

  it('with self-weight: the beam mechanism under q = 15 + 2.5 kN/m, 8(Mp,col + Mp,beam)/(17.5 L²), certificate job included', async () => {
    historyStore.clear(); uiStore.analysisMode = '2d'; modelStore.clear();
    await modelStore.loadExample('portal-frame');
    uiStore.includeSelfWeight = true;
    try {
      const run = runPlasticCollapse()!;
      const beam = (8 * (MPC + MPB)) / (17.5 * 36);
      close(run.result.collapseFactor, beam, 'Portal Frame with self-weight');
      expect(run.result.isMechanism && !run.result.unresolved).toBe(true);
      const job = certifyJobOf(run.result)!;
      const { certificate: c } = callCertify(job.name, job.args) as { certificate: { certified: boolean; lambdaLower: number; lambdaUpper: number } };
      expect(c.certified).toBe(true);
      checkPortalEnclosure(job.args[0] as string, c, 630n, 550n, 9n);
    } finally {
      uiStore.includeSelfWeight = false;
    }
  });

});

it('#758 — the public action withholds unconfirmed numerical steps', async () => {
  historyStore.clear(); uiStore.analysisMode = '2d'; modelStore.clear();
  await modelStore.loadExample('cantilever-point');
  modelStore.addConstraint({ type: 'equalDOF', masterNode: 1, slaveNode: 2, dofs: [0] });
  expect(() => runPlasticCollapse()).toThrow(PlasticWithheld);
});

function fractionOf(value: number): [bigint, bigint] {
  expect(Number.isFinite(value) && value > 0).toBe(true);
  const bits = new DataView(new ArrayBuffer(8));
  bits.setFloat64(0, value);
  const word = bits.getBigUint64(0);
  const exponent = Number((word >> 52n) & 2047n);
  const fraction = word & ((1n << 52n) - 1n);
  const significand = exponent ? fraction + (1n << 52n) : fraction;
  const power = Math.max(exponent, 1) - 1075;
  return [significand << BigInt(Math.max(0, power)), 1n << BigInt(Math.max(0, -power))];
}

function checkPortalEnclosure(json: string, certificate: { lambdaLower: number; lambdaUpper: number }, qLL: bigint, numerator: bigint, denominator: bigint) {
  const wire = JSON.parse(json);
  const check = (bounds: typeof certificate, n: bigint, d: bigint) => {
    const [lo, ld] = fractionOf(bounds.lambdaLower), [hi, hd] = fractionOf(bounds.lambdaUpper);
    expect(lo * d <= n * ld).toBe(true);
    expect(hi * d >= n * hd).toBe(true);
  };
  const [column, cd] = fractionOf(wire.mpOverrides[2]), [beam, bd] = fractionOf(wire.mpOverrides[3]);
  check(certificate, 8n * (column * bd + beam * cd), qLL * cd * bd);
  wire.mpOverrides = { 2: 1687.5, 3: 3125 };
  const nominal = callCertify('certify_plastic_2d', [JSON.stringify(wire)]) as { certificate: typeof certificate & { certified: boolean } };
  expect(nominal.certificate.certified).toBe(true);
  check(nominal.certificate, numerator, denominator);
}
