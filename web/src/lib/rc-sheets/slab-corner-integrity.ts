import { faceOf, offAlong, reachFrom } from './plan-support';
import { meshArea, proposeMesh } from './bars';
import { clearBands, clearRun, shareOut, type Footprint } from './integrity-openings';
import type { LevelGeometry, PlanDir, PlanIntegrity, PlanLayer, PlanRect, PlanSupport, SlabPackage, SlabPlanCheck, SlabPlanCode } from './slab-plan';
import type { SlabFace, SlabRow } from './slab-row';

const TOL = 0.05;
const up = (x: number) => Math.ceil(x / 0.05 - 1e-9) * 0.05;
const other = (d: PlanDir): PlanDir => (d === 'x' ? 'y' : 'x');
const lo = (r: PlanRect, d: PlanDir) => (d === 'x' ? r.x0 : r.y0);
const hi = (r: PlanRect, d: PlanDir) => (d === 'x' ? r.x1 : r.y1);
const face = (d: PlanDir, layer: PlanLayer): SlabFace => `${layer}${d.toUpperCase()}` as SlabFace;

/** Where a slab bar of each direction lies in the depth, m: X outermost, Y on it; and the leg a hooked end turns down or up from `y`, its tip at the opposite cover, so a Y bar's leg is shorter by the X bar it lies on. */
export function barHeights(cover: number) {
  return {
    bottom: (row: Pick<SlabRow, 'adopted'>, d: PlanDir, dia: number) => cover + (d === 'x' ? dia / 2000 : row.adopted.bottomX.dia / 1000 + dia / 2000),
    top: (h: number, d: PlanDir, dia: number, outerDia: number) => h - cover - (d === 'x' ? dia / 2000 : outerDia / 1000 + dia / 2000),
    leg: (h: number, y: number, layer: PlanLayer, dia: number) => Math.max(0.05, layer === 'top' ? y - cover - dia / 2000 : h - cover - dia / 2000 - y),
  };
}

export type NewPackage = Omit<SlabPackage, 'id' | 'mark' | 'count' | 'length' | 'weight'>;

/** A panel as the corner and integrity bars read it. */
export interface ExtraPanel {
  key: string; name: string; rect: PlanRect; h: number; row: SlabRow;
  /** Two-way and not a cantilever either way: where §8.7.3.1 asks corner bars. */
  twoWay: boolean;
  /** Clear span each way, m. */
  ln: Record<PlanDir, number>;
  /** The supports on its edge at one end of `d`. */
  edges(d: PlanDir, end: 'lo' | 'hi'): readonly PlanSupport[];
}

/** What laying them needs of the plan: the bars already there, how to add one, and the code's lengths, m. */
export interface ExtraBarsPlan {
  panels: readonly ExtraPanel[];
  packages: readonly SlabPackage[];
  add(pk: NewPackage, bars?: number): void;
  cover: number;
  diameters: readonly number[];
  mandrel(dia: number): number;
  ldh(dia: number): number;
  /** A top bar's hooked anchorage at an edge with this much room past the face, m: ldh and the hook's fit in the slab's depth. */
  anchorAt(available: number, dia: number): { available: number; needed: number; ok: boolean; hook: boolean };
  lap(dia: number, top: boolean, h: number, spacing: number): number;
}

/** A point of a corner's square where its bars are added up, and what they must give. */
export interface CornerSample { layer: PlanLayer; dir: PlanDir; along: number; across: number; where: string; required: number; sMax: number; noRoom?: true }

export function cornerCheck(packages: readonly SlabPackage[], x: CornerSample): SlabPlanCheck {
  const check = stripCheck(packages, x.layer, x.dir, x.along, x.across, x.where, x.required, x.sMax);
  return x.noRoom ? { ...check, provided: 0, ok: false } : check;
}

/**
 * §8.7.3.1: at each exterior corner of a two-way panel held by edge beams or walls, bars both ways
 * on the rule's faces over a square of side `rule.side` of the longer clear span, carrying the
 * panel's largest bottom steel; added only where the bars already there fall short.
 */
