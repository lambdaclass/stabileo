import { axisLabelX, axisLabelY, type BuildingSpec, type Run } from '../../pro/ai-building/spec';
import { rcSlab } from './predimension';
import { RULES } from './rules';

export type DesignKind =
  | 'columnSlender' | 'columnSmall' | 'beamShallow' | 'beamNarrow' | 'slabThin' | 'spanLong'
  | 'wallsOneLine' | 'wallStopsAbove' | 'softStorey' | 'buildingSlender' | 'planElongated' | 'needsJoints';

/** A design decision of a building that the sourced rules advise against, with the rule and the numbers it read. */
export interface DesignFinding {
  kind: DesignKind;
  rule: string;
  params: Record<string, string | number>;
}

export interface DesignOptions { seismic?: boolean }

const r2 = (v: number) => Math.round(v * 100) / 100;
const ceil5 = (v: number) => Math.ceil(v * 20 - 1e-9) / 20;
const gaps = (axes: readonly number[]) => axes.slice(1).map((a, i) => a - axes[i]!);

function runSpans(r: Run, gx: readonly number[], gy: readonly number[]): number[] {
  const [i0, j0] = r.from, [i1, j1] = r.to;
  if (j0 === j1) return gx.slice(Math.min(i0, i1), Math.max(i0, i1));
  return gy.slice(Math.min(j0, j1), Math.max(j0, j1));
}

const sameRun = (a: Run, b: Run) => {
  const key = (r: Run) => [r.from, r.to].map((c) => c.join(',')).sort().join('|');
  return key(a) === key(b);
};

const overlaps = (a: Run, b: Run) => {
  const alongX = (r: Run) => r.from[1] === r.to[1];
  if (alongX(a) !== alongX(b)) return false;
  if (alongX(a)) {
    if (a.from[1] !== b.from[1]) return false;
    const [a0, a1] = [Math.min(a.from[0], a.to[0]), Math.max(a.from[0], a.to[0])];
    const [b0, b1] = [Math.min(b.from[0], b.to[0]), Math.max(b.from[0], b.to[0])];
    return a0 < b1 && b0 < a1;
  }
  if (a.from[0] !== b.from[0]) return false;
  const [a0, a1] = [Math.min(a.from[1], a.to[1]), Math.max(a.from[1], a.to[1])];
  const [b0, b1] = [Math.min(b.from[1], b.to[1]), Math.max(b.from[1], b.to[1])];
  return a0 < b1 && b0 < a1;
};

function median(v: readonly number[]): number {
  const s = [...v].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
}

/**
 * The decisions of a concrete building on a grid that the library's rules advise against: column
 * slenderness, beams and slabs too thin for their spans, spans past the beam-and-slab range, walls
 * that twist the building or stop above an open storey, and the building's own proportions. Every
 * rule is experimental and is read from the spec alone, before anything is solved.
 */
