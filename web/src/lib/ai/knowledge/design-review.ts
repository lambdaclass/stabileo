import { axisLabelX, axisLabelY, type BuildingSpec } from '../../pro/ai-building/spec';
import type { PlanBuildingSpec } from '../../pro/ai-building/plan-spec';
import { isSeismic } from './building-sizes';
import { panelsFromBoxes, planSlabPanels, unreadSlabs } from './plan-sizes';
import { DEFAULT_CODE, slabPanelThickness, type SlabPanel } from './rc-sizing';
import type { KnowledgeCode } from './rules';
import { RULES, param } from './rules';

export type DesignKind =
  | 'columnSlender' | 'columnSmall' | 'beamShallow' | 'beamNarrow' | 'slabThin' | 'spanLong'
  | 'wallsOneLine' | 'wallStopsAbove' | 'softStorey' | 'buildingSlender' | 'planElongated' | 'needsJoints'
  | 'columnTransfer' | 'wallSlender' | 'beamSeismic' | 'wallsSeismic' | 'beamBreaks' | 'slabStep' | 'slabPanelLarge' | 'slabSupport' | 'slabUnread';

/** A design decision of a building that the sourced rules advise against, with the rule and the numbers it read. */
export interface DesignFinding {
  kind: DesignKind;
  rule: string;
  params: Record<string, string | number>;
}

/** `code`: the concrete code the project designs to; its rules' parameters are read for it. */
export interface DesignOptions { seismic?: boolean; code?: KnowledgeCode }

export type XY = readonly [number, number];
export interface Col { at: XY; b: number; h: number; storey: number }
export interface Beam { level: number; a: XY; b: XY; w: number; d: number; flat: boolean }
export interface Wall { storey: number; a: XY; b: XY; t: number }
/** A solid slab panel as it rests (`rc-sizing.ts`), and its thickness. */
export interface Slab { panel: SlabPanel; t: number }
export interface Frame {
  levels: ReadonlyArray<{ name: string; z: number }>;
  cols: Col[];
  beams: Beam[];
  walls: Wall[];
  slabs: Slab[];
  /** Whether masonry partitions or infills stand on the floors. */
  partitions: boolean;
  lineName: (dir: 'x' | 'y', at: number) => string;
}

const TOL = 0.3;
const r2 = (v: number) => Math.round(v * 100) / 100;
const ceil5 = (v: number) => Math.ceil(v * 20 - 1e-9) / 20;
const sub = (p: XY, q: XY): XY => [p[0] - q[0], p[1] - q[1]];
const dot = (p: XY, q: XY) => p[0] * q[0] + p[1] * q[1];
const len = (p: XY) => Math.hypot(p[0], p[1]);

function fromGrid(s: BuildingSpec, code: KnowledgeCode = DEFAULT_CODE): Frame {
  const P = (c: readonly [number, number]): XY => [s.axesX[c[0]]!, s.axesY[c[1]]!];
  const cols: Col[] = [], beams: Beam[] = [], walls: Wall[] = [], slabs: Slab[] = [];
  s.levels.forEach((l, k) => {
    if (k === 0) return;
    for (const c of l.columns) cols.push({ at: P(c), b: s.column.b, h: s.column.h, storey: k });
    for (const w of l.walls) walls.push({ storey: k, a: P(w.from), b: P(w.to), t: s.wallThickness });
    for (const r of l.beams) beams.push({ level: k, a: P(r.from), b: P(r.to), w: s.beam.b, d: s.beam.h, flat: false });
    const boxes = l.slabs.map(([i, j]) => {
      const x0 = s.axesX[i]!, x1 = s.axesX[i + 1]!, y0 = s.axesY[j]!, y1 = s.axesY[j + 1]!;
      return [x0, x1, y0, y1].every(Number.isFinite) ? { x0, x1, y0, y1 } : null;
    });
    const supports = [...l.beams, ...l.walls].map((r) => [P(r.from), P(r.to)] as const);
    for (const p of panelsFromBoxes(boxes, supports, false, code)) if (p) slabs.push({ panel: p.panel, t: s.slabThickness });
  });
  const name = (axes: readonly number[], label: (i: number) => string, at: number) => {
    const i = axes.findIndex((v) => Math.abs(v - at) < 1e-6);
    return i >= 0 ? label(i) : `${r2(at)}`;
  };
  return {
    levels: s.levels, cols, beams, walls, slabs, partitions: false,
    lineName: (dir, at) => (dir === 'x' ? name(s.axesY, axisLabelY, at) : name(s.axesX, axisLabelX, at)),
  };
}