export function cornerBars(plan: ExtraBarsPlan, rule: NonNullable<SlabPlanCode['corners']>): CornerSample[] {
  const y = barHeights(plan.cover);
  const samples: CornerSample[] = [];
  for (const p of plan.panels) {
    if (!p.twoWay) continue;
    const meshes = [p.row.adopted.bottomX, p.row.adopted.bottomY].filter((m) => m.dia > 0 && m.spacing > 0);
    if (!meshes.length) continue;
    const mesh = meshes.reduce((m, n) => (meshArea(n) > meshArea(m) ? n : m));
    const required = Math.max(meshArea(mesh), p.row.faces.bottomX.asReq, p.row.faces.bottomY.asReq);
    const side = up(rule.side * Math.max(p.ln.x, p.ln.y));
    const held = (d: PlanDir, end: 'lo' | 'hi', across: number) => p.edges(d, end)
      .find((s) => (s.kind === 'beam' || s.kind === 'wall') && !(s.below && s.above) && across >= s.from - TOL && across <= s.to + TOL);
    for (const ex of ['lo', 'hi'] as const) for (const ey of ['lo', 'hi'] as const) {
      const corner = { x: ex === 'lo' ? p.rect.x0 : p.rect.x1, y: ey === 'lo' ? p.rect.y0 : p.rect.y1 };
      const sx = held('x', ex, corner.y), sy = held('y', ey, corner.x);
      if (!sx || !sy) continue;
      const edges = { x: sx, y: sy };
      const inward = { x: ex === 'lo' ? 1 : -1, y: ey === 'lo' ? 1 : -1 };
      const faceAt = { x: faceOf(sx, inward.x), y: faceOf(sy, inward.y) };
      for (const layer of rule.faces) for (const d of ['x', 'y'] as const) {
        const a = other(d), e = edges[d], sign = inward[d];
        const sMax = p.row.faces[face(d, 'bottom')].sMax;
        const mine = plan.packages.filter((pk) => pk.dir === d);
        const alongFrom = corner[d] + sign * Math.max(reachFrom(e, sign), plan.cover), alongTo = faceAt[d] + sign * side;
        if (sign * (alongTo - alongFrom) <= 1e-6 || side <= 1e-6) {
          samples.push({ layer, dir: d, along: corner[d], across: faceAt[a], where: p.name, required, sMax, noRoom: true });
          continue;
        }
        const alongCuts = squareCuts(alongFrom, alongTo, mine.flatMap((pk) => pk.runs.filter((r) => r.face === layer).flatMap((r) => [r.from, r.to])));
        const acrossCuts = squareCuts(faceAt[a], faceAt[a] + inward[a] * side, mine.flatMap((pk) => [pk.band.from, pk.band.to]));
        const least = Math.min(...alongCuts.flatMap((along) => acrossCuts.map((across) => {
          samples.push({ layer, dir: d, along, across, where: p.name, required, sMax });
          return stripCheck(plan.packages, layer, d, along, across, p.name, required, sMax).provided;
        })));
        if (least >= required - 1e-6) continue;
        const bars = least <= 1e-6 ? mesh : proposeMesh(required - least, sMax, plan.diameters);
        const start = faceOf(e, -sign) + sign * plan.cover, end = faceAt[d] + sign * side;
        const x0 = Math.min(start, end), x1 = Math.max(start, end);
        const yv = layer === 'top' ? y.top(p.h, d, bars.dia, p.row.adopted.topX.dia || bars.dia) : y.bottom(p.row, d, bars.dia);
        const legY = yv + (layer === 'top' ? -1 : 1) * y.leg(p.h, yv, layer, bars.dia);
        const pts: Array<[number, number]> = sign > 0 ? [[0, legY], [0, yv], [x1 - x0, yv]] : [[0, yv], [x1 - x0, yv], [x1 - x0, legY]];
        const b0 = faceAt[a], b1 = faceAt[a] + inward[a] * side;
        const available = Math.max(0, 2 * e.half - plan.cover);
        plan.add({
          layer, dir: d, kind: 'corner', bars, from: x0, to: x1, band: { from: Math.min(b0, b1), to: Math.max(b0, b1) },
          shape: { pts, mandrel: plan.mandrel(bars.dia), dia: bars.dia }, runs: [{ face: layer, from: x0, to: x1 }], panels: [p.key], reach: [],
          ...(layer === 'top' ? { anchor: plan.anchorAt(available, bars.dia) } : {}),
        });
      }
    }
  }
  return samples;
}

