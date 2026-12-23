/**
 * Reinforced-concrete members sized the way they are built: a beam line keeps one depth and
 * width but where dropping it pays (`rc.beam.line`), each slab panel takes its own thickness from
 * its spans and the edges it is continuous over, then the thinner of two continuous panels is
 * raised to within 2 cm of the other so that they stay continuous (`rc.slab.continuity`). Every
 * coefficient comes from the rules; the concrete code chooses among them.
 */
import type { KnowledgeCode } from './rules';
import { param, RULES } from './rules';

const ceilTo = (v: number, step: number) => Math.ceil(v / step - 1e-9) * step;
const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** How many ends of a span continue past its supports; a cantilever has one support. */
export type Ends = 0 | 1 | 2 | 'cantilever';

export interface RcOptions { partitions?: boolean; seismic?: boolean; code?: KnowledgeCode }

/** The concrete code the pure helpers read when none is passed; the app's entry points pass the project's. */
export const DEFAULT_CODE: KnowledgeCode = 'cirsoc-201-2025';

/** A beam span's least depth, by the economic ratio and the deflection ratio of its ends. */
export function beamSpanDepth(spanM: number, ends: Ends, o: RcOptions = {}): number {
  const d = RULES.rcBeamDepth, code = o.code ?? DEFAULT_CODE;
  const economic = ends === 'cantilever' ? 0 : spanM / param(d, ends === 0 ? 'simpleDivisor' : 'continuousDivisor', code);
  const minimum = o.partitions
    ? spanM / param(RULES.rcBeamMinimum, ends === 'cantilever' ? 'cantileverDivisor' : ends === 0 ? 'freeDivisor' : ends === 1 ? 'oneEndDivisor' : 'bothEndsDivisor', code)
    : spanM / param(d, ends === 'cantilever' ? 'cantileverMinDivisor' : ends === 0 ? 'simpleMinDivisor' : ends === 1 ? 'oneEndMinDivisor' : 'continuousMinDivisor', code);
  return Math.max(param(d, 'minDepthM', code), round3(ceilTo(Math.max(economic, minimum), param(d, 'stepM', code))));
}

/** A beam's width for its depth and its span, the seismic minimums included where they apply. */
export function beamWidth(depthM: number, spanM: number, o: RcOptions = {}): number {
  const w = RULES.rcBeamWidth, sw = RULES.rcBeamSeismic, code = o.code ?? DEFAULT_CODE;
  const seismic = o.seismic ? Math.max(param(sw, 'minWidthM', code), spanM / param(sw, 'maxSpanOverWidth', code), Math.sqrt((spanM * depthM) / param(sw, 'maxSpanDepthOverWidthSquared', code))) : 0;
  return Math.max(param(w, 'minWidthM', code), round3(ceilTo(Math.max(seismic, depthM / param(w, 'depthOverWidth', code)), param(w, 'stepM', code))));
}

export interface LineSpan { spanM: number; ends: Ends }
export interface LineSizes { depths: number[]; width: number; needs: number[] }

/**
 * The depths of a beam line's spans: one depth, the deepest any span needs, except along runs of
 * consecutive spans long enough and shallow enough that dropping them pays, at most as many runs
 * as the rule allows, the most worth it first. One width for the whole line.
 */
export function beamLineSizes(spans: readonly LineSpan[], o: RcOptions = {}): LineSizes {
  const L = RULES.rcBeamLine;
  const needs = spans.map((s) => beamSpanDepth(s.spanM, s.ends, o));
  const top = Math.max(...needs);
  const depths = needs.map(() => top);
  const runs: Array<{ from: number; to: number; depth: number; worth: number }> = [];
  let i = 0;
  while (i < spans.length) {
    if (top - needs[i]! < param(L, 'minSavingM') - 1e-9) { i++; continue; }
    let j = i;
    while (j + 1 < spans.length && top - needs[j + 1]! >= param(L, 'minSavingM') - 1e-9) j++;
    const length = spans.slice(i, j + 1).reduce((t, s) => t + s.spanM, 0);
    const depth = Math.max(...needs.slice(i, j + 1));
    const saving = top - depth;
    if (length >= param(L, 'minRunM') - 1e-9 && saving >= param(L, 'minSavingM') - 1e-9 && saving / top >= param(L, 'minSavingShare') - 1e-9) runs.push({ from: i, to: j, depth, worth: saving * length });
    i = j + 1;
  }
  for (const r of runs.sort((a, b) => b.worth - a.worth).slice(0, param(L, 'maxLoweredRuns'))) for (let k = r.from; k <= r.to; k++) depths[k] = r.depth;
  const width = Math.max(...spans.map((s, k) => beamWidth(depths[k]!, s.spanM, o)));
  return { depths, width, needs };
}

export type PanelSide = 'x0' | 'x1' | 'y0' | 'y1';
export const PANEL_SIDES: readonly PanelSide[] = ['x0', 'x1', 'y0', 'y1'];
type Sides = Readonly<Record<PanelSide, boolean>>;

/**
 * A slab panel: its spans along x and y, which of its sides rest on a beam or a wall, and over
 * which supported sides it is continuous with the next panel.
 */
export interface SlabPanel {
  xM: number;
  yM: number;
  supported: Sides;
  continuous: Sides;
  partitions?: boolean;
}

/**
 * How a panel carries its load, read from the sides it rests on: two-way on four sides up to the
 * aspect the rule allows; one-way between a pair of opposite supported sides (on four sides past
 * that aspect, across the short span); a cantilever from its one supported side only where it is
 * continuous over it, a back span holding it. A panel on no side, on two adjacent sides, or on one
 * side with nothing behind it is not sized: it is said so.
 */