export function fromPlan(s: PlanBuildingSpec, code: KnowledgeCode = DEFAULT_CODE): Frame {
  const idx = new Map(s.levels.map((l, k) => [l.name, k]));
  const cols: Col[] = [], walls: Wall[] = [], slabs: Slab[] = [];
  for (const c of s.columns) {
    const lo = idx.get(c.from) ?? 0, hi = idx.get(c.to) ?? 0;
    for (let k = lo + 1; k <= hi; k++) cols.push({ at: c.at, b: c.b, h: c.h, storey: k });
  }
  for (const w of s.walls) {
    if (w.type !== 'concrete') continue;
    const lo = idx.get(w.bottom) ?? 0, hi = idx.get(w.top) ?? 0;
    for (let k = lo + 1; k <= hi; k++) walls.push({ storey: k, a: w.from, b: w.to, t: w.thickness });
  }
  const beams: Beam[] = s.beams.map((b) => ({ level: idx.get(b.level) ?? 0, a: b.from, b: b.to, w: b.b, d: b.h, flat: b.flat }));
  const partitions = s.walls.some((w) => w.type !== 'concrete');
  // The same panels the predimensioning reads: how each rests and what it is continuous with.
  for (const level of new Set(s.slabs.map((x) => x.level))) {
    for (const p of planSlabPanels(s, level, code)) if (p) slabs.push({ panel: p.panel, t: s.slabs[p.slab]!.thickness });
  }
  return { levels: s.levels, cols, beams, walls, slabs, partitions, lineName: (dir, at) => `${dir === 'x' ? 'y' : 'x'} = ${r2(at)} m` };
}

const direction = (a: XY, b: XY): 'x' | 'y' | null => {
  const [dx, dy] = sub(b, a);
  if (Math.abs(dy) <= 0.05 * Math.abs(dx)) return 'x';
  if (Math.abs(dx) <= 0.05 * Math.abs(dy)) return 'y';
  return null;
};

export interface Line { level: number; origin: XY; u: XY; parts: Array<{ t0: number; t1: number; d: number; w: number }> }

/** Beams of one level merged into straight lines, each part kept with its own depth. */
export function beamLines(beams: readonly Beam[]): Line[] {
  const lines: Line[] = [];
  for (const b of beams) {
    if (b.flat) continue;
    const L = len(sub(b.b, b.a));
    if (L < 1e-6) continue;
    const u: XY = [(b.b[0] - b.a[0]) / L, (b.b[1] - b.a[1]) / L];
    let line = lines.find((l) => l.level === b.level && Math.abs(Math.abs(dot(l.u, u)) - 1) < 1e-3 && Math.abs(dot(sub(b.a, l.origin), [-l.u[1], l.u[0]])) < TOL / 3);
    if (!line) { line = { level: b.level, origin: b.a, u, parts: [] }; lines.push(line); }
    const ta = dot(sub(b.a, line.origin), line.u), tb = dot(sub(b.b, line.origin), line.u);
    line.parts.push({ t0: Math.min(ta, tb), t1: Math.max(ta, tb), d: b.d, w: b.w });
  }
  return lines;
}

/** A span between two supports, `ends` of them continuing past it; or a cantilever past the last support of a run. */
export interface Span { span: number; ends: 0 | 1 | 2 | 'cantilever'; d: number; w: number; t0: number; t1: number }

