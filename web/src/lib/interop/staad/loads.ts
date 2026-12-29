import type { Vec3 } from '../exchange';
import { norm, sub, unit } from '../axes';
import { isInt, isNum, readList, type Statement } from './lexer';
import { staadDefaultAxes, toStabileo } from './axes';
import type { RawLoad, StaadCase, StaadState } from './state';

const CASE_TYPE: Array<[RegExp, string]> = [
  [/ROOF\s*LIVE/, 'Lr'], [/DEAD|SELF|COLLATERAL|SUPERIMPOSED/, 'D'], [/LIVE|REDUCIBLE/, 'L'], [/WIND/, 'W'],
  [/SEISMIC|EARTHQUAKE|SEISMICH|SEISMICV/, 'E'], [/SNOW/, 'S'], [/TEMP/, 'T'], [/RAIN/, 'R'],
];

function caseType(text: string): string {
  const u = text.toUpperCase();
  return CASE_TYPE.find(([re]) => re.test(u))?.[1] ?? 'other';
}

/** `LOAD n [LOADTYPE type] [TITLE title]`, `LOAD n title` or, among reference loads, `LOAD R1 …`. */
export function startCase(s: StaadState, st: Statement, reference: boolean): void {
  const w = st.w, raw = st.raw.split(/\s+/);
  const lt = w.indexOf('LOADTYPE'), ti = w.indexOf('TITLE');
  const title = ti >= 0 ? raw.slice(ti + 1).join(' ') : lt >= 0 ? '' : raw.slice(2).join(' ');
  const typeWord = lt >= 0 ? raw.slice(lt + 1, ti >= 0 ? ti : undefined).filter((t) => t.toUpperCase() !== 'REDUCIBLE').join(' ') : '';
  const c: StaadCase = {
    id: reference ? w[1]! : `L${w[1]}`, number: isInt(w[1]) ? Number(w[1]) : 0,
    title: title || `LOAD ${w[1]}`, type: caseType(typeWord || title), loads: [], line: st.line,
  };
  if (reference) s.references.set(c.id, c);
  else s.cases.push(c);
  s.current = c;
  s.sub = '';
}

const SUBS: Record<string, string> = {
  'JOINT LOAD': 'joint', 'MEMBER LOAD': 'member', 'PMEMBER LOAD': 'pmember', 'ELEMENT LOAD': 'element',
  'TEMPERATURE LOAD': 'temperature', 'REPEAT LOAD': 'repeat', 'REFERENCE LOAD': 'reference', 'FLOOR LOAD': 'floor',
};
const NOT_READ = new Set(['FLOOR', 'ONEWAY', 'AREA', 'WIND', 'SPECTRUM', 'NOTIONAL', 'TIME', 'GROUND', 'ELEMENT JOINT', 'UBC', 'IBC', '1893', 'CNSE', 'SNOW', 'STRAIN', 'MOVING', 'PRESTRESS', 'POSTSTRESS', 'FIXED', 'UNIFORM']);

/** One statement inside a load case or a combination; false when it is not one this reader knows. */
export function readLoadStatement(s: StaadState, st: Statement): boolean {
  const w = st.w, two = `${w[0]} ${w[1] ?? ''}`, at = `${st.line}`;
  const comb = s.combinations.at(-1);
  if (s.current === null && comb) return readFactors(comb.factors, w);
  const c = s.current;
  if (!c) return false;
  if (SUBS[two]) { s.sub = SUBS[two]!; return true; }
  if (w[0] === 'TITLE') { c.title = st.raw.split(/\s+/).slice(1).join(' '); if (c.type === 'other') c.type = caseType(c.title); return true; }
  if (w[0] === 'SELFWEIGHT') return readSelfWeight(s, c, st);
  if (w[0] === 'ELEMENT' && w[1] === 'JOINT') { s.sub = 'skip'; s.f.skipped('staad.loadKind', { kind: 'ELEMENT JOINT LOAD', load: c.title }, at); return true; }
  if (!isInt(w[0]) && !(s.sub === 'reference' && /^R\d+$/.test(w[0]!)) && (NOT_READ.has(w[0]!) || w[1] === 'LOAD' || w[1] === 'LOADS')) {
    s.sub = 'skip';
    s.f.skipped('staad.loadKind', { kind: st.raw, load: c.title }, at);
    return true;
  }
  switch (s.sub) {
    case 'skip': return true;
    case 'joint': return readJointLoad(s, c, st);
    case 'member': case 'pmember': return readMemberLoad(s, c, st, s.sub === 'pmember');
    case 'element': return readElementLoad(s, c, st);
    case 'temperature': return readTemperature(s, c, st);
    case 'floor': return readFloorLoad(s, c, st);
    case 'repeat': c.repeat ??= []; return readFactors(c.repeat, w);
    case 'reference': {
      c.reference ??= [];
      for (let k = 0; k + 1 < w.length; k += 2) if (isNum(w[k + 1])) c.reference.push([w[k]!, Number(w[k + 1])]);
      return true;
    }
  }
  return false;
}