export function reviewBuilding(s: BuildingSpec, opts: DesignOptions = {}): DesignFinding[] {
  const out: DesignFinding[] = [];
  const gx = gaps(s.axesX), gy = gaps(s.axesY);
  const nx = s.axesX.length, ny = s.axesY.length;
  const storeys = s.levels.slice(1).map((l, k) => ({ level: l, h: l.z - s.levels[k]!.z }));

  const side = Math.min(s.column.b, s.column.h);
  let slender: { level: string; ratio: number } | null = null;
  const small: Record<'interior' | 'edge' | 'corner', { n: number; need: number }> = { interior: { n: 0, need: 0 }, edge: { n: 0, need: 0 }, corner: { n: 0, need: 0 } };
  const floor = opts.seismic ? 0.3 : 0.25;
  for (const { level, h } of storeys) {
    if (!level.columns.length) continue;
    const ratio = h / side;
    if (ratio >= 20 && (!slender || ratio > slender.ratio)) slender = { level: level.name, ratio };
    const clear = Math.max(0, h - s.beam.h);
    for (const [i, j] of level.columns) {
      const edges = Number(i === 0 || i === nx - 1) + Number(j === 0 || j === ny - 1);
      const pos = edges === 2 ? 'corner' : edges === 1 ? 'edge' : 'interior';
      const need = Math.max(floor, clear / (pos === 'corner' ? 8 : pos === 'edge' ? 9 : 10));
      if (side < need - 1e-9) { small[pos].n++; small[pos].need = Math.max(small[pos].need, need); }
    }
  }
  if (slender) out.push({ kind: 'columnSlender', rule: RULES.rcColumnSlenderness.id, params: { side: r2(side), ratio: Math.round(slender.ratio), level: slender.level } });
  const n = small.interior.n + small.edge.n + small.corner.n;
  if (n) out.push({ kind: 'columnSmall', rule: RULES.rcColumnSimplified.id, params: { n, side: r2(side), need: ceil5(Math.max(small.interior.need, small.edge.need, small.corner.need)) } });

  let span = 0, continuous = true;
  for (const l of s.levels) for (const b of l.beams) {
    const sp = runSpans(b, gx, gy);
    const longest = Math.max(0, ...sp);
    if (longest > span) { span = longest; continuous = sp.length > 1; }
  }
  if (span > 0) {
    const need = span / (continuous ? 14 : 11);
    if (s.beam.h < need - 1e-9) out.push({ kind: 'beamShallow', rule: RULES.rcBeamMinimum.id, params: { h: r2(s.beam.h), span: r2(span), need: ceil5(need) } });
    const minB = opts.seismic ? 0.25 : 0.2;
    if (s.beam.b < minB - 1e-9) out.push({ kind: 'beamNarrow', rule: RULES.rcBeamMinimum.id, params: { b: r2(s.beam.b), need: minB } });
  }

  let slabNeed = 0, panel: [number, number] = [0, 0];
  for (const l of s.levels) for (const [i, j] of l.slabs) {
    const a = gx[i], b = gy[j];
    if (a === undefined || b === undefined) continue;
    const t = rcSlab(Math.min(a, b), Math.max(a, b), nx > 2 || ny > 2).value;
    if (t > slabNeed) { slabNeed = t; panel = [r2(a), r2(b)]; }
  }
  if (slabNeed && s.slabThickness < slabNeed - 1e-9) out.push({ kind: 'slabThin', rule: RULES.rcSlabThickness.id, params: { t: r2(s.slabThickness), a: panel[0], b: panel[1], need: r2(slabNeed) } });

  const longGap = Math.max(0, ...gx, ...gy);
  if (longGap > 10 + 1e-9) out.push({ kind: 'spanLong', rule: RULES.rcGridSpacing.id, params: { span: r2(longGap) } });

  const lines = { x: new Set<number>(), y: new Set<number>() };
  for (const { level } of storeys) for (const w of level.walls) (w.from[1] === w.to[1] ? lines.x.add(w.from[1]) : lines.y.add(w.from[0]));
  for (const dir of ['x', 'y'] as const) {
    const set = lines[dir];
    if (set.size === 1) {
      const k = [...set][0]!;
      out.push({ kind: 'wallsOneLine', rule: RULES.rcWallsBalanced.id, params: { dir: dir.toUpperCase(), axis: dir === 'x' ? axisLabelY(k) : axisLabelX(k) } });
    }
  }
  for (let k = 1; k < storeys.length; k++) {
    const below = storeys[k - 1]!.level.walls;
    const loose = storeys[k]!.level.walls.filter((w) => !below.some((b) => sameRun(w, b) || overlaps(w, b)));
    if (loose.length) { out.push({ kind: 'wallStopsAbove', rule: RULES.rcWallsContinuous.id, params: { n: loose.length, level: storeys[k - 1]!.level.name } }); break; }
  }

  if (storeys.length >= 3) {
    const typical = median(storeys.slice(1).map((x) => x.h));
    if (storeys[0]!.h > 1.4 * typical + 1e-9) out.push({ kind: 'softStorey', rule: RULES.rcStoreyRegular.id, params: { h: r2(storeys[0]!.h), typical: r2(typical) } });
  }

  const width = Math.min(s.axesX.at(-1)! - s.axesX[0]!, s.axesY.at(-1)! - s.axesY[0]!);
  const length = Math.max(s.axesX.at(-1)! - s.axesX[0]!, s.axesY.at(-1)! - s.axesY[0]!);
  const height = s.levels.at(-1)!.z - s.levels[0]!.z;
  if (width > 0 && height / width >= 6) out.push({ kind: 'buildingSlender', rule: RULES.buildingSlenderness.id, params: { ratio: Math.round((height / width) * 10) / 10 } });
  if (width > 0 && length / width > 4) out.push({ kind: 'planElongated', rule: RULES.buildingPlanAspect.id, params: { ratio: Math.round((length / width) * 10) / 10 } });
  if (length > 105) out.push({ kind: 'needsJoints', rule: RULES.buildingJoints.id, params: { length: Math.round(length) } });
  return out;
}
