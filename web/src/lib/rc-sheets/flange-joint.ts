import { sha256Hex } from '../provenance/sha256';
import { barArea, meshArea, meshLabel } from './bars';
import { FLANGE_JOINT_MU, type BeamComboForces, type BeamRow } from './beam-row';
import { checkFlangeJoint } from './flange-joint-check';
import type { Fmt } from './format';
import { barsAcross, type LevelPlan, type PlanDir, type PlanSupport, type SlabPackage } from './slab-plan';
import { cirsocSlabDevelopment, type SlabRow } from './slab-row';
import { inRange, isGenerous, SLAB_BAR_RANGE, validFlangeJointInput, type FlangeJointInput, type StepGroup } from './types';

export interface FlangeJointContext {
  cover: number;
  fy: number;
  combinations: readonly { name: string; factors: readonly { caseId: number; factor: number }[] }[];
  fc: (key: string) => number | undefined;
  inputs?: Record<string, FlangeJointInput>;
}

type Point = { x: number; y: number; z?: number };
const positive = (n: number) => Number.isFinite(n) && n > 0;
const near = (a: number, b: number) => Math.abs(a - b) <= 1e-6;
const packageKey = (dir: PlanDir, panels: string[], from: number, to: number) => JSON.stringify([dir, ...panels, from, to]);
const strip = (dir: PlanDir, at: number, from: number, to: number) => `${dir}:${at}:${from}:${to}`;

// Only exact, unambiguous full spans. Index each level once, including the package's two panels.
function indexPlan(plan: LevelPlan) {
  const supports = new Map<string, PlanSupport | null>();
  const packages = new Map<string, SlabPackage | null>();
  for (const s of plan.supports) {
    const key = strip(s.dir, s.at, s.from, s.to);
    supports.set(key, supports.has(key) ? null : s);
  }
  for (const p of plan.packages) {
    if (p.kind !== 'support' || p.layer !== 'top' || p.panels.length !== 2) continue;
    const key = packageKey(p.dir, p.panels, p.band.from, p.band.to);
    packages.set(key, packages.has(key) ? null : p);
  }
  const checks = new Map(plan.checks.filter((c) => c.layer === 'top' && !c.kind).map((c) => [c.where, c]));
  return { supports, packages, checks, anchorage: plan.anchorage };
}

