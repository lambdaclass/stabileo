/**
 * Box girder bridges as a spine: one member line at the deck along the box's axis, offset down to
 * its centroid, straight or on a circle in plan. The road loads stand on it as nodal forces and the
 * torques of their offsets from the axis; the HL-93 placings and the combinations are those of
 * `bridges.ts`. A tendon follows a parabola in each span, as the equivalent loads of `prestress3d`.
 */
import { Model, concrete } from './model';
import { TWO_LANES, combinations, bridgeSettings } from './bridges';

export interface Box { top: number; bottom: number; depth: number; tTop: number; tBottom: number; tWeb: number }

/** A single-cell box's properties, its webs vertical at the bottom slab's edges, and its centroid below the top slab's middle. */
export function boxProps(b: Box): { a: number; iy: number; iz: number; j: number; below: number } {
  const hw = b.depth - b.tTop - b.tBottom;
  const parts = [
    { a: b.top * b.tTop, z: b.depth - b.tTop / 2, i: (b.top * b.tTop ** 3) / 12, iz: (b.tTop * b.top ** 3) / 12 },
    { a: b.bottom * b.tBottom, z: b.tBottom / 2, i: (b.bottom * b.tBottom ** 3) / 12, iz: (b.tBottom * b.bottom ** 3) / 12 },
    { a: 2 * b.tWeb * hw, z: b.tBottom + hw / 2, i: (2 * b.tWeb * hw ** 3) / 12, iz: 2 * ((hw * b.tWeb ** 3) / 12 + hw * b.tWeb * ((b.bottom - b.tWeb) / 2) ** 2) },
  ];
  const a = parts.reduce((s, p) => s + p.a, 0), zc = parts.reduce((s, p) => s + p.a * p.z, 0) / a;
  const iy = parts.reduce((s, p) => s + p.i + p.a * (p.z - zc) ** 2, 0), iz = parts.reduce((s, p) => s + p.iz, 0);
  const bm = b.bottom - b.tWeb, hm = b.depth - (b.tTop + b.tBottom) / 2;
  const j = (4 * (bm * hm) ** 2) / (bm / b.tTop + bm / b.tBottom + (2 * hm) / b.tWeb);
  return { a, iy, iz, j, below: b.depth - b.tTop / 2 - zc };
}

export interface Spine {
  spans: number[];
  dx: number;
  /** Radius in plan; straight when absent. */
  radius?: number;
  /** The box at arc length s. */
  box: (s: number) => Box;
  /** Piers built into the box, their height and section, instead of bearings on them. */
  piers?: { height: number; b: number; h: number };
  /** A tendon: force after losses, kN, and its eccentricity below the centroid at arc length s, m. */
  tendon?: { force: number; e: (s: number, depth: number, below: number) => number; pretensioned?: boolean };
  /** A deck section other than a box, its centroid `below` the slab's middle. */
  section?: { name: string; a: number; iy: number; iz: number; j: number; below: number; depth: number };
  /** Every combination solved by P-Delta. */
  pdelta?: boolean;
  /** Arc lengths where the deck is cast into a pylon and has no bearing. */
  castInto?: number[];
  /** Ends built into abutments on piles hinged at their heads, in place of bearings, and a uniform temperature of ± `temperature` °C. */
  integral?: { piles: number[]; pile: string; length: number; k: number; cap: string; temperature: number };
}