/** The spans of a beam line between the columns and walls that carry it, each with how many of its ends continue past the support. */
export function lineSpans(line: Line, cols: readonly Col[], walls: readonly Wall[]): Span[] {
  const covering = (t: number) => line.parts.filter((p) => t >= p.t0 - 1e-6 && t <= p.t1 + 1e-6);
  const covered = (t: number) => covering(t).length > 0;
  const normal: XY = [-line.u[1], line.u[0]];
  const ts: number[] = [];
  const onWall: Array<[number, number]> = [];
  for (const c of cols) {
    if (c.storey !== line.level) continue;
    const rel = sub(c.at, line.origin);
    if (Math.abs(dot(rel, normal)) <= TOL + Math.max(c.b, c.h) / 2) ts.push(dot(rel, line.u));
  }
  for (const w of walls) {
    if (w.storey !== line.level) continue;
    const ra = sub(w.a, line.origin), rb = sub(w.b, line.origin);
    const na = dot(ra, normal), nb = dot(rb, normal);
    if (Math.abs(na) <= TOL && Math.abs(nb) <= TOL) {
      const t0 = Math.min(dot(ra, line.u), dot(rb, line.u)), t1 = Math.max(dot(ra, line.u), dot(rb, line.u));
      onWall.push([t0, t1]); ts.push(t0, t1);
    } else if (na * nb <= 0 && Math.abs(na - nb) > 1e-9) {
      const f = na / (na - nb);
      ts.push(dot(ra, line.u) + f * (dot(rb, line.u) - dot(ra, line.u)));
    }
  }
  const sup = [...new Set(ts.filter(covered).map((t) => Math.round(t * 1000) / 1000))].sort((a, b) => a - b);
  const out: Span[] = [];
  const of = (t0: number, t1: number) => { const here = covering((t0 + t1) / 2); return { d: Math.min(...here.map((p) => p.d)), w: Math.min(...here.map((p) => p.w)) }; };
  for (let k = 0; k + 1 < sup.length; k++) {
    const t0 = sup[k]!, t1 = sup[k + 1]!, mid = (t0 + t1) / 2;
    // A span is a beam only if beams cover all of it: a gap anywhere along it, not only at its middle, breaks it.
    if (t1 - t0 < 0.5 || !coveredRuns(line.parts).some(([a, b]) => a <= t0 + 1e-3 && b >= t1 - 1e-3) || onWall.some(([a, b]) => mid >= a && mid <= b)) continue;
    // A span continues past a support only where the beam goes on into another span or a cantilever.
    const ends = (Number(covered(t0 - 0.2)) + Number(covered(t1 + 0.2))) as 0 | 1 | 2;
    out.push({ span: t1 - t0, ends, ...of(t0, t1), t0, t1 });
  }
  // A beam that runs on past the first or last support of its run is a cantilever there.
  for (const run of coveredRuns(line.parts)) {
    const inside = sup.filter((t) => t >= run[0] - 1e-6 && t <= run[1] + 1e-6);
    if (!inside.length) continue;
    const first = inside[0]!, last = inside[inside.length - 1]!;
    if (first - run[0] >= CANTILEVER_MIN_M) out.push({ span: first - run[0], ends: 'cantilever', ...of(run[0], first), t0: run[0], t1: first });
    if (run[1] - last >= CANTILEVER_MIN_M) out.push({ span: run[1] - last, ends: 'cantilever', ...of(last, run[1]), t0: last, t1: run[1] });
  }
  return out.sort((a, b) => a.t0 - b.t0);
}

/** Shorter than this past its last support, a beam's end is a seat, not a cantilever, m. */
const CANTILEVER_MIN_M = 0.3;

/** The stretches of a line its beams cover without a gap. */
function coveredRuns(parts: Line['parts']): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const p of [...parts].sort((a, b) => a.t0 - b.t0)) {
    const last = out[out.length - 1];
    if (last && p.t0 <= last[1] + 1e-3) last[1] = Math.max(last[1], p.t1);
    else out.push([p.t0, p.t1]);
  }
  return out;
}

/**
 * A line's spans in runs that are built as one beam: consecutive spans sharing their support,
 * cantilevers with the span they leave. A gap or a wall between spans starts another run, so two
 * beams on one axis that do not meet are sized and read apart.
 */