export type Bearing =
  | { kind: 'twoWay'; shortM: number; longM: number }
  | { kind: 'oneWay'; along: 'x' | 'y'; spanM: number; ends: 0 | 1 | 2 }
  | { kind: 'cantilever'; along: 'x' | 'y'; spanM: number }
  | { kind: 'unsupported' }
  | { kind: 'ambiguous' };

export function slabBearing(p: SlabPanel, o: RcOptions = {}): Bearing {
  const s = p.supported, n = PANEL_SIDES.filter((k) => s[k]).length;
  const pairX = s.x0 && s.x1, pairY = s.y0 && s.y1;
  const ends = (a: PanelSide, b: PanelSide) => (Number(p.continuous[a]) + Number(p.continuous[b])) as 0 | 1 | 2;
  const oneWay = (along: 'x' | 'y'): Bearing => (along === 'x' ? { kind: 'oneWay', along, spanM: p.xM, ends: ends('x0', 'x1') } : { kind: 'oneWay', along, spanM: p.yM, ends: ends('y0', 'y1') });
  if (n === 0) return { kind: 'unsupported' };
  if (n === 4) {
    const shortM = Math.min(p.xM, p.yM), longM = Math.max(p.xM, p.yM);
    if (longM / shortM <= param(RULES.rcSlabThickness, 'oneWayAspect', o.code ?? DEFAULT_CODE) + 1e-9) return { kind: 'twoWay', shortM, longM };
    return oneWay(p.xM <= p.yM ? 'x' : 'y');
  }
  if (pairX && !pairY) return oneWay('x');
  if (pairY && !pairX) return oneWay('y');
  if (n === 1) {
    const side = PANEL_SIDES.find((k) => s[k])!;
    if (!p.continuous[side]) return { kind: 'ambiguous' };
    const along = side === 'x0' || side === 'x1' ? 'x' : 'y';
    return { kind: 'cantilever', along, spanM: along === 'x' ? p.xM : p.yM };
  }
  return { kind: 'ambiguous' };
}

export type SlabSize =
  | { thicknessM: number; oneWay: boolean; bearing: Exclude<Bearing, { kind: 'unsupported' | 'ambiguous' }> }
  | { thicknessM: null; oneWay: null; bearing: Extract<Bearing, { kind: 'unsupported' | 'ambiguous' }> };

/**
 * One panel's least thickness for the way it carries its load: one-way and cantilevers by the ratio
 * of their span, two-way by the code's formula under the rule's hypotheses (αfm = 2, the axis span
 * for the clear span, edge beams stiff enough that a discontinuous edge adds nothing). Null with the
 * reason for a panel whose supports do not say how it carries.
 */
export function slabPanelThickness(p: SlabPanel, o: RcOptions = {}): SlabSize {
  const r = RULES.rcSlabThickness, under = RULES.rcSlabPartitions, code = o.code ?? DEFAULT_CODE;
  const step = param(r, 'stepM', code), oneWayMin = param(r, 'oneWayMinM', code);
  const bearing = slabBearing(p, o);
  if (bearing.kind === 'unsupported' || bearing.kind === 'ambiguous') return { thicknessM: null, oneWay: null, bearing };
  if (bearing.kind === 'cantilever') {
    const t = Math.max(oneWayMin, bearing.spanM / (p.partitions ? param(under, 'cantileverDivisor', code) : param(r, 'cantileverDivisor', code)));
    return { thicknessM: round3(ceilTo(t, step)), oneWay: true, bearing };
  }
  if (bearing.kind === 'oneWay') {
    const ends = bearing.ends;
    const divisor = p.partitions
      ? param(under, ends === 2 ? 'continuousDivisor' : ends === 1 ? 'oneEndDivisor' : 'simpleDivisor', code)
      : param(r, ends === 2 ? 'oneWayContinuousDivisor' : ends === 1 ? 'oneWayOneEndDivisor' : 'oneWaySimpleDivisor', code);
    return { thicknessM: round3(ceilTo(Math.max(oneWayMin, bearing.spanM / divisor), step)), oneWay: true, bearing };
  }
  const beta = bearing.longM / bearing.shortM;
  const t = (bearing.longM * (0.8 + param(r, 'fyMPa', code) / 1400)) / (param(r, 'twoWayBase', code) + param(r, 'twoWayBetaFactor', code) * beta);
  return { thicknessM: round3(ceilTo(Math.max(param(r, 'twoWayMinM', code), t), step)), oneWay: false, bearing };
}

/** A panel resting on its four sides, continuous over all of them or over none: a bay of a framed grid. */
export function framedPanel(xM: number, yM: number, continuous: boolean, partitions = false): SlabPanel {
  const all = { x0: true, x1: true, y0: true, y1: true };
  const cont = { x0: continuous, x1: continuous, y0: continuous, y1: continuous };
  return { xM, yM, supported: all, continuous: cont, partitions };
}

/**
 * Panels' thicknesses after the thinner of every pair continuous over a shared edge is raised to
 * within the step the continuity allows; repeated until no pair is farther apart.
 */
export function harmonizeSlabs(thickness: readonly number[], continuous: ReadonlyArray<readonly [number, number]>, code: KnowledgeCode = DEFAULT_CODE): number[] {
  const step = param(RULES.rcSlabContinuity, 'maxStepM', code);
  const t = [...thickness];
  for (let pass = 0; pass < t.length + 1; pass++) {
    let changed = false;
    for (const [a, b] of continuous) {
      const [lo, hi] = t[a]! < t[b]! ? [a, b] : [b, a];
      if (t[hi]! - t[lo]! > step + 1e-9) { t[lo] = round3(t[hi]! - step); changed = true; }
    }
    if (!changed) break;
  }
  return t;
}
