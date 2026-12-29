import fc from 'fast-check';
import { emptyExchange, ALL_FIXED, type ExchangeModel, type Vec3, type XLoad, type XMember } from '../../exchange';
import { catalogueProfile, catalogueSection } from '../../sections';
import { stabileoAxes, sub, unit } from '../../axes';
import { installLinked } from '../../update';
import { modelStore, resultsStore } from '../../../store';
import type { RevitLoad, RevitMember, RevitSnapshot } from '../../revit/snapshot';
import type { TeklaEnd, TeklaLoad, TeklaPart, TeklaSnapshot } from '../../tekla/snapshot';

export const PROFILES = ['IPE 300', 'IPE 360', 'IPE 400', 'HEB 200', 'HEB 300'] as const;

export interface PortalSpec {
  bays: number; stories: number; frames: number;
  span: number; height: number; depth: number;
  members: Array<{ profile: number; roll: number; reversed: boolean; pinI: boolean; pinJ: boolean }>;
  lineLoads: Array<{ member: number; q1: number; q2: number; a: number; b: number; partial: boolean }>;
  pointLoads: Array<{ member: number; p: number; at: number }>;
  nodalLoads: Array<{ node: number; f: Vec3; m: Vec3; wind: boolean }>;
  areaLoads: Array<{ cell: number; story: number; q: number }>;
  combos: Array<{ d: number; l: number; w: number }>;
}

const roll = fc.oneof(fc.constantFrom(0, 90, 180, -90), fc.integer({ min: -179, max: 180 }));
const memberSpec = fc.record({
  profile: fc.integer({ min: 0, max: PROFILES.length - 1 }), roll, reversed: fc.boolean(),
  pinI: fc.integer({ min: 0, max: 9 }).map((v) => v < 3), pinJ: fc.integer({ min: 0, max: 9 }).map((v) => v < 3),
});
const kn = (min: number, max: number) => fc.double({ min, max, noNaN: true, noDefaultInfinity: true }).map((v) => Math.round(v * 100) / 100);

export const portalSpec: fc.Arbitrary<PortalSpec> = fc.record({
  bays: fc.integer({ min: 1, max: 3 }), stories: fc.integer({ min: 1, max: 2 }), frames: fc.integer({ min: 1, max: 2 }),
  span: kn(3, 8), height: kn(2.5, 4.5), depth: kn(4, 7),
  members: fc.array(memberSpec, { minLength: 40, maxLength: 40 }),
  lineLoads: fc.array(fc.record({ member: fc.nat(), q1: kn(-20, 5), q2: kn(-20, 5), a: fc.double({ min: 0, max: 0.45, noNaN: true }), b: fc.double({ min: 0.55, max: 1, noNaN: true }), partial: fc.boolean() }), { maxLength: 6 }),
  pointLoads: fc.array(fc.record({ member: fc.nat(), p: kn(-50, 50), at: fc.double({ min: 0.05, max: 0.95, noNaN: true }) }), { maxLength: 4 }),
  nodalLoads: fc.array(fc.record({ node: fc.nat(), f: fc.tuple(kn(-20, 20), kn(-20, 20), kn(-30, 10)), m: fc.tuple(kn(-5, 5), kn(-5, 5), kn(-5, 5)), wind: fc.boolean() }), { maxLength: 4 }),
  areaLoads: fc.array(fc.record({ cell: fc.nat(), story: fc.nat(), q: kn(-12, -0.5) }), { maxLength: 3 }),
  combos: fc.array(fc.record({ d: fc.constantFrom(1, 1.2, 1.35), l: fc.constantFrom(0, 0.5, 1.5, 1.6), w: fc.constantFrom(0, 0.6, 1) }), { minLength: 1, maxLength: 3 }),
});

interface Built {
  oracle: ExchangeModel;
  /** Each member as the spec drew it: its ends as the source program has them, possibly reversed. */
  drawn: Array<{ member: XMember; start: Vec3; end: Vec3; spec: PortalSpec['members'][number]; column: boolean }>;
}

const P = (x: ExchangeModel, id: string): Vec3 => { const n = x.nodes.find((q) => q.id === id)!; return [n.x, n.y, n.z]; };