function readFactors(into: Array<[number, number]>, w: string[]): boolean {
  if (!w.every(isNum)) return false;
  for (let k = 0; k + 1 < w.length; k += 2) into.push([Number(w[k]), Number(w[k + 1])]);
  return true;
}

const AXIS = (word: string): Vec3 => (word.endsWith('X') ? [1, 0, 0] : word.endsWith('Y') ? [0, 1, 0] : [0, 0, 1]);
const scaled = (v: Vec3, k: number): Vec3 => [v[0] * k + 0, v[1] * k + 0, v[2] * k + 0];

/** A STAAD local component along x, y or z as a vector on Stabileo's local axes (STAAD y = Stabileo z, STAAD z = −Stabileo y). */
export const localVector = (axis: 'X' | 'Y' | 'Z', v: number): Vec3 => (axis === 'X' ? [v, 0, 0] : axis === 'Y' ? [0, 0, v] : [0, v === 0 ? 0 : -v, 0]);

function readSelfWeight(s: StaadState, c: StaadCase, st: Statement): boolean {
  const w = st.w;
  const axis = w[1] as 'X' | 'Y' | 'Z';
  if (!['X', 'Y', 'Z'].includes(axis) || !isNum(w[2])) return false;
  const v = toStabileo(scaled(AXIS(axis), Number(w[2])), s.zUp);
  const k = v.findIndex((x) => Math.abs(x) > 0);
  const list = w.indexOf('LIST');
  let members: number[] | undefined;
  if (list >= 0) {
    const { ids, all } = readList(w, list + 1);
    if (!all) members = ids;
  }
  if (c.selfWeight) s.f.approximated('staad.selfWeightTwice', { load: c.title }, `${st.line}`);
  c.selfWeight = { axis: (['X', 'Y', 'Z'] as const)[k]!, factor: v[k]!, ...(members ? { members } : {}) };
  return true;
}

function readJointLoad(s: StaadState, c: StaadCase, st: Statement): boolean {
  const { ids, rest } = readList(st.w);
  if (!ids.length) return false;
  if (rest[0] === 'INCLINED') return readInclinedLoad(s, c, ids, rest);
  let f: Vec3 = [0, 0, 0], m: Vec3 = [0, 0, 0];
  for (let k = 0; k + 1 < rest.length; k += 2) {
    const key = rest[k]!, v = Number(rest[k + 1]);
    if (!/^[FM][XYZ]$/.test(key) || !Number.isFinite(v)) return false;
    const d = toStabileo(AXIS(key), s.zUp);
    if (key[0] === 'F') f = add(f, scaled(d, v * s.F));
    else m = add(m, scaled(d, v * s.F * s.L));
  }
  for (const node of ids) c.loads.push({ kind: 'joint', node, f, m });
  return true;
}