/** The middles of the pieces the boundaries strictly inside [a, b] cut it into. */
function squareCuts(a: number, b: number, boundaries: readonly number[]): number[] {
  const lo = Math.min(a, b), hi = Math.max(a, b);
  const at = [lo, ...[...new Set(boundaries.filter((v) => v > lo + 1e-6 && v < hi - 1e-6))].sort((p, q) => p - q), hi];
  return at.slice(1).map((v, i) => (at[i]! + v) / 2);
}

/**
 * §8.7.4.2.2: at each column no beam touches, the bottom bars of each direction continuous through
 * its core (inset `inset` from its faces); two more, lapped past the core, where fewer than `required`.
 * A bar an opening cuts within that lap is not one. Those added go where the openings leave the
 * core clear; where they leave none the slab ends there as at its own edge, and the bars are
 * hooked at the opening if the column gives them their hooked length (`ldh`).
 */
export function integrityBars(plan: ExtraBarsPlan, geom: Pick<LevelGeometry, 'beams' | 'columns'>, required: number, inset: number): PlanIntegrity[] {
  const y = barHeights(plan.cover);
  const out: PlanIntegrity[] = [];
  const touches = (b: LevelGeometry['beams'][number], k: LevelGeometry['columns'][number]) => {
    const off = (t: number) => Math.hypot(Math.max(0, Math.abs(b.x1 + offAlong(b, 'x') + t * (b.x2 - b.x1) - k.x - offAlong(k, 'x')) - k.b / 2), Math.max(0, Math.abs(b.y1 + offAlong(b, 'y') + t * (b.y2 - b.y1) - k.y - offAlong(k, 'y')) - k.h / 2));
    let lo = 0, hi = 1;
    for (let i = 0; i < 80; i++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (off(m1) <= off(m2)) hi = m2; else lo = m1; }
    return Math.min(off(0), off(1), off((lo + hi) / 2)) <= b.b / 2 + TOL;
  };
  for (const k of geom.columns.filter((q) => q.b > 0 && q.h > 0 && !geom.beams.some((b) => touches(b, q)))) {
    const host = plan.panels.filter((p) => k.x >= p.rect.x0 - TOL && k.x <= p.rect.x1 + TOL && k.y >= p.rect.y0 - TOL && k.y <= p.rect.y1 + TOL);
    if (!host.length) continue;
    const openings = host.flatMap((p) => p.row.demand?.openings ?? []);
    for (const d of ['x', 'y'] as const) {
      const a = other(d);
      const at = (dd: PlanDir) => (dd === 'x' ? k.x : k.y) + offAlong(k, dd), ext = (dd: PlanDir) => (dd === 'x' ? k.b : k.h);
      const core: [number, number] = [at(d) - ext(d) / 2 + inset, at(d) + ext(d) / 2 - inset];
      const across: [number, number] = [at(a) - ext(a) / 2 + inset, at(a) + ext(a) / 2 - inset];
      const column: Footprint = { from: at(d) - ext(d) / 2, to: at(d) + ext(d) / 2 };
      const runOf = (v: number, half: number) => clearRun(openings, d, v, half, column);
      const clearOf = (v: number, half: number, from: number, to: number) => { const run = runOf(v, half); return run.from <= from + 1e-6 && run.to >= to - 1e-6; };
      const dia = Math.max(0, ...host.map((p) => p.row.adopted[face(d, 'bottom')].dia)) || 12;
      if (core[1] - core[0] < TOL || across[1] - across[0] < TOL) {
        out.push({ x: k.x, y: k.y, dir: d, bars: 0, required, dia });
        continue;
      }
      const slab: [number, number] = [Math.min(...host.map((p) => lo(p.rect, d))) + plan.cover, Math.max(...host.map((p) => hi(p.rect, d))) - plan.cover];
      const h = Math.min(...host.map((p) => p.h));
      const bottomRuns = (pk: SlabPackage) => (pk.dir === d && pk.layer === 'bottom' ? pk.runs.filter((r) => r.face === 'bottom') : []);
      const continuous = (v: number, from: number, to: number) => {
        let reach = from, lapped = 0;
        const runs = plan.packages.filter((pk) => barPositions(pk).some((u) => Math.abs(u - v) <= 1e-6))
          .flatMap((pk) => bottomRuns(pk).map((r) => ({ ...r, lap: plan.lap(pk.bars.dia, false, h, pk.bars.spacing) })))
          .sort((r, q) => r.from - q.from);
        for (const r of runs) {
          if (r.to > reach && (r.from <= from + 1e-6 || r.from <= reach - Math.max(lapped, r.lap) + 1e-6)) { reach = r.to; lapped = r.lap; }
        }
        return reach >= to - 1e-6;
      };
      const through = (pk: SlabPackage) => {
        if (!bottomRuns(pk).some((r) => r.from <= Math.max(core[0], slab[0]) + 1e-6 && r.to >= Math.min(core[1], slab[1]) - 1e-6)) return { whole: 0, cut: 0 };
        const l = plan.lap(pk.bars.dia, false, h, pk.bars.spacing);
        const from = Math.max(core[0] - l, slab[0]), to = Math.min(core[1] + l, slab[1]);
        const lines = barPositions(pk).filter((v) => v >= across[0] - 1e-9 && v <= across[1] + 1e-9 && continuous(v, from, to));
        const whole = openings.length ? lines.filter((v) => clearOf(v, pk.bars.dia / 2000, from, to)).length : lines.length;
        return { whole, cut: lines.length - whole };
      };
      const count = () => plan.packages.map(through).reduce((t, n) => ({ whole: t.whole + n.whole, cut: t.cut + n.cut }), { whole: 0, cut: 0 });
      const there = count(), { cut } = there;
      let bars = there.whole;
      if (bars < required) {
        const width = across[1] - across[0];
        const l = plan.lap(dia, false, h, width);
        const x0 = Math.max(core[0] - l, slab[0]), x1 = Math.min(core[1] + l, slab[1]);
        const yb = y.bottom(host[0]!.row, d, dia), leg = y.leg(h, yb, 'bottom', dia);
        const lay = (from: number, to: number, ends: readonly [boolean, boolean], band: readonly [number, number], n: number) => plan.add({
          layer: 'bottom', dir: d, kind: 'integrity', bars: { dia, spacing: width }, from, to, band: { from: band[0], to: band[1] },
          shape: { pts: [...(ends[0] ? [[0, yb + leg] as [number, number]] : []), [0, yb], [to - from, yb], ...(ends[1] ? [[to - from, yb + leg] as [number, number]] : [])], mandrel: plan.mandrel(dia), dia },
          runs: [{ face: 'bottom', from, to }], panels: host.map((p) => p.key), reach: [],
        }, n);
        const apart = plan.cover + dia / 2000;
        const edges = [x0 <= slab[0] + 1e-9, x1 >= slab[1] - 1e-9] as const;
        const shared = openings.length ? shareOut(clearBands(across, (v) => clearOf(v, apart, x0, x1)), required, Math.max(2 * dia, dia + 25) / 1000) : [{ band: across, count: required }];
        if (shared) {
          for (const b of shared) lay(x0, x1, edges, b.band, b.count);
          bars = count().whole;
        } else {
          const lines = Array.from({ length: Math.ceil(width / 0.005) + 1 }, (_, i, n = Math.ceil(width / 0.005)) => runOf(across[0] + (width * i) / n, apart));
          const from = Math.max(x0, ...lines.map((r) => r.from + plan.cover)), to = Math.min(x1, ...lines.map((r) => r.to - plan.cover));
          const atLo = from > x0 + 1e-6, atHi = to < x1 - 1e-6;
          if (atLo !== atHi && (atHi ? to - column.from : column.to - from) >= plan.ldh(dia) - 1e-9) {
            lay(from, to, [edges[0] || atLo, edges[1] || atHi], across, required);
            bars += required;
          }
        }
      }
      out.push({ x: k.x, y: k.y, dir: d, bars, required, dia, ...(cut ? { cut } : {}) });
    }
  }
  return out;
}

