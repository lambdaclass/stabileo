import { aci08SetOf } from './aci318-08/basis';
import { minClearSpacingFor } from '../codes/cirsoc201/spacing';
import { CRANK_LIMIT, lapOffset } from './column-stack';
import { minClear as ec2MinClear } from './ec2/basis';
import { withCriterion } from './criteria';
import { check, type CheckLine, type SheetCode } from './types';
import { wallCodeFamily, wallDetail, wallInward, WallTieUnavailable } from './wall-detail';
import type { WallRow } from './wall-row';

type Pt = [number, number];

/** A lower storey's vertical at the joint: the upper bar it laps (`mate`, an index into the upper storey's verticals), or none, and then it stops straight under the floor. `offset` is its top leg's move in the lower wall's plan, m. */
export interface WallJointBar { mate: number | null; offset: Pt; crank: number; mateDia: number; /** m from the floor over it to where it is spliced. */ rise?: number }

/** A straight bar lapping an upper vertical (`mate`) that no lower bar laps, at `at` in the lower wall's plan, in contact beside it. */
export interface WallJointDowel { mate: number; at: Pt; dia: number; rise?: number }

export interface WallJoint {
  bars: WallJointBar[];
  dowels: WallJointDowel[];
  unlapped: number;
  tightest: { clear: number; least: number } | null;
  overlap: boolean;
  crank: number;
}

export const wallMinClear = (code: SheetCode, dia: number): number =>
  wallCodeFamily(code) === 'ec2' ? ec2MinClear(dia) : wallCodeFamily(code) === 'is456' || wallCodeFamily(code) === 'ts500' ? Math.max(dia / 1000, 0.025) : wallCodeFamily(code) === 'nbr6118' ? Math.max(dia / 1000, 0.02) : wallCodeFamily(code) === 'tcvn5574' ? Math.max(dia / 1000, 0.05) : minClearSpacingFor('2025', 'wall', { barDiameterMm: dia, maxAggregateSizeMm: 0 }).minClear;

function upperInLower(r: WallRow, up: WallRow): (v: { x: number; y: number }) => Pt {
  const p = r.demand.plan, q = up.demand.plan;
  if (!p || !q) return (v) => [v.x, v.y];
  const ex = norm([p.x2 - p.x1, p.y2 - p.y1]), fx = norm([q.x2 - q.x1, q.y2 - q.y1]);
  return (v) => {
    const w: Pt = [q.x1 + fx[0] * v.x - fx[1] * (v.y - up.thickness / 2), q.y1 + fx[1] * v.x + fx[0] * (v.y - up.thickness / 2)];
    const d: Pt = [w[0] - p.x1, w[1] - p.y1];
    return [d[0] * ex[0] + d[1] * ex[1], -d[0] * ex[1] + d[1] * ex[0] + r.thickness / 2];
  };
}

function norm(v: Pt): Pt {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
}

/**
 * How a wall's verticals meet the storey above: each upper bar laps the nearest lower bar still free
 * that a crank within the 1:6 limit brings beside it, or else a dowel beside it, as a column's bars
 * past the limit do; every other lower bar stops straight. The clearance between every
 * two bars in the lap zone that are not a lapping pair is checked against the code's minimum clear
 * spacing between parallel bars in a layer (CIRSOC 201-2025 / ACI 318-19 §25.2.1, EN 1992-1-1 8.2(2), TS 500 9.5.2).
 */
