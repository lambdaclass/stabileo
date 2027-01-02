import { computeAsFlexure, slabProvisions, stripCapacity } from '../engine/codes/argentina/losas';
import { sqrtFcCapped } from '../engine/detailing/punching-shear';
import { presizeFooting } from '../model/foundation/presize';
import { barArea } from './bars';
import {
  ASSUMED_FILL_WEIGHT, LIFTS, bearingHolds, bearingReading, bearingStrength, ceilTo, edgeFactorOf, faceReading, factoredField, centredWeight, leanOf, UNLOADED, worseOf, type BandReading, r3, serviceBearing, shortSide, standingOf, stands, worstStanding,
  baseWeight, upliftOf, type FootingPlan, type ServiceBearing, type StandingReading, type UpliftReading,
} from './footing-mechanics';
import { footingPunching, type FootingPunching } from './footing-critical';
import { bandShare, isBanded, layerAnchorage, meshArea, proposeLayer } from './footing-mesh';
import { placedDowelDiameter } from './footing-types';
import type { ColumnBarsAtBase, FootingAdopted, FootingContext, FootingDemand, FootingDirection, FootingLayers, FootingMesh, FootingRowDowels } from './footing-types';
import type { Materials } from './types';
import { balanceOf, type Balance } from './footing-balance';
import { needsOf } from './footing-needs';
import { liftedHolds, liftedRatios, liftedTop, proposeTops, topDepth } from './footing-lifted';
import { lapOffset } from './column-stack';
import { critOf, withCriterion } from './criteria';
import { criteriaOf } from './criteria';

const EDITION = '2025' as const;

/** How a code develops and laps the footing's bars, m: the mesh in tension straight or hooked, the dowels in compression, their laps with the column's bars. */
export interface FootingAnchorage {
  ld(mat: Materials, dia: number, h: number, layout: { cover: number; spacing: number }): number;
  ldh(mat: Materials, dia: number): number;
  hookRise(dia: number): number;
  ldc(mat: Materials, dia: number): number;
  lap(mat: Materials, dia: number, tension: boolean): number;
  clause: { straight: string; hooked: string; compression: string };
}

/** How a code reads a footing where the CIRSOC and ACI footings may part: one-way shear without stirrups, and the anchorage of the bars. */
export interface FootingRowCode {
  oneWayVc(fc: number, rhoW: number, d: number): number;
  oneWayClause: string;
  oneWayFormula: string;
  /** The piles near enough to each other, in diameters, for a cap to leave the size effect out, and the clause that says so. */
  nearPiles?: { diameters: number; clause: string };
  /** Absent only where no bars are designed. */
  anchorage?: FootingAnchorage;
  /** Size the plan for the soil and design nothing else. */
  bearingOnly?: true;
}

export type FootingShear = Pick<FootingRowCode, 'oneWayVc' | 'oneWayClause' | 'oneWayFormula' | 'nearPiles'>;

/** CIRSOC 201-2025 §13.2.6.2(a). */
export const CIRSOC_ONE_WAY: FootingShear = {
  oneWayVc: (fc) => 0.17 * sqrtFcCapped(fc), oneWayClause: '§13.2.6.2(a)', oneWayFormula: "Vc = 0,17·λ·√f'c·bw·d",
  nearPiles: { diameters: 4, clause: '§13.4.6.8' },
};

/** ACI 318-19 Table 22.5.5.1(c) with λs = 1 (§13.2.6.2), no more than 0,42·λ·√f'c. */
export const ACI_ONE_WAY: FootingShear = {
  oneWayVc: (fc, rho) => Math.min(0.66 * Math.cbrt(Math.max(rho, 0)), 0.42) * sqrtFcCapped(fc),
  oneWayClause: '§22.5.5.1(c), §13.2.6.2', oneWayFormula: "Vc = 0,66·λ·ρw^(1/3)·√f'c·bw·d",
};

export const MIN_D = 0.15;

