import { ec2SetOf } from './ec2/basis';
import { check, type SheetCode } from './types';
import { withCriterion } from './criteria';
import { aci08SetOf } from './aci318-08/basis';
import type { PunchingRow } from './punching-row';

type P2 = { x: number; y: number };

/**
 * How near a column an opening has to be to take part of its control perimeter, and the clause:
 * ACI 318-19 and CIRSOC 201-2025 §22.6.4.3, within 4h of the column face; EN 1992-1-1 and
 * BS EN 1992-1-1 §6.4.2(3), within 6d of the loaded area; TS 500 states none, and the sheets take
 * ACI's as a criterion.
 */
export function openingReach(code: SheetCode, h: number, d: number): { reach: number; clause: string } {
  if (ec2SetOf(code)) return { reach: 6 * d, clause: '§6.4.2(3)' };
  if (code === 'ts500-2000') return { reach: 4 * h, clause: withCriterion('ACI 318-19 §22.6.4.3') };
  if (code === 'is456-2000') return { reach: 10 * h, clause: '31.6.1.2' };
  if (code === 'nbr6118-2023') return { reach: 8 * d, clause: '19.5.2.6' };
  if (code === 'tcvn5574-2018') return { reach: 6 * h, clause: '8.1.6' };
  const old = aci08SetOf(code);
  if (old) return { reach: 10 * h, clause: old.ref('11.11.6') };
  return { reach: 4 * h, clause: '§22.6.4.3' };
}

function distToSegment(p: P2, a: P2, b: P2): number {
  const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** The shortest distance from a column's section (a `b` by `h` rectangle centred at `c`) to a polygon's outline, m. */
function gapToColumn(poly: readonly P2[], c: P2, b: number, h: number): number {
  const toBox = (p: P2) => Math.hypot(Math.max(0, Math.abs(p.x - c.x) - b / 2), Math.max(0, Math.abs(p.y - c.y) - h / 2));
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: c.x + (i! * b) / 2, y: c.y + (j! * h) / 2 }));
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, q = poly[(i + 1) % poly.length]!;
    best = Math.min(best, toBox(a), ...corners.map((k) => distToSegment(k, a, q)));
  }
  return best;
}

function rayHits(o: P2, dir: P2, poly: readonly P2[]): boolean {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
    const ex = b.x - a.x, ey = b.y - a.y;
    const den = dir.x * ey - dir.y * ex;
    if (Math.abs(den) < 1e-12) continue;
    const wx = a.x - o.x, wy = a.y - o.y;
    const t = (wx * ey - wy * ex) / den, u = (wx * dir.y - wy * dir.x) / den;
    if (t > 1e-9 && u >= 0 && u <= 1) return true;
  }
  return false;
}

/** Points along a control perimeter `offset` from a column's faces, its corners rounded or square, evenly spaced. */
function perimeterPoints(c: P2, b: number, h: number, offset: number, rounded: boolean, n: number): P2[] {
  const hb = b / 2, hh = h / 2;
  const segs: Array<(t: number) => P2> = [];
  const lens: number[] = [];
  const line = (a: P2, z: P2) => { segs.push((t) => ({ x: a.x + (z.x - a.x) * t, y: a.y + (z.y - a.y) * t })); lens.push(Math.hypot(z.x - a.x, z.y - a.y)); };
  const arc = (cx: number, cy: number, a0: number) => { segs.push((t) => ({ x: cx + offset * Math.cos(a0 + (t * Math.PI) / 2), y: cy + offset * Math.sin(a0 + (t * Math.PI) / 2) })); lens.push((offset * Math.PI) / 2); };
  if (rounded) {
    line({ x: c.x - hb, y: c.y - hh - offset }, { x: c.x + hb, y: c.y - hh - offset }); arc(c.x + hb, c.y - hh, -Math.PI / 2);
    line({ x: c.x + hb + offset, y: c.y - hh }, { x: c.x + hb + offset, y: c.y + hh }); arc(c.x + hb, c.y + hh, 0);
    line({ x: c.x + hb, y: c.y + hh + offset }, { x: c.x - hb, y: c.y + hh + offset }); arc(c.x - hb, c.y + hh, Math.PI / 2);
    line({ x: c.x - hb - offset, y: c.y + hh }, { x: c.x - hb - offset, y: c.y - hh }); arc(c.x - hb, c.y - hh, Math.PI);
  } else {
    const xs = [c.x - hb - offset, c.x + hb + offset], ys = [c.y - hh - offset, c.y + hh + offset];
    line({ x: xs[0]!, y: ys[0]! }, { x: xs[1]!, y: ys[0]! }); line({ x: xs[1]!, y: ys[0]! }, { x: xs[1]!, y: ys[1]! });
    line({ x: xs[1]!, y: ys[1]! }, { x: xs[0]!, y: ys[1]! }); line({ x: xs[0]!, y: ys[1]! }, { x: xs[0]!, y: ys[0]! });
  }
  const total = lens.reduce((s, l) => s + l, 0);
  const out: P2[] = [];
  for (let k = 0; k < n; k++) {
    let s = ((k + 0.5) / n) * total, i = 0;
    while (i < lens.length - 1 && s > lens[i]!) { s -= lens[i]!; i++; }
    out.push(segs[i]!(lens[i]! > 0 ? s / lens[i]! : 0));
  }
  return out;
}

/**
 * The share of a joint's control perimeter its nearby openings make ineffective: the part enclosed
 * by straight lines from the column's centroid tangent to each opening within the code's reach.
 */
export function openingShare(row: Pick<PunchingRow, 'figure' | 'demand'>, holes: ReadonlyArray<readonly P2[]>, reach: number): number {
  const f = row.figure;
  if (!f || !holes.length) return 0;
  const c = row.demand.joint.at;
  const near = holes.filter((poly) => poly.length >= 3 && gapToColumn(poly, c, f.b, f.h) <= reach);
  if (!near.length) return 0;
  const pts = perimeterPoints(c, f.b, f.h, f.offset, f.rounded, 720);
  const shadowed = pts.filter((p) => { const dir = { x: p.x - c.x, y: p.y - c.y }; return near.some((poly) => rayHits(c, dir, poly)); }).length;
  return shadowed / pts.length;
}

/**
 * A punching row with the openings near its column taken off its control perimeter: the stress on
 * the section grows by bo / (bo·(1 − share)), the moment's share with it, which is on the safe side
 * of a perimeter whose polar moment would shrink less.
 */
export function withPunchingOpenings(row: PunchingRow, code: SheetCode, holes: ReadonlyArray<readonly P2[]>): PunchingRow {
  if (!row.figure || row.status === 'none') return row;
  const { reach, clause } = openingReach(code, row.demand.thickness, row.figure.d);
  const share = openingShare(row, holes, reach);
  if (!(share > 0)) return row;
  const left = 1 - share;
  const utilization = left > 1e-6 ? row.utilization / left : Infinity;
  const ok = utilization <= 1 + 1e-9;
  const line = check('rcSheets.v.punchingOpening', ok, { clause, demand: `bo,eff = ${(row.figure.bo * left).toFixed(3)} m (${Math.round(share * 100)} %)`, capacity: `bo = ${row.figure.bo.toFixed(3)} m`, ratio: utilization });
  return { ...row, utilization, verifications: [...row.verifications, line], status: ok ? row.status : 'fail', figure: { ...row.figure, opening: { share, reach } } };
}
