import { emptyExchange, type ExchangeModel, type XCaseType, type XLoad, type XMaterial, type XSection, type Dof, type Vec3 } from '../exchange';
import { sub } from '../axes';
import { BUILT_IN } from './materials';
import { rollFromBeta, toStabileo } from './axes';
import type { RawLoad, StaadCase, StaadState } from './state';

const CASE_TYPES: readonly XCaseType[] = ['D', 'L', 'Lr', 'S', 'W', 'E', 'T', 'R', 'other'];

const FREE: Record<Dof, boolean> = { tx: false, ty: false, tz: false, rx: false, ry: false, rz: false };

/** The freedoms a STAAD PLANE (X, Y, MZ) or FLOOR (Y, MX, MZ) structure does not have, on Stabileo's axes. */
const HELD: Record<'PLANE' | 'FLOOR' | 'TRUSS', Record<'yUp' | 'zUp', Dof[]>> = {
  PLANE: { yUp: ['ty', 'rx', 'rz'], zUp: ['tz', 'rx', 'ry'] },
  FLOOR: { yUp: ['tx', 'ty', 'rz'], zUp: ['tx', 'tz', 'ry'] },
  TRUSS: { yUp: [], zUp: [] },
};

export function assemble(s: StaadState, name: string): ExchangeModel {
  const x = emptyExchange(name.replace(/\.std$/i, ''));
  x.source = { format: 'staad', file: name, upAxis: s.zUp ? 'Z' : 'Y' };
  const repeats = s.cases.some((c) => c.repeat?.length), sums = s.combinations.length > 0;
  if (s.pdelta || repeats || sums) {
    x.analysis = { ...(s.pdelta && repeats ? { pdelta: true } : {}), combinations: repeats ? 'solveEach' : 'superpose' };
    if (repeats && sums && (s.pdelta || s.behaviour.size)) s.f.approximated('staad.mixedCombinationKinds', {});
    if (s.pdelta && s.cases.some((c) => !c.repeat?.length && c.loads.length)) s.f.approximated('staad.pdeltaPrimaryCases', {});
    if (s.pdelta && !repeats && sums) s.f.approximated('staad.pdeltaAlgebraicCombinations', {});
  }
  const f = s.f;

  const used = new Set<number>();
  for (const m of s.members.values()) { used.add(m.i); used.add(m.j); }
  for (const e of s.shells.values()) for (const n of e.nodes) used.add(n);
  for (const n of s.supports.keys()) used.add(n);
  const unused = [...s.joints.keys()].filter((n) => !used.has(n)).length;
  if (unused) f.approximated('staad.unusedJoints', { count: unused });

  for (const [id, p] of s.joints) {
    if (!used.has(id)) continue;
    const [X, Y, Z] = toStabileo(p, s.zUp);
    x.nodes.push({ id: String(id), x: X, y: Y, z: Z });
  }

  const materials = new Map<string, XMaterial>();
  const materialFor = (base: string, overrides?: Partial<XMaterial>): string => {
    const src = s.materials.get(base) ?? BUILT_IN[base] ?? BUILT_IN.STEEL!;
    const key = overrides && Object.keys(overrides).length ? `${src.id}*${JSON.stringify(overrides)}` : src.id;
    if (!materials.has(key)) {
      const mat = { ...src, ...overrides, id: key, name: key === src.id ? src.name : `${src.name} (${Object.keys(overrides!).join(', ')})` };
      if (!(mat.e > 0)) f.blocking('staad.materialWithoutE', { name: mat.name });
      materials.set(key, mat);
    }
    return key;
  };

  const sections = new Map<string, XSection>();
  let noMaterial = 0;
  for (const m of s.members.values()) {
    if (!s.joints.has(m.i) || !s.joints.has(m.j)) { f.on('skipped', 'staad.memberWithoutJoint', 'member', String(m.id)); continue; }
    const section = s.memberSection.get(m.id);
    if (!section) { f.on('blocking', 'staad.noProperty', 'member', String(m.id)); continue; }
    sections.set(section.id, section);
    const base = s.memberMaterial.get(m.id);
    if (!base) noMaterial++;
    const xs = sub(s.joints.get(m.j)!, s.joints.get(m.i)!) as Vec3;
    const roll = rollFromBeta(xs, s.beta.get(m.id) ?? 0, s.zUp);
    const rel = s.releases.get(m.id);
    const off = s.offsets.get(m.id);
    x.members.push({
      id: String(m.id), i: String(m.i), j: String(m.j), section: section.id,
      material: materialFor(base ?? 'STEEL', s.memberOverrides.get(m.id)),
      kind: s.truss.has(m.id) ? 'truss' : 'frame',
      ...(roll ? { roll } : {}),
      ...(rel?.i ? { releaseI: rel.i } : {}), ...(rel?.j ? { releaseJ: rel.j } : {}),
      ...(s.behaviour.has(m.id) ? { behaviour: s.behaviour.get(m.id)! } : {}),
      ...(off ? { offset: convertOffset(off, s.zUp) } : {}),
    });
  }
  if (noMaterial) f.approximated('staad.defaultMaterial', { count: noMaterial });

  for (const e of s.shells.values()) {
    if (e.nodes.some((n) => !s.joints.has(n))) { f.on('skipped', 'staad.memberWithoutJoint', 'shell', String(e.id)); continue; }
    const t = s.shellThickness.get(e.id);
    if (!t) { f.on('blocking', 'staad.noThickness', 'shell', String(e.id)); continue; }
    x.shells.push({ id: String(e.id), nodes: e.nodes.map(String), material: materialFor(s.shellMaterial.get(e.id) ?? 'CONCRETE'), thickness: t });
  }

  x.materials = [...materials.values()];
  x.sections = [...sections.values()].map(({ asy, asz, ...rest }) => (s.noShear || !asy || !asz ? rest : { ...rest, asy, asz }));
  for (const [node, sp] of s.supports) if (s.joints.has(node)) x.supports.push({ node: String(node), fixed: sp.fixed, ...(sp.springs ? { springs: sp.springs } : {}) });

  if (s.structure !== 'SPACE') {
    const held = HELD[s.structure][s.zUp ? 'zUp' : 'yUp'];
    const at = new Map(x.supports.map((q) => [q.node, q]));
    for (const n of held.length ? x.nodes : []) {
      const q = at.get(n.id);
      const fixed = { ...(q?.fixed ?? FREE) };
      for (const d of held) { fixed[d] = true; delete q?.springs?.[d]; }
      if (q) q.fixed = fixed; else x.supports.push({ node: n.id, fixed });
    }
    if (s.structure === 'TRUSS') for (const m of x.members) m.kind = 'truss';
    f.approximated('staad.planeStructure', { kind: s.structure });
  }

  const members = new Set(x.members.map((m) => m.id));
  const shells = new Set(x.shells.map((e) => e.id));
  const nodes = new Set(x.nodes.map((n) => n.id));
  const byNumber = new Map(s.cases.map((c) => [c.number, c]));

  const caseLoads = (c: StaadCase): RawLoad[] => {
    const out = [...c.loads];
    for (const [r, k] of c.reference ?? []) {
      const ref = s.references.get(r);
      if (!ref) { f.on('skipped', 'staad.unknownReference', 'load', r); continue; }
      if (ref.selfWeight) f.skipped('staad.referenceSelfWeight', { name: r });
      out.push(...ref.loads.map((l) => scaleLoad(l, k)));
    }
    return out;
  };
  const ownsLoads = (c: StaadCase) => caseLoads(c).length > 0 || !!c.selfWeight || !c.repeat?.length;

  /** A STAAD load number as factors on the cases Stabileo keeps: a REPEAT LOAD case is its own repeated cases. */
  const expand = (n: number, k: number, seen: Set<number>): Array<{ case: string; factor: number }> => {
    const c = byNumber.get(n);
    if (!c || seen.has(n)) { f.on('skipped', 'staad.unknownLoad', 'load', String(n)); return []; }
    const out: Array<{ case: string; factor: number }> = [];
    if (ownsLoads(c)) out.push({ case: c.id, factor: k });
    for (const [m, km] of c.repeat ?? []) out.push(...expand(m, k * km, new Set([...seen, n])));
    return out;
  };
  const merge = (factors: Array<{ case: string; factor: number }>) => {
    const sum = new Map<string, number>();
    for (const q of factors) sum.set(q.case, (sum.get(q.case) ?? 0) + q.factor);
    return [...sum].filter(([, v]) => Math.abs(v) > 1e-12).map(([c, v]) => ({ case: c, factor: Number(v.toPrecision(12)) }));
  };

  for (const c of s.cases) {
    if (ownsLoads(c)) {
      const type = CASE_TYPES.includes(c.type as XCaseType) ? (c.type as XCaseType) : 'other';
      const sw = c.selfWeight;
      x.loadCases.push({
        id: c.id, name: c.title, type,
        ...(sw ? { selfWeight: { axis: sw.axis, factor: sw.factor, ...(sw.members ? { members: sw.members.filter((m) => members.has(String(m))).map(String) } : {}) } } : {}),
      });
      for (const l of caseLoads(c)) {
        if (l.kind === 'floor') {
          const area = floorLoad(s, l, c.id);
          if (area) x.loads.push(area); else f.on('skipped', 'staad.floorNotPlaced', 'load', c.title);
          continue;
        }
        const out = toExchangeLoad(l, c.id);
        const target = 'member' in out ? members.has(out.member) : 'shell' in out ? shells.has(out.shell) : 'node' in out ? nodes.has(out.node) : true;
        if (target) x.loads.push(out);
        else f.on('skipped', 'staad.loadTargetMissing', 'load', c.title);
      }
    }
    if (c.repeat?.length) {
      x.combinations.push({ id: `${c.id}R`, name: c.title, factors: merge(expand(c.number, 1, new Set())) });
      f.on('approximated', s.pdelta ? 'staad.repeatLoadPdelta' : 'staad.repeatLoad', 'load', c.title);
    }
  }
  for (const cb of s.combinations) {
    const factors = merge(cb.factors.flatMap(([n, k]) => expand(n, k, new Set())));
    if (factors.length) x.combinations.push({ id: cb.id, name: cb.title, factors });
  }
  return x;
}