/** The bars' largest spacing in a footing, m: the code's (§8.7.2.2) or the criterion's where it is closer (FIUBA Cim. §4, GA §10), and the clause it comes from. */
/** The clause a footing's largest spacing comes from: the criterion's where it is closer than the code's. */
export const spacingClause = (sMax: number, h: number): string => (sMax < slabProvisions(EDITION, 420, h).sTwoWay - 1e-9 ? withCriterion('§8.7.2.2') : '§8.7.2.2');

export function footingSpacing(c: Pick<FootingContext, 'fy' | 'criteria'>, h: number): { s: number; clause: string } {
  const code = slabProvisions(EDITION, c.fy, h).sTwoWay, own = critOf(c).footingMaxSpacing;
  return own < code - 1e-9 ? { s: own, clause: withCriterion('§8.7.2.2') } : { s: code, clause: '§8.7.2.2' };
}
const STEP_PLAN = 0.1, STEP_H = 0.05, MAX_PLAN = 15, MAX_H = 2.5;

/** The bar diameters to try one way, the preferred first and then those larger. */
export const preferredDiameters = (c: Pick<FootingContext, 'preferred' | 'diameters'>, dir: 'x' | 'y'): number[] => {
  const pref = c.preferred?.[dir];
  return pref && c.diameters.includes(pref) ? [pref, ...c.diameters.filter((x) => x > pref)] : [...c.diameters];
};

/** The thinnest footing, m: the least effective depth past the cover and two layers of bars. */
export const minThickness = (cover: number): number => Math.max(0.3, ceilTo(MIN_D + cover + 0.024));

/** A strip's steel for a moment, its flexural capacity and its one-way φVc, each for a width and an effective depth. */
export function stripReading(c: Pick<FootingContext, 'fc' | 'fy'>, h: number, code: FootingShear) {
  return {
    asOf: (mu: number, width: number, depth: number) => (mu > 1e-6 ? computeAsFlexure(mu / width, h, depth, c.fc, c.fy, EDITION).As * width : 0),
    capOf: (area: number, width: number, depth: number) => (area > 0 ? stripCapacity(area / width, h, depth, c.fc, c.fy, EDITION) * width : 0),
    vcOf: (area: number, width: number, depth: number) => 0.75 * code.oneWayVc(c.fc, (area * 1e-4) / Math.max(width * depth, 1e-9), depth) * width * depth * 1000,
  };
}

/** Where the footing's underside is founded, m: the modelled footing's level, else the project's common one, else its top at the node. */
export const foundingOf = (d: Pick<FootingDemand, 'footing' | 'founding' | 'at'>, h: number): number => d.footing?.founding ?? d.founding ?? d.at.z - h;

/** The node's height above the base, m: from the founding level, never less than the footing itself. */
export const leverOf = (d: FootingDemand, h: number): number => Math.max(h, d.at.z - foundingOf(d, h));

/** The column's stretch below its node down to the footing's top, m. */
export const pedestalOf = (d: Pick<FootingDemand, 'footing' | 'founding' | 'at'>, h: number): number => Math.max(0, d.at.z - foundingOf(d, h) - h);

/** The pedestal's section, m: the column's grown by the criterion's width (b1 = d1 + r), buried, with more cover than the column and a ledge for its forms. Null with no pedestal, or under a pier, whose pedestal is its walls. */
export const pedestalSectionOf = (d: Pick<FootingDemand, 'footing' | 'founding' | 'at' | 'column' | 'pier'>, h: number, c: Pick<FootingContext, 'criteria'>): { b: number; h: number } | null => {
  if (!d.column || d.pier || pedestalOf(d, h) <= 1e-3) return null;
  const grow = (c.criteria ?? criteriaOf()).footingPedestalGrow;
  return { b: Math.round((d.column.b + grow) * 1000) / 1000, h: Math.round((d.column.h + grow) * 1000) / 1000 };
};

export const planOf = (d: FootingDemand, a: Pick<FootingAdopted, 'B' | 'L' | 'ex' | 'ey'>): FootingPlan =>
  ({ B: a.B, L: a.L, xc: -a.ex, yc: -a.ey, b: d.column?.b ?? 0, h: d.column?.h ?? 0, ...(d.column?.area ? { area: d.column.area } : {}) });