function withJoint(row: BeamRow, plan: ReturnType<typeof indexPlan>, slabs: ReadonlyMap<string, SlabRow>,
  nodes: ReadonlyMap<number, Point>, fmt: Fmt, ctx?: FlangeJointContext): BeamRow | undefined {
  const { line, flange, flangeUnknown, missing, oblique } = row.demand;
  const { avf } = row.req;
  if (!line || !flange || flange.kind !== 'T' || flange.own || flange.twice || flangeUnknown || missing?.length || oblique?.length
    || !avf || !positive(avf) || !positive(row.b) || !positive(flange.hf)) return;
  const a = nodes.get(line.startNode), b = nodes.get(line.endNode);
  if (!a || !b || a.z === undefined || a.z !== b.z || !Number.isFinite(a.z)) return;
  const dir = a.x === b.x ? 'x' : a.y === b.y ? 'y' : undefined;
  if (!dir || !Number.isFinite(a[dir])) return;
  const along = dir === 'x' ? 'y' : 'x';
  const lo = Math.min(a[along], b[along]), hi = Math.max(a[along], b[along]);
  if (!positive(hi - lo) || !near(hi - lo, row.length)) return;
  const s = plan.supports.get(strip(dir, a[dir], lo, hi));
  if (!s || s.kind !== 'beam' || !positive(s.half) || !near(s.half, row.b / 2) || !s.below || !s.above || s.below === s.above) return;
  const left = slabs.get(s.below), right = slabs.get(s.above);
  if (!left || !right || !near(left.demand.mid ?? 0, right.demand.mid ?? 0)) return;
  for (const panel of [left, right]) {
    const { bounds, openings, missing } = panel.demand;
    if (!bounds || panel.level !== row.level || !near(bounds.z, a.z) || !near(panel.h, flange.hf)
      || !near(panel === left ? bounds[`${dir}1`] : bounds[`${dir}0`], s.at)
      || !(bounds[`${along}0`] <= lo && bounds[`${along}1`] >= hi)
      || panel.status !== 'ok' || panel.ribs?.length || openings?.length || missing?.length) return;
  }
  const pk = plan.packages.get(packageKey(dir, [s.below, s.above], lo, hi));
  if (!pk || pk.stagger !== undefined || pk.anchor || pk.runs.length !== 1 || pk.reach.length !== 2) return;
  const [run] = pk.runs, [l, r] = pk.reach;
  if (!run || run.face !== 'top' || run.from !== pk.from || run.to !== pk.to || !l || !r
    || !near(l.at, s.at - s.half) || !near(r.at, s.at + s.half)
    || !near(l.at - run.from, l.length) || !near(run.to - r.at, r.length)) return;
  const { dia, spacing } = pk.bars;
  const ld = plan.anchorage.find((v) => v.dia === dia)?.ldTop;
  if (!ld || !inRange(dia, SLAB_BAR_RANGE) || ![ld, spacing, l.length, r.length, l.needed, r.needed].every(positive)
    || !Number.isFinite(spacing * 100) || !Number.isSafeInteger(pk.count) || pk.count !== barsAcross(hi - lo, spacing)) return;
  const area = meshArea(pk.bars);
  if (!positive(area)) return;
  const adopted = [left, right].every((panel) => {
    const mesh = panel.adopted[dir === 'x' ? 'topX' : 'topY'];
    return panel.isAdopted && mesh.dia === dia && mesh.spacing === spacing;
  });

  // Gross top steel and projected reaches only. Neither proves development, available steel
  // after other actions, casting conditions or net tension at the interface (§22.9.4–5).
  const group: StepGroup = { title: 'rcSheets.v.flangeJoint', steps: [
    { label: 'rcSheets.s.asReq', formula: `μ = ${fmt(FLANGE_JOINT_MU, 1)}`, value: `Avf = ${fmt(avf)} cm²/m` },
    { label: adopted ? 'rcSheets.s.adopted' : 'rcSheets.g.proposal', formula: `#${pk.mark} · ${meshLabel(pk.bars)} · ${dir.toUpperCase()}`,
      value: `A⊥ = ${fmt(area)} cm²/m${area < avf ? ' < Avf' : ''}`, ...(area < avf ? { ok: false } : {}) },
    { label: 'rcSheets.s.ldRow', formula: `ℓ− = ${fmt(l.length, 3)} m · ℓ+ = ${fmt(r.length, 3)} m`,
      value: `ℓd = ${fmt(ld, 3)} m`, ...(Math.min(l.length, r.length) < ld ? { ok: false } : {}) },
    { label: 'rcSheets.s.flangeJointPending', ok: false },
  ] };
  const result = { ...row, steps: [...row.steps, group] };
  // The support check can include bars terminating inside the web. Only pk crosses both faces.
  const support = plan.checks.get(s.id);
  if (!ctx || !adopted || !row.isAdopted || !support?.ok || support.dir !== dir
    || !positive(support.provided) || support.provided < area || !positive(support.spacing) || support.spacing > spacing + 1e-6) return result;
  return reviewedJoint(result, ctx, [left, right], pk, s, ld, area, group, fmt);
}

