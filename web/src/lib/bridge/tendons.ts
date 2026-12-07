/**
 * Post-tensioning tendons of a cast-in-place deck (box or slab), CIRSOC 802 5.9.5.
 *
 * The profile is a list of points along the bridge, anchors at the ends, low points in the spans
 * and high points over the piers, joined by parabolas with their vertex at the low point (at the
 * high point only between it and an anchor), so the tendon reaches a pier sloped from both sides.
 * The force after stressing follows friction and wobble, P = Pj·e^−(μα + Kx) (5.9.5.2.2b), from
 * one end or both, then the wedge set's draw-in back to where the two curves cross; elastic
 * shortening is (N − 1)/2N · Ep/Eci · fcgp (5.9.5.2.3b) and the long-term loss a stated lump.
 *
 * What the tendon does to the deck goes into the model as nodal forces: at every node of a design
 * line, the pull of the two tendon segments meeting there (P·d of the segment ahead less that of
 * the one behind) at the tendon's height, carried to the line's axis with its moment. The set is
 * self-equilibrated, so the analysis returns the concrete's forces with the secondary moments of
 * a continuous deck.
 */
import type { BridgeSpec } from './spec';

export interface TendonPoint { s: number; y: number; kind: 'end' | 'low' | 'high' }

export interface TendonSpec {
  /** Tendons over the whole deck width, strands in each, and the strand diameter (mm). */
  count: number; strands: number; strand: number;
  fpu: number;
  /** Stress at the jack over fpu (Tabla 5.9.3-1: before seating up to 0.90 fpy). */
  jack: number;
  mu: number; k: number;
  /** Wedge draw-in, mm. */
  set: number;
  ends: 'start' | 'both';
  /** Long-term loss (creep, shrinkage, relaxation), MPa. */
  longTerm: number;
  profile: TendonPoint[];
}

export const EP_PT = 197_000;
const A_STRAND: Record<string, number> = { '12.7': 98.7e-6, '15.2': 140e-6 };

export function tendonArea(t: TendonSpec): number {
  return t.count * t.strands * (A_STRAND[String(t.strand)] ?? 140e-6);
}

/** A profile for the deck: anchored at the centroid at the abutments, low (a fifth of the depth up) at 0.4 of an end span and 0.5 of an inner one, high over the piers. */
export function defaultProfile(spec: BridgeSpec, depth: number, yc: number): TendonPoint[] {
  const cover = Math.min(0.15, depth * 0.12);
  const r = (v: number) => Math.round(v * 1000) / 1000;
  yc = r(yc);
  const out: TendonPoint[] = [{ s: 0, y: yc, kind: 'end' }];
  let s = 0;
  spec.spans.forEach((L, i) => {
    const f = spec.spans.length === 1 ? 0.5 : i === 0 ? 0.4 : i === spec.spans.length - 1 ? 0.6 : 0.5;
    out.push({ s: s + f * L, y: r(Math.max(cover, 0.2 * depth)), kind: 'low' });
    s += L;
    out.push({ s, y: i === spec.spans.length - 1 ? yc : depth - cover, kind: i === spec.spans.length - 1 ? 'end' : 'high' });
  });
  return out;
}

export function defaultTendons(spec: BridgeSpec, depth: number, yc: number): TendonSpec {
  return { count: 0, strands: 12, strand: 15.2, fpu: 1860, jack: 0.75, mu: 0.2, k: 0.0007, set: 6, ends: 'both', longTerm: 140, profile: defaultProfile(spec, depth, yc) };
}

/** Height of the tendon above the soffit at `s`: parabolas with their vertex at the low and high points, straight between two ends. */
export function tendonHeight(p: TendonPoint[], s: number): number {
  if (p.length === 0) return 0;
  if (s <= p[0]!.s) return p[0]!.y;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i]!, b = p[i + 1]!;
    if (s > b.s && i < p.length - 2) continue;
    const span = Math.max(1e-9, b.s - a.s), u = Math.min(1, Math.max(0, (s - a.s) / span));
    const atA = a.kind === 'low' || (b.kind !== 'low' && a.kind === 'high');
    const atB = !atA && b.kind !== 'end';
    if (atA) return a.y + (b.y - a.y) * u * u;
    if (atB) return b.y + (a.y - b.y) * (1 - u) * (1 - u);
    return a.y + (b.y - a.y) * u;
  }
  return p[p.length - 1]!.y;
}

export interface TendonForce { s: number[]; stressed: number[]; transfer: number[]; final: number[]; es: number; setLength: number }

/**
 * The tendon's force along `s` (kN): after friction and the wedge set at stressing, after elastic
 * shortening at transfer, and after all losses. `fcgp`: concrete stress at the tendons' centroid
 * from the prestress alone, MPa per kN of tendon force, for the elastic shortening.
 */