export function layersOf(a: Pick<FootingAdopted, 'B' | 'L' | 'h' | 'x' | 'y'>, cover: number): FootingLayers {
  const lower = a.B >= a.L ? 'x' : 'y';
  const dbL = (lower === 'x' ? a.x.dia : a.y.dia) / 1000, dbU = (lower === 'x' ? a.y.dia : a.x.dia) / 1000;
  const dLow = a.h - cover - dbL / 2, dUp = a.h - cover - dbL - dbU / 2;
  const dx = lower === 'x' ? dLow : dUp, dy = lower === 'x' ? dUp : dLow;
  return { lower, dx, dy, d: (dx + dy) / 2 };
}

/** A column's dowels as read: ldc and ldh against the room in the footing, their lap with the column's bars and how they reach it (`FootingRowDowels`). */
export interface FootingDowelReading { count: number; dia: number; ldc: number; ldh: number; available: number; lap: number; tension: boolean; above: number; offset: number }

/** The dowels' lap with the column's bars, m: a pier's longest where they are its bars', the column's own where its row gives it and the dowels are no thicker than its bars, else the code's for the dowel. */
export const dowelLap = (an: FootingAnchorage, bars: ColumnBarsAtBase | undefined, mat: Materials, dia: number, tension: boolean): number =>
  (bars?.at?.length ? Math.max(...bars.at.map((b) => b.lap)) : bars?.lap !== undefined && dia <= bars.dia ? bars.lap : an.lap(mat, dia, tension));

/** The dowels' area, cm²: each under its own bar where they are the pier's bars as proposed, else so many of one diameter. */
export function dowelArea(bars: ColumnBarsAtBase | undefined, dw: { count: number; dia: number }): number {
  if (!bars?.at?.length) return dw.count * barArea(dw.dia);
  const placed = bars.at.slice(0, dw.count);
  return placed.reduce((area, bar) => area + barArea(placedDowelDiameter(dw, bars, bar)), (dw.count - placed.length) * barArea(dw.dia));
}

/** Where the dowels' lap starts over the footing's top (its pedestal `stub`, m, and where the column's lap starts), and how far they are cranked in to lap beside its bars: one bar's diameter. */
export const dowelReach = (bars: ColumnBarsAtBase | undefined, dia: number, stub: number): { above: number; offset: number } =>
  ({ above: Math.max(0, stub) + (bars?.lapFrom ?? 0), offset: lapOffset(dia, bars?.dia ?? dia) });

export interface ComboReading { combo: string; N: number; mx: number; my: number; qMax: number; ratio: number }

export interface FootingAnalysis {
  plan: FootingPlan; lever: number; layers: FootingLayers;
  balance: Balance;
  /** Per balanced axis, as `balance.axes`: the largest force and moment over the combinations and the one they come from, the service force, and the partner's relief there. */
  balanced: Array<{ force: number; moment: number; relief: number; combo: string | null; service: number; byCombo: Record<string, number> }>;
  bearing: (ServiceBearing & { allowable: number | null; edgeFactor: number; use: number; ok: boolean }) | null;
  x: FootingDirection; y: FootingDirection;
  punching: (FootingPunching & { combo: string }) | null;
  /** The combination that pulls the footing up the most, with the weight that holds it down; none when every one presses it. */
  uplift: UpliftReading | null;
  /** The combination whose resultant comes nearest to leaving the base, or leaves it, with its weight; none where every one's own load stays on it. */
  standing: StandingReading | null;
  bearingStrength: { column: number; footing: number; root: number; pu: number };
  dowels: ColumnDowelReading | null;
  sMax: number;
  combos: ComboReading[];
}

const fillWeight = (d: FootingDemand) => d.soil?.unitWeight ?? ASSUMED_FILL_WEIGHT;