/** `INCLINED x y z | REF x y z | REFJT n` before the forces: their axes are those of a member from the joint to that point. */
function readInclinedLoad(s: StaadState, c: StaadCase, ids: number[], rest: string[]): boolean {
  const kind = rest[1] === 'REF' || rest[1] === 'REFJT' ? rest[1] : null;
  const from = kind ? 2 : 1, count = kind === 'REFJT' ? 1 : 3;
  const p = rest.slice(from, from + count).map(Number);
  const forces = rest.slice(from + count);
  if (p.length < count || !p.every(Number.isFinite) || !forces.length) return false;
  const parts: Array<[string, number]> = [];
  for (let k = 0; k < forces.length; k += 2) {
    if (!/^[FM][XYZ]$/.test(forces[k]!) || !isNum(forces[k + 1])) return false;
    parts.push([forces[k]!, Number(forces[k + 1])]);
  }
  const read: RawLoad[] = [];
  for (const node of ids) {
    const joint = s.joints.get(node);
    const target = kind === 'REFJT' ? s.joints.get(p[0]!) : kind === 'REF' ? (p.map((v) => v * s.L) as Vec3) : undefined;
    if (!joint || (kind && !target)) return false;
    const along = target ? sub(target, joint) : (p as Vec3);
    if (norm(along) < 1e-9) return false;
    const ex = unit(along), { y, z } = staadDefaultAxes(ex, s.zUp);
    const axes: Record<string, Vec3> = { X: ex, Y: y, Z: z };
    let f: Vec3 = [0, 0, 0], m: Vec3 = [0, 0, 0];
    for (const [key, v] of parts) {
      const d = toStabileo(axes[key[1]!]!, s.zUp);
      if (key[0] === 'F') f = add(f, scaled(d, v * s.F)); else m = add(m, scaled(d, v * s.F * s.L));
    }
    read.push({ kind: 'joint', node, f, m });
  }
  c.loads.push(...read);
  return true;
}

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** `YRANGE a b FLOAD f XRANGE c d ZRANGE e g [GX|GY|GZ]`: a pressure over the joints in the ranges, in STAAD's axes. */
function readFloorLoad(s: StaadState, c: StaadCase, st: Statement): boolean {
  const w = st.w;
  const ranges: Array<[number, number] | undefined> = [undefined, undefined, undefined];
  let fload: number | undefined;
  let axis: 0 | 1 | 2 = s.zUp ? 2 : 1;
  for (let k = 0; k < w.length; k++) {
    const t = w[k]!;
    const r = { XRANGE: 0, YRANGE: 1, ZRANGE: 2 }[t];
    if (r !== undefined) {
      const a = Number(w[k + 1]), b = Number(w[k + 2]);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
      ranges[r] = [Math.min(a, b) * s.L, Math.max(a, b) * s.L];
      k += 2;
    } else if (t === 'FLOAD') {
      const v = Number(w[k + 1]);
      if (!Number.isFinite(v)) return false;
      fload = v * s.F / (s.L * s.L);
      k += 1;
    } else if (t === 'GX' || t === 'GY' || t === 'GZ') axis = (t === 'GX' ? 0 : t === 'GY' ? 1 : 2);
    else return false;
  }
  if (fload === undefined) return false;
  c.loads.push({ kind: 'floor', ranges, fload, axis, line: st.line });
  return true;
}

/** Between the member's ends, its rigid offsets taken off: loads are placed along that length. */
function memberLength(s: StaadState, id: number): number | null {
  const m = s.members.get(id);
  const a = m && s.joints.get(m.i), b = m && s.joints.get(m.j);
  if (!a || !b) return null;
  const o = s.offsets.get(id), axis = sub(b, a);
  if (!o) return norm(axis);
  const ends = sub(o.j ?? [0, 0, 0], o.i ?? [0, 0, 0]);
  return norm(add(o.frame === 'local' ? [norm(axis), 0, 0] : axis, ends));
}