export function spineBridge(m: Model, o: Spine) {
  const hc = m.material('Hormigón H-40', concrete(40));
  const L = o.spans.reduce((a, b) => a + b, 0), n = Math.round(L / o.dx);
  const supports = o.spans.reduce<number[]>((xs, s) => [...xs, xs[xs.length - 1]! + s], [0]);
  const theta = (s: number) => (o.radius ? s / o.radius : 0);
  const at = (s: number) => (o.radius ? { x: o.radius * Math.sin(s / o.radius), y: o.radius * (1 - Math.cos(s / o.radius)) } : { x: s, y: 0 });
  const node = (s: number) => { const p = at(s); return m.node(p.x, p.y, 0); };
  const ss = Array.from({ length: n + 1 }, (_, k) => k * o.dx);
  const members: Array<{ id: number; s0: number; s1: number; depth: number; below: number }> = [];
  for (let k = 1; k <= n; k++) {
    const [s0, s1] = [ss[k - 1]!, ss[k]!];
    const b = o.box((s0 + s1) / 2), p = o.section ?? { ...boxProps(b), depth: b.depth };
    const sec = o.section ? m.declared(o.section.name, o.section) : m.declared(`Cajón ${(b.depth * 100).toFixed(0)}×${(b.top * 100).toFixed(0)}`, { a: p.a, iy: p.iy, iz: p.iz, j: p.j });
    const off = { frame: 'global', i: { x: 0, y: 0, z: -p.below }, j: { x: 0, y: 0, z: -p.below } };
    members.push({ id: m.member(node(s0), node(s1), sec, hc, { offset: off }), s0, s1, depth: p.depth, below: p.below });
  }
  if (o.integral) {
    const g = o.integral, steel = m.material('Acero F-24', { e: 200000, nu: 0.3, rho: 77, alpha: 1.2e-5, fy: 240, fu: 370, gradeId: 'iram-f24' });
    const cap = m.rect(g.cap, Number(/(\d+)×/.exec(g.cap)![1]) / 100, Number(/×(\d+)/.exec(g.cap)![1]) / 100), pile = m.profile(g.pile);
    for (const s of [0, L]) {
      const p = at(s), ys = [...g.piles].sort((a, b) => a - b);
      for (let k = 1; k < ys.length; k++) m.line({ x: p.x, y: ys[k - 1]!, z: 0 }, { x: p.x, y: ys[k]!, z: 0 }, cap, hc, 1);
      for (const y of ys) {
        const zs = Array.from({ length: Math.round(g.length / 2) + 1 }, (_, i) => -2 * i);
        for (let i = 1; i < zs.length; i++) m.member(m.node(p.x, y, zs[i - 1]!), m.node(p.x, y, zs[i]!), pile, steel, i === 1 ? { releaseI: { my: true, mz: true, t: false } } : {});
        for (const z of zs.slice(1, -1)) m.spring(m.node(p.x, y, z), { kx: g.k * 2, ky: g.k * 2 });
        m.support(m.node(p.x, y, zs[zs.length - 1]!), 'pinned3d');
      }
    }
  }
  supports.forEach((s, k) => {
    if (o.integral && (k === 0 || k === supports.length - 1)) return;
    if (o.castInto?.some((c) => Math.abs(c - s) < 1e-6)) return;
    const interior = k > 0 && k < supports.length - 1;
    if (o.piers && interior) {
      const p = at(s), base = m.node(p.x, p.y, -o.piers.height);
      m.support(base, 'fixed3d');
      m.member(base, node(s), m.rect(`C ${o.piers.b * 100}×${o.piers.h * 100}`, o.piers.b, o.piers.h), hc);
    } else m.bearing(node(s), { tx: k === 0 && !o.piers, ty: true, rx: true });
  });
  const DC = m.case('D', 'Cargas permanentes (DC)');
  const DW = m.case('D', 'Carpeta de rodamiento (DW)');
  const force = (c: number, s: number, y: number, kN: number) => {
    if (s < 0 || s > L) return;
    const k = Math.min(Math.floor(s / o.dx + 1e-9), n - 1), t = s / o.dx - k;
    for (const [kk, share] of [[k, 1 - t], [k + 1, t]] as const) {
      if (share < 1e-9) continue;
      const th = theta(kk * o.dx), F = kN * share;
      m.nodal(node(kk * o.dx), c, { fz: -F, mx: -F * y * Math.cos(th), my: -F * y * Math.sin(th) });
    }
  };
  for (const s of ss) {
    const w = (s === 0 || s === L ? 0.5 : 1) * o.dx;
    m.nodal(node(s), DC, { fz: -2 * 5 * w });
    m.nodal(node(s), DW, { fz: -1.1 * 7.2 * w });
  }
  const lane = (c: number, lanes: number[], from: number, to: number, factor: number) => {
    for (const s of ss) {
      if (s < from - 1e-9 || s > to + 1e-9) continue;
      const w = (Math.abs(s - from) < 1e-9 || Math.abs(s - to) < 1e-9 ? 0.5 : 1) * o.dx;
      for (const l of lanes) { const [y0, y1] = TWO_LANES.bands[l]!; force(c, s, (y0 + y1) / 2, 9.3 * w * factor); }
    }
  };
  const truck = (c: number, lanes: number[], axles: Array<[number, number]>, factor: number) => {
    for (const l of lanes) for (const [s, kN] of axles) for (const y of TWO_LANES.wheels[l]!) force(c, s, y, (kN / 2) * 1.33 * factor);
  };
  const longest = o.spans.indexOf(Math.max(...o.spans)), [a0, a1] = [supports[longest]!, supports[longest + 1]!], mid = (a0 + a1) / 2;
  const both = [0, 1];
  const centre = m.case('L', 'HL-93 a centro de luz');
  truck(centre, both, [[mid - 4.3, 145], [mid, 145], [mid + 4.3, 35]], 1); lane(centre, both, a0, a1, 1);
  const single = m.case('L', 'HL-93 a centro de luz, un carril');
  truck(single, [0], [[mid - 4.3, 145], [mid, 145], [mid + 4.3, 35]], 1.2); lane(single, [0], a0, a1, 1.2);
  const end = m.case('L', 'HL-93 junto al apoyo');
  truck(end, both, [[1, 145], [5.3, 145], [9.6, 35]], 1); lane(end, both, 0, supports[1]!, 1);
  const live = [centre, single, end];
  if (supports.length > 2) {
    const x = supports[1]!, support = m.case('L', 'HL-93 sobre el apoyo interior');
    for (const t of [x - 15, x + 15]) truck(support, both, [[t - 4.3, 145], [t, 145], [t + 4.3, 35]], 0.9);
    lane(support, both, 0, supports[2]!, 0.9);
    live.push(support);
  }
  let ps: number | undefined;
  if (o.tendon) {
    ps = m.case('D', o.tendon.pretensioned ? 'Pretensado (PS)' : 'Postesado (PS)');
    for (const mm of members) {
      const e = (s: number) => o.tendon!.e(s, mm.depth, mm.below);
      m.prestress(mm.id, ps, o.tendon.force, e(mm.s0), e((mm.s0 + mm.s1) / 2), e(mm.s1));
    }
  }
  combinations(m, DC, DW, live, 1.75, ps);
  if (o.integral) {
    const t = o.integral.temperature;
    const [up, down] = [m.case('T', `Temperatura +${t} °C`), m.case('T', `Temperatura −${t} °C`)];
    for (const mm of members) { m.temperature(mm.id, up, t); m.temperature(mm.id, down, -t); }
    const PS: Array<[number, number]> = ps ? [[ps, 1]] : [], tag = ps ? ' + PS' : '';
    for (const [T, sign] of [[up, '+'], [down, '−']] as const) live.forEach((L, k) => {
      m.combination(`1.25 DC + 1.50 DW + 1.75 LL${k + 1} + 0.50 TU${sign}${tag}`, [[DC, 1.25], [DW, 1.5], [L, 1.75], [T, 0.5], ...PS]);
      m.combination(`DC + DW + LL${k + 1} + 1.20 TU${sign}${tag}`, [[DC, 1], [DW, 1], [L, 1], [T, 1.2], ...PS]);
    });
  }
  bridgeSettings(m, DC, o.pdelta);
  return { supports, DC, node, length: L, hc };
}
