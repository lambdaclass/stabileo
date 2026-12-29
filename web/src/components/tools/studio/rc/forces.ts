import { computeElementDiagram } from '../../../../lib/engine/diagrams';
import type { SolverInput } from '../../../../lib/engine/types';
import type { BeamDemand, SectionEnv } from '../../../../lib/rc-sheets/beam-row';
import { chordCurve, governingChordStations, type Serviceable, type ServiceSpan } from '../../../../lib/rc-sheets/deflection';
import type { Engine } from '../kit/engine.svelte';

export const ENDS = ['simple', 'oneEnd', 'both', 'cantilever'] as const;
export type Ends = typeof ENDS[number];

/** Parts the span is solved in: every position a point load can take is a node. */
export const PARTS = 40;
/** Reinforced concrete, kN/m³. */
export const UNIT_WEIGHT = 25;

/** Moment (sagging positive, kN·m) and shear at both ends of each part, and the reactions, for one load of 1. */
export type Response = { m: number[]; v0: number[]; v1: number[]; start: { r: number; m: number }; end: { r: number; m: number } };
export type Responses = { length: number; ends: Ends; at: number; x: number[]; spread: Response; point: Response };

export function beamModel(length: number, ends: Ends, section: { a: number; iz: number; e: number }, loads: SolverInput['loads']): SolverInput {
  const nodes = Array.from({ length: PARTS + 1 }, (_, k) => k);
  const supports: [number, 'fixed' | 'pinned' | 'rollerX'][] = ends === 'cantilever' ? [[1, 'fixed']]
    : [[1, ends === 'simple' ? 'pinned' : 'fixed'], [PARTS + 1, ends === 'both' ? 'fixed' : 'rollerX']];
  return {
    nodes: new Map(nodes.map((k) => [k + 1, { id: k + 1, x: length * k / PARTS, z: 0 }])),
    materials: new Map([[1, { id: 1, e: section.e, nu: 0.2 }]]),
    sections: new Map([[1, { id: 1, a: section.a, iz: section.iz }]]),
    elements: new Map(nodes.slice(1).map((k) => [k, { id: k, type: 'frame' as const, nodeI: k, nodeJ: k + 1, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }])),
    supports: new Map(supports.map(([nodeId, type], k) => [k + 1, { id: k + 1, nodeId, type }])),
    loads,
  };
}

const UNIT = { a: 1, iz: 1, e: 30000 };
const partOf = (at: number) => Math.min(PARTS, Math.max(0, Math.round(at * PARTS)));

function respond(engine: Engine, length: number, ends: Ends, loads: SolverInput['loads']): Response {
  const answer = engine.solve(beamModel(length, ends, UNIT, loads));
  const forces = [...answer.elementForces].sort((a, b) => a.elementId - b.elementId);
  const read = (kind: 'moment' | 'shear', sign: number) => forces.map((f) => {
    const { points } = computeElementDiagram(kind, f, 0, 0, f.length, 0);
    return [sign * points[0]!.value, sign * points[points.length - 1]!.value] as const;
  });
  const moments = read('moment', -1), shears = read('shear', 1);
  const reaction = (node: number) => { const r = answer.reactions.find((q) => q.nodeId === node); return { r: r?.rz ?? 0, m: r?.my ?? 0 }; };
  return { m: [moments[0]![0], ...moments.map((p) => p[1])], v0: shears.map((p) => p[0]), v1: shears.map((p) => p[1]), start: reaction(1), end: reaction(PARTS + 1) };
}

/** What 1 kN/m along the span and 1 kN at `at` of it do: every load, depth and combination is a sum of the two. */
export function unitResponses(engine: Engine, length: number, ends: Ends, at: number): Responses {
  const spread = respond(engine, length, ends, Array.from({ length: PARTS }, (_, k) => ({ type: 'distributed' as const, data: { elementId: k + 1, qI: -1, qJ: -1 } })));
  const point = respond(engine, length, ends, [{ type: 'nodal', data: { nodeId: partOf(at) + 1, fx: 0, fz: -1, my: 0 } }]);
  return { length, ends, at, x: Array.from({ length: PARTS + 1 }, (_, k) => length * k / PARTS), spread, point };
}