/** Where across its strip each bar of a package lies, m: as `barsAcross` spaces them, and an integrity pair at the core's two sides. */
export function barPositions(pk: Pick<SlabPackage, 'kind' | 'band' | 'bars' | 'count' | 'stagger'>): number[] {
  if (pk.kind === 'integrity') return pk.count === 1 ? [(pk.band.from + pk.band.to) / 2] : Array.from({ length: pk.count }, (_, i) => pk.band.from + (i * (pk.band.to - pk.band.from)) / Math.max(1, pk.count - 1));
  const edge = Math.min(0.05, pk.bars.spacing / 2) + (pk.stagger ?? 0);
  return Array.from({ length: pk.count }, (_, i) => pk.band.from + edge + i * pk.bars.spacing);
}

/** The widest gap between neighbouring bars, m; infinite with fewer than two. */
export function widestGap(positions: readonly number[]): number {
  const at = [...new Set(positions.map((v) => Math.round(v * 1e6) / 1e6))].sort((p, q) => p - q);
  return at.length < 2 ? Infinity : Math.max(...at.slice(1).map((v, i) => v - at[i]!));
}

/** The gap between the placed bars on either side of `across`, m; at a bar, the wider of its two gaps. */
function gapAt(positions: readonly number[], across: number): number | undefined {
  const at = [...new Set(positions.map((v) => Math.round(v * 1e6) / 1e6))].sort((p, q) => p - q), n = at.length;
  if (n < 2) return undefined;
  const i = at.findIndex((v) => v >= across - 1e-9);
  if (i < 0) return at[n - 1]! - at[n - 2]!;
  if (i === 0) return at[1]! - at[0]!;
  if (Math.abs(at[i]! - across) <= 1e-9) return Math.max(at[i]! - at[i - 1]!, i + 1 < n ? at[i + 1]! - at[i]! : 0);
  return at[i]! - at[i - 1]!;
}