function direction(dir: 'x' | 'y', c: FootingContext, a: FootingAdopted, code: FootingRowCode, depth: number, { mu, vu, ...up }: BandReading, cantilevers: number[], lineEnd: -1 | 0 | 1, carried: boolean): FootingDirection {
  const W = dir === 'x' ? a.L : a.B, m = dir === 'x' ? a.x : a.y;
  const prov = slabProvisions(EDITION, c.fy, a.h);
  const strip = stripReading(c, a.h, code);
  const asStrength = strip.asOf(mu, W, depth);
  const asMin = prov.AsMin * W;
  const asReq = Math.max(asStrength, asMin);
  const p = meshArea(dir, a, m, c.cover);
  const phiMn = strip.capOf(p.area, W, depth);
  const phiVc = strip.vcOf(p.area, W, depth);
  const loaded = cantilevers.filter((x) => x > c.cover + 1e-3);
  const anchorage = layerAnchorage(code.anchorage, { fc: c.fc, fy: c.fy }, m, a.h, c.cover, loaded.length ? Math.min(...loaded) : Infinity);
  const banded = isBanded(dir, a.B, a.L) && !!m.outer;
  const share = bandShare(a.B, a.L), own = a.tops?.[dir];
  return {
    dir, mu, vu, width: W, d: depth, asReq, asMin, asProvided: p.area, phiMn, phiVc,
    ...(Math.max(up.top, up.up) > LIFTS ? { lifted: liftedTop(c, code.anchorage, strip, a.h, W, topDepth(a.h, c.cover, own, dir === 'y' ? a.tops?.x?.dia : 0), own, own ? meshArea(dir, { B: a.B, L: a.L, ex: 0, ey: 0 }, own, c.cover).area : 0, up) } : {}),
    ...(banded ? { band: { share, width: Math.min(a.B, a.L), asReq: share * asReq, asProvided: p.band } } : {}),
    anchorage: Number.isFinite(anchorage.available) ? anchorage : { ...anchorage, available: 0, ok: true },
    ...(lineEnd ? { lineEnd } : {}), ...(carried ? { carried: true } : {}),
  };
}