export type Loads = { dead: number; live: number; point: number };
export type Combo = { name: string; q: number; p: number };

/** The factored load, kN/m and kN, of each combination; the point load is variable. */
export const combosOf = (loads: Loads, factors: readonly (readonly [number, number])[]): Combo[] =>
  factors.map(([d, l]) => ({ name: [`${d} D`, ...(l ? [`${l} L`] : [])].join(' + '), q: d * loads.dead + l * loads.live, p: l * loads.point }));

/** Moments at the stations and where the shear vanishes between two of them, and the shear at both ends of each part. */
export function curvesOf(r: Responses, c: Pick<Combo, 'q' | 'p'>): { moment: [number, number][]; shear: [number, number][] } {
  const moment: [number, number][] = [], shear: [number, number][] = [];
  const at = (k: number) => c.q * r.spread.m[k]! + c.p * r.point.m[k]!;
  moment.push([0, at(0)]);
  for (let k = 0; k < PARTS; k++) {
    const a = r.x[k]!, b = r.x[k + 1]!, v0 = c.q * r.spread.v0[k]! + c.p * r.point.v0[k]!, v1 = c.q * r.spread.v1[k]! + c.p * r.point.v1[k]!;
    if (v0 * v1 < 0 && c.q > 0) { const dx = v0 / c.q; if (dx > 1e-9 && dx < b - a - 1e-9) moment.push([a + dx, at(k) + v0 * dx / 2]); }
    moment.push([b, at(k + 1)]);
    shear.push([a, v0], [b, v1]);
  }
  return { moment, shear };
}

const ZERO = { k: 0, m: 0 };

/** The service moments by origin, with the sag they give over EI, as the building's sheets pass them. */
function serviceOf(r: Responses, loads: Loads): ServiceSpan {
  const root = r.ends === 'cantilever' ? 'start' as const : undefined;
  const dead = r.x.map((_, k) => loads.dead * r.spread.m[k]!), live = r.x.map((_, k) => loads.live * r.spread.m[k]! + loads.point * r.point.m[k]!);
  const curves = [dead, live].map((ms) => chordCurve(r.x, ms, r.length, root));
  const peaks = governingChordStations(curves), xm = root ? 0 : peaks.moment;
  const state = (i: number) => { const m = curves[i]!.at(xm).moment; return { k: curves[i]!.at(peaks.displacement).k, m: root ? -m : m }; };
  return { dead: state(0), live: state(1), roof: ZERO, ...(root ? {} : { along: { dead, live, roof: r.x.map(() => 0) } }), names: { dead: 'D', live: 'L', roof: '' } };
}

const section = (x: number): SectionEnv => ({ x, pos: { value: 0 }, neg: { value: 0 }, nPos: 0, nNeg: 0 });