export function wallJoint(r: WallRow, up: WallRow, code: SheetCode): WallJoint {
  const lo = wallDetail(r, code).verticals, toLower = upperInLower(r, up);
  const hi = wallDetail(up, code).verticals.map((v) => ({ at: toLower(v), dia: v.dia, rise: v.rise }));
  const butted = !!up.laps?.coupled;
  const pairs: Array<{ i: number; j: number; d: number }> = [];
  lo.forEach((v, i) => hi.forEach((h, j) => pairs.push({ i, j, d: Math.hypot(h.at[0] - v.x, h.at[1] - v.y) })));
  pairs.sort((a, b) => a.d - b.d || a.j - b.j || a.i - b.i);
  const bars: WallJointBar[] = lo.map(() => ({ mate: null, offset: [0, 0], crank: 0, mateDia: 0 }));
  const taken = new Set<number>();
  for (const { i, j } of pairs) {
    if (bars[i]!.mate !== null || taken.has(j)) continue;
    const v = lo[i]!, h = hi[j]!, c = butted ? 0 : lapOffset(v.dia, h.dia), d: Pt = [h.at[0] - v.x, h.at[1] - v.y], dl = Math.hypot(d[0], d[1]);
    const n = wallInward(v, r);
    const offset: Pt = butted ? d : dl >= c ? [d[0] - (c * d[0]) / dl, d[1] - (c * d[1]) / dl] : [d[0] + c * n[0], d[1] + c * n[1]];
    const crank = Math.hypot(offset[0], offset[1]);
    if (crank > CRANK_LIMIT + 1e-9) continue;
    taken.add(j);
    bars[i] = { mate: j, offset, crank, mateDia: h.dia, ...(h.rise ? { rise: h.rise } : {}) };
  }
  const dowels: WallJointDowel[] = hi.flatMap((h, j) => {
    if (taken.has(j)) return [];
    const n = wallInward({ x: h.at[0], y: h.at[1] }, r), c = butted ? 0 : lapOffset(h.dia, h.dia);
    return [{ mate: j, at: [h.at[0] + c * n[0], h.at[1] + c * n[1]] as Pt, dia: h.dia, ...(h.rise ? { rise: h.rise } : {}) }];
  });
  const pairOf = (j: number) => { const i = bars.findIndex((b) => b.mate === j); return i >= 0 ? i : lo.length + dowels.findIndex((d) => d.mate === j); };
  const zone = [
    ...lo.flatMap((v, i) => (bars[i]!.mate === null ? [] : [{ at: [v.x + bars[i]!.offset[0], v.y + bars[i]!.offset[1]] as Pt, dia: v.dia, pair: i }])),
    ...dowels.map((d, k) => ({ at: d.at, dia: d.dia, pair: lo.length + k })),
    ...hi.map((h, j) => ({ at: h.at, dia: h.dia, pair: pairOf(j) })),
  ];
  let tightest: WallJoint['tightest'] = null, touching = Infinity;
  for (let a = 0; a < zone.length; a++) for (let b = a + 1; b < zone.length; b++) {
    const p = zone[a]!, q = zone[b]!;
    const clear = Math.hypot(p.at[0] - q.at[0], p.at[1] - q.at[1]) - (p.dia + q.dia) / 2000;
    if (p.pair >= 0 && p.pair === q.pair) { touching = Math.min(touching, clear); continue; }
    const least = wallMinClear(code, Math.max(p.dia, q.dia));
    if (!tightest || clear - least < tightest.clear - tightest.least) tightest = { clear, least };
  }
  return { bars, dowels, unlapped: hi.length - taken.size - dowels.length, tightest, overlap: !butted && touching < -1e-6, crank: Math.max(0, ...bars.map((b) => b.crank)) };
}

/** The check a wall carries for its joint with the storey above: fails when a bar of the storey above has no bar to lap, two bars stand closer than the minimum, or a crank is too large to bend at 1:6. TS 500 states the clear spacing (9.5.2), not the crank. */
export function wallJointCheck(j: WallJoint, code: SheetCode, fmt: (v: number, d: number) => string): CheckLine {
  const demand = j.unlapped > 0 ? `${j.unlapped} Ø ✗` : j.tightest ? `${fmt(j.tightest.clear * 1000, 1)} mm` : '—';
  const clause = wallCodeFamily(code) === 'ec2' ? '8.2(2), 8.7.2' : wallCodeFamily(code) === 'is456' ? '26.3.2, 26.2.5.1' : wallCodeFamily(code) === 'nbr6118' ? '18.4.2.2, 9.5.2' : wallCodeFamily(code) === 'ts500' ? withCriterion('9.5.2') : wallCodeFamily(code) === 'tcvn5574' ? '10.3.2, 10.3.6' : aci08SetOf(code)?.ref('7.6.1, 12.14') ?? '§25.2.1, §25.5.1';
  const clearOk = !j.tightest || j.tightest.clear >= j.tightest.least - 1e-6;
  const ok = j.unlapped === 0 && !j.overlap && clearOk && j.crank <= CRANK_LIMIT + 1e-9;
  return check('rcSheets.v.wallJoint', ok, {
    clause,
    demand,
    capacity: j.tightest ? `≥ ${fmt(j.tightest.least * 1000, 1)} mm` : '—',
  });
}

function jointRefused(r: WallRow, up: WallRow, code: SheetCode, error: unknown): CheckLine {
  const blocked = [r, up].find((w) => { try { wallDetail(w, code); return false; } catch { return true; } }) ?? r;
  return check('rcSheets.v.wallJointRefused', false, { demand: blocked.name, capacity: error instanceof WallTieUnavailable ? `≥ Ø${error.minimum}` : '—' });
}

/** A wall row with the check of its joint with the storey above, failing the row when the joint fails or cannot be built. */
export function withWallJoint(r: WallRow, rows: readonly WallRow[], code: SheetCode, fmt: (v: number, d: number) => string): WallRow {
  const up = r.stack?.above ? rows.find((x) => x.key === r.stack!.above) : undefined;
  if (!up) return r;
  let c: CheckLine;
  try { c = wallJointCheck(wallJoint(r, up, code), code, fmt); } catch (error) { c = jointRefused(r, up, code, error); }
  return { ...r, verifications: [...r.verifications, c], status: c.ok ? r.status : 'fail' };
}
