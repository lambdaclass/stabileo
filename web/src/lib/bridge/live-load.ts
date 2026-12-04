/**
 * The vehicular live load's extreme effects from influence surfaces (CIRSOC 801 3.6.1.3.1).
 *
 * A response's ordinates at the deck's nodes are spread over the deck by interpolation: across
 * between the two nearest columns of nodes, along each column between its stations. That is the
 * deck's surface sampled every `ds` along the axis and every `dt` across the roadway. On it, for
 * each place a 3.00 m loaded width can stand inside a 3.60 m design lane, the truck (its rear
 * spacing varied) or the tandem rolls in both directions with its wheels 0.60 m inside the lane,
 * and the lane load covers the parts of the lane where it adds. Lanes are then chosen across the
 * roadway, none overlapping, to give the largest sum for each number of loaded lanes, each sum
 * times its multiple presence factor. Two trucks 15 m apart at 90 % with 90 % of the lane load
 * stand in for negative moment and interior reactions.
 */
import { truckWithGap, type Axle, type LiveLoadCode } from './codes';

export interface DeckGrid {
  /** Columns of deck nodes from the left edge (largest t) to the right. */
  columns: Array<{ t: number; s: number[]; node: number[] }>;
  /** Columns of node indices into the response vectors. */
  roadLeft: number;
  roadRight: number;
  sidewalks: Array<[number, number]>;
}

export interface Sampling {
  ds: number; dt: number;
  s0: number; ns: number;
  t0: number; nt: number;
  /** For each surface sample (row-major by t), up to four node indices and their weights. */
  idx: Int32Array; w: Float64Array;
  walk: { idx: Int32Array; w: Float64Array; n: number; width: number };
}

const DT = 0.3;

function along(col: { s: number[] }, s: number): [number, number, number] | null {
  const a = col.s;
  if (a.length === 0 || s < a[0]! - 1e-9 || s > a[a.length - 1]! + 1e-9) return null;
  let lo = 0, hi = a.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m]! <= s) lo = m; else hi = m; }
  const span = a[hi]! - a[lo]!;
  const f = span > 1e-12 ? (s - a[lo]!) / span : 0;
  return [lo, hi, Math.min(1, Math.max(0, f))];
}

/** Interpolation weights of the deck surface onto the nodes; `index` maps a node id to its place in the response vectors. */
export function sampleDeck(grid: DeckGrid, index: Map<number, number>, ds: number): Sampling {
  const all = grid.columns.flatMap((c) => c.s);
  const s0 = Math.min(...all), s1 = Math.max(...all);
  const ns = Math.max(2, Math.ceil((s1 - s0) / ds) + 1);
  const step = (s1 - s0) / (ns - 1);
  const t0 = grid.roadRight;
  const nt = Math.max(1, Math.floor((grid.roadLeft - grid.roadRight) / DT + 1e-9) + 1);
  const fill = (ts: number[], nsamp: number) => {
    const idx = new Int32Array(ts.length * nsamp * 4).fill(-1), w = new Float64Array(ts.length * nsamp * 4);
    ts.forEach((t, j) => {
      let c = grid.columns.findIndex((col, k) => k < grid.columns.length - 1 && t <= col.t + 1e-9 && t >= grid.columns[k + 1]!.t - 1e-9);
      if (c < 0) c = t > grid.columns[0]!.t ? 0 : grid.columns.length - 2;
      const A = grid.columns[c]!, B = grid.columns[Math.min(c + 1, grid.columns.length - 1)]!;
      const wt = A === B || Math.abs(A.t - B.t) < 1e-12 ? 0 : Math.min(1, Math.max(0, (A.t - t) / (A.t - B.t)));
      for (let i = 0; i < nsamp; i++) {
        const s = s0 + i * step, base = (j * nsamp + i) * 4;
        const pa = along(A, s), pb = along(B, s);
        if (pa) { idx[base] = index.get(A.node[pa[0]]!) ?? -1; w[base] = (1 - wt) * (1 - pa[2]); idx[base + 1] = index.get(A.node[pa[1]]!) ?? -1; w[base + 1] = (1 - wt) * pa[2]; }
        if (pb) { idx[base + 2] = index.get(B.node[pb[0]]!) ?? -1; w[base + 2] = wt * (1 - pb[2]); idx[base + 3] = index.get(B.node[pb[1]]!) ?? -1; w[base + 3] = wt * pb[2]; }
      }
    });
    return { idx, w };
  };
  const main = fill(Array.from({ length: nt }, (_, j) => t0 + j * DT), ns);
  const walkT = grid.sidewalks.flatMap(([a, b]) => (b - a > 0.05 ? [a + (b - a) / 4, a + (3 * (b - a)) / 4] : []));
  const walkW = grid.sidewalks.reduce((n, [a, b]) => n + Math.max(0, b - a), 0);
  const walk = fill(walkT, ns);
  return { ds: step, dt: DT, s0, ns, t0, nt, idx: main.idx, w: main.w, walk: { ...walk, n: walkT.length, width: walkT.length ? walkW / walkT.length : 0 } };
}