/** The demand of a lone beam, read at its supports and where its largest sagging moment is. */
export function beamDemand(r: Responses, b: number, h: number, loads: Loads, factors: readonly (readonly [number, number])[]): BeamDemand & Serviceable {
  const all = { ...loads, dead: loads.dead + UNIT_WEIGHT * b * h };
  const combos = combosOf(all, factors).map((c) => ({ c, ...curvesOf(r, c) }));
  const top = combos.flatMap(({ moment }) => moment).reduce((best, p) => (p[1] > best[1] + 1e-9 ? p : best), [r.length / 2, 0]);
  const start = section(0), span = section(top[0]), end = section(r.length);
  const near = (moment: [number, number][], x: number) => moment.reduce((best, p) => (Math.abs(p[0] - x) < Math.abs(best[0] - x) ? p : best))[1];
  const env = r.x.map((x) => ({ x, pos: 0, neg: 0, v: 0, vPos: 0, vNeg: 0, t: 0, nPos: 0, nNeg: 0, nV: 0 }));
  let negAny: BeamDemand['negAny'] = { value: 0 }, vu: BeamDemand['vu'] = { value: 0 };
  const forces = combos.map(({ c, moment, shear }) => {
    const source = (x: number) => ({ combo: c.name, x });
    for (const s of [start, span, end]) {
      const m = near(moment, s.x);
      if (m > s.pos.value) s.pos = { value: m, source: source(s.x) };
      if (-m > s.neg.value) s.neg = { value: -m, source: source(s.x) };
    }
    const most = moment.reduce((p, q) => (q[1] > p[1] ? q : p)), least = moment.reduce((p, q) => (q[1] < p[1] ? q : p));
    const cut = shear.reduce((p, q) => (Math.abs(q[1]) > Math.abs(p[1]) + 1e-9 ? q : p));
    if (-least[1] > negAny.value) negAny = { value: -least[1], source: source(least[0]) };
    if (Math.abs(cut[1]) > vu.value) vu = { value: Math.abs(cut[1]), source: source(cut[0]) };
    env.forEach((e, k) => {
      const m = c.q * r.spread.m[k]! + c.p * r.point.m[k]!;
      const v = shear.filter(([x]) => Math.abs(x - e.x) < 1e-9).map(([, value]) => value);
      e.pos = Math.max(e.pos, m); e.neg = Math.max(e.neg, -m); e.v = Math.max(e.v, ...v.map(Math.abs)); e.vPos = Math.max(e.vPos, ...v); e.vNeg = Math.max(e.vNeg, ...v.map((q) => -q));
    });
    return { combo: c.name, mStart: near(moment, 0), mSpan: near(moment, span.x), mEnd: near(moment, r.length), mPos: Math.max(0, most[1]), mNeg: Math.max(0, -least[1]), xPos: most[0], xNeg: least[0], nStart: 0, nSpan: 0, nEnd: 0, v: Math.abs(cut[1]), nV: 0, t: 0 };
  });
  const held = r.ends !== 'simple';
  const line = r.ends === 'oneEnd' || r.ends === 'both' ? { group: 0, index: 1, spans: r.ends === 'both' ? 3 : 2, startNode: 1, endNode: 2, lineName: '' } : undefined;
  return {
    key: 'beam', name: '', length: r.length, b, h, start, span, end, negAny, nNegAny: 0, vu, nAtV: 0, tu: { value: 0 }, combos: forces, env,
    ends: { start: { kind: held ? 'column' : 'support', half: 0 }, end: { kind: r.ends === 'cantilever' ? 'free' : r.ends === 'both' ? 'column' : 'support', half: 0 } },
    ...(line ? { line } : {}),
    service: serviceOf(r, all),
  };
}

/** A section with one design moment, tension below when it is positive, and a design shear. */
export function sectionDemand(b: number, h: number, m: number, v: number): BeamDemand & Serviceable {
  const at = (x: number): SectionEnv => ({ x, pos: { value: Math.max(0, m), source: { combo: 'd', x } }, neg: { value: Math.max(0, -m), source: { combo: 'd', x } }, nPos: 0, nNeg: 0 });
  const length = 10 * h;
  return {
    key: 'beam', name: '', length, b, h, start: at(0), span: at(length / 2), end: at(length), negAny: { value: Math.max(0, -m) }, nNegAny: 0, vu: { value: v, source: { combo: 'd', x: 0 } }, nAtV: 0, tu: { value: 0 },
    combos: [{ combo: 'd', mStart: m, mSpan: m, mEnd: m, mPos: Math.max(0, m), mNeg: Math.max(0, -m), nStart: 0, nSpan: 0, nEnd: 0, v, nV: 0, t: 0 }],
    serviceOff: true,
  };
}