/** Every reading of a footing with these dimensions and bars: soil pressure, each combination's demands, the capacities and the dowels. */
export function analyseFooting(d: FootingDemand, c: FootingContext, a: FootingAdopted, code: FootingRowCode): FootingAnalysis {
  const plan = planOf(d, a), lever = leverOf(d, a.h), stub = lever - a.h;
  const layers = layersOf(a, c.cover);
  const bal = balanceOf(d, a, plan, lever);
  let bearing: FootingAnalysis['bearing'] = null;
  if (d.service) {
    const s = serviceBearing(bal.soilPlan, bal.soil(d.service, lever), a.h, lever, fillWeight(d), d.soil);
    bearing = bearingReading(s, d.soil);
  }
  let wx = UNLOADED, wy = UNLOADED, pu = 0;
  let cx: number[] = [0, 0], cy: number[] = [0, 0];
  let punching: FootingAnalysis['punching'] = null;
  const balanced = bal.axes.map(() => ({ force: 0, moment: 0, relief: Infinity, combo: null as string | null, service: 0, byCombo: {} as Record<string, number> }));
  if (d.service) bal.forces(d.service, lever).force.forEach((f, i) => { balanced[i]!.service = f; });
  const carriedX = bal.carried.includes('x'), carriedY = bal.carried.includes('y');
  const perCombo: Array<{ combo: string; N: number; mx: number; my: number; qMax: number; fx: BandReading; fy: BandReading; pu: number }> = [];
  const weight = centredWeight(baseWeight(a.B, a.L, a.h, lever, fillWeight(d))), standings: Array<StandingReading | null> = [];
  for (const k of d.combos) {
    const seen = bal.soil(k, lever), own = standingOf(bal.soilPlan, seen, lever, weight);
    if (!(k.N > 0) && !leanOf(bal.soilPlan, seen, lever, weight)) continue;
    standings.push(own);
    const f = factoredField(bal.soilPlan, seen, lever, weight);
    const t = bal.forces(k, lever);
    t.moment.forEach((m, i) => { const b = balanced[i]!; b.byCombo[k.combo] = t.force[i]!; if (Math.abs(m) > b.moment) { b.moment = Math.abs(m); b.force = Math.abs(t.force[i]!); b.combo = k.combo; } b.relief = Math.min(b.relief, t.relief[i]!); });
    const rx = faceReading(f, bal.facePlan, 'x', layers.dx), ry = faceReading(f, bal.facePlan, 'y', layers.dy);
    const fx = carriedX ? UNLOADED : rx, fy = carriedY ? UNLOADED : ry;
    cx = rx.cantilevers; cy = ry.cantilevers;
    wx = worseOf(wx, fx); wy = worseOf(wy, fy); pu = Math.max(pu, k.N);
    const p = d.column ? footingPunching(f, plan, layers.d, bal.punch(k), stub, c.fc, bal.held) : null;
    if (p && (!punching || p.utilization > punching.utilization)) punching = { ...p, combo: k.combo };
    perCombo.push({ combo: k.combo, N: k.N, mx: k.Mx, my: k.My, qMax: f.qMax, fx, fy, pu: Math.max(p?.utilization ?? 0, own?.ratio ?? 0) });
  }
  for (const b of balanced) if (!Number.isFinite(b.relief)) b.relief = 0;
  const anchor = d.edge?.anchor ?? [0, 0];
  const x = direction('x', c, a, code, layers.dx, wx, cx, anchor[0] as -1 | 0 | 1, carriedX);
  const y = direction('y', c, a, code, layers.dy, wy, cy, anchor[1] as -1 | 0 | 1, carriedY);
  const ratio = (u: number, cap: number) => (cap > 1e-9 ? u / cap : u > 1e-9 ? Infinity : 0);
  const combos = perCombo.map((k) => ({
    combo: k.combo, N: k.N, mx: k.mx, my: k.my, qMax: k.qMax,
    ratio: Math.max(ratio(k.fx.mu, x.phiMn), ratio(k.fy.mu, y.phiMn), ...liftedRatios(x.lifted, k.fx), ...liftedRatios(y.lifted, k.fy), ratio(k.fx.vu, x.phiVc), ratio(k.fy.vu, y.phiVc), k.pu),
  }));
  const bs = bearingStrength(plan, c.columnFc ?? c.fc, c.fc);
  const dowels = d.column ? columnDowels({ column: d.column, ...(plan.area ? { area: plan.area } : {}), b: plan.b, h: plan.h }, a.dowels, c.columnBars, c.columnFc ?? c.fc, pu, Math.min(bs.column, bs.footing), c, code, a, lever, c.cover) : null;
  const uplift = upliftOf(d.combos, weight.N);
  return { plan, lever, layers, balance: bal, balanced, bearing, x, y, punching, uplift, standing: worstStanding(standings), bearingStrength: { ...bs, pu }, dowels, sMax: footingSpacing(c, a.h).s, combos };
}

export type ColumnDowelReading = FootingDowelReading & { area: number; required: number };

export const rowDowels = (d: FootingDowelReading | null | undefined): FootingRowDowels | null => (d ? { count: d.count, dia: d.dia, ldc: Math.max(d.ldc, d.ldh), available: d.available, lap: d.lap, tension: d.tension, above: d.above, offset: d.offset } : null);

/** The dowels under one column: the larger of its minimum (§16.3.4.1) and what its load past the bearing strength asks (§22.8); null without dowels or anchorage rules, which every row has to show as a failed dowel line. */
export function columnDowels(
  col: { column: NonNullable<FootingDemand['column']>; area?: number; b: number; h: number }, dw: FootingAdopted['dowels'], bars: FootingContext['columnBars'],
  columnFc: number, pu: number, phiBn: number, c: FootingContext, code: FootingRowCode, a: FootingAdopted, lever: number, cover: number,
): ColumnDowelReading | null {
  const an = code.anchorage;
  if (!an || !dw || !(dw.count > 0) || !(dw.dia > 0)) return null;
  const required = Math.max(col.column.dowelMin ?? 0.005 * (col.area ?? col.column.area ?? col.b * col.h) * 1e4, (10 * Math.max(0, pu - phiBn)) / (0.65 * c.fy));
  const tension = bars?.tension ?? false, mat = { fc: c.fc, fy: c.fy };
  const ldc = an.ldc(mat, dw.dia), ldh = tension ? an.ldh(mat, dw.dia) : 0;
  const lap = dowelLap(an, bars, { fc: columnFc, fy: c.fy }, dw.dia, tension);
  return { ...dw, area: dowelArea(bars, dw), required, ldc, ldh, available: a.h - cover - (a.x.dia + a.y.dia) / 1000, lap, tension, ...dowelReach(bars, dw.dia, lever - a.h) };
}