export interface Envelope { max: number; min: number }

export interface ResponseKind {
  /** The side of the envelope that is negative bending, where two trucks are tried; null for none. */
  hog: 'max' | 'min' | null;
}

export interface LiveOptions {
  code: LiveLoadCode; adtt: number; pedestrian: number;
  /** Design lanes (CIRSOC 801 3.6.1.1.1) and their width, m. */
  lanes: number; laneWidth: number;
}

const GAPS = (c: LiveLoadCode) => {
  const out: number[] = [];
  for (let g = c.truckGap.min; g < c.truckGap.max + 1e-9; g += 0.8) out.push(Math.min(g, c.truckGap.max));
  if (out[out.length - 1]! < c.truckGap.max - 1e-9) out.push(c.truckGap.max);
  return out;
};

/** Largest and smallest Σ wᵃ·f(i − kᵃ) over positions i, axles a: the train rolling over a line, both ways. */
function roll(f: Float64Array, axles: Axle[], ds: number): { max: number; min: number; at: Float64Array } {
  const n = f.length;
  const ks = axles.map((a) => Math.round(a.offset / ds));
  const span = Math.max(...ks);
  const total = n + span;
  const at = new Float64Array(total * 2);
  let max = 0, min = 0;
  for (let dir = 0; dir < 2; dir++) {
    for (let p = 0; p < total; p++) {
      let v = 0;
      for (let a = 0; a < axles.length; a++) {
        const i = dir === 0 ? p - ks[a]! : p - span + ks[a]!;
        if (i >= 0 && i < n) v += axles[a]!.weight * f[i]!;
      }
      at[dir * total + p] = v;
      if (v > max) max = v;
      if (v < min) min = v;
    }
  }
  return { max, min, at };
}

/** Two of the same truck in one direction, at least `clear` apart from the first one's rear axle to the second's front. */
function twoTrucks(f: Float64Array, truck: Axle[], ds: number, clear: number, sign: 1 | -1): number {
  const r = roll(f, truck, ds);
  const total = r.at.length / 2;
  const sep = Math.round((clear + truck[truck.length - 1]!.offset) / ds);
  let best = 0;
  for (let dir = 0; dir < 2; dir++) {
    let prefix = 0;
    for (let p = sep; p < total; p++) {
      const first = sign * r.at[dir * total + p - sep]!;
      if (first > prefix) prefix = first;
      const v = prefix + sign * r.at[dir * total + p]!;
      if (v > best) best = v;
    }
  }
  return sign * best;
}

/**
 * The extreme effects of the design live load on one response, from its ordinates at the deck's
 * nodes. Dynamic allowance on the truck and tandem only; multiple presence over lanes; the ADTT
 * reduction of C3.6.1.1.2; pedestrians on the sidewalks where they add.
 */