export function governingCheck(checks: readonly SlabPlanCheck[], margin: (c: SlabPlanCheck) => number): SlabPlanCheck | undefined {
  const failing = checks.filter((c) => !c.ok);
  return [...(failing.length ? failing : checks)].sort((p, q) => margin(p) - margin(q))[0];
}

/** The bars of one face and direction lying at a point, added up per metre against what is required there, spaced as they are placed. */
export function stripCheck(packages: readonly SlabPackage[], layer: PlanLayer, d: PlanDir, at: number, across: number, where: string, required: number, sMax: number): SlabPlanCheck {
  const present = packages.filter((pk) => pk.dir === d && across >= pk.band.from - 1e-9 && across <= pk.band.to + 1e-9
    && pk.runs.some((r) => r.face === layer && at >= r.from - 1e-9 && at <= r.to + 1e-9));
  const provided = present.reduce((t, pk) => t + meshArea(pk.bars), 0);
  const perM = present.reduce((t, pk) => t + 1 / pk.bars.spacing, 0);
  const spacing = gapAt(present.flatMap((pk) => barPositions(pk)), across) ?? (perM > 0 ? 1 / perM : Infinity);
  return { layer, dir: d, where, required, provided, spacing, sMax, ok: provided >= required - 1e-6 && spacing <= sMax + 1e-6 };
}