export function spanRuns(spans: readonly Span[]): Span[][] {
  const runs: Span[][] = [];
  for (const s of [...spans].sort((a, b) => a.t0 - b.t0)) {
    const run = runs[runs.length - 1], last = run?.[run.length - 1];
    if (last && Math.abs(last.t1 - s.t0) < 1e-3) run!.push(s);
    else runs.push([s]);
  }
  return runs;
}

function position(c: Col, same: readonly Col[]): 'interior' | 'edge' | 'corner' {
  const toward = (axis: 0 | 1, sign: number) => same.some((o) => o !== c
    && Math.abs(o.at[1 - axis]! - c.at[1 - axis]!) <= TOL
    && (o.at[axis]! - c.at[axis]!) * sign > TOL);
  const missX = Number(!toward(0, 1)) + Number(!toward(0, -1)), missY = Number(!toward(1, 1)) + Number(!toward(1, -1));
  if (missX && missY) return 'corner';
  return missX || missY ? 'edge' : 'interior';
}

function median(v: readonly number[]): number {
  const s = [...v].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
}

function onSegment(p: XY, w: Wall): boolean {
  const d = sub(w.b, w.a), L = len(d);
  if (L < 1e-6) return len(sub(p, w.a)) <= TOL;
  const t = dot(sub(p, w.a), d) / (L * L);
  if (t < -TOL / L || t > 1 + TOL / L) return false;
  return Math.abs(dot(sub(p, w.a), [-d[1] / L, d[0] / L])) <= TOL;
}

function overlapping(a: Wall, b: Wall): boolean {
  const L = len(sub(a.b, a.a));
  if (L < 1e-6) return false;
  const u: XY = [(a.b[0] - a.a[0]) / L, (a.b[1] - a.a[1]) / L], n: XY = [-u[1], u[0]];
  const ra = sub(b.a, a.a), rb = sub(b.b, a.a);
  if (Math.abs(dot(ra, n)) > TOL || Math.abs(dot(rb, n)) > TOL) return false;
  const t0 = Math.min(dot(ra, u), dot(rb, u)), t1 = Math.max(dot(ra, u), dot(rb, u));
  return Math.min(t1, L) - Math.max(t0, 0) > TOL;
}