/** The portal as the oracle exchange model: no member framing into another's span, so no program cuts anything. */
export function buildPortal(s: PortalSpec): Built {
  const x = emptyExchange('portal');
  const nid = (i: number, j: number, k: number) => `n${i}_${j}_${k}`;
  for (let k = 0; k < s.frames; k++) for (let j = 0; j <= s.stories; j++) for (let i = 0; i <= s.bays; i++) {
    x.nodes.push({ id: nid(i, j, k), x: i * s.span, y: k * s.depth, z: j * s.height });
  }
  x.materials.push({ id: 'S355', name: 'S355', kind: 'steel', e: 210000, nu: 0.3, rho: 78.5 });
  for (const p of PROFILES) x.sections.push(catalogueSection(p, catalogueProfile(p)!));
  const pairs: Array<[string, string, boolean]> = [];
  for (let k = 0; k < s.frames; k++) for (let j = 0; j < s.stories; j++) for (let i = 0; i <= s.bays; i++) pairs.push([nid(i, j, k), nid(i, j + 1, k), true]);
  for (let k = 0; k < s.frames; k++) for (let j = 1; j <= s.stories; j++) for (let i = 0; i < s.bays; i++) pairs.push([nid(i, j, k), nid(i + 1, j, k), false]);
  for (let k = 0; k + 1 < s.frames; k++) for (let j = 1; j <= s.stories; j++) for (let i = 0; i <= s.bays; i++) pairs.push([nid(i, j, k), nid(i, j, k + 1), false]);
  const drawn: Built['drawn'] = [];
  pairs.forEach(([i, j, column], k) => {
    const spec = s.members[k % s.members.length]!;
    const m: XMember = {
      id: `m${k + 1}`, i, j, section: PROFILES[spec.profile]!, material: 'S355', kind: 'frame',
      ...(spec.roll ? { roll: spec.roll } : {}),
      ...(!column && spec.pinI ? { releaseI: { my: true } } : {}), ...(!column && spec.pinJ ? { releaseJ: { my: true } } : {}),
    };
    x.members.push(m);
    drawn.push({ member: m, start: P(x, spec.reversed ? j : i), end: P(x, spec.reversed ? i : j), spec, column });
  });
  for (let k = 0; k < s.frames; k++) for (let i = 0; i <= s.bays; i++) x.supports.push({ node: nid(i, 0, k), fixed: { ...ALL_FIXED } });
  x.loadCases.push({ id: 'D', name: 'DEAD', type: 'D', selfWeight: { axis: 'Z', factor: -1 } }, { id: 'L', name: 'LIVE', type: 'L' }, { id: 'W', name: 'WIND', type: 'W' });
  const beams = x.members.filter((_, k) => !drawn[k]!.column);
  const len = (m: XMember) => Math.hypot(...sub(P(x, m.j), P(x, m.i)));
  for (const l of s.lineLoads) {
    const m = beams[l.member % beams.length];
    if (!m) continue;
    const L = len(m);
    x.loads.push({ kind: 'memberLine', case: 'L', member: m.id, frame: 'global', q1: [0, 0, l.q1], q2: [0, 0, l.partial ? l.q2 : l.q1], ...(l.partial ? { a: l.a * L, b: l.b * L } : {}) });
  }
  for (const l of s.pointLoads) {
    const m = beams[l.member % beams.length];
    if (m) x.loads.push({ kind: 'memberPoint', case: 'L', member: m.id, frame: 'global', p: [0, 0, l.p], a: l.at * len(m) });
  }
  const top = x.nodes.filter((n) => n.z > 0);
  for (const l of s.nodalLoads) {
    const n = top[l.node % top.length]!;
    x.loads.push({ kind: 'nodal', case: l.wind ? 'W' : 'L', node: n.id, f: l.f, m: l.m });
  }
  if (s.frames >= 2) for (const l of s.areaLoads) {
    const i = l.cell % s.bays, k = Math.floor(l.cell / s.bays) % (s.frames - 1), j = 1 + (l.story % s.stories);
    const corner = (a: number, b: number): Vec3 => [a * s.span, b * s.depth, j * s.height];
    x.loads.push({ kind: 'area', case: 'L', outline: [corner(i, k), corner(i + 1, k), corner(i + 1, k + 1), corner(i, k + 1)], f: [0, 0, l.q] });
  }
  s.combos.forEach((c, k) => x.combinations.push({
    id: `C${k + 1}`, name: `COMBO ${k + 1}`,
    factors: [{ case: 'D', factor: c.d }, ...(c.l ? [{ case: 'L', factor: c.l }] : []), ...(c.w ? [{ case: 'W', factor: c.w }] : [])],
  }));
  return { oracle: x, drawn };
}

const along = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Where a load the oracle puts at `a` along member i→j sits in space. */
function at(built: Built, member: string, a: number): Vec3 {
  const d = built.drawn.find((q) => q.member.id === member)!;
  const pi = d.spec.reversed ? d.end : d.start, pj = d.spec.reversed ? d.start : d.end;
  return along(pi, pj, a / Math.hypot(...sub(pj, pi)));
}