function convertOffset(o: { frame: 'global' | 'local'; i?: Vec3; j?: Vec3 }, zUp: boolean) {
  const v = (p: Vec3): Vec3 => (o.frame === 'global' ? toStabileo(p, zUp) : [p[0], -p[2], p[1]]);
  return { frame: o.frame, ...(o.i ? { i: v(o.i) } : {}), ...(o.j ? { j: v(o.j) } : {}) };
}

const times = (v: Vec3, k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k];

function scaleLoad(l: RawLoad, k: number): RawLoad {
  switch (l.kind) {
    case 'joint': return { ...l, f: times(l.f, k), m: times(l.m, k) };
    case 'line': return { ...l, q1: times(l.q1, k), q2: times(l.q2, k) };
    case 'point': return { ...l, p: times(l.p, k), ...(l.m ? { m: times(l.m, k) } : {}) };
    case 'temperature': return { ...l, dt: l.dt * k, ...(l.dtz ? { dtz: l.dtz * k } : {}), ...(l.dty ? { dty: l.dty * k } : {}) };
    case 'pressure': return { ...l, q: l.q * k };
    case 'floor': return { ...l, fload: l.fload * k };
  }
}

/**
 * A STAAD floor load as an area load: the level of the joints in its vertical range (the most
 * common, if they differ), its plan the ranges given or, where one is missing, the joints'
 * extent at that level.
 */