export type StripReading = ReturnType<typeof stripReading>;

/** What the thickness has to hold: one-way shear both ways, the side that lifts with its top bars, punching, the dowels' anchorage and d ≥ 150 mm (§13.3.1.2). */
export const thicknessHolds = (r: FootingAnalysis): boolean =>
  r.x.vu <= r.x.phiVc + 1e-9 && r.y.vu <= r.y.phiVc + 1e-9 && liftedHolds(r.x.lifted) && liftedHolds(r.y.lifted)
  && (!r.punching || r.punching.utilization <= 1 + 1e-9)
  && Math.min(r.layers.dx, r.layers.dy) >= MIN_D - 1e-9
  && (!r.dowels || Math.max(r.dowels.ldc, r.dowels.ldh) <= r.dowels.available + 1e-9);

export function proposeDowels(d: FootingDemand, c: FootingContext): FootingAdopted['dowels'] {
  if (!d.column) return undefined;
  if (c.columnBars && c.columnBars.count > 0) return { count: c.columnBars.count, dia: c.columnBars.dia };
  const need = d.column.dowelMin ?? 0.005 * (d.column.area ?? d.column.b * d.column.h) * 1e4, dia = 12;
  return { count: Math.max(4, 2 * Math.ceil(need / barArea(dia) / 2)), dia };
}

/** Both bottom layers for a footing of this size and the top ones where it lifts, the depths read again from the bars chosen. */
export function proposeMeshes(d: FootingDemand, c: FootingContext, size: Omit<FootingAdopted, 'x' | 'y' | 'tops'>, code: FootingRowCode): Pick<FootingAdopted, 'x' | 'y' | 'tops'> {
  const pick = (dir: 'x' | 'y') => preferredDiameters(c, dir);
  let x: FootingMesh = { dia: pick('x')[0] ?? 12, spacing: 0.2 }, y: FootingMesh = { dia: pick('y')[0] ?? 12, spacing: 0.2 };
  let tops: FootingAdopted['tops'];
  for (let k = 0; k < 3; k++) {
    const r = analyseFooting(d, c, { ...size, x, y, ...(tops ? { tops } : {}) }, code);
    const nx = proposeLayer('x', size, r.x.asReq, r.sMax, pick('x'), c.cover), ny = proposeLayer('y', size, r.y.asReq, r.sMax, pick('y'), c.cover);
    const above = proposeTops([r.x, r.y].flatMap((q) => (q.lifted ? [[q.dir, q.lifted.asReq] as const] : [])), size, r.sMax, pick, c.cover);
    if (JSON.stringify([nx, ny, above]) === JSON.stringify([x, y, tops])) break;
    x = nx; y = ny; tops = above;
  }
  return { x, y, ...(tops ? { tops } : {}) };
}

export interface Proposal { adopted: FootingAdopted; from: 'model' | 'loads' | 'none'; reached: boolean; /** The allowable pressure, kPa, the footing proposed verifies at, where the soil's does not hold it. */ needs?: number }

/** A cap on the plan along one axis, m: room left by a neighbour, so the footing grows the other way. */
export interface PlanCap { axis: 'x' | 'y'; max: number }

/** Service bearing under a footing of this size, its load read as its balance has it. */
export function bearingOf(d: FootingDemand, size: Pick<FootingAdopted, 'B' | 'L' | 'h' | 'ex' | 'ey' | 'straps'>): ServiceBearing | null {
  if (!d.service) return null;
  const lever = leverOf(d, size.h), plan = planOf(d, size);
  const bal = balanceOf(d, size, plan, lever);
  return serviceBearing(bal.soilPlan, bal.soil(d.service, lever), size.h, lever, fillWeight(d), d.soil);
}