/** The same portal as the Revit add-in would send it. */
export function asRevit(built: Built): RevitSnapshot {
  const x = built.oracle;
  const members: RevitMember[] = built.drawn.map((d) => {
    const ex = unit(sub(d.end, d.start));
    const exOracle = unit(sub(P(x, d.member.j), P(x, d.member.i)));
    const { ez } = stabileoAxes(exOracle, d.member.roll ?? 0);
    const ey: Vec3 = [ez[1] * ex[2] - ez[2] * ex[1], ez[2] * ex[0] - ez[0] * ex[2], ez[0] * ex[1] - ez[1] * ex[0]];
    const rel = (r?: { my?: boolean }) => [false, false, false, false, !!r?.my, false] as RevitMember['releaseStart'];
    const [rs, re] = d.spec.reversed ? [rel(d.member.releaseJ), rel(d.member.releaseI)] : [rel(d.member.releaseI), rel(d.member.releaseJ)];
    return { id: d.member.id, role: d.column ? 'column' : 'beam', start: d.start, end: d.end, ey, ez, rotation: 0, section: d.member.section, material: 'S355', releaseStart: rs, releaseEnd: re };
  });
  const loads: RevitLoad[] = x.loads.map((l, k): RevitLoad => {
    const c = l.case === 'D' ? 'lc-D' : l.case === 'L' ? 'lc-L' : 'lc-W';
    const zero: Vec3 = [0, 0, 0];
    if (l.kind === 'area') return { id: `l${k}`, case: c, kind: 'area', orient: 'project', points: l.outline.slice(0, 3), forces: [l.f, l.f, l.f], moments: [zero], outline: l.outline };
    if (l.kind === 'nodal') return { id: `l${k}`, case: c, kind: 'point', orient: 'project', points: [P(x, l.node)], forces: [l.f], moments: [l.m] };
    if (l.kind === 'memberPoint') return { id: `l${k}`, case: c, kind: 'point', host: l.member, orient: 'project', points: [at(built, l.member, l.a)], forces: [l.p], moments: [zero] };
    const L = Math.hypot(...sub(P(x, x.members.find((m) => m.id === (l as Extract<XLoad, { kind: 'memberLine' }>).member)!.j), P(x, x.members.find((m) => m.id === (l as Extract<XLoad, { kind: 'memberLine' }>).member)!.i)));
    const ml = l as Extract<XLoad, { kind: 'memberLine' }>;
    return { id: `l${k}`, case: c, kind: 'line', host: ml.member, orient: 'project', points: [at(built, ml.member, ml.a ?? 0), at(built, ml.member, ml.b ?? L)], forces: [ml.q1, ml.q2], moments: [zero, zero] };
  });
  return {
    schema: 'stabileo.revit', version: 1, revit: 'test', document: { title: 'portal', path: 'portal.rvt' },
    nodes: [], members, panels: [],
    sections: PROFILES.map((p) => ({ id: p, family: 'F', type: p.replace(' ', '') })),
    materials: [{ id: 'S355', name: 'S355', class: 'Steel', e: 210000, nu: 0.3, density: 78.5 }],
    supports: x.supports.map((s, k) => ({ id: `bc${k}`, kind: 'point', at: P(x, s.node), dofs: ['fixed', 'fixed', 'fixed', 'fixed', 'fixed', 'fixed'], springs: [0, 0, 0, 0, 0, 0], orient: 'project' })),
    loadCases: [{ id: 'lc-D', name: 'DEAD', number: 1, nature: 'Dead', category: 'dead' }, { id: 'lc-L', name: 'LIVE', number: 2, nature: 'Live', category: 'live' }, { id: 'lc-W', name: 'WIND', number: 3, nature: 'Wind', category: 'wind' }],
    loads,
    combinations: x.combinations.map((c) => ({ id: c.id, name: c.name, factors: c.factors.map((f) => ({ of: `lc-${f.case}`, factor: f.factor })) })),
  };
}