/** The pieces of a physical member: each analytical member with where it starts along the chain and whether it runs backwards. */
function chain(s: StaadState, p: number): Array<{ id: number; start: number; length: number; reversed: boolean }> | null {
  const ids = s.pmembers.get(p);
  if (!ids?.length) return null;
  const out: Array<{ id: number; start: number; length: number; reversed: boolean }> = [];
  let at = 0;
  let tail: number | null = null;
  for (let k = 0; k < ids.length; k++) {
    const m = s.members.get(ids[k]!);
    const length = memberLength(s, ids[k]!);
    if (!m || length === null) return null;
    let reversed = false;
    if (tail === null) {
      const next = s.members.get(ids[k + 1] ?? -1);
      reversed = !!next && (m.i === next.i || m.i === next.j);
    } else reversed = m.j === tail;
    out.push({ id: m.id, start: at, length, reversed });
    tail = reversed ? m.i : m.j;
    at += length;
  }
  return out;
}

function readMemberLoad(s: StaadState, c: StaadCase, st: Statement, physical: boolean): boolean {
  const { ids, rest } = readList(st.w);
  const at = `${st.line}`;
  const kind = rest[0], dir = rest[1] ?? '';
  if (!ids.length || !kind || !/^(G|P)?[XYZ]$/.test(dir)) return false;
  const v = rest.slice(2).filter(isNum).map(Number);
  const F = s.F, L = s.L;
  const frame = dir.startsWith('G') ? 'global' : dir.startsWith('P') ? 'projected' : 'local';
  const along = (value: number): Vec3 => (frame === 'local' ? localVector(dir as 'X', value) : toStabileo(scaled(AXIS(dir), value), s.zUp));
  const loads: Array<{ line?: { w1: number; w2: number; a?: number; b?: number }; point?: { p: number; a?: number; moment: boolean } }> = [];
  switch (kind) {
    case 'UNI': case 'UNIFORM':
      loads.push({ line: { w1: v[0]! * F / L, w2: v[0]! * F / L, a: v[1] !== undefined ? v[1] * L : undefined, b: v[2] !== undefined ? v[2] * L : undefined } });
      if (v[3]) s.f.approximated('staad.loadEccentricity', {}, at, st.raw);
      break;
    case 'TRAP': case 'TRAPEZOIDAL':
      loads.push({ line: { w1: (v[0] ?? 0) * F / L, w2: (v[1] ?? v[0] ?? 0) * F / L, a: v[2] !== undefined ? v[2] * L : undefined, b: v[3] !== undefined ? v[3] * L : undefined } });
      break;
    case 'LIN': case 'LINEAR':
      if (v.length >= 3 && !v[0] && !v[1]) {
        loads.push({ line: { w1: 0, w2: v[2]! * F / L, a: 0, b: -0.5 } }, { line: { w1: v[2]! * F / L, w2: 0, a: -0.5, b: -1 } });
      } else loads.push({ line: { w1: (v[0] ?? 0) * F / L, w2: (v[1] ?? 0) * F / L } });
      break;
    case 'CON': case 'CONC': case 'CONCENTRATED':
      loads.push({ point: { p: (v[0] ?? 0) * F, a: v[1] !== undefined ? v[1] * L : undefined, moment: false } });
      if (v[2]) s.f.approximated('staad.loadEccentricity', {}, at, st.raw);
      break;
    case 'CMOM':
      loads.push({ point: { p: (v[0] ?? 0) * F * L, a: v[1] !== undefined ? v[1] * L : undefined, moment: true } });
      break;
    default:
      s.f.skipped('staad.memberLoadKind', { kind, load: c.title }, at, st.raw);
      return true;
  }
  if (frame === 'projected' && loads.some((l) => l.point)) return false;
  for (const id of ids) {
    const pieces = physical ? chain(s, id) : (() => { const length = memberLength(s, id); return length === null ? null : [{ id, start: 0, length, reversed: false }]; })();
    if (!pieces) { s.f.skipped(physical ? 'staad.unknownPmember' : 'staad.unknownMember', {}, `${at}: ${id}`); continue; }
    const total = pieces.reduce((t, p) => t + p.length, 0);
    for (const l of loads) {
      if (l.line) {
        const a = l.line.a === undefined ? 0 : l.line.a < 0 ? -l.line.a * total : l.line.a;
        const b = l.line.b === undefined ? total : l.line.b < 0 ? -l.line.b * total : l.line.b;
        for (const p of pieces) {
          const s0 = Math.max(a, p.start), s1 = Math.min(b, p.start + p.length);
          if (s1 - s0 <= 1e-9) continue;
          const wAt = (x: number) => (b - a > 1e-12 ? l.line!.w1 + ((l.line!.w2 - l.line!.w1) * (x - a)) / (b - a) : l.line!.w1);
          let la = s0 - p.start, lb = s1 - p.start, w1 = wAt(s0), w2 = wAt(s1);
          if (p.reversed) [la, lb, w1, w2] = [p.length - lb, p.length - la, w2, w1];
          const full = la < 1e-9 && Math.abs(lb - p.length) < 1e-9;
          const flip = p.reversed && frame === 'local';
          if (flip) s.f.approximated('staad.reversedPiece', {}, `${at}: ${p.id}`);
          c.loads.push({ kind: 'line', member: p.id, frame, q1: along(w1), q2: along(w2), ...(full ? {} : { a: la, b: lb }) } as RawLoad);
        }
      } else if (l.point) {
        const x = l.point.a ?? total / 2;
        const p = pieces.find((q) => x >= q.start - 1e-9 && x <= q.start + q.length + 1e-9);
        if (!p) { s.f.skipped('staad.pointOutside', {}, `${at}: ${id}`, st.raw); continue; }
        const local = p.reversed ? p.length - (x - p.start) : x - p.start;
        const vec = along(l.point.p);
        const pframe = frame === 'projected' ? 'global' : frame;
        c.loads.push(l.point.moment
          ? { kind: 'point', member: p.id, frame: pframe, p: [0, 0, 0], m: vec, a: local }
          : { kind: 'point', member: p.id, frame: pframe, p: vec, a: local });
      }
    }
  }
  return true;
}