/** The factored combination that comes nearest to leaving a base of this size, its load read as its balance has it (`standingOf`). */
export function standingAt(d: FootingDemand, size: Pick<FootingAdopted, 'B' | 'L' | 'h' | 'ex' | 'ey' | 'straps'>): StandingReading | null {
  const lever = leverOf(d, size.h), plan = planOf(d, size);
  const bal = balanceOf(d, size, plan, lever), weight = centredWeight(baseWeight(size.B, size.L, size.h, lever, fillWeight(d)));
  return worstStanding(d.combos.map((k) => standingOf(bal.soilPlan, bal.soil(k, lever), lever, weight)));
}

/**
 * The size a footing is proposed with, by the sizing mode: `full` from the service load on the
 * allowable pressure (`presize.ts`), `minimum` from that but never under the modelled footing,
 * `reinforce` the modelled footing as it is. The plan grows 10 cm at a time until the soil holds
 * and every factored combination's resultant falls on it,
 * then the thickness 5 cm at a time until shear, punching and the dowels do, in that order,
 * since a wider base changes the shear and a thicker one the weight. A footing held at a
 * property line keeps its column at the line: twice as long along it as across when a strap or a
 * tie takes the offset, and as narrow across as its pressure can stay in contact (1,5 times the
 * column, or what a hooked bar needs past it) when the soil takes it alone, growing along the line only. A cap leaves one side short.
 */
/** What a footing has to cover, m from its load point: a pier's outline, whose centroid need not be its box's centre, else the column's section. */
export function coveredBox(d: Pick<FootingDemand, 'at' | 'column' | 'pier'>): { x0: number; x1: number; y0: number; y1: number } {
  const o = d.pier?.outline;
  if (o?.length) return { x0: Math.min(...o.map((p) => p.x)) - d.at.x, x1: Math.max(...o.map((p) => p.x)) - d.at.x, y0: Math.min(...o.map((p) => p.y)) - d.at.y, y1: Math.max(...o.map((p) => p.y)) - d.at.y };
  const b = d.column?.b ?? 0, h = d.column?.h ?? 0;
  return { x0: -b / 2, x1: b / 2, y0: -h / 2, y1: h / 2 };
}