export function liveEnvelope(values: Float64Array, smp: Sampling, kind: ResponseKind, o: LiveOptions): Envelope {
  const { ns, nt, ds } = smp, c = o.code;
  const surf = new Float64Array(nt * ns);
  for (let q = 0; q < nt * ns; q++) {
    let v = 0;
    for (let k = 0; k < 4; k++) { const ix = smp.idx[q * 4 + k]!; if (ix >= 0) v += smp.w[q * 4 + k]! * values[ix]!; }
    surf[q] = v;
  }
  const line = (j: number) => surf.subarray(j * ns, (j + 1) * ns);
  const wheel = Math.round(c.edge / smp.dt), gauge = Math.round(c.gauge / smp.dt), band = Math.round(c.loadedWidth / smp.dt), lane = Math.max(band, Math.floor(Math.min(3.6, o.laneWidth) / smp.dt + 1e-9));
  const slack = lane - band;
  const gaps = GAPS(c);
  const pair = new Float64Array(ns);
  const bandMax = new Float64Array(Math.max(0, nt - band)), bandMin = new Float64Array(Math.max(0, nt - band));
  for (let q = 0; q + band < nt; q++) {
    const a = line(q + wheel), b = line(q + wheel + gauge);
    for (let i = 0; i < ns; i++) pair[i] = 0.5 * (a[i]! + b[i]!);
    let vMax = 0, vMin = 0;
    for (const g of gaps) { const r = roll(pair, truckWithGap(c, g), ds); vMax = Math.max(vMax, r.max); vMin = Math.min(vMin, r.min); }
    const t = roll(pair, c.tandem, ds);
    vMax = Math.max(vMax, t.max); vMin = Math.min(vMin, t.min);
    let lp = 0, ln = 0;
    for (let i = 0; i < ns; i++) {
      let w = 0;
      for (let j = q; j <= q + band; j++) w += (j === q || j === q + band ? 0.5 : 1) * surf[j * ns + i]!;
      w *= smp.dt * (c.lane / c.loadedWidth) * ds * (i === 0 || i === ns - 1 ? 0.5 : 1);
      if (w > 0) lp += w; else ln += w;
    }
    let hiV = (1 + c.im) * vMax + lp, loV = (1 + c.im) * vMin + ln;
    if (kind.hog) {
      const sign = kind.hog === 'max' ? 1 : -1;
      const two = c.twoTrucks.share * ((1 + c.im) * twoTrucks(pair, truckWithGap(c, c.truckGap.min), ds, c.twoTrucks.gap, sign) + (sign > 0 ? lp : ln));
      if (sign > 0) hiV = Math.max(hiV, two); else loV = Math.min(loV, two);
    }
    bandMax[q] = hiV; bandMin[q] = loV;
  }
  const laneValue = (m: number, sign: 1 | -1) => {
    let best = 0;
    for (let q = m; q <= m + slack && q < bandMax.length; q++) best = Math.max(best, sign > 0 ? bandMax[q]! : -bandMin[q]!);
    return best;
  };
  const pick = (sign: 1 | -1) => {
    const L = Math.max(0, nt - lane);
    const vals = Array.from({ length: L }, (_, m) => laneValue(m, sign));
    const maxLanes = Math.max(1, o.lanes);
    let prev = new Float64Array(L + lane + 1);
    let best = 0;
    for (let k = 1; k <= maxLanes; k++) {
      const cur = new Float64Array(L + lane + 1);
      for (let m = L - 1; m >= 0; m--) cur[m] = Math.max(cur[m + 1]!, vals[m]! + (k > 1 ? prev[m + lane] ?? 0 : 0));
      const mp = o.code.presence[Math.min(k, o.code.presence.length) - 1]!;
      best = Math.max(best, mp * cur[0]!);
      prev = cur;
    }
    return best;
  };
  const red = o.adtt < 100 ? 0.9 : o.adtt <= 1000 ? 0.95 : 1;
  let walkP = 0, walkN = 0;
  if (o.pedestrian > 0 && smp.walk.n > 0) {
    for (let j = 0; j < smp.walk.n; j++) for (let i = 0; i < ns; i++) {
      let v = 0;
      for (let k = 0; k < 4; k++) { const ix = smp.walk.idx[(j * ns + i) * 4 + k]!; if (ix >= 0) v += smp.walk.w[(j * ns + i) * 4 + k]! * values[ix]!; }
      const w = v * o.pedestrian * smp.walk.width * ds * (i === 0 || i === ns - 1 ? 0.5 : 1);
      if (w > 0) walkP += w; else walkN += w;
    }
  }
  return { max: red * pick(1) + walkP, min: -red * pick(-1) + walkN };
}