export function tendonForce(t: TendonSpec, s: number[], fcgpPerKN: number, eci: number): TendonForce {
  const aps = tendonArea(t), fpj = t.jack * t.fpu;
  const n = s.length;
  const slope = (i: number) => {
    const a = s[Math.max(0, i - 1)]!, b = s[Math.min(n - 1, i + 1)]!;
    return (tendonHeight(t.profile, b) - tendonHeight(t.profile, a)) / Math.max(1e-9, b - a);
  };
  const angle = new Float64Array(n);
  for (let i = 1; i < n; i++) angle[i] = angle[i - 1]! + Math.abs(Math.atan(slope(i)) - Math.atan(slope(i - 1)));
  const fromStart = s.map((x, i) => fpj * Math.exp(-(t.mu * angle[i]! + t.k * (x - s[0]!))));
  const fromEnd = s.map((x, i) => fpj * Math.exp(-(t.mu * (angle[n - 1]! - angle[i]!) + t.k * (s[n - 1]! - x))));
  const seated = (f: number[], reverse: boolean) => {
    const g = reverse ? [...f].reverse() : f, xs = reverse ? s.map((x) => s[n - 1]! - x).reverse() : s.map((x) => x - s[0]!);
    const target = (t.set / 1000) * EP_PT;
    const areaTo = (j: number) => {
      let area = 0;
      for (let i = 0; i < j; i++) area += (xs[i + 1]! - xs[i]!) * ((g[i]! + g[i + 1]!) - 2 * g[j]!);
      return area;
    };
    let k = 0;
    while (k < n - 1 && areaTo(k) < target) k++;
    const pivot = g[k]!;
    const out = g.map((v, i) => (i <= k ? Math.min(v, 2 * pivot - v) : v));
    return { stress: reverse ? out.reverse() : out, length: xs[k]! };
  };
  const a = seated(fromStart, false);
  let stress = a.stress, setLength = a.length;
  if (t.ends === 'both') {
    const b = seated(fromEnd, true);
    stress = stress.map((v, i) => Math.max(v, b.stress[i]!));
    setLength = Math.max(setLength, b.length);
  }
  const mean = stress.reduce((m, v) => m + v, 0) / n;
  const N = Math.max(1, t.count);
  const es = ((N - 1) / (2 * N)) * (EP_PT / eci) * fcgpPerKN * mean * aps * 1000;
  return {
    s, setLength, es,
    stressed: stress.map((f) => f * aps * 1000),
    transfer: stress.map((f) => (f - es) * aps * 1000),
    final: stress.map((f) => (f - es - t.longTerm) * aps * 1000),
  };
}

/**
 * Each jack's elongation at the stressing force before the wedges seat, m: the stress the friction
 * leaves along the tendon (μ·α + k·x from that end), integrated over the length that jack pulls
 * (the whole tendon from one end, half of it from each when both ends are stressed), over Ep.
 */
export function jackElongation(t: TendonSpec, s: number[]): { start: number; end: number | null } {
  const n = s.length, fpj = t.jack * t.fpu;
  const angle = new Float64Array(n);
  const slope = (i: number) => {
    const a = s[Math.max(0, i - 1)]!, b = s[Math.min(n - 1, i + 1)]!;
    return (tendonHeight(t.profile, b) - tendonHeight(t.profile, a)) / Math.max(1e-9, b - a);
  };
  for (let i = 1; i < n; i++) angle[i] = angle[i - 1]! + Math.abs(Math.atan(slope(i)) - Math.atan(slope(i - 1)));
  const mid = t.ends === 'both' ? (s[0]! + s[n - 1]!) / 2 : s[n - 1]!;
  let start = 0, end = 0;
  for (let i = 0; i < n - 1; i++) {
    const dx = s[i + 1]! - s[i]!, xm = (s[i]! + s[i + 1]!) / 2, am = (angle[i]! + angle[i + 1]!) / 2;
    if (xm <= mid) start += fpj * Math.exp(-(t.mu * am + t.k * (xm - s[0]!))) * dx;
    else end += fpj * Math.exp(-(t.mu * (angle[n - 1]! - am) + t.k * (s[n - 1]! - xm))) * dx;
  }
  return { start: start / EP_PT, end: t.ends === 'both' ? end / EP_PT : null };
}

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export interface NodalWrench { node: number; f: V3; m: V3 }

/**
 * The tendon's pull on the deck at each node of a line: `axis` the line's nodes along the bridge,
 * `drop` how far below each node the tendon runs (axis height less tendon height), `force` the
 * tendon force there (kN, tension positive). Self-equilibrated.
 */
export function tendonWrenches(nodes: number[], axis: V3[], drop: number[], force: number[]): NodalWrench[] {
  const pts = axis.map((p, i): V3 => [p[0], p[1], p[2] - drop[i]!]);
  const n = nodes.length;
  const seg = Array.from({ length: n - 1 }, (_, k) => ({ d: unit(sub(pts[k + 1]!, pts[k]!)), P: (force[k]! + force[k + 1]!) / 2 }));
  return nodes.map((node, i) => {
    const ahead = seg[i], behind = seg[i - 1];
    const f: V3 = [0, 0, 0];
    if (ahead) for (let c = 0; c < 3; c++) f[c] += ahead.P * ahead.d[c]!;
    if (behind) for (let c = 0; c < 3; c++) f[c] -= behind.P * behind.d[c]!;
    const r: V3 = [0, 0, -drop[i]!];
    return { node, f, m: cross(r, f) };
  });
}