/** The same portal as the Tekla bridge would send it, with Tekla's analysis model. */
export function asTekla(built: Built): TeklaSnapshot {
  const x = built.oracle;
  const end = (pinned: boolean, support: boolean): TeklaEnd => ({ dofs: ['fixed', 'fixed', 'fixed', 'fixed', pinned ? 'free' : 'fixed', 'fixed'], springs: [0, 0, 0, 0, 0, 0], support });
  const bases = new Set(x.supports.map((s) => s.node));
  const parts: TeklaPart[] = built.drawn.map((d) => {
    const exOracle = unit(sub(P(x, d.member.j), P(x, d.member.i)));
    return { id: d.member.id, kind: d.column ? 'column' : 'beam', name: '', profile: d.member.section.replace(' ', ''), material: 'S355', materialType: 'STEEL', start: d.start, end: d.end, axisY: stabileoAxes(exOracle, d.member.roll ?? 0).ez, profileType: 'I' };
  });
  const group = (c: string) => (c === 'D' ? 'G-D' : c === 'L' ? 'G-L' : 'G-W');
  const loads: TeklaLoad[] = x.loads.map((l, k): TeklaLoad => {
    if (l.kind === 'area') return { id: `l${k}`, group: group(l.case), kind: 'uniform', points: l.outline, forces: [l.f], moments: [[0, 0, 0]] };
    if (l.kind === 'nodal') return { id: `l${k}`, group: group(l.case), kind: 'point', points: [P(x, l.node)], forces: [l.f], moments: [l.m] };
    if (l.kind === 'memberPoint') return { id: `l${k}`, group: group(l.case), kind: 'point', part: l.member, points: [at(built, l.member, l.a)], forces: [l.p], moments: [[0, 0, 0]] };
    const ml = l as Extract<XLoad, { kind: 'memberLine' }>;
    const m = x.members.find((q) => q.id === ml.member)!;
    const L = Math.hypot(...sub(P(x, m.j), P(x, m.i)));
    return { id: `l${k}`, group: group(l.case), kind: 'line', part: ml.member, points: [at(built, ml.member, ml.a ?? 0), at(built, ml.member, ml.b ?? L)], forces: [ml.q1, ml.q2], moments: [[0, 0, 0], [0, 0, 0]] };
  });
  return {
    schema: 'stabileo.tekla', version: 1, tekla: 'test', model: { name: 'portal', path: 'portal' },
    parts, plates: [], materials: [{ name: 'S355', type: 'STEEL', e: 210000, nu: 0.3, density: 78.5 }],
    analysis: {
      name: 'AM', nodes: x.nodes.map((n) => ({ id: n.id, at: [n.x, n.y, n.z] })),
      members: built.drawn.map((d) => {
        const first = d.spec.reversed ? d.member.j : d.member.i, last = d.spec.reversed ? d.member.i : d.member.j;
        const pinFirst = !!(d.spec.reversed ? d.member.releaseJ : d.member.releaseI)?.my, pinLast = !!(d.spec.reversed ? d.member.releaseI : d.member.releaseJ)?.my;
        return { part: d.member.id, nodes: [first, last], start: end(pinFirst, bases.has(first)), end: end(pinLast, bases.has(last)) };
      }),
      combinations: x.combinations.map((c) => ({ id: c.id, name: c.name, factors: c.factors.map((f) => ({ group: group(f.case), factor: f.factor })) })),
    },
    loadGroups: [{ id: 'G-D', name: 'DEAD', type: 'EUROCODE_PERMANENT_LOAD' }, { id: 'G-L', name: 'LIVE', type: 'EUROCODE_LIVE_LOAD_HOUSING' }, { id: 'G-W', name: 'WIND', type: 'EUROCODE_WIND_LOAD' }],
    loads,
  };
}

export interface Reactions { [key: string]: number[] }

/** Each combination's reactions by the place of the supported node. */
export function solveReactions(x: ExchangeModel): Reactions {
  modelStore.clear(); resultsStore.clear();
  installLinked(x, { program: 'test', document: 'solve' });
  return currentReactions();
}

export function currentReactions(): Reactions {
  resultsStore.clear();
  const b = modelStore.solveCombinations3D(true, false, true);
  if (!b || typeof b === 'string') throw new Error(`solve failed: ${String(b)}`);
  const coord = new Map([...modelStore.nodes.values()].map((n) => [n.id, `${n.x.toFixed(4)},${n.y.toFixed(4)},${(n.z ?? 0).toFixed(4)}`]));
  const names = new Map(modelStore.model.combinations.map((c) => [c.id, c.name]));
  const out: Reactions = {};
  for (const [id, r] of b.perCombo) for (const q of r.reactions) out[`${names.get(id)}@${coord.get(q.nodeId)}`] = [q.fx, q.fy, q.fz, q.mx, q.my, q.mz];
  return out;
}

/** Two sets of reactions agree to a relative 1e-6 (with 1e-6 kN of absolute slack). */
export function sameReactions(a: Reactions, b: Reactions): string | null {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const p = a[k], q = b[k];
    if (!p || !q) return `missing ${k}`;
    for (let d = 0; d < 6; d++) if (Math.abs(p[d]! - q[d]!) > 1e-6 * Math.max(1, Math.abs(p[d]!), Math.abs(q[d]!)) + 1e-6) return `${k}[${d}] ${p[d]} vs ${q[d]}`;
  }
  return null;
}
