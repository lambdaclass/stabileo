import type { LowRiseBuilding, LowRiseCuts, LowRiseWind, LowRiseWindCase, RoofPlace } from '../../codes/families/low-rise-wind';
import { TOL, Z, halfSpans, isStep, nodeAt, shares, stationAt, type Axis, type CaseLoads, type Geometry, type Segment, type Sense, type ShedLoadModel, type Station } from './geometry';

const FLAT = 1e-6;

/** One span of the roof between valleys, with the two ends of its top (the same point at a ridge). */
/** One span of the roof, `from` its first station `to` its last. */
export interface RoofSpan { from: number; to: number; x0: number; x1: number; top0: number; top1: number }

export function roofSpans(stations: readonly Station[]): RoofSpan[] {
  const ends: Array<[number, number]> = [];
  let start = 0, falling = false;
  stations.forEach((s, k) => {
    if (k === 0) return;
    if (isStep(stations[k - 1]!, s)) { ends.push([start, k - 1]); start = k; falling = false; return; }
    const dz = s.z - stations[k - 1]!.z;
    if (dz > TOL && falling) { ends.push([start, k - 1]); start = k - 1; falling = false; } else if (dz < -TOL) falling = true;
  });
  ends.push([start, stations.length - 1]);
  return ends.map(([from, to]) => {
    const part = stations.slice(from, to + 1), high = Math.max(...part.map((s) => s.z));
    const top = part.filter((s) => high - s.z < TOL);
    return { from, to, x0: part[0]!.x, x1: part.at(-1)!.x, top0: top[0]!.x, top1: top.at(-1)!.x };
  });
}

/** A single slope all the way across, or slopes on both sides of a ridge. */
export function roofKind(stations: readonly Station[]): 'duo' | 'mono' {
  const signs = new Set(shares(stations).segs.map((s) => s.b.z - s.a.z).filter((dz) => Math.abs(dz) > TOL).map(Math.sign));
  return signs.size === 1 ? 'mono' : 'duo';
}

/** Slopes that change along the span: an arch, read by its steepest stretch. */
export function curvedRoof(stations: readonly Station[]): boolean {
  const slopes = shares(stations).segs.map((s) => Math.abs(s.nx)).filter((v) => v > FLAT);
  return slopes.length > 0 && Math.max(...slopes) - Math.min(...slopes) > 0.02;
}

export function buildingOf(g: Geometry, axis: Axis, s: Sense, enclosure: LowRiseBuilding['enclosure']): LowRiseBuilding {
  const wide = g.box.maxX - g.box.minX, long = g.box.maxY - g.box.minY;
  const spans = roofSpans(g.stations);
  return {
    wind: axis === 'x' ? 'across' : 'along', eaveM: (g.faceTop.min + g.faceTop.max) / 2, ridgeM: g.ridgeZ, meanRoofM: g.meanRoofZ,
    alongM: axis === 'x' ? wide : long, acrossM: axis === 'x' ? long : wide, roof: roofKind(g.stations), slopeDeg: g.slopeDeg,
    ontoHighWall: s > 0 ? g.faceTop.min > g.faceTop.max + TOL : g.faceTop.max > g.faceTop.min + TOL,
    spanM: Math.max(...spans.map((r) => r.x1 - r.x0)), enclosure,
  };
}

/** The mean of a step function over a stretch, cut where it changes; with no cuts, its value at `sample`. */
function mean(f: (x: number) => number, cuts: readonly number[], from: number, to: number, sample = (from + to) / 2): number {
  if (!cuts.length) return f(sample);
  const lo = Math.min(from, to), hi = Math.max(from, to);
  if (hi - lo < TOL) return f((lo + hi) / 2);
  const at = [lo, ...cuts.filter((c) => c > lo + TOL && c < hi - TOL).sort((a, b) => a - b), hi];
  let sum = 0;
  for (let k = 1; k < at.length; k++) sum += f((at[k - 1]! + at[k]!) / 2) * (at[k]! - at[k - 1]!);
  return sum / (hi - lo);
}

/**
 * One case of a code's wind on the shed: the long walls on their columns, the gables on the end
 * trusses' panel points through posts from the ground, the roof on the purlins, normal to each slope.
 */