export function proposeFooting(d: FootingDemand, c: FootingContext, code: FootingRowCode, cap?: PlanCap): Proposal | null {
  const m = d.footing && d.footing.B > 0 && d.footing.L > 0 ? d.footing : undefined;
  const col = d.column;
  if (!col) return null;
  const dowels = code.bearingOnly ? undefined : proposeDowels(d, c);
  const withBars = (s: Omit<FootingAdopted, 'x' | 'y' | 'tops' | 'dowels'>): FootingAdopted => {
    const size = { ...s, ...(dowels ? { dowels } : {}) };
    return { ...size, ...(code.bearingOnly ? { x: { dia: 0, spacing: 0 }, y: { dia: 0, spacing: 0 } } : proposeMeshes(d, c, size, code)) };
  };
  if (m && c.sizing === 'reinforce') return { adopted: withBars({ B: m.B, L: m.L, h: m.h, ex: m.ex, ey: m.ey }), from: 'model', reached: true };
  const soil = d.soil, service = d.service;
  if (!soil || !service || !(service.N > 0)) return m ? { adopted: withBars({ B: m.B, L: m.L, h: m.h, ex: m.ex, ey: m.ey }), from: 'model', reached: false } : null;
  const anchor = d.edge?.anchor ?? m?.anchor ?? d.footing?.anchor;
  const held = !!anchor && (anchor[0] !== 0 || anchor[1] !== 0);
  const alone = held && d.edge?.balance === 'eccentric';
  const minH = minThickness(c.cover);
  let h = c.sizing === 'minimum' && m ? Math.max(minH, m.h) : minH;
  const pre = presizeFooting({ kind: 'isolated', loads: [{ x: 0, y: 0, axial: service.N }], allowableKPa: soil.allowable, thickness: h, column: { x: col.b, y: col.h }, ...(held ? { anchor } : {}) });
  let B = 'refused' in pre ? Math.max(0.6, ceilTo(col.b + 0.4)) : pre.B, L = 'refused' in pre ? Math.max(0.6, ceilTo(col.h + 0.4)) : pre.L;
  const first = (k: 'x' | 'y') => (c.preferred && c.diameters.includes(c.preferred[k]) ? c.preferred[k] : Math.min(...c.diameters));
  const hook = code.anchorage && c.diameters.length ? code.anchorage.ldh({ fc: c.fc, fy: c.fy }, Math.max(first('x'), first('y'))) + c.cover : 0;
  if (alone && anchor![0] && !anchor![1]) B = Math.max(0.6, ceilTo(1.5 * col.b), ceilTo(col.b + hook));
  if (alone && anchor![1] && !anchor![0]) L = Math.max(0.6, ceilTo(1.5 * col.h), ceilTo(col.h + hook));
  if (c.sizing === 'minimum' && m) { B = Math.max(B, m.B); L = Math.max(L, m.L); }
  if (cap) { if (cap.axis === 'x') B = Math.min(B, cap.max); else L = Math.min(L, cap.max); }
  const grows = { x: !(alone && anchor![0] && !anchor![1]) && !(cap?.axis === 'x'), y: !(alone && anchor![1] && !anchor![0]) && !(cap?.axis === 'y') };
  if (!grows.x && !grows.y) { if (cap?.axis === 'x') grows.y = true; else grows.x = true; }
  const box = coveredBox(d);
  B = Math.max(B, ceilTo(box.x1 - box.x0)); L = Math.max(L, ceilTo(box.y1 - box.y0));
  const fit = (lo: number, hi: number, side: number, a: number) => (a < 0 ? lo + side / 2 : a > 0 ? hi - side / 2 : Math.min(Math.max(0, hi - side / 2), lo + side / 2));
  const ecc = (b: number, l: number) => (held
    ? { ex: fit(box.x0, box.x1, b, anchor![0]), ey: fit(box.y0, box.y1, l, anchor![1]) }
    : c.sizing === 'minimum' && m ? { ex: m.ex, ey: m.ey } : { ex: fit(box.x0, box.x1, b, 0), ey: fit(box.y0, box.y1, l, 0) });
  const k = edgeFactorOf(soil);
  for (let step = 0; step < 300; step++) {
    const size = { B: r3(B), L: r3(L), h: r3(h), ...ecc(B, L) };
    const s = bearingOf(d, size)!, standing = code.bearingOnly ? null : standingAt(d, size);
    if (!bearingHolds(s, soil.allowable, k) || (!stands(standing) && grows[shortSide(standing!)])) {
      if (grows.x) B += STEP_PLAN;
      if (grows.y) L += STEP_PLAN;
    } else {
      const a = withBars(size);
      if (code.bearingOnly) return { adopted: a, from: 'loads', reached: true };
      const r = analyseFooting(d, c, a, code);
      const across = alone && !grows.x ? r.x : alone && !grows.y ? r.y : null;
      const unanchored = across && !across.anchorage.ok ? across : [r.x, r.y].find((q) => !(q.anchorage.ok && (q.lifted?.anchorage.ok ?? true)) && grows[q.dir]);
      if (!thicknessHolds(r)) h += STEP_H;
      else if (unanchored) { if (unanchored.dir === 'x') B += STEP_H; else L += STEP_H; }
      else return { adopted: a, from: 'loads', reached: [r.x, r.y].every((q) => q.anchorage.ok && (q.lifted?.anchorage.ok ?? true)) && stands(standing) };
    }
    if (B > MAX_PLAN || L > MAX_PLAN || h > MAX_H) break;
  }
  const last = withBars({ B: r3(Math.min(B, MAX_PLAN)), L: r3(Math.min(L, MAX_PLAN)), h: r3(Math.min(h, MAX_H)), ...ecc(Math.min(B, MAX_PLAN), Math.min(L, MAX_PLAN)) });
  const sb = bearingOf(d, last);
  return { adopted: last, from: 'loads', reached: false, ...(sb && !bearingHolds(sb, soil.allowable, k) ? needsOf(sb, k) : {}) };
}