function floorLoad(s: StaadState, l: Extract<RawLoad, { kind: 'floor' }>, caseId: string): XLoad | null {
  const up = s.zUp ? 2 : 1;
  const plan = [0, 1, 2].filter((k) => k !== up) as [number, number];
  const inside = (p: Vec3) => l.ranges.every((r, k) => !r || (p[k]! >= r[0] - 1e-6 && p[k]! <= r[1] + 1e-6));
  const hits = [...s.joints.values()].filter(inside);
  if (!hits.length || l.axis !== up) return null;
  const counts = new Map<string, { v: number; n: number }>();
  for (const p of hits) { const key = p[up]!.toFixed(4); const e = counts.get(key) ?? { v: p[up]!, n: 0 }; e.n++; counts.set(key, e); }
  const level = [...counts.values()].sort((a, b) => b.n - a.n)[0]!.v;
  const at = hits.filter((p) => Math.abs(p[up]! - level) < 1e-4);
  const span = (k: number): [number, number] => l.ranges[k] ?? [Math.min(...at.map((p) => p[k]!)), Math.max(...at.map((p) => p[k]!))];
  const [a, b] = [span(plan[0]), span(plan[1])];
  if (a[1] - a[0] < 1e-6 || b[1] - b[0] < 1e-6) return null;
  const corner = (u: number, v: number): Vec3 => { const p: Vec3 = [0, 0, 0]; p[plan[0]] = u; p[plan[1]] = v; p[up] = level; return toStabileo(p, s.zUp); };
  const dir: Vec3 = [0, 0, 0];
  dir[l.axis] = l.fload;
  return { kind: 'area', case: caseId, outline: [corner(a[0], b[0]), corner(a[1], b[0]), corner(a[1], b[1]), corner(a[0], b[1])], f: toStabileo(dir, s.zUp) };
}

function toExchangeLoad(l: Exclude<RawLoad, { kind: 'floor' }>, caseId: string): XLoad {
  switch (l.kind) {
    case 'joint': return { kind: 'nodal', case: caseId, node: String(l.node), f: l.f, m: l.m };
    case 'line': return { kind: 'memberLine', case: caseId, member: String(l.member), frame: l.frame, q1: l.q1, q2: l.q2, ...(l.a !== undefined ? { a: l.a, b: l.b } : {}) };
    case 'point': return { kind: 'memberPoint', case: caseId, member: String(l.member), frame: l.frame, p: l.p, ...(l.m ? { m: l.m } : {}), a: l.a };
    case 'temperature': return { kind: 'memberTemperature', case: caseId, member: String(l.member), dt: l.dt, ...(l.dtz ? { dtz: l.dtz } : {}), ...(l.dty ? { dty: l.dty } : {}) };
    case 'pressure': return { kind: 'shellPressure', case: caseId, shell: String(l.shell), frame: l.frame, q: l.q, ...(l.dir ? { dir: l.dir } : {}) };
  }
}