export function windLoads(m: ShedLoadModel, g: Geometry, c: LowRiseWindCase, cuts: LowRiseCuts, axis: Axis, s: Sense): CaseLoads {
  const out: CaseLoads = { distributed: [], nodal: [] };
  const bays = halfSpans(g.frames), widths = halfSpans(g.stations.map((st) => st.x));
  const frameOf = (y: number) => g.frames.findIndex((f) => Math.abs(f - y) < 0.01 + TOL);
  const strip = (at: readonly number[], k: number): [number, number] => [k > 0 ? (at[k - 1]! + at[k]!) / 2 : at[k]!, k < at.length - 1 ? (at[k]! + at[k + 1]!) / 2 : at[k]!];
  const edge = axis === 'x' ? (s > 0 ? g.box.minX : g.box.maxX) : (s > 0 ? g.box.minY : g.box.maxY);
  const beyond = (from: number, d: readonly number[] | undefined) => (d ?? []).map((x) => from + s * x);
  const sideAt = (from: number, to: number) => mean((p) => c.side(Math.abs(p - edge)), beyond(edge, cuts.side), from, to);

  const longWall = (face: 'min' | 'max', p: (z: number, frame: number) => number, dir: 1 | -1) => {
    const x0 = face === 'min' ? g.box.minX : g.box.maxX;
    for (const e of g.columns) {
      const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
      if (Math.abs(a.x - x0) > TOL || Math.abs(b.x - x0) > TOL) continue;
      const k = frameOf(a.y), w = bays[k] ?? 0;
      out.distributed.push({ elementId: e.id, q: 0, qJ: 0, frame: 'global', qX: p(Z(a), k) * w * dir, qXJ: p(Z(b), k) * w * dir });
    }
    // The band of wall from the column heads to the roof's edge, on the edge purlin's frame node.
    const top = g.faceTop[face], from = g.columnTop[face], band = top - from;
    if (band <= TOL) return;
    g.frames.forEach((f, k) => {
      const node = nodeAt(m, x0, f, top);
      if (node !== undefined) out.nodal.push({ nodeId: node, fx: p((from + top) / 2, k) * bays[k]! * band * dir, fy: 0, fz: 0 });
    });
  };
  // Between two roofs, the strip over the lower one is an outer wall's, half on each roof's edge.
  const steps = (p: (z: number, frame: number) => number, dir: 1 | -1) => g.stations.forEach((low, j) => {
    const high = g.stations[j - 1];
    if (!high || !isStep(high, low)) return;
    g.frames.forEach((f, k) => {
      const half = (p((low.z + high.z) / 2, k) * bays[k]! * (high.z - low.z) * dir) / 2;
      for (const z of [low.z, high.z]) { const node = nodeAt(m, low.x, f, z); if (node !== undefined) out.nodal.push({ nodeId: node, fx: half, fy: 0, fz: 0 }); }
    });
  });
  // Half of each post's load goes to its head and half to its foundation.
  const gable = (face: 'min' | 'max', p: (z: number, station: number) => number, dir: 1 | -1) => {
    const y0 = face === 'min' ? g.box.minY : g.box.maxY;
    g.stations.forEach((st, k) => {
      const node = nodeAt(m, st.x, y0, st.z);
      if (node !== undefined) out.nodal.push({ nodeId: node, fx: 0, fy: (p(st.z, k) * widths[k]! * st.z) / 2 * dir, fz: 0 });
    });
  };
  const away = (-s) as Sense;
  if (axis === 'x') {
    longWall(s > 0 ? 'min' : 'max', c.windward, s);
    longWall(s > 0 ? 'max' : 'min', c.leeward, away);
    steps(s > 0 ? c.leeward : c.windward, -1);
    const x = g.stations.map((st) => st.x), side = (_: number, k: number) => sideAt(...strip(x, k));
    gable('min', side, 1);
    gable('max', side, -1);
  } else {
    gable(s > 0 ? 'min' : 'max', c.windward, s);
    gable(s > 0 ? 'max' : 'min', c.leeward, away);
    const side = (_: number, k: number) => (k < 0 ? 0 : sideAt(...strip(g.frames, k)));
    longWall('min', side, 1);
    longWall('max', side, -1);
    steps(side, -1);
  }
  roofLoads(m, g, c, cuts, axis, s, edge, out);
  return out;
}

