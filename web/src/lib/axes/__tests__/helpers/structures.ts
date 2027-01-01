/** Random space structures and what a rotation does to them, worked out here and not by the app. */
import { modelStore } from '../../../store';
import type { DistributedLoad3D, Element, NodalLoad3D, PointLoadOnElement3D } from '../../../store/model.svelte';
import type { AnalysisResults3D, ElementForces3D } from '../../../engine/types-3d';
import { buildRandom, Rng } from '../../../engine/__tests__/helpers/random-models-3d';

export type V = [number, number, number];
export type M = [V, V, V];

export const add = (a: readonly number[], b: readonly number[], k = 1): V => [a[0]! + k * b[0]!, a[1]! + k * b[1]!, a[2]! + k * b[2]!];
export const scale = (a: readonly number[], k: number): V => [a[0]! * k, a[1]! * k, a[2]! * k];
export const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
export const cross = (a: readonly number[], b: readonly number[]): V => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
export const norm = (a: readonly number[]) => Math.hypot(...a);
export const on = (A: M, v: readonly number[]): V => [dot(A[0], v), dot(A[1], v), dot(A[2], v)];
const unit = (a: V): V => scale(a, 1 / norm(a));

/** A turn by `angle` about `axis`. */
export function rotation(axis: V, angle: number): M {
  const [x, y, z] = unit(axis), c = Math.cos(angle), s = Math.sin(angle), k = 1 - c;
  return [[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]];
}
export const anyRotation = (r: Rng): M => rotation([r.uni(-1, 1), r.uni(-1, 1), r.uni(0.05, 1)], r.uni(0.1, 2 * Math.PI - 0.1));