// Peaks alone cannot identify the force history. Hash each combination in station order,
// using five big-endian doubles and one flag per station to avoid rounding or saving a copy.
function stationHash(stations: BeamComboForces['stations']): string | undefined {
  if (!Array.isArray(stations) || !stations.length) return;
  const stride = 5 * Float64Array.BYTES_PER_ELEMENT + 1;
  const size = stations.length * stride;
  // sha256Hex rounds (size + 9) up to 64 bytes with signed 32-bit shifts.
  if (size + 9 + 63 > 0x7fffffff) return;
  const data = new DataView(new ArrayBuffer(size));
  let i = 0;
  for (const p of stations) {
    if (!p || typeof p.shear !== 'boolean' || !Number.isFinite(p.x) || !Number.isFinite(p.m)
      || !Number.isFinite(p.n) || !Number.isFinite(p.v) || !Number.isFinite(p.t)) return;
    data.setFloat64(i, p.x);
    data.setFloat64(i + 8, p.m);
    data.setFloat64(i + 16, p.n);
    data.setFloat64(i + 24, p.v);
    data.setFloat64(i + 32, p.t);
    data.setUint8(i + 40, p.shear ? 1 : 0);
    i += stride;
  }
  return sha256Hex(new Uint8Array(data.buffer));
}

/** Complete the joint only on the final adopted layout. No change to bar selection, line
 * detailing, the cached design, or any other verification on the span. */