function roofLoads(m: ShedLoadModel, g: Geometry, c: LowRiseWindCase, cuts: LowRiseCuts, axis: Axis, s: Sense, edge: number, out: CaseLoads): void {
  const { around } = shares(g.stations);
  const stationOf = stationAt(g.stations);
  const spans = roofSpans(g.stations);
  const spanAt = (x: number) => spans.find((r) => x >= r.x0 - TOL && x <= r.x1 + TOL) ?? spans[0]!;
  const place = (seg: Segment, x: number, y: number): RoofPlace => {
    const span = spanAt(seg.mid);
    if (axis === 'y') return { slope: 'along', fromEdge: Math.abs(y - edge), fromSpanEdge: Math.abs(y - edge), behindRidge: 0, fromSide: Math.min(x - g.box.minX, g.box.maxX - x) };
    const slope = Math.abs(seg.nx) <= FLAT ? 'along' : s * seg.nx < 0 ? 'windward' : 'leeward';
    return {
      slope, fromEdge: Math.abs(x - edge), fromSpanEdge: Math.abs(x - (s > 0 ? span.x0 : span.x1)),
      behindRidge: slope === 'leeward' ? Math.abs(x - (s > 0 ? span.top1 : span.top0)) : 0, fromSide: Math.min(y - g.box.minY, g.box.maxY - y),
    };
  };
  const steps = (from: number, d: readonly number[] | undefined) => (d ?? []).map((v) => from + s * v);
  const inward = (d: readonly number[] | undefined, lo: number, hi: number) => (d ?? []).flatMap((v) => [lo + v, hi - v]);
  const acrossCuts = axis === 'x'
    ? [...steps(edge, cuts.fromEdge), ...spans.flatMap((r) => [...steps(s > 0 ? r.x0 : r.x1, cuts.fromSpanEdge), ...steps(s > 0 ? r.top1 : r.top0, cuts.behindRidge)])]
    : inward(cuts.fromSide, g.box.minX, g.box.maxX);
  const alongCuts = axis === 'x' ? inward(cuts.fromSide, g.box.minY, g.box.maxY) : steps(edge, cuts.fromEdge);
  for (const e of g.purlins) {
    const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
    const k = stationOf(a);
    if (k === undefined) continue;
    const len = Math.abs(b.y - a.y), dirY = Math.sign(b.y - a.y) || 1;
    const inside = alongCuts.map((y) => (y - a.y) * dirY).filter((t) => t > TOL && t < len - TOL);
    const at = [0, ...inside, len].sort((p, q) => p - q).filter((t, j, all) => j === 0 || t - all[j - 1]! > TOL);
    for (let j = 1; j < at.length; j++) {
      const lo = at[j - 1]!, hi = at[j]!, y = a.y + dirY * ((lo + hi) / 2);
      let x = 0, z = 0;
      for (const seg of around(k)) {
        const p = mean((px) => c.roof(place(seg, px, y)), acrossCuts, a.x, seg.mid, seg.mid);
        x -= p * (seg.length / 2) * seg.nx;
        z -= p * (seg.length / 2) * seg.nz;
      }
      const whole = axis === 'x' && at.length === 2;
      out.distributed.push({ elementId: e.id, q: z, qJ: z, ...(whole ? {} : { a: lo, b: hi }), frame: 'global', qX: x, qXJ: x });
    }
  }
}

/** A code's least wind: horizontal pressures only, on the windward wall and the roof's silhouette. */
export function minimumLoads(m: ShedLoadModel, g: Geometry, least: NonNullable<LowRiseWind['minimum']>, axis: Axis, s: Sense): CaseLoads {
  const flat: LowRiseWindCase = { nameKey: '', windward: () => least.wall, leeward: () => 0, side: () => 0, roof: () => 0 };
  const out: CaseLoads = { distributed: [], nodal: [] };
  if (axis === 'y') {
    const y0 = s > 0 ? g.box.minY : g.box.maxY, widths = halfSpans(g.stations.map((st) => st.x));
    g.stations.forEach((st, k) => {
      const node = nodeAt(m, st.x, y0, st.z);
      if (node === undefined) return;
      const below = Math.min(st.z, g.edgeZ), above = st.z - below;
      out.nodal.push({ nodeId: node, fx: 0, fy: (widths[k]! * (least.wall * below + least.roof * above)) / 2 * s, fz: 0 });
    });
    return out;
  }
  const face = s > 0 ? g.box.minX : g.box.maxX;
  const walls = windLoads(m, { ...g, purlins: [] }, flat, {}, axis, s);
  const onFace = (id: number) => { const e = m.elements.get(id)!; return Math.abs(m.nodes.get(e.nodeI)!.x - face) < TOL; };
  out.distributed.push(...walls.distributed.filter((d) => onFace(d.elementId)));
  out.nodal.push(...walls.nodal.filter((n) => n.fx !== 0));
  const { around } = shares(g.stations);
  const stationOf = stationAt(g.stations);
  for (const e of g.purlins) {
    const k = stationOf(m.nodes.get(e.nodeI)!);
    if (k === undefined) continue;
    const rise = around(k).filter((seg) => s * seg.nx < 0).reduce((sum, seg) => sum + Math.abs(seg.b.z - seg.a.z) / 2, 0);
    if (rise > 0) out.distributed.push({ elementId: e.id, q: 0, qJ: 0, frame: 'global', qX: least.roof * rise * s, qXJ: least.roof * rise * s });
  }
  return out;
}