function review(f: Frame, opts: DesignOptions): DesignFinding[] {
  const code = opts.code ?? DEFAULT_CODE;
  const out: DesignFinding[] = [];
  const storeys = f.levels.slice(1).map((l, k) => ({ name: l.name, h: l.z - f.levels[k]!.z }));
  const deepest = new Map<number, number>();
  for (const b of f.beams) if (!b.flat) deepest.set(b.level, Math.max(deepest.get(b.level) ?? 0, b.d));

  let slender: { level: string; ratio: number; side: number } | undefined;
  const small = { at: new Set<string>(), side: Infinity, need: 0 };
  const sim = RULES.rcColumnSimplified;
  const floor = param(sim, opts.seismic ? 'seismicMinSideM' : 'minSideM', code);
  storeys.forEach((st, k) => {
    const same = f.cols.filter((c) => c.storey === k + 1);
    const clear = Math.max(0, st.h - (deepest.get(k + 1) ?? 0));
    for (const c of same) {
      const side = Math.min(c.b, c.h);
      const ratio = st.h / side;
      if (ratio >= param(RULES.rcColumnSlenderness, 'maxRatio', code) && (!slender || ratio > slender.ratio)) slender = { level: st.name, ratio, side };
      const pos = position(c, same);
      const need = Math.max(floor, clear / param(sim, `${pos}Divisor`, code));
      if (side < need - 1e-9) { small.at.add(`${r2(c.at[0])},${r2(c.at[1])}`); small.side = Math.min(small.side, side); small.need = Math.max(small.need, need); }
    }
  });
  if (slender) out.push({ kind: 'columnSlender', rule: RULES.rcColumnSlenderness.id, params: { side: r2(slender.side), ratio: Math.round(slender.ratio), level: slender.level } });
  if (small.at.size) out.push({ kind: 'columnSmall', rule: RULES.rcColumnSimplified.id, params: { n: small.at.size, side: r2(small.side), need: ceil5(small.need) } });

  for (let k = 2; k <= storeys.length; k++) {
    const below = f.cols.filter((c) => c.storey === k - 1), wallsBelow = f.walls.filter((w) => w.storey === k - 1);
    const carried = (c: Col) => below.some((o) => len(sub(o.at, c.at)) <= TOL + Math.max(o.b, o.h, c.b, c.h) / 2) || wallsBelow.some((w) => onSegment(c.at, w));
    const loose = f.cols.filter((c) => c.storey === k && !carried(c));
    if (loose.length) { out.push({ kind: 'columnTransfer', rule: RULES.rcColumnTransfer.id, params: { n: loose.length, level: storeys[k - 2]!.name, at: `${r2(loose[0]!.at[0])}, ${r2(loose[0]!.at[1])}` } }); break; }
  }

  let slenderWall: { ratio: number; t: number; level: string } | undefined;
  storeys.forEach((st, k) => {
    const clear = Math.max(0, st.h - (deepest.get(k + 1) ?? 0));
    for (const w of f.walls) {
      if (w.storey !== k + 1 || w.t <= 0) continue;
      const ratio = clear / w.t;
      if (ratio > param(RULES.rcWallSlender, 'maxClearOverThickness', code) + 1e-9 && (!slenderWall || ratio > slenderWall.ratio)) slenderWall = { ratio, t: w.t, level: st.name };
    }
  });
  if (slenderWall) out.push({ kind: 'wallSlender', rule: RULES.rcWallSlender.id, params: { t: r2(slenderWall.t), ratio: Math.round(slenderWall.ratio), level: slenderWall.level } });

  let shallow: { h: number; span: number; need: number } | undefined;
  let lanky: { span: number; b: number; h: number; ratio: number; index: number } | undefined;
  let longest = 0;
  for (const line of beamLines(f.beams)) for (const s of lineSpans(line, f.cols, f.walls)) {
    longest = Math.max(longest, s.span);
    const need = s.span / param(RULES.rcBeamMinimum, s.ends === 'cantilever' ? 'cantileverDivisor' : s.ends === 2 ? 'bothEndsDivisor' : s.ends === 1 ? 'oneEndDivisor' : 'freeDivisor', code);
    if (s.d < need - 1e-9 && (!shallow || need / s.d > shallow.need / shallow.h)) shallow = { h: s.d, span: s.span, need };
    if (opts.seismic && s.w > 0) {
      const ratio = s.span / s.w, index = (s.span * s.d) / (s.w * s.w);
      if ((ratio > param(RULES.rcBeamSeismic, 'maxSpanOverWidth', code) + 1e-9 || index > param(RULES.rcBeamSeismic, 'maxSpanDepthOverWidthSquared', code) + 1e-9) && (!lanky || index > lanky.index)) lanky = { span: s.span, b: s.w, h: s.d, ratio, index };
    }
  }
  if (lanky) out.push({ kind: 'beamSeismic', rule: RULES.rcBeamSeismic.id, params: { b: r2(lanky.b), h: r2(lanky.h), span: r2(lanky.span), ratio: Math.round(lanky.ratio), index: Math.round(lanky.index) } });
  if (shallow) out.push({ kind: 'beamShallow', rule: RULES.rcBeamMinimum.id, params: { h: r2(shallow.h), span: r2(shallow.span), need: ceil5(shallow.need) } });
  const minB = param(RULES.rcBeamMinimum, opts.seismic ? 'seismicMinWidthM' : 'minWidthM', code);
  const narrow = Math.min(Infinity, ...f.beams.filter((b) => !b.flat).map((b) => b.w));
  if (narrow < minB - 1e-9) out.push({ kind: 'beamNarrow', rule: RULES.rcBeamMinimum.id, params: { b: r2(narrow), need: minB } });

  let thin: { t: number; a: number; b: number; need: number; partitions: boolean } | undefined;
  let unresolved = 0;
  for (const s of f.slabs) {
    const size = slabPanelThickness({ ...s.panel, partitions: f.partitions }, { code });
    if (size.thicknessM === null) { unresolved++; continue; }
    const need = size.thicknessM;
    if (s.t < need - 1e-9 && (!thin || need - s.t > thin.need - thin.t)) thin = { t: s.t, a: r2(Math.min(s.panel.xM, s.panel.yM)), b: r2(Math.max(s.panel.xM, s.panel.yM)), need, partitions: f.partitions && size.oneWay };
  }
  if (thin) out.push({ kind: 'slabThin', rule: thin.partitions ? RULES.rcSlabPartitions.id : RULES.rcSlabThickness.id, params: { t: r2(thin.t), a: thin.a, b: thin.b, need: r2(thin.need) } });
  if (unresolved) out.push({ kind: 'slabSupport', rule: RULES.rcSlabThickness.id, params: { n: unresolved } });

  if (longest > param(RULES.rcGridSpacing, 'maxSpanM', code) + 1e-9) out.push({ kind: 'spanLong', rule: RULES.rcGridSpacing.id, params: { span: r2(longest) } });

  for (const dir of ['x', 'y'] as const) {
    const at = f.walls.filter((w) => direction(w.a, w.b) === dir).map((w) => (dir === 'x' ? w.a[1] : w.a[0]));
    const distinct = at.reduce<number[]>((acc, v) => (acc.some((a) => Math.abs(a - v) <= TOL) ? acc : [...acc, v]), []);
    if (distinct.length === 1) out.push({ kind: 'wallsOneLine', rule: RULES.rcWallsBalanced.id, params: { dir: dir.toUpperCase(), axis: f.lineName(dir, distinct[0]!) } });
  }
  if (opts.seismic) {
    const without = (['x', 'y'] as const).filter((dir) => !f.walls.some((w) => direction(w.a, w.b) === dir));
    if (without.length) out.push({ kind: 'wallsSeismic', rule: RULES.rcWallsSeismic.id, params: { dir: without.map((d) => d.toUpperCase()).join('/') } });
  }
  for (let k = 2; k <= storeys.length; k++) {
    const below = f.walls.filter((w) => w.storey === k - 1);
    const loose = f.walls.filter((w) => w.storey === k && !below.some((b) => overlapping(w, b) || overlapping(b, w)));
    if (loose.length) { out.push({ kind: 'wallStopsAbove', rule: RULES.rcWallsContinuous.id, params: { n: loose.length, level: storeys[k - 2]!.name } }); break; }
  }

  if (storeys.length >= param(RULES.rcStoreyRegular, 'minStoreys')) {
    const typical = median(storeys.slice(1).map((x) => x.h));
    if (storeys[0]!.h > param(RULES.rcStoreyRegular, 'softRatio') * typical + 1e-9) out.push({ kind: 'softStorey', rule: RULES.rcStoreyRegular.id, params: { h: r2(storeys[0]!.h), typical: r2(typical) } });
  }

  const pts = [...f.cols.map((c) => c.at), ...f.walls.flatMap((w) => [w.a, w.b])];
  if (pts.length) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const dx = Math.max(...xs) - Math.min(...xs), dy = Math.max(...ys) - Math.min(...ys);
    const width = Math.min(dx, dy), length = Math.max(dx, dy);
    const height = f.levels.at(-1)!.z - f.levels[0]!.z;
    if (width > 0 && height / width >= param(RULES.buildingSlenderness, 'maxHeightOverWidth')) out.push({ kind: 'buildingSlender', rule: RULES.buildingSlenderness.id, params: { ratio: Math.round((height / width) * 10) / 10 } });
    if (width > 0 && length / width > param(RULES.buildingPlanAspect, 'maxLengthOverWidth')) out.push({ kind: 'planElongated', rule: RULES.buildingPlanAspect.id, params: { ratio: Math.round((length / width) * 10) / 10 } });
    if (length > param(RULES.buildingJoints, 'maxLengthM')) out.push({ kind: 'needsJoints', rule: RULES.buildingJoints.id, params: { length: Math.round(length), limit: param(RULES.buildingJoints, 'maxLengthM') } });
  }
  return out;
}