function reviewedJoint(row: BeamRow, ctx: FlangeJointContext, panels: SlabRow[], pk: SlabPackage,
  s: PlanSupport, ldTop: number, area: number, group: StepGroup, fmt: Fmt): BeamRow {
  const { flange, combos, slabs } = row.demand;
  const vu = row.req.jointVu;
  const check = row.verifications.find((v) => v.label === group.title);
  if (row.status !== 'fail' || !check || check.ok || check.ratio === undefined || !positive(check.ratio)
    || !vu || !positive(vu) || ctx.fy !== 420 || !positive(ctx.cover) || !flange || !positive(flange.bf - row.b)
    || flange.bf - row.b > 16 * flange.hf + 1e-6 || flange.sides?.length !== 2 || !flange.sides.every((v) => near(v.hf, flange.hf) && positive(v.clear) && v.clear >= flange.bf - row.b)
    || slabs?.length !== 2 || slabs[0]!.side === slabs[1]!.side || !slabs.every((v) => near(v.top, 0) && near(v.hf, flange.hf))) return row;
  // Each overhang must accommodate half the effective flange. The existing shear estimate
  // divides the flange force equally. Do not apply it to an asymmetric T.
  const names = ctx.combinations.map((c) => c.name);
  if (!names.length || new Set(names).size !== names.length || combos.length !== names.length
    || combos.some((c, i) => c.combo !== names[i] || c.seismic || ![c.v, c.mStart, c.mSpan, c.mEnd, c.mPos, c.mNeg, c.t, c.nV, c.nStart, c.nSpan, c.nEnd].every(Number.isFinite))
    || ctx.combinations.some((c) => !c.factors.length || c.factors.some((f) => !Number.isFinite(f.factor)))) return row;
  const face = pk.dir === 'x' ? 'topX' : 'topY';
  for (const panel of panels) {
    const cases = panel.demand.combos;
    if (!panel.faces[face].ok || !cases || cases.length !== names.length
      || cases.some((c, i) => c.combo !== names[i] || ![c.topX, c.topY, c.bottomX, c.bottomY, c.qx, c.qy].every(Number.isFinite))) return row;
  }
  const strengths = [row, ...panels].map((p) => ctx.fc(p.key) ?? NaN);
  if (!strengths.every(positive)) return row;
  const fc = Math.min(...strengths);
  const { dia, spacing } = pk.bars;
  const { mandrel, pts, laps } = pk.shape;
  const [, start, end] = pts;
  if (!positive(mandrel) || pk.shape.dia !== dia || laps || pts.length !== 4 || !start || !end
    || !near(start[0], 0) || !near(end[0], pk.to - pk.from) || !near(start[1], end[1])
    || pk.reach.some((v) => v.length < v.needed)) return row;
  // Measure the straight portion up to the start of the bend, without counting the hook.
  const straight = Math.min(...pk.reach.map((v) => v.length)) - (mandrel + dia / 1000) / 2;
  const ld = Math.max(ldTop, cirsocSlabDevelopment({ fc, fy: ctx.fy }, dia, true, flange.hf, { cover: ctx.cover, spacing }).ldM);
  const reserved = Math.max(...panels.map((p) => p.faces[face].asReq));
  const provided = Math.min(area, barArea(dia) * pk.count / (s.to - s.from));
  if (![straight, ld, reserved, provided].every(positive)) return row;
  const section = { vu, fc, hf: flange.hf, area: provided, reserved, straight, ld };
  const forces = [];
  for (const { stations, ...summary } of combos) {
    const hash = stationHash(stations);
    if (!hash) return row;
    forces.push([summary, hash]);
  }
  // Version 1 omitted the stations. Never reuse those confirmations or a saved verdict.
  const basis = sha256Hex(JSON.stringify([2, row.key, row.level, row.demand.line, row.b, row.h, row.adopted, flange, s, pk.bars,
    pk.count, pk.reach, pk.shape, ctx.cover, strengths, section, ctx.combinations,
    forces, panels.map((p) => [p.key, p.demand.bounds, p.demand.mid, p.adopted, p.demand.combos])]));
  const input = ctx.inputs?.[row.key];
  const review = { basis, mark: pk.mark, fc, vu };
  const result: BeamRow = { ...row, jointReview: review };
  if (!validFlangeJointInput(input) || input.basis !== basis) return result;
  const test = checkFlangeJoint(input, section);
  if (!test) return result;
  const { cap, required, capacity, an, avf, ratio } = test;
  const concreteRatio = check.ratio;
  const ok = test.ok && concreteRatio <= 1;
  group.steps = [
    { label: 'rcSheets.s.adopted', formula: `#${pk.mark} · ${meshLabel(pk.bars)} · ${pk.dir.toUpperCase()}`, value: `A⊥ = ${fmt(provided)} cm²/m` },
    { label: 'rcSheets.s.ldRow', formula: `ℓ = ${fmt(straight, 3)} m`, value: `ℓd = ${fmt(ld, 3)} m`, ok: straight >= ld },
    { label: 'rcSheets.s.asReq', formula: `Avf + An + As = ${fmt(avf)} + ${fmt(an)} + ${fmt(reserved)}`,
      value: `${fmt(required)} / ${fmt(provided)} cm²/m`, ok: required <= provided },
    { label: 'rcSheets.v.flangeJoint', formula: `μ = ${fmt(FLANGE_JOINT_MU, 1)} · φ = ${fmt(0.75)} · f'c = ${fmt(fc)} MPa`,
      value: `Nu = ${fmt(input.nu)} kN/m · φVn = ${fmt(capacity)} kN/m`, ok },
  ];
  const verifications = row.verifications.map((v) => v === check ? { ...v, ok, ratio: Math.max(ratio, concreteRatio),
    demand: `Vu = ${fmt(test.vu)} kN/m · As ≥ ${fmt(required)} cm²/m`,
    capacity: `φVc = ${fmt(cap)} kN/m · A⊥ = ${fmt(provided)} cm²/m`,
  } : v);
  const generous = isGenerous(verifications);
  return { ...result, jointReview: { ...review, input }, verifications, generous,
    status: verifications.every((v) => v.ok) ? (generous ? 'warn' : 'ok') : 'fail' };
}

/** Join the finished plan to the sheet without changing cached rows, checks or design decisions. */
export function withFlangeJointSteps(beams: BeamRow[], slabs: readonly SlabRow[], plans: readonly LevelPlan[],
  nodes: ReadonlyMap<number, Point>, fmt: Fmt, ctx?: FlangeJointContext): BeamRow[] {
  if (!plans.length || !beams.some((r) => r.req.avf !== undefined && r.demand.flange?.kind === 'T')) return beams;
  const panels = new Map(slabs.map((s) => [s.key, s]));
  const levels = new Map(plans.map((p) => [p.level, indexPlan(p)]));
  return beams.map((row) => {
    const plan = levels.get(row.level ?? '');
    return (plan && withJoint(row, plan, panels, nodes, fmt, ctx)) ?? row;
  });
}