function readElementLoad(s: StaadState, c: StaadCase, st: Statement): boolean {
  const { ids, all, rest } = readList(st.w);
  const at = `${st.line}`;
  if (rest[0] !== 'PR' && rest[0] !== 'PRESSURE') {
    s.f.skipped('staad.elementLoadKind', { kind: rest[0] ?? '', load: c.title }, at, st.raw);
    return true;
  }
  let k = 1;
  let frame: 'local' | 'global' | 'projected' = 'local';
  let dir: Vec3 | undefined;
  if (/^(G|P|L)[XYZ]$/.test(rest[1] ?? '')) {
    const d = rest[1]!;
    if (d[0] !== 'L') { frame = d[0] === 'G' ? 'global' : 'projected'; dir = toStabileo(AXIS(d), s.zUp); }
    else if (d !== 'LZ') { s.f.skipped('staad.elementLoadKind', { kind: d, load: c.title }, at, st.raw); return true; }
    k = 2;
  }
  const v = rest.slice(k).filter(isNum).map(Number);
  if (!v.length) return false;
  if (v.length > 1) s.f.approximated('staad.partialPressure', {}, at, st.raw);
  const q = (v[0]! * s.F) / (s.L * s.L);
  for (const shell of all ? [...s.shells.keys()] : ids) c.loads.push({ kind: 'pressure', shell, frame, q, ...(dir ? { dir } : {}) });
  return true;
}

function readTemperature(s: StaadState, c: StaadCase, st: Statement): boolean {
  const { ids, all, rest } = readList(st.w);
  if (rest[0] !== 'TEMP') {
    s.f.skipped('staad.loadKind', { kind: st.raw, load: c.title }, `${st.line}`);
    return true;
  }
  const deg = s.imperial ? 1 / 1.8 : 1;
  const v = rest.slice(1).filter(isNum).map((x) => Number(x) * deg);
  if (!v.length) return false;
  for (const member of all ? [...s.members.keys()] : ids) {
    if (!s.members.has(member)) continue;
    c.loads.push({ kind: 'temperature', member, dt: v[0]!, ...(v[1] ? { dtz: -v[1] } : {}), ...(v[2] ? { dty: v[2] } : {}) });
  }
  return true;
}