/** The 24 turns that take global axes onto global axes. */
export const QUARTER_TURNS: readonly M[] = (() => {
  const axes: V[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  return axes.flatMap((a) => axes.filter((b) => dot(a, b) === 0).map((b) => [a, b, cross(a, b).map((x) => x + 0) as V] as M));
})();

export const place = (id: number): V => { const n = modelStore.nodes.get(id)!; return [n.x, n.y, n.z ?? 0]; };

/** A member's axes without the app: z as high as it can go (along X on a vertical member) or y as stated, then turned by its roll. */
export function axesOf(e: Element): { ex: V; ey: V; ez: V; L: number } {
  const d = add(place(e.nodeJ), place(e.nodeI), -1), L = norm(d), ex = scale(d, 1 / L);
  let ey: V;
  if (e.localYx !== undefined) ey = unit(add([e.localYx, e.localYy!, e.localYz!], ex, -dot(ex, [e.localYx, e.localYy!, e.localYz!])));
  else {
    const up: V = Math.abs(ex[2]) > 0.999 ? [1, 0, 0] : [0, 0, 1];
    ey = cross(unit(add(up, ex, -dot(up, ex))), ex);
  }
  const ez = cross(ex, ey), t = (((e.rollAngle ?? 0) + (modelStore.sections.get(e.sectionId)?.rotation ?? 0)) * Math.PI) / 180;
  return { ex, ey: add(scale(ey, Math.cos(t)), ez, Math.sin(t)), ez: add(scale(ez, Math.cos(t)), ey, -Math.sin(t)), L };
}

/** A member's own offsets as global vectors. */
export function offsetsOf(e: Element): { i: V; j: V } {
  const { ex, ey, ez } = axesOf(e);
  const at = (v?: { x: number; y: number; z: number }): V => (!v ? [0, 0, 0] : e.offset!.frame === 'global' ? [v.x, v.y, v.z] : add(add(scale(ex, v.x), ey, v.y), ez, v.z));
  return { i: at(e.offset?.i), j: at(e.offset?.j) };
}

/** Loads of every kind on the members of a random structure, in their own axes and in the global ones. */
export function loadMembers(r: Rng, opts: { projected?: boolean; thermal?: boolean } = {}): void {
  const q = () => r.uni(-6, 6);
  for (const e of [...modelStore.elements.values()]) {
    if (e.type !== 'frame' || !r.chance(0.35)) continue;
    const { L } = axesOf(e), frame = r.pick(opts.projected ? (['local', 'global', 'projected'] as const) : (['local', 'global'] as const));
    if (r.chance(0.6)) {
      const partial = r.chance(0.5);
      modelStore.addDistributedLoad3D(e.id, q(), q(), q(), q(), partial ? r.uni(0.05, 0.4) * L : undefined, partial ? r.uni(0.6, 0.95) * L : undefined, 1, { frame, qXI: q(), qXJ: q() });
    } else {
      modelStore.addPointLoadOnElement3D(e.id, r.uni(0.1, 0.9) * L, q(), q(), 1, { px: q(), mx: q() / 4, my: q() / 4, mz: q() / 4, frame: frame === 'local' ? 'local' : 'global' });
    }
    if (opts.thermal && r.chance(0.3)) modelStore.addThermalLoad(e.id, r.uni(-20, 20), 0, 1);
  }
}

export function structure(family: string, seed: number, more?: (r: Rng) => void): void {
  buildRandom(family, seed);
  more?.(new Rng(seed * 104729 + 17));
}

type Turnable = { type: string; data: unknown };
const turnedLoad = (Q: M) => (l: Turnable): Turnable => {
  if (l.type === 'nodal3d') {
    const d = l.data as NodalLoad3D, [fx, fy, fz] = on(Q, [d.fx, d.fy, d.fz]), [mx, my, mz] = on(Q, [d.mx, d.my, d.mz]);
    return { ...l, data: { ...d, fx, fy, fz, mx, my, mz } };
  }
  if (l.type === 'distributed3d' && (l.data as DistributedLoad3D).frame === 'global') {
    const d = l.data as DistributedLoad3D, I = on(Q, [d.qXI ?? 0, d.qYI, d.qZI]), J = on(Q, [d.qXJ ?? 0, d.qYJ, d.qZJ]);
    return { ...l, data: { ...d, qXI: I[0], qYI: I[1], qZI: I[2], qXJ: J[0], qYJ: J[1], qZJ: J[2] } };
  }
  if (l.type === 'distributed3d' && (l.data as DistributedLoad3D).frame === 'projected') {
    const d = l.data as DistributedLoad3D, I = on(Q, [d.qXI ?? 0, d.qYI, d.qZI]), J = on(Q, [d.qXJ ?? 0, d.qYJ, d.qZJ]);
    return { ...l, data: { ...d, qXI: I[0], qYI: I[1], qZI: I[2], qXJ: J[0], qYJ: J[1], qZJ: J[2] } };
  }
  if (l.type === 'pointOnElement3d' && (l.data as PointLoadOnElement3D).frame === 'global') {
    const d = l.data as PointLoadOnElement3D, p = on(Q, [d.px ?? 0, d.py, d.pz]), m = on(Q, [d.mx ?? 0, d.my ?? 0, d.mz ?? 0]);
    return { ...l, data: { ...d, px: p[0], py: p[1], pz: p[2], mx: m[0], my: m[1], mz: m[2] } };
  }
  return l;
};

/** The whole structure turned as one body: nodes, members' own axes, offsets, loads stated in global axes and supports. */
export function turnModel(Q: M): void {
  const members = [...modelStore.elements.values()].map((e) => ({ e, ey: e.localYx !== undefined ? ([e.localYx, e.localYy!, e.localYz!] as V) : axesOf({ ...e, rollAngle: 0, sectionId: -1 }).ey }));
  const quarter = Q.every((row) => row.filter((x) => x === 0).length === 2);
  const onto = (k: number) => [0, 1, 2].find((j) => Math.abs(Q[j]![k]!) > 0.5)!;
  modelStore.batch(() => {
    for (const { e, ey } of members) {
      const y = on(Q, ey), turned = (v?: { x: number; y: number; z: number }) => { if (!v || e.offset!.frame !== 'global') return v; const [x, yy, z] = on(Q, [v.x, v.y, v.z]); return { x, y: yy, z }; };
      modelStore.updateElement(e.id, { localYx: y[0], localYy: y[1], localYz: y[2], ...(e.offset ? { offset: { ...e.offset, i: turned(e.offset.i), j: turned(e.offset.j) } } : {}) } as never);
    }
    for (const n of [...modelStore.nodes.values()]) { const [x, y, z] = on(Q, [n.x, n.y, n.z ?? 0]); modelStore.updateNode(n.id, x, y, z); }
    for (const s of [...modelStore.supports.values()]) {
      if (s.type === 'fixed3d' || s.type === 'pinned3d') continue;
      if (!quarter) throw new Error(`${s.type} has no turned form in global axes`);
      const held = { rollerXY: 'z', custom3d: '', spring3d: '' }[s.type as 'rollerXY']!;
      const was = [s.dofRestraints?.tx ?? held.includes('x'), s.dofRestraints?.ty ?? held.includes('y'), s.dofRestraints?.tz ?? held.includes('z'), s.dofRestraints?.rx ?? false, s.dofRestraints?.ry ?? false, s.dofRestraints?.rz ?? false];
      const k = [s.kx, s.ky, s.kz, s.krx, s.kry, s.krz], now = was.slice(), stiff = k.slice();
      for (let a = 0; a < 3; a++) for (const b of [0, 3]) { now[onto(a) + b] = was[a + b]!; stiff[onto(a) + b] = k[a + b]; }
      modelStore.addSupport(s.nodeId, s.type === 'spring3d' ? 'spring3d' : 'custom3d', { kx: stiff[0], ky: stiff[1], kz: stiff[2], krx: stiff[3], kry: stiff[4], krz: stiff[5] },
        s.type === 'spring3d' ? undefined : { dofRestraints: { tx: now[0]!, ty: now[1]!, tz: now[2]!, rx: now[3]!, ry: now[4]!, rz: now[5]! } });
    }
    modelStore.replaceLoads(modelStore.loads.map((l) => turnedLoad(Q)(l as Turnable)) as never);
  });
}

export function solved(leftHand = false): AnalysisResults3D | string {
  const r = modelStore.solve3D(false, leftHand);
  return r ?? 'nothing to solve';
}

export const ENDS = ['nStart', 'nEnd', 'vyStart', 'vyEnd', 'vzStart', 'vzEnd', 'mxStart', 'mxEnd', 'myStart', 'myEnd', 'mzStart', 'mzEnd'] as const;
export type EndForce = (typeof ENDS)[number];

const largest = (xs: Iterable<number>) => { let m = 0; for (const x of xs) m = Math.max(m, Math.abs(x)); return m; };
const isMoment = (k: EndForce) => k[0] === 'm';

/** The largest difference between two answers, each kind of quantity against its own largest value; the first one turned (or reflected) by `Q`, the second's ends read through `ends`, and only their `sizes` compared if asked. */
export function difference(
  a: AnalysisResults3D, b: AnalysisResults3D,
  read: { Q?: M; ends?: (f: ElementForces3D) => Partial<Record<EndForce, number>>; sizes?: boolean } = {},
): number {
  const Q = read.Q ?? ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as M), hand = Math.sign(dot(Q[0], cross(Q[1], Q[2]))), size1 = (v: number) => (read.sizes ? Math.abs(v) : v), pairs: Record<string, Array<[number, number]>> = { u: [], r: [], F: [], M: [], n: [], m: [] };
  const vectors = (kind: string, x: V, y: V) => on(Q, x).forEach((v, k) => pairs[kind]!.push([v, y[k]!]));
  const at = new Map(b.displacements.map((d) => [d.nodeId, d])), held = new Map(b.reactions.map((d) => [d.nodeId, d])), own = new Map(b.elementForces.map((f) => [f.elementId, f]));
  for (const d of a.displacements) { const o = at.get(d.nodeId)!; vectors('u', [d.ux, d.uy, d.uz], [o.ux, o.uy, o.uz]); vectors('r', scale([d.rx, d.ry, d.rz], hand), [o.rx, o.ry, o.rz]); }
  for (const d of a.reactions) { const o = held.get(d.nodeId)!; vectors('F', [d.fx, d.fy, d.fz], [o.fx, o.fy, o.fz]); vectors('M', scale([d.mx, d.my, d.mz], hand), [o.mx, o.my, o.mz]); }
  for (const f of a.elementForces) { const o = own.get(f.elementId)!, seen = read.ends?.(o) ?? o; for (const k of ENDS) pairs[isMoment(k) ? 'm' : 'n']!.push([size1(f[k]), size1(seen[k]!)]); }
  const forces = largest([...pairs.F!, ...pairs.n!].flat()), moments = largest([...pairs.M!, ...pairs.m!].flat()), u = largest(pairs.u!.flat()), rot = largest(pairs.r!.flat());
  const size: Record<string, number> = { u, r: rot, F: forces, M: moments, n: forces, m: moments };
  return Math.max(0, ...Object.entries(pairs).map(([kind, list]) => (size[kind]! > 0 ? largest(list.map(([x, y]) => x - y)) / size[kind]! : 0)));
}