/**
 * The decisions of a concrete building that the library's rules advise against: column
 * slenderness, beams and slabs too thin for the spans between the columns and walls that carry
 * them, spans past the beam-and-slab range, walls that twist the building or stop above an open
 * storey, and the building's own proportions. Read from the spec alone, on a grid or on a plan,
 * before anything is solved; every rule is experimental.
 */
export function reviewBuilding(s: BuildingSpec | PlanBuildingSpec, opts: DesignOptions = {}): DesignFinding[] {
  const code = opts.code ?? DEFAULT_CODE;
  const frame = 'kind' in s ? fromPlan(s, code) : fromGrid(s, code);
  const out = review(frame, { ...opts, code, seismic: opts.seismic ?? isSeismic(s.seismicZone, code) });
  return 'kind' in s ? [...out, ...asBuilt(s, frame, code)] : out;
}

/**
 * What a plan building's sizes make hard to build: a beam line whose depth breaks too often or for
 * too little, continuous slab panels too far apart in thickness to stay continuous, solid panels
 * larger than a solid slab spans well.
 */
function asBuilt(s: PlanBuildingSpec, f: Frame, code: KnowledgeCode): DesignFinding[] {
  const out: DesignFinding[] = [];
  const L = RULES.rcBeamLine;
  let breaks: { n: number; small: number; level: string } | undefined;
  for (const line of beamLines(f.beams)) for (const spans of spanRuns(lineSpans(line, f.cols, f.walls))) {
    let n = 0, small = 0;
    spans.forEach((sp, k) => { if (k === 0) return; const dd = Math.abs(sp.d - spans[k - 1]!.d); if (dd > 1e-6) { n++; if (dd < param(L, 'minSavingM') - 1e-9) small++; } });
    if ((small > 0 || n > 2 * param(L, 'maxLoweredRuns')) && (!breaks || n > breaks.n)) breaks = { n, small, level: f.levels[line.level]?.name ?? '' };
  }
  if (breaks) out.push({ kind: 'beamBreaks', rule: L.id, params: { n: breaks.n, level: breaks.level, step: param(L, 'minSavingM') } });
  const step = param(RULES.rcSlabContinuity, 'maxStepM', code), wide = param(RULES.rcSlabPanelSize, 'maxShortM');
  let stepped: { a: number; b: number; level: string } | undefined, large: { a: number; b: number } | undefined;
  for (const level of new Set(s.slabs.map((x) => x.level))) {
    const panels = planSlabPanels(s, level, code);
    panels.forEach((p, a) => {
      if (!p) return;
      const short = Math.min(p.panel.xM, p.panel.yM), long = Math.max(p.panel.xM, p.panel.yM);
      if (short > wide + 1e-9 && (!large || short > large.a)) large = { a: r2(short), b: r2(long) };
      for (const b of p.continuousWith) {
        const q = panels[b];
        if (!q || b < a) continue;
        const ta = s.slabs[p.slab]!.thickness, tb = s.slabs[q.slab]!.thickness;
        if (Math.abs(ta - tb) > step + 1e-9 && (!stepped || Math.abs(ta - tb) > Math.abs(stepped.a - stepped.b))) stepped = { a: ta, b: tb, level };
      }
    });
  }
  if (stepped) out.push({ kind: 'slabStep', rule: RULES.rcSlabContinuity.id, params: { a: r2(Math.min(stepped.a, stepped.b)), b: r2(Math.max(stepped.a, stepped.b)), level: stepped.level } });
  if (large) out.push({ kind: 'slabPanelLarge', rule: RULES.rcSlabPanelSize.id, params: { a: large.a, b: large.b, max: wide } });
  // A slab not read as a panel (no outline found, or not a rectangle) is not reviewed: said so.
  const unread = [...new Set(s.slabs.map((x) => x.level))].flatMap((level) => unreadSlabs(s, level));
  if (unread.length) out.push({ kind: 'slabUnread', rule: RULES.rcSlabThickness.id, params: { n: unread.length, irregular: unread.filter((u) => u.reason === 'irregular').length } });
  return out;
}