export interface Pull { at: V; f: V; m: V }

/** A member's own line: its nodes, moved by its offsets. */
export function lineOf(e: Element): { a: V; b: V; ex: V; ey: V; ez: V; L: number; armI: V; armJ: V } {
  const off = offsetsOf(e), a = add(place(e.nodeI), off.i), b = add(place(e.nodeJ), off.j), d = add(b, a, -1), L = norm(d);
  const base = axesOf({ ...e, rollAngle: 0, sectionId: -1 });
  const stated = e.localYx !== undefined ? ([e.localYx, e.localYy!, e.localYz!] as V) : base.ey;
  const ex = scale(d, 1 / L), y0 = unit(add(stated, ex, -dot(ex, stated))), z0 = cross(ex, y0);
  const t = (((e.rollAngle ?? 0) + (modelStore.sections.get(e.sectionId)?.rotation ?? 0)) * Math.PI) / 180;
  return { a, b, ex, ey: add(scale(y0, Math.cos(t)), z0, Math.sin(t)), ez: add(scale(z0, Math.cos(t)), y0, -Math.sin(t)), L, armI: off.i, armJ: off.j };
}

/** What the loads on a member pull on it, from their definition: a line load as two forces (Gauss points, exact for a linear one). */
export function pullsOn(e: Element): Pull[] {
  const { a, ex, ey, ez, L } = lineOf(e), out: Pull[] = [];
  const own = (x: number, y: number, z: number): V => add(add(scale(ex, x), ey, y), ez, z);
  for (const l of modelStore.loads) {
    if (l.type === 'distributed3d' && l.data.elementId === e.id) {
      const d = l.data, from = d.a ?? 0, span = (d.b ?? L) - from;
      const as = (x: number, y: number, z: number): V => (d.frame === 'global' ? [x, y, z]
        : d.frame === 'projected' ? [x * Math.hypot(ex[1], ex[2]), y * Math.hypot(ex[0], ex[2]), z * Math.hypot(ex[0], ex[1])] : own(x, y, z));
      const I = as(d.qXI ?? 0, d.qYI, d.qZI), J = as(d.qXJ ?? 0, d.qYJ, d.qZJ);
      for (const g of [-1, 1]) {
        const s = (g / Math.sqrt(3) + 1) / 2;
        out.push({ at: add(a, ex, from + s * span), f: scale(add(I, add(J, I, -1), s), span / 2), m: [0, 0, 0] });
      }
    } else if (l.type === 'pointOnElement3d' && l.data.elementId === e.id) {
      const d = l.data, as = (x: number, y: number, z: number): V => (d.frame === 'global' ? [x, y, z] : own(x, y, z));
      out.push({ at: add(a, ex, d.a), f: as(d.px ?? 0, d.py, d.pz), m: as(d.mx ?? 0, d.my ?? 0, d.mz ?? 0) });
    }
  }
  return out;
}

/** What the rest of the structure does to a member at each end, from its end forces. */
export function endsOf(e: Element, f: ElementForces3D): { i: Pull; j: Pull } {
  const { a, b, ex, ey, ez } = lineOf(e), own = (x: number, y: number, z: number): V => add(add(scale(ex, x), ey, y), ez, z);
  return {
    i: { at: a, f: own(-f.nStart, f.vyStart, f.vzStart), m: own(f.mxStart, f.myStart, f.mzStart) },
    j: { at: b, f: own(f.nEnd, -f.vyEnd, -f.vzEnd), m: own(-f.mxEnd, -f.myEnd, -f.mzEnd) },
  };
}

export const nodalPulls = (): Array<Pull & { nodeId: number }> => modelStore.loads.flatMap((l) => (l.type === 'nodal3d'
  ? [{ nodeId: l.data.nodeId, at: place(l.data.nodeId), f: [l.data.fx, l.data.fy, l.data.fz] as V, m: [l.data.mx, l.data.my, l.data.mz] as V }] : []));

/** What is left of a set of pulls about a point, against what they add up to without their signs. */
export function unbalanced(pulls: readonly Pull[], about: V): number {
  let f: V = [0, 0, 0], m: V = [0, 0, 0], F = 0, M = 0;
  for (const p of pulls) {
    const arm = add(p.at, about, -1), turn = cross(arm, p.f);
    f = add(f, p.f); m = add(add(m, p.m), turn); F += norm(p.f); M += norm(p.m) + norm(arm) * norm(p.f);
  }
  return Math.max(F > 0 ? norm(f) / F : 0, M > 0 ? norm(m) / M : 0);
}
