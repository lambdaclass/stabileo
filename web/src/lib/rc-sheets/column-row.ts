import { confinementOf, deriveSheetDevelopment } from '../codes/cirsoc201/sheet-development';
import { checkSlender, type ConcreteDesignParams } from '../engine/codes/argentina/cirsoc201';
import { COLUMN_STEEL_RATIO, shearFy } from '../engine/codes/argentina/cirsoc201-basis';
import { withSection, type Bar } from '../engine/codes/argentina/cirsoc201-section';
import { evaluateBeamSections, type BeamSectionQuery } from '../engine/codes/argentina/cirsoc201-beam-kernel';
import { columnTieSpacing } from '../codes/cirsoc201/transverse-spacing';
import { minClearSpacingColumn } from '../codes/cirsoc201/spacing';
import { ACI_BENDS, barArea, roundDown, mainCoverCheck } from './bars';
import { TIE_TOLERANCE, tiePaths } from './column-tie-path';
import { ringArea, ringChord } from './round/geometry';
import { columnRho } from '../codes/inpres103/column';
import { columnBars103, columnInpres103, confineColumn103, short103 } from './inpres103/column';
import type { BendRules } from './shape';
import { compressionLapMm, deriveCompressionDevelopment, deriveLap, type CompressionLapCode } from '../codes/cirsoc201/anchorage';

export type { CompressionLapCode };
import { mixedLap, stockLapBasis, stackStep, stepCheck, type StackStep } from './column-stack';
import { unbracedClearLimit } from '../codes/cirsoc201/transverse-cage';
import { columnAxialRange, columnConfinementOf, columnSeismic, type ConfinedTies, type Seismic } from './seismic';
import { columnLeastMn } from '../engine/design/seismic/frame-checks';
import { highAxialColumn } from '../engine/design/seismic/capacity';
import { centimetres, type Fmt } from './format';
import { aciDeltaS, storeySways, swayFactor, swayMagnified, type CaseSway } from './column-sway';
import { SWAY_Q_LIMIT } from '../engine/design/sway';
import { CRITERION, critOf, type Criteria } from './criteria';
import { COLUMN_PITCH, COLUMN_PRACTICAL_CLEAR, columnBarsClear, columnLayout, growColumn, growSymmetric, heldBars, heldOptions, innerTies, layoutDias, pickPractical, startCounts, tiedRule, type InnerRow } from './column-layout';
import { COLUMN_BAR_RANGE, allowedTie, check, missingForceCheck, listIn, nextTie, ratioOf, tieDiametersOf, tieFloorOf, tieSpacingWithin, type TransverseList, type CheckLine, type ColumnAdopted, type ComboTable, type Materials, type RowStatus, type Step, type StepGroup, isGenerous } from './types';

const EDITION = '2025' as const;
/** §18.7.4.1: a special moment frame's column holds at most 6 % of steel. */
const SEISMIC_RHO_MAX = 0.06;

/** Moments about the section's x axis bend it over its depth h; about y, over its width b. */
export interface ColumnCase {
  combo: string;
  /** kN, positive in compression: the larger at the two ends, and the smaller (at the top). */
  pu: number; puMin?: number; puTop?: number; puBottom?: number; axialRange?: { min: number; max: number };
  /** The part of `pu` the dead load gives, factored as in the combination, kN. */
  puD?: number;
  mxTop: number; mxBot: number; myTop: number; myBot: number;
  /** Largest shear along the storey that pairs with Mx (acting along h) and with My (along b), kN. */
  vx?: number; vy?: number;
  /** Where a moment between the ends exceeds both ends' (a load along the storey): the axial force and moments there. */
  inner?: Array<{ pu: number; mx: number; my: number }>;
  /** Largest torsion along the storey, kN·m: read, not designed for (`sheetsLeftOut`). */
  tu?: number;
  /** The end moments the combination's wind and earthquake cases give, first order: the part that sways the storey (Ms). */
  sway?: EndMoments;
  /** What the storey below puts on it at its foot, global axes, moments about its axis (`CutForces`): what a pier it stands in sums. */
  base?: import('./piers').CutForces;
  /** Where the combination was solved with P-Delta, its end moments first order. */
  first?: EndMoments;
}

export interface EndMoments { mxTop: number; mxBot: number; myTop: number; myBot: number }

/**
 * The storey's stability as the analysis reads it (§6.6.4.4.1): Q, the largest over its
 * combinations; each combination's Q, ΣPu and ΣPc, kN; `secondOrder` where the moments come from a
 * P-Delta solve and so carry the sway already.
 */
export interface ColumnSway { Q: number; combo?: string; secondOrder?: true; byCombo: Record<string, { Q: number; sumPu: number; sumPc: number }> }

export interface ColumnDemand {
  memberKeys?: readonly string[];
  key: string; name: string; level?: string;
  /** m: width (along the section's x) and depth (along y). */
  b: number; h: number;
  /** A round column: b and h are both its diameter. */
  round?: true;
  /** Storey height and clear height, m. */
  length: number; lu: number;
  psiTop: number; psiBot: number;
  cases: ColumnCase[];
  /** The most shear each way of the combinations with the earthquake taken 2.5 times, kN (E.060 21.4.3 (b)). */
  amplifiedShear?: { x: number; y: number };
  nodes?: { bottom: number; top: number };
  /** Depth of the deepest beam framing in at each end, m; 0 where none does. */
  /** How far the section's centre stands off the column's axis, m, along b and along h: where its stack's fixed point moves it. */
  shift?: [number, number];
  /** Depth of the floor's concrete at the bottom and top nodes, m, and how far its top stands above each (absent: half its depth). */
  joints?: { bottom: number; top: number; bottomRise?: number; topRise?: number };
  /** The combinations whose results lack a force of this storey: its demand is incomplete. */
  missing?: string[];
  /** Absent where no combination was read for it: the storey is then taken as braced. */
  sway?: ColumnSway;
  /** What INPRES-CIRSOC 103 Parte II reads from the frame. */
  inpres?: import('./inpres103/types').ColumnFrame103;
  /** Its foot in plan and elevation, m, and the plan directions of its section's b (local y) and h (local z). */
  plan?: { x: number; y: number; z: number; ey: [number, number]; ez: [number, number] };
}

export interface ColumnContext extends TransverseList {
  mat: Materials;
  cover: number;
  tieDia: number;
  diameters: readonly number[];
  seismic?: Seismic;
  /** Check the main bars' cover of CIRSOC 201 Table 20.5.1.3.1, under execution control or not. */
  coverTable?: { control: boolean };
  /** The least nominal moment its joints ask of it for the strong-column rule (§18.7.3.2), kN·m, as `columnLeastMn` reads it. */
  minMn?: number;
  /** What capacity design asks of it under INPRES-CIRSOC 103 Parte II. */
  capacity?: import('./inpres103/types').ColumnActions103;
  /** The nominal size of the largest aggregate, mm: the 4/3·dagg of the bars' clear spacing (§25.2.3). Absent: not read. */
  aggregate?: number;
  /** The Stabileo criteria in force; absent, their defaults. */
  criteria?: Criteria;
  /** Round columns are proposed in a spiral instead of hoops. */
  spiral?: boolean;
}

interface AxisResult { klr: number; lim: number; slender: boolean; m1: number; m2: number; delta: number; mc: number; k: number; cm: number }
interface CaseResult { c: ColumnCase; x: AxisResult; y: AxisResult; tuples: Tuple[]; ratio: number; sway: CaseSway; magnified: ColumnCase }
interface Tuple { pu: number; mx: number; my: number }

export interface ColumnRow {
  family: 'column';
  /** What its capacity was read with. */
  mat?: Materials;
  key: string; name: string; level?: string;
  b: number; h: number; length: number;
  /** Clear cover to the ties, m. */
  cover: number;
  demand: ColumnDemand;
  /** `barsTension`: some demand puts a bar in tension (or chapter 18 applies), so its laps and dowels are tension ones. */
  req: { rho: number; ast: number; impossible: boolean; governing: string; compressionDominated: boolean; barsTension?: boolean };
  proposed: ColumnAdopted;
  adopted: ColumnAdopted;
  isAdopted: boolean;
  checks: { ratio: number; ok: boolean; area: number; spacingOk: boolean; tieOk: boolean; tieMax: number; crossties: { x: number; y: number; inner?: { x: number; y: number }; confined?: { x: number; y: number } }; rhoOk: boolean; shearX: number; shearY: number };
  verifications: CheckLine[];
  combos: ComboTable;
  iterations: number;
  status: RowStatus;
  generous: boolean;
  steps: StepGroup[];
  /** The splice of the bars from the storey below (or the footing's dowels), just above its floor; `from`: where it starts over the face of the joint below, m, as the elevation draws it. */
  stockLap?: number;
  lowerAnchorage?: Record<number, { own: number; tension: number }>;
  lap?: { length: number; tension?: boolean; from?: number };
  /** Hoops at `so` over `lo` from each joint face, m, asked by a code without chapter 18's confinement. */
  endHoops?: { lo: number; so: number; clause: string };
  /** The bottom storey, whose bars lap with its footing's dowels. */
  onFooting?: true;
  /** Where its faces step in over the storey below: the bars from below cranked into it, or separate dowels. */
  step?: StackStep;
  /** Chapter 18: the length lo from each joint face and the hoop spacing so in it. */
  /** Chapter 18's column confinement; `lapAtFloor` for a column outside the seismic system, which laps from the floor (§18.14) instead of in the middle half (§18.7.4.3). */
  confinement?: { lo: number; so: number; lapAtFloor?: true; /** The room between the hinges for a lap centred in the storey, m; absent, its middle half. */ lapRoom?: number; /** Past lo the hoops keep the crossties of the ends. */ tied?: true; /** Another code's spacing past lo, m, with its clauses; absent, chapter 18's. */ middle?: number; clauses?: { end: string; middle: string; lap: string; joint: string } };
  /** A round column in a spiral: where its code gives the pitch, the turns that anchor each end and the spacing of the hoops through the joint above it, m. */
  winding?: { clause: string; anchor: number; hoops: number };
  /** The closest spacing its ties were proposed at, m (`TransverseList`). */
  tieFloor?: number;
  /** The largest aggregate its bars were laid for, mm (`ColumnContext`): the drawing and the schedule lay them alike. */
  aggregate?: number;  /** A storey inside a pier (`pier-row.ts`): its bars are the pier's zone at it, drawn and scheduled with the wall `host`. */
  pier?: { key: string; name: string; walls: string[]; host: string };
}

const coverToBar = (c: Pick<ColumnContext, 'cover'>, tie: number, dia: number) => c.cover + tie / 1000 + dia / 2000;

const innerRowsOf = (a: ColumnAdopted) => (a.inner && (a.inner.nx > 0 || a.inner.ny > 0) ? Math.max(1, a.inner.rows ?? 1) : 0);

/** The rows inside the faces, outermost first, from the section's centre, m (`columnLayout`). */
export const innerRows = (d: { b: number; h: number }, a: ColumnAdopted, c: Pick<ColumnContext, 'cover' | 'aggregate'>): InnerRow[] => columnLayout(d, a, c.cover, c.aggregate).rows;

/** The crossties that hold the inner rows (`innerTies`). */
export const innerCrossties = (d: { b: number; h: number }, a: ColumnAdopted, c: Pick<ColumnContext, 'cover' | 'aggregate'>) => innerTies(d, a, c.cover, c.aggregate);

/** The bars of a column's section with their areas, m and m², in `columnLayout`'s order: corners, b faces, h faces, inner rows. */
export function columnBars<C extends { cover: number; aggregate?: number }>(d: { b: number; h: number }, a: ColumnAdopted, c: C): Bar[] {
  return columnLayout(d, a, c.cover, c.aggregate).bars.map((p) => ({ x: p.x, y: p.y, area: barArea(p.dia) * 1e-4 }));
}

export const columnArea = (a: ColumnAdopted): number => a.ring ? ringArea(a) : 4 * barArea(a.corner) + 2 * a.nx * barArea(a.dx) + 2 * a.ny * barArea(a.dy)
  + (a.inner ? 2 * innerRowsOf(a) * (a.inner.nx + a.inner.ny) * barArea(a.inner.dia) : 0);

export const columnLabel = (a: ColumnAdopted): string => {
  if (a.ring) return `${a.ring} Ø${a.corner}`;
  const parts = [`4 Ø${a.corner}`];
  if (a.nx > 0) parts.push(`2×${a.nx} Ø${a.dx} (b)`);
  if (a.ny > 0) parts.push(`2×${a.ny} Ø${a.dy} (h)`);
  const rows = innerRowsOf(a), which = rows > 1 ? `2–${rows + 1}` : '2', times = rows > 1 ? `${2 * rows}` : '2';
  if (a.inner?.nx) parts.push(`${times}×${a.inner.nx} Ø${a.inner.dia} (b, ${which})`);
  if (a.inner?.ny) parts.push(`${times}×${a.inner.ny} Ø${a.inner.dia} (h, ${which})`);
  return parts.join(' + ');
};

/** A section as the sheets write it, cm: b×h, or the diameter of a round one. */
export const sectionSize = (r: { b: number; h: number; demand?: { round?: true } }, cm: (m: number) => string): string =>
  r.demand?.round ? `⌀${cm(r.b)}` : `${cm(r.b)}×${cm(r.h)}`;

/** A spiral's spacing is its pitch, `p`. */
export const tieLabel = (a: Pick<ColumnAdopted, 'tieDia' | 'tieSpacing' | 'spiral'>, fmt?: Fmt): string =>
  `Ø${a.tieDia} ${a.spiral ? 'p=' : 'c/'}${centimetres(a.tieSpacing, fmt)}`;


/** The crossties along b · along h, the inner rows' added, and lo's where chapter 18 asks more there: what the table, the drawing and the workbook say alike. */
export const crosstiesText = (ct: ColumnRow['checks']['crossties']): string =>
  `${ct.x} · ${ct.y}${ct.inner ? ` + ${ct.inner.x + ct.inner.y}` : ''}${ct.confined ? ` (lo: ${ct.confined.x} · ${ct.confined.y})` : ''}`;

/** The bars a layout holds. */
export const barCount = (a: ColumnAdopted): number => a.ring ?? 4 + 2 * a.nx + 2 * a.ny + (a.inner ? 2 * innerRowsOf(a) * (a.inner.nx + a.inner.ny) : 0);

function axis(d: ColumnDemand, c: ColumnContext, cs: ColumnCase, about: 'x' | 'y'): AxisResult {
  const top = about === 'x' ? cs.mxTop : cs.myTop, bot = about === 'x' ? cs.mxBot : cs.myBot;
  const big = Math.abs(top) >= Math.abs(bot) ? top : bot, small = big === top ? bot : top;
  const m2 = Math.abs(big);
  const m1 = m2 > 1e-9 ? Math.sign(big * small) * Math.abs(small) : 0;
  const params: ConcreteDesignParams = { fc: c.mat.fc, fy: c.mat.fy, cover: c.cover, stirrupDia: c.tieDia, b: about === 'x' ? d.b : d.h, h: about === 'x' ? d.h : d.b };
  const s = checkSlender(params, cs.pu, m2, d.lu, {
    M1: m1, M2: m2, psiA: d.psiTop, psiB: d.psiBot,
    ...(cs.puD !== undefined ? { PuD: cs.puD, PuL: Math.max(0, cs.pu - cs.puD) } : {}),
  });
  return { klr: s.klu_r, lim: s.lambda_lim, slender: s.isSlender, m1, m2, delta: s.delta_ns, mc: s.isSlender ? s.Mc : m2, k: s.k, cm: s.Cm };
}

function utilisation(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted, demands: Array<{ pu: number; mx: number; my: number }>): number {
  return withSection({ kind: 'rect', b: d.b, h: d.h }, columnBars(d, a, c), { fc: c.mat.fc, fy: c.mat.fy, edition: EDITION }, (s) =>
    demands.reduce((w, q) => Math.max(w, s.biaxialFast(q.pu, q.mx, q.my).ratio), 0));
}

function evenLayout(d: ColumnDemand, c: ColumnContext, dia: number, tie: number, pitch: number): ColumnAdopted {
  const span = (side: number) => side - 2 * coverToBar(c, tie, dia);
  const n = (side: number) => Math.max(0, Math.ceil(span(side) / pitch) - 1);
  return { corner: dia, nx: n(d.b), dx: dia, ny: n(d.h), dy: dia, tieDia: tie, tieSpacing: 0 };
}

const columnMinClear = (dia: number, aggregate = 0) => minClearSpacingColumn(EDITION, { barDiameterMm: dia, maxAggregateSizeMm: aggregate }).minClear;

/** The clear spacing of §25.2.3 between every pair of bars, the inner rows' included, every bar inside the tie, and the ties laid round them clear of every bar (`tiesClear`). */
function clearOk(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted): boolean {
  return columnBarsClear(d, a, c.cover, c.aggregate, dia => columnMinClear(dia, c.aggregate)) && tiesClear(d, a, c.cover, ACI_BENDS, c.aggregate);
}

/** The hoop and the crossties as the section draws them (`tiePaths`, the crossties of §25.7.2.3 and lo's) cross no bar, within `TIE_TOLERANCE`. */
export function tiesClear(d: { b: number; h: number }, a: ColumnAdopted, cover: number, bends: BendRules = ACI_BENDS, aggregate = 0): boolean {
  if (a.eurocodeBends !== bends.eurocodeBends) a = { ...a, eurocodeBends: bends.eurocodeBends };
  const plain = { ...a, confined: undefined };
  const sets = [confinedTies(d, plain, { cover }).along, ...(a.confined ? [confinedTies(d, a, { cover }).along] : [])];
  return sets.every((held) => tiePaths(d, a, cover, { held, extension: (angle) => bends.extension(a.tieDia, angle, 'transverse'), hooks: bends.crossTieHooks }, aggregate).slack >= -TIE_TOLERANCE);
}

export function placedColumnTies(row: ColumnRow, confined: boolean, bends: BendRules) {
  const a = row.adopted, held = confinedTies(row, confined ? a : { ...a, confined: undefined }, row).along;
  return tiePaths(row, a, row.cover, { held, extension: angle => bends.extension(a.tieDia, angle, 'transverse'), hooks: bends.crossTieHooks }, row.aggregate);
}

const facePitch = (side: number, n: number, cornerDia: number, c: { cover: number }, tie: number) => (side - 2 * (c.cover + tie / 1000 + cornerDia / 2000)) / (n + 1);

/** The face bars (1 … n, between the corners) crossties hold under §25.7.2.3, symmetric about the face's middle (`heldBars`). */
export function bracedFaceBars(side: number, n: number, dia: number, cornerDia: number, c: { cover: number }, tie: number): number[] {
  return heldBars(n, facePitch(side, n, cornerDia, c, tie), dia, tiedRule(unbracedClearLimit(tie)));
}

const crossties = (side: number, n: number, dia: number, cornerDia: number, c: ColumnContext, tie: number): number => bracedFaceBars(side, n, dia, cornerDia, c, tie).length;

/** The face bars crossties hold in the confinement zones: §25.7.2.3's, or the symmetric set of `count` or more that spreads them most evenly. */
export function confinedFaceBars(side: number, n: number, dia: number, cornerDia: number, c: { cover: number }, tie: number, count: number): number[] {
  return heldBars(n, facePitch(side, n, cornerDia, c, tie), dia, tiedRule(unbracedClearLimit(tie), count));
}

/** The counts of crossties along b and along h the confinement zones can take, symmetric on each face, fewest first. */
export function confinedOptions(d: { b: number; h: number }, a: ColumnAdopted, c: { cover: number }): Array<{ x: number; y: number }> {
  const along = (side: number, n: number, dia: number) => heldOptions(n, facePitch(side, n, a.corner, c, a.tieDia), dia, tiedRule(unbracedClearLimit(a.tieDia))).map((x) => x.length);
  const xs = along(d.b, a.nx, a.dx), ys = along(d.h, a.ny, a.dy);
  const out = xs.flatMap((x) => ys.map((y) => ({ x, y })));
  return out.sort((p, q) => p.x + p.y - (q.x + q.y) || Math.max(p.x, p.y) - Math.max(q.x, q.y));
}

/** The crossties in the confinement zones, each face's bars held and the widest run between held bars, hx (§18.7.5.2), m. */
export function confinedTies(d: { b: number; h: number }, a: ColumnAdopted, c: { cover: number }): ConfinedTies & { along: { b: number[]; h: number[] } } {
  if (a.ring) return { x: 0, y: 0, along: { b: [], h: [] }, hx: ringChord(d.b, a, c.cover), held: a.ring, perimeter: a.ring };
  const alongB = confinedFaceBars(d.b, a.nx, a.dx, a.corner, c, a.tieDia, a.confined?.x ?? 0);
  const alongH = confinedFaceBars(d.h, a.ny, a.dy, a.corner, c, a.tieDia, a.confined?.y ?? 0);
  const run = (side: number, n: number, held: number[]) => {
    const pitch = (side - 2 * coverToBar(c, a.tieDia, a.corner)) / (n + 1), at = [0, ...held, n + 1];
    return Math.max(...at.slice(1).map((x, i) => (x - at[i]!) * pitch));
  };
  return {
    x: alongB.length, y: alongH.length, along: { b: alongB, h: alongH },
    hx: Math.max(run(d.b, a.nx, alongB), run(d.h, a.ny, alongH)),
    held: 4 + 2 * (alongB.length + alongH.length), perimeter: 4 + 2 * (a.nx + a.ny),
  };
}

/** Table 25.7.2.2 of CIRSOC 201-2025: Ø6 up to Ø16, Ø8 up to Ø25, Ø10 up to Ø32, Ø12 above and for bundles. */
export const tieDiaFor = (longDia: number): number => (longDia <= 16 ? 6 : longDia <= 25 ? 8 : longDia <= 32 ? 10 : 12);

/** What differs between the codes that design columns with this row: the least tie for a bar, and the least side and bar of §10.3.1 where the code has one. */
export interface ColumnCode {
  tieDia(longDia: number): number;
  tie: { clause: string; formula: string };
  minimum?: { side: number; bar: number; clause: string };
  /** The Stabileo criteria the code is silent on (FIUBA §15.3, §15.8): the least sway effective-length factor (1 by the chart without them), the thickest bars at the corners, the widest spacing of the bars along a face. */
  course?: true;
  /** Whose §25.5.5.1 the compression laps follow; absent, CIRSOC 201-2025's. */
  lap?: CompressionLapCode;
}

export const CIRSOC_COLUMN: ColumnCode = {
  course: true,
  tieDia: tieDiaFor,
  tie: { clause: '§25.7.2.2', formula: 'db ≤ 16 → Ø6; ≤ 25 → Ø8; ≤ 32 → Ø10; > 32 → Ø12' },
  minimum: { side: 0.2, bar: 12, clause: '§10.3.1' },
};

export const ACI_COLUMN: ColumnCode = {
  lap: 'aci318-19',
  tieDia: (longDia) => (longDia <= 32 ? 10 : 12.7),
  tie: { clause: '§25.7.2.2', formula: 'db ≤ No. 32 → No. 10 (Ø10); > No. 32 → No. 13 (Ø12.7)' },
};



/**
 * The demands a case puts on the section: each end as it is and any peak between them, or where a
 * direction is slender the magnified moments with both end axial forces (δ read at the larger, the
 * one that magnifies most), a peak between the ends magnified with Cm = 1.
 */
function tuplesOf(cs: ColumnCase, x: AxisResult, y: AxisResult): Tuple[] {
  const inner = cs.inner ?? [];
  if (x.slender || y.slender) {
    const amp = (a: AxisResult) => (a.slender ? Math.max(1, a.delta / Math.max(a.cm, 1e-9)) : 1);
    return [
      { pu: cs.pu, mx: x.mc, my: y.mc },
      ...(cs.puMin !== undefined && cs.puMin < cs.pu - 1e-9 ? [{ pu: cs.puMin, mx: x.mc, my: y.mc }] : []),
      ...inner.map((t) => ({ pu: t.pu, mx: Math.max(x.mc, amp(x) * Math.abs(t.mx)), my: Math.max(y.mc, amp(y) * Math.abs(t.my)) })),
    ];
  }
  return [{ pu: cs.puTop ?? cs.puMin ?? cs.pu, mx: cs.mxTop, my: cs.myTop }, { pu: cs.puBottom ?? cs.pu, mx: cs.mxBot, my: cs.myBot }, ...inner];
}

/** At most eight tuples that bound the others: the most and least compression, each moment and their sum, the largest eccentricity. */
function governing(tuples: Tuple[]): Tuple[] {
  if (tuples.length <= 8) return tuples;
  const by = (f: (t: Tuple) => number) => tuples.reduce((a, t) => (f(t) > f(a) ? t : a));
  return [...new Set([by((t) => t.pu), by((t) => -t.pu), by((t) => Math.abs(t.mx)), by((t) => Math.abs(t.my)), by((t) => Math.abs(t.mx) + Math.abs(t.my)),
    by((t) => (Math.abs(t.mx) + Math.abs(t.my)) / Math.max(Math.abs(t.pu), 1)), by((t) => Math.abs(t.mx) - t.pu * 1e-3), by((t) => Math.abs(t.my) - t.pu * 1e-3)])];
}

function shearQueries(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted, ct: { x: number; y: number }, pu: number): BeamSectionQuery[] {
  const ab = barArea(a.tieDia) * 1e-4;
  const base = { edition: EDITION, fc: c.mat.fc * 1e6, fy: c.mat.fy * 1e6, s: a.tieSpacing, fyt: shearFy(c.mat.fy) * 1e6, Ag: d.b * d.h, NuCompression: pu * 1e3 };
  return [
    { ...base, b: d.b, h: d.h, d: d.h - coverToBar(c, a.tieDia, a.corner), As: (2 * barArea(a.corner) + a.nx * barArea(a.dx)) * 1e-4, Av: (2 + ct.x) * ab },
    { ...base, b: d.h, h: d.b, d: d.b - coverToBar(c, a.tieDia, a.corner), As: (2 * barArea(a.corner) + a.ny * barArea(a.dy)) * 1e-4, Av: (2 + ct.y) * ab },
  ];
}

export function governingColumnTuple<T>(tuples: readonly T[], utilization: (tuple: T) => number) {
  const states = tuples.map(tuple => ({ tuple, ratio: utilization(tuple) }));
  return states.reduce((worst, state) => state.ratio > worst.ratio ? state : worst);
}

export function columnShearSummary(cases: readonly ColumnCase[], checks: readonly { x: number; y: number; px: number; py: number }[], axis: 'x' | 'y', fmt: Fmt, clause: string) {
  const i = checks.reduce((worst, state, index) => state[axis] > checks[worst]![axis] ? index : worst, 0);
  const c = cases[i]!, state = checks[i]!;
  const demand = axis === 'x' ? c.vx : c.vy, capacity = axis === 'x' ? state.px : state.py;
  return check(axis === 'x' ? 'rcSheets.v.shearX' : 'rcSheets.v.shearY', state[axis] <= 1 + 1e-6, {
    clause, ratio: state[axis], demand: `${fmt(demand ?? 0)} kN`, capacity: `${fmt(capacity)} kN`,
  });
}

function shearRatios(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted, ct: { x: number; y: number }): Array<{ x: number; y: number; px: number; py: number }> {
  const qs = d.cases.flatMap((cs) => shearQueries(d, c, a, ct, cs.puMin ?? cs.pu));
  const ans = evaluateBeamSections(qs) ?? [];
  return d.cases.map((cs, i) => {
    const rx = ans[2 * i], ry = ans[2 * i + 1];
    const px = rx && rx.shearValid ? rx.phiVn / 1e3 : 0, py = ry && ry.shearValid ? ry.phiVn / 1e3 : 0;
    return { x: ratioOf(cs.vx ?? 0, px), y: ratioOf(cs.vy ?? 0, py), px, py };
  });
}

/** Where the storey sits in its stack: the pattern the bars below keep, whether bars come up from below, and how far its faces step in, m. */
export interface StackPlace {
  pattern?: { nx: number; ny: number; ring?: number; maxDia: number; inner?: { nx: number; ny: number; rows?: number } }; fromBelow?: boolean; offset?: number;
  /** The largest bar of the storey below, mm, which the lap with this storey's reads. */
  belowDia?: number;
  /** The bottom storey, on a footing whose dowels its bars lap with. */
  onFooting?: true;
}

/** The pattern a storey's bars set for the storey above: its counts on each face and inside, and its thickest bar. */
export const stackPattern = (a: ColumnAdopted): NonNullable<StackPlace['pattern']> => ({
  nx: a.nx, ny: a.ny, maxDia: Math.max(...layoutDias(a)), ...(a.ring ? { ring: a.ring } : {}),
  ...(a.inner && a.inner.nx + a.inner.ny > 0 ? { inner: { nx: a.inner.nx, ny: a.inner.ny, ...(a.inner.rows && a.inner.rows > 1 ? { rows: a.inner.rows } : {}) } } : {}),
});

/** The inner rows a storey tries on the pattern from below: none first, so the rows inside stop where the storey no longer needs them; then those below. */
export const patternInner = (p: NonNullable<StackPlace['pattern']>): Array<NonNullable<StackPlace['pattern']>['inner'] | undefined> => (p.inner ? [undefined, p.inner] : [undefined]);

/** Where a column's bars are lapped: clear cover to them and the least centre spacing along a face, mm, and Ktr of the ties over the lap (§25.4.2.4). */
export interface LapLayout { clearCoverMm: number; spacingMm: number; ktrMm: number }

/** A class B tension splice (§25.5.2), m: by the general expression with the bars' cover, spacing and ties where they are known, else by Table 25.4.2.3's least favourable row. */
export const tensionLap = (mat: Materials, dia: number, layout?: LapLayout): number =>
  deriveLap(deriveSheetDevelopment({
    diameterMm: dia, fy: mat.fy, fc: mat.fc, favourableSpacing: false, edition: EDITION,
    ...(layout ? { confinement: { ...confinementOf(dia, layout.clearCoverMm, layout.spacingMm), ktrMm: layout.ktrMm } } : {}),
  }), { edition: EDITION }).lapM;

/** A column's lap layout: its outer bars' cover and pitch, and Ktr = 40·Atr/(s·n) of the tie's two legs over the face with the most bars. */
export function columnLapLayout(d: { b: number; h: number }, c: Pick<ColumnContext, 'cover'>, a: ColumnAdopted): LapLayout {
  if (a.ring) return {
    clearCoverMm: c.cover * 1000 + a.tieDia, spacingMm: ringChord(d.b, a, c.cover) * 1000,
    ktrMm: a.tieSpacing > 0 ? (40 * 2 * barArea(a.tieDia) * 100) / (a.tieSpacing * 1000 * a.ring) : 0,
  };
  const pitch = (side: number, n: number) => (side - 2 * coverToBar(c, a.tieDia, a.corner)) / (n + 1);
  const n = Math.max(a.nx, a.ny) + 2;
  return {
    clearCoverMm: (c.cover + a.tieDia / 1000) * 1000,
    spacingMm: Math.min(pitch(d.b, a.nx), pitch(d.h, a.ny)) * 1000,
    ktrMm: a.tieSpacing > 0 ? (40 * 2 * barArea(a.tieDia) * 100) / (a.tieSpacing * 1000 * n) : 0,
  };
}

/** The largest tie spacing of §25.7.2.1, m. */
export const tieSpacingLimit = (longDia: number, tieDia: number, least: number): number => columnTieSpacing(EDITION, longDia, tieDia, least).spacing;

/** Whether any demand puts a bar in tension: the gross section's elastic stress at the bar, the moments taken the way that pulls it (§10.7.5.2.1 reads the bars' stress). */
export function barsInTension(d: { b: number; h: number }, bars: ReadonlyArray<{ x: number; y: number }>, demands: ReadonlyArray<{ pu: number; mx: number; my: number }>): boolean {
  const ag = d.b * d.h, ix = (d.b * d.h ** 3) / 12, iy = (d.h * d.b ** 3) / 12;
  return demands.some((q) => bars.some((p) => q.pu / ag - (Math.abs(q.mx) * Math.abs(p.y)) / ix - (Math.abs(q.my) * Math.abs(p.x)) / iy < -1e-9));
}

/** §25.5.5.1's compression lap of `code`, m: a third longer under the f'c the clause covers, never under 300 mm. */
export const compressionLap = (mat: Materials, dia: number, code?: CompressionLapCode): number => compressionLapMm(mat.fy, dia, mat.fc, code) / 1000;

/** §25.5.5.1 in compression, or where a bar is in tension a class B tension splice (§25.5.2) no shorter than the compression one, the bars compressed under the other combinations. */
export function columnSplice(c: ColumnContext, dia: number, tension: boolean, layout?: LapLayout, code?: CompressionLapCode): { length: number; tension: boolean } {
  const compression = compressionLap(c.mat, dia, code);
  return { length: tension ? Math.max(tensionLap(c.mat, dia, layout), compression) : compression, tension };
}

export const columnRowFor = (code: ColumnCode) => (d: ColumnDemand, c: ColumnContext, adopted: ColumnAdopted | undefined, fmt: Fmt, stack: StackPlace = {}): ColumnRow =>
  designColumn(d, c, adopted?.eurocodeBends ? { ...adopted, eurocodeBends: undefined } : adopted, fmt, stack, code);

export const columnRow = columnRowFor(CIRSOC_COLUMN);

export function unverifiedColumn(d: ColumnDemand, c: ColumnContext, adopted: ColumnAdopted | undefined, reason: CheckLine, spacingOk?: boolean, spacingLabel = 'rcSheets.v.colSpacing'): ColumnRow {
  const empty = { corner: 0, nx: 0, dx: 0, ny: 0, dy: 0, tieDia: 0, tieSpacing: 0 };
  return {
    family: 'column', key: d.key, mat: c.mat, name: d.name, level: d.level, b: d.b, h: d.h, length: d.length, cover: c.cover, demand: d,
    req: { rho: 0, ast: 0, impossible: true, governing: '', compressionDominated: false }, proposed: empty, adopted: adopted ?? empty, isAdopted: !!adopted,
    checks: { ratio: Infinity, ok: false, area: adopted ? columnArea(adopted) : 0, spacingOk: spacingOk ?? false, tieOk: false, tieMax: 0, crossties: { x: 0, y: 0 }, rhoOk: false, shearX: 0, shearY: 0 },
    verifications: [reason, ...(adopted && spacingOk !== undefined ? [check(spacingLabel, spacingOk)] : [])], combos: { headers: [], rows: [] }, iterations: 0, status: 'fail', generous: false, steps: [],
  };
}

function designColumn(d: ColumnDemand, c: ColumnContext, adopted: ColumnAdopted | undefined, fmt: Fmt, stack: StackPlace, code: ColumnCode): ColumnRow {
  const missing = missingForceCheck(d.missing, d.cases.length);
  if (missing) return unverifiedColumn(d, c, adopted, missing, !!adopted && clearOk(d, c, adopted));
  const tieDiaFor = code.tieDia;
  const Ag = d.b * d.h;
  const sways = storeySways(d, SWAY_Q_LIMIT);
  const kMin = code.course ? critOf(c).columnSwayKMin : 1;
  const kSway = swayFactor(d, kMin);
  const klrSway = { x: (kSway * d.lu) / (0.3 * d.h), y: (kSway * d.lu) / (0.3 * d.b) };
  const swayAxes = { x: sways && klrSway.x > 22, y: sways && klrSway.y > 22 };
  const cases = d.cases.map(cs => ({ cs, sw: sways ? aciDeltaS(d, cs.combo) : { deltaS: 1, method: 'none' as const, Q: 0 } }));
  const unstable = cases.find(({ sw }) => !Number.isFinite(sw.deltaS));
  if (unstable) {
    const state = d.sway!.byCombo[unstable.cs.combo]!;
    return unverifiedColumn(d, c, adopted, check('rcSheets.v.swayStable', false, { clause: '§6.6.4.6.2(b)',
      demand: `${unstable.cs.combo} · ΣPu = ${fmt(state.sumPu, 0)} kN`, capacity: `< 0.75·ΣPc = ${fmt(0.75 * state.sumPc, 0)} kN` }));
  }
  const results: CaseResult[] = cases.map(({ cs, sw }) => {
    const magnified = swayMagnified(cs, sw.deltaS, swayAxes);
    const x = axis(d, c, magnified, 'x'), y = axis(d, c, magnified, 'y');
    return { c: cs, x, y, tuples: tuplesOf(magnified, x, y), ratio: 0, sway: sw, magnified };
  });
  const amplification = Math.max(1, ...results.map((r) => secondOrderShare(d, r)));
  const all = results.flatMap((r) => r.tuples);
  const demands = governing(all);
  const puMax = Math.max(0, ...d.cases.map((cs) => cs.pu));
  const compressionDominated = puMax > 0.1 * c.mat.fc * 1000 * Ag;
  const klrMax = Math.max(0, ...results.flatMap((r) => [r.x.klr, r.y.klr]), ...(sways ? [klrSway.x, klrSway.y] : []));

  const ownDias = c.seismic?.inpres ? columnBars103(listIn(c.diameters, COLUMN_BAR_RANGE), c.capacity) : listIn(c.diameters, COLUMN_BAR_RANGE);
  const dias = ownDias.length ? ownDias : [...c.diameters].sort((p, q) => p - q);
  const tieOf = (longDia: number): number => allowedTie(c, tieDiaFor(longDia)) ?? tieDiametersOf(c).at(-1)!;
  const refDia = dias.includes(16) ? 16 : dias[0] ?? 16;
  const ref = evenLayout(d, c, refDia, tieOf(refDia), 0.2);
  const refArea = columnArea(ref);
  const ratioAt = (ast: number) => withSection({ kind: 'rect', b: d.b, h: d.h }, columnBars(d, ref, c).map((bar) => ({ ...bar, area: bar.area * ast / refArea })),
    { fc: c.mat.fc, fy: c.mat.fy, edition: EDITION }, (s) => demands.reduce((w, q) => Math.max(w, s.biaxialFast(q.pu, q.mx, q.my).ratio), 0));
  const lo0 = COLUMN_STEEL_RATIO.min * Ag * 1e4, hi0 = COLUMN_STEEL_RATIO.max * Ag * 1e4;
  let ast = lo0, impossible = false;
  if (demands.length && ratioAt(lo0) > 1) {
    if (ratioAt(hi0) > 1) { impossible = true; ast = hi0; }
    else {
      let lo = lo0, hi = hi0;
      for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (ratioAt(mid) <= 1) hi = mid; else lo = mid; }
      ast = hi;
    }
  }

  const minMn = c.seismic && c.minMn ? c.minMn : 0;
  const axial = minMn > 0 ? columnAxialRange(d.cases) : undefined;
  const mnOf = axial && ((layout: ColumnAdopted) => columnLeastMn(
    { outline: { kind: 'rect', b: d.b, h: d.h }, bars: columnBars(d, layout, c) }, c.mat.fc, c.mat.fy, axial,
  ));
  const inpres = !!c.seismic?.inpres;
  const rhoTop = inpres ? columnRho(c.mat.fy).most : c.seismic ? SEISMIC_RHO_MAX : COLUMN_STEEL_RATIO.max;
  const shortOf = (target: number) => (inpres ? (a: ColumnAdopted) => short103(d, c, a, fmt) : (a: ColumnAdopted) => mnOf !== undefined && mnOf(a) < target - 1e-6);
  const proposeFor = (target: number) => {
    const first = proposeColumn(d, c, ast, dias, all, stack.pattern, tieOf, { short: shortOf(target), rhoMax: rhoTop });
    let layout = first.layout, iterations = first.iterations;
    if (c.seismic) {
      const confine = inpres ? confineColumn103 : confineColumn;
      const held = inpres && !shortOf(target)(layout);
      const fits = (a: ColumnAdopted) => clearOk(d, c, a) && !(demands.length && utilisation(d, c, a, demands) > 1 + 1e-6) && columnArea(a) <= rhoTop * Ag * 1e4 + 1e-6 && !(held && shortOf(target)(a));
      let confined = confine(d, c, layout, fmt, fits);
      const thicker = dias.filter((x) => x > Math.max(layout.corner, layout.dx, layout.dy)).sort((p, q) => p - q);
      for (const pool of [...(stack.pattern ? [dias] : []), ...thicker.map((dia) => dias.filter((x) => x >= dia))]) {
        if (confined.ok) break;
        const other = proposeColumn(d, c, ast, pool, all, undefined, tieOf, { short: shortOf(target), rhoMax: rhoTop });
        if (other.exhausted) break;
        const again = confine(d, c, other.layout, fmt, fits);
        if (again.ok) confined = { ...again, iterations: confined.iterations + again.iterations };
      }
      layout = confined.layout; iterations += confined.iterations;
    }
    return { layout, iterations, exhausted: first.exhausted };
  };
  let { layout: proposed, iterations, exhausted } = proposeFor(minMn);
  for (const margin of [1.02, 1.05, 1.1]) {
    if (!mnOf || !shortOf(minMn)(proposed)) break;
    const next = proposeFor(minMn * margin);
    if (!next.exhausted && mnOf(next.layout) > mnOf(proposed)) ({ layout: proposed, iterations, exhausted } = next);
  }
  const a = adopted ?? proposed;
  const evaluated = withSection({ kind: 'rect', b: d.b, h: d.h }, columnBars(d, a, c), { fc: c.mat.fc, fy: c.mat.fy, edition: EDITION }, (s) =>
    results.map(r => governingColumnTuple(r.tuples, q => s.biaxialFast(q.pu, q.mx, q.my).ratio)));
  results.forEach((r, i) => { r.ratio = evaluated[i]!.ratio; });
  const ratio = Math.max(0, ...evaluated.map(e => e.ratio));
  const gov = results.reduce<CaseResult | undefined>((w, r) => (!w || r.ratio > w.ratio ? r : w), undefined);
  const area = columnArea(a);
  const rhoOk = area >= lo0 - 1e-6 && area <= hi0 + 1e-6;
  const spacingOk = clearOk(d, c, a);
  const longest = Math.max(...layoutDias(a)), thinnest = Math.min(...layoutDias(a));
  const tieMax = columnTieSpacing(EDITION, thinnest, a.tieDia, Math.min(d.b, d.h)).spacing;
  const smallest = thinnest;
  const tieDiaOk = a.tieDia >= tieDiaFor(longest);
  const floor = tieFloorOf(c);
  const listOf = (l: readonly number[]) => l.map((x) => `Ø${x}`).join(' ');
  const tiesSpaced = tieSpacingWithin(a.tieSpacing, tieFloorOf(c), tieMax);
  const tieOk = tiesSpaced && tieDiaOk;
  const ct = { x: crossties(d.b, a.nx, a.dx, a.corner, c, a.tieDia), y: crossties(d.h, a.ny, a.dy, a.corner, c, a.tieDia) };
  const ict = innerCrossties(d, a, c);
  const cct = c.seismic ? confinedTies(d, a, c) : null;
  const ctText = `${ct.x} (b) · ${ct.y} (h)${ict.x + ict.y ? ` · ${ict.x} (b, 2) · ${ict.y} (h, 2)` : ''}${cct && (cct.x > ct.x || cct.y > ct.y) ? ` · lo: ${cct.x} (b) · ${cct.y} (h)` : ''}`;
  const sh = shearRatios(d, c, a, ct);
  const shearX = Math.max(0, ...sh.map((x) => x.x)), shearY = Math.max(0, ...sh.map((x) => x.y));
  const lapLayout = columnLapLayout(d, c, a);
  const tension = !!c.seismic || barsInTension(d, columnBars(d, a, c), all);
  const mixed = stack.belowDia !== undefined && stack.belowDia !== longest;
  const splice = { tension, length: mixedLap(longest, stack.belowDia, (dia) => columnSplice(c, dia, tension, lapLayout, code.lap).length, (dia) => (tension
    ? deriveSheetDevelopment({ diameterMm: dia, fy: c.mat.fy, fc: c.mat.fc, favourableSpacing: false, edition: EDITION, confinement: { ...confinementOf(dia, lapLayout.clearCoverMm, lapLayout.spacingMm), ktrMm: lapLayout.ktrMm } }).ldM
    : deriveCompressionDevelopment({ diameterMm: dia, fy: c.mat.fy, fc: c.mat.fc, edition: EDITION }).ldcM)) };
  const step = stackStep(stack.offset, stack.pattern, stackPattern(a));
  const quake = inpres ? columnInpres103(d, c, a, fmt) : null;
  const seis = c.seismic && cct && !quake ? columnSeismic(d, { ...c, overstrength: c.seismic.overstrength }, a, columnBars(d, a, c), cct, fmt) : null;

  const verifications: CheckLine[] = [
    check('rcSheets.v.biaxial', ratio <= 1 + 1e-6, { clause: '§22.4, §22.2', demand: gov?.c.combo ?? '', capacity: '', ratio }),
    check('rcSheets.v.rhoMin', area >= lo0 - 1e-6, { clause: '§10.6.1.1', demand: `${fmt(lo0)} cm²`, capacity: `${fmt(area)} cm²`, ratio: ratioOf(lo0, area) }),
    check('rcSheets.v.rhoMax', area <= hi0 + 1e-6, { clause: '§10.6.1.1', demand: `${fmt(area / (Ag * 1e4) * 100)} %`, capacity: '≤ 8 %' }),
    check('rcSheets.v.colSpacing', spacingOk, { clause: '§25.2.3' }),
    ...(!adopted && exhausted ? [check('rcSheets.v.colNoLayout', false, { clause: '§25.2.3, §10.6.1.1', demand: `${fmt(Math.max(ast, lo0))} cm²`, capacity: `≤ ${fmt(area)} cm²` })] : []),
    check('rcSheets.v.slenderMax', klrMax <= 100 + 1e-9, { clause: '§6.2.6', demand: `k·lu/r = ${fmt(klrMax, 1)}`, capacity: '≤ 100' }),
    ...(amplification > 1 + 1e-6 ? [check('rcSheets.v.secondOrderLimit', amplification <= 1.4 + 1e-6, { clause: '§6.2.5.3', demand: `M₂/M₁ = ${fmt(amplification, 2)}`, capacity: '≤ 1.4', ratio: amplification / 1.4 })] : []),
    ...(code.course ? courseChecks(d, c, a, fmt) : []),
    columnShearSummary(d.cases, sh, 'x', fmt, '§22.5'),
    columnShearSummary(d.cases, sh, 'y', fmt, '§22.5'),
    check('rcSheets.v.tieDia', tieDiaOk, { clause: code.tie.clause, demand: `Ø${a.tieDia}`, capacity: `≥ Ø${tieDiaFor(longest)}` }),
    ...(!tieDiaOk && allowedTie(c, tieDiaFor(longest)) === null ? [check('rcSheets.v.tieList', false, { clause: code.tie.clause, demand: `≥ Ø${tieDiaFor(longest)}`, capacity: listOf(tieDiametersOf(c)) })] : []),
    ...(!adopted && !ownDias.length ? [check('rcSheets.v.longList', false, { clause: code.minimum?.clause ?? code.tie.clause, demand: `Ø${COLUMN_BAR_RANGE.min} … Ø${COLUMN_BAR_RANGE.max}`, capacity: listOf(c.diameters) })] : []),
    ...(c.coverTable ? [mainCoverCheck(c.cover, a.tieDia, longest, c.coverTable.control, fmt)] : []),
    ...(code.minimum ? [
      check('rcSheets.v.colMinSide', Math.min(d.b, d.h) >= code.minimum.side - 1e-9, { clause: code.minimum.clause, demand: `${fmt(Math.min(d.b, d.h) * 100, 0)} cm`, capacity: `≥ ${fmt(code.minimum.side * 100, 0)} cm` }),
      check('rcSheets.v.colMinBar', smallest >= code.minimum.bar, { clause: code.minimum.clause, demand: `Ø${smallest}`, capacity: `≥ Ø${code.minimum.bar}` }),
    ] : []),
    check('rcSheets.v.tieSpacing', tiesSpaced, { clause: '§25.7.2.1', demand: `${fmt(a.tieSpacing * 100, 1)} cm`, capacity: `${fmt(tieFloorOf(c) * 100, 1)} ≤ s ≤ ${fmt(tieMax * 100, 1)} cm` }),
    check('rcSheets.v.crossties', true, { clause: '§25.7.2.3', capacity: ctText }),
    ...(stack.fromBelow ? [check(splice.tension ? 'rcSheets.v.colSpliceT' : 'rcSheets.v.colSpliceC', true, { clause: `${splice.tension ? '§25.5.2' : '§25.5.5.1'}${mixed ? (splice.tension ? ', §25.5.2.2' : ', §25.5.5.4') : ''}`, capacity: `${fmt(splice.length * 100, 0)} cm (Ø${mixed ? `${stack.belowDia}/` : ''}${longest})` })] : []),
    ...((x) => (x ? [x] : []))(stepCheck(step, fmt, '§10.7.4.1, §10.7.4.2')),
    ...((quake ?? seis)?.checks ?? []),
    ...(mnOf ? [((mn) => check('rcSheets.v.seisColMn', mn >= minMn - 1e-6, { clause: '§18.7.3.2', demand: `Mn ≥ ${fmt(minMn)} kN·m`, capacity: `Mn = ${fmt(mn)} kN·m`, ratio: ratioOf(minMn, mn) }))(mnOf(a))] : []),
  ];
  const ok = verifications.every((v) => v.ok);
  const generous = isGenerous(verifications);

  const combos: ComboTable = {
    headers: ['Pu', 'Mx', 'My', 'Vx', 'Vy'],
    rows: results.map((r, i) => {
      const t = evaluated[i]!.tuple;
      const rr = Math.max(r.ratio, sh[i]?.x ?? 0, sh[i]?.y ?? 0);
      return { combo: r.c.combo, values: [fmt(t.pu, 1), fmt(t.mx, 1), fmt(t.my, 1), fmt(r.c.vx ?? 0, 1), fmt(r.c.vy ?? 0, 1)], ratio: rr, ok: rr <= 1 + 1e-6, state: { n: t.pu, mx: t.mx, my: t.my, ratio: r.ratio } };
    }),
  };

  const steps: StepGroup[] = [
    {
      title: 'rcSheets.g.data',
      steps: [
        { label: 'rcSheets.s.section', formula: 'b × h', value: `${fmt(d.b * 100, 0)} × ${fmt(d.h * 100, 0)} cm` },
        { label: 'rcSheets.s.materials', formula: "f'c · fy", value: `${fmt(c.mat.fc, 0)} · ${fmt(c.mat.fy, 0)} MPa` },
        { label: 'rcSheets.s.height', formula: 'L · lu', value: `${fmt(d.length)} · ${fmt(d.lu)} m` },
        { label: 'rcSheets.s.psi', formula: 'ΨA · ΨB', value: `${fmt(d.psiTop)} · ${fmt(d.psiBot)}` },
        { label: 'rcSheets.s.compressionDominated', formula: "Pu > 0.10·f'c·Ag", value: `${fmt(puMax, 1)} kN`, ok: compressionDominated },
        swayStep(d, results, sways, kSway, klrSway, kMin, fmt),
      ],
    },
    ...(gov ? [slenderSteps(gov, fmt)] : []),
    {
      title: 'rcSheets.g.interaction',
      steps: [
        { label: 'rcSheets.s.tuples', formula: (gov?.x.slender || gov?.y.slender) ? '(Pu, δ·Mx, δ·My)' : '(Pu, Mx, My) i · j', value: String(all.length) },
        { label: 'rcSheets.s.rhoReq', formula: 'ρ = Ast/Ag (Pu, Mcx, Mcy)', value: `${fmt(ast / (Ag * 1e4) * 100, 2)} % → ${fmt(ast)} cm²`, ok: !impossible },
        { label: 'rcSheets.s.rhoLimits', formula: '0.01 ≤ ρ ≤ 0.08', value: `${fmt(area / (Ag * 1e4) * 100, 2)} %`, ok: rhoOk },
        { label: 'rcSheets.s.adopted', formula: columnLabel(a), value: `${fmt(area)} cm²`, ok: rhoOk && ratio <= 1 + 1e-6 },
        { label: 'rcSheets.s.colSpacing', formula: `max(1.5·db; 40 mm; 4/3·dagg), dagg = ${fmt(c.aggregate ?? 0, 0)} mm (§25.2.3)`, value: '', ok: spacingOk },
        { label: 'rcSheets.s.biaxial', formula: gov ? `${gov.c.combo}: Pu = ${fmt(evaluated[results.indexOf(gov)]!.tuple.pu, 1)} kN` : '—', value: `${fmt(ratio, 3)}`, ok: ratio <= 1 + 1e-6 },
      ],
    },
    {
      title: 'rcSheets.g.ties',
      steps: [
        { label: 'rcSheets.s.tieDia', formula: `${code.tie.formula} (${code.tie.clause})`, value: `Ø${a.tieDia}`, ok: tieDiaOk },
        { label: 'rcSheets.s.tieSpacing', formula: 's ≤ min(16·db; 48·de; b) (§25.7.2.1)', value: `${tieLabel(a)} ≤ ${fmt(tieMax * 100, 0)} cm`, ok: a.tieSpacing <= tieMax + 1e-6 },
        { label: 'rcSheets.s.tieFloor', formula: 's ≥ s,min; (4/3)·dagg (§25.7.2.1(a))', value: `${fmt(floor * 100, 1)} cm`, ok: a.tieSpacing >= floor - 1e-6 },
        { label: 'rcSheets.s.crossties', formula: '≤ min(15·dbe; 150 mm) (§25.7.2.3)', value: ctText },
        { label: 'rcSheets.s.colShear', formula: 'φVn = φ·(Vc(Nu) + Av·fyt·d/s)', value: `${fmt(Math.max(shearX, shearY), 3)}`, ok: shearX <= 1 + 1e-6 && shearY <= 1 + 1e-6 },
      ],
    },
    ...((x) => (x ? [{ title: inpres ? 'rcSheets.g.seismic103' : 'rcSheets.g.seismic', steps: x.steps }] : []))(quake ?? seis),
    {
      title: 'rcSheets.g.proposal',
      steps: [adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'ρ → nØ → (Pu, Mx, My) ≤ φ; V ≤ φVn', value: String(iterations) }],
    },
  ];

  return {
    family: 'column', key: d.key, mat: c.mat, name: d.name, level: d.level, b: d.b, h: d.h, length: d.length, cover: c.cover, demand: d,
    req: { rho: ast / (Ag * 1e4), ast, impossible, governing: gov?.c.combo ?? '', compressionDominated, barsTension: tension },
    proposed, adopted: a, isAdopted: !!adopted, iterations: adopted ? 0 : iterations,
    checks: { ratio, ok, area, spacingOk, tieOk, tieMax, crossties: { ...ct, ...(ict.x + ict.y ? { inner: { x: ict.x, y: ict.y } } : {}), ...(cct && (cct.x > ct.x || cct.y > ct.y) ? { confined: { x: cct.x, y: cct.y } } : {}) }, rhoOk, shearX, shearY },
    verifications, combos,
    status: ok ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
    ...stockLapBasis([...c.diameters, ...layoutDias(a)], longest, dia => columnSplice(c, dia, tension, lapLayout, code.lap).length, dia => columnSplice(c, dia, true, lapLayout, code.lap).length),
    ...(stack.fromBelow ? { lap: splice } : {}),
    ...(stack.onFooting ? { onFooting: true as const } : {}),
    ...(step ? { step } : {}),
    ...(quake?.confinement ? { confinement: quake.confinement } : {}),
    ...(seis?.mpr ? { confinement: { lo: seis.lo, so: seis.so, ...(c.seismic?.gravity ? { lapAtFloor: true as const } : {}) } } : {}),
    tieFloor: floor,
    ...(c.aggregate !== undefined ? { aggregate: c.aggregate } : {}),
  };
}

/**
 * The hoops of a special moment frame's column over lo, as practice reaches them (§18.7.5): at the
 * widest spacing so allows first, a thicker allowed hoop and then more crossties, laid symmetrically
 * (`confinedOptions`), before a closer spacing, never closer than the project's floor; only then a
 * bar more on each face for a crosstie to hold. Where nothing does, the most it reached, and the row
 * fails.
 */
function confineColumn(d: ColumnDemand, c: ColumnContext, start: ColumnAdopted, fmt: Fmt, fits: (a: ColumnAdopted) => boolean): { layout: ColumnAdopted; iterations: number; ok: boolean } {
  const seismic = { ...c, overstrength: c.seismic!.overstrength };
  const axial = columnAxialRange(d.cases);
  if (!axial) return { layout: start, iterations: 0, ok: false };
  const high = highAxialColumn({ b: d.b, h: d.h, fc: c.mat.fc, pu: axial.max });
  const floor = tieFloorOf(c);
  const ties = tieDiametersOf(c).filter((t) => t >= start.tieDia);
  const longMin = (a: ColumnAdopted) => Math.min(...layoutDias(a));
  let iterations = 0, last = start;
  let bars = start;
  for (let more = 0; more <= 2; more++) {
    const widest = roundDown(Math.min(start.tieSpacing || 1, Math.min(d.b, d.h) / 4, 6 * longMin(bars) / 1000, 0.15) + 1e-9);
    const mpr = new Map<number, { x: number; y: number }>();
    const spacings: number[] = [];
    for (let s = widest; s >= floor - 1e-9; s = Math.round((s - 0.025) * 1000) / 1000) spacings.push(s);
    if (!spacings.some((x) => Math.abs(x - floor) < 1e-9)) spacings.push(floor);
    for (const s of spacings) {
      for (const tieDia of ties) {
        const base = { ...bars, tieDia };
        if ((more > 0 || tieDia !== start.tieDia) && !fits(base)) continue;
        const basic = { x: crossties(d.b, base.nx, base.dx, base.corner, c, tieDia), y: crossties(d.h, base.ny, base.dy, base.corner, c, tieDia) };
        for (const o of confinedOptions(d, base, c)) {
          if (o.x < basic.x || o.y < basic.y) continue;
          const { confined: _was, ...plain } = base;
          const held: ColumnAdopted = o.x > basic.x || o.y > basic.y ? { ...plain, confined: o } : plain;
          const ct = confinedTies(d, held, c);
          iterations++;
          const a = { ...held, tieSpacing: s };
          last = a;
          if (ct.hx > columnConfinementOf(d, c, a, ct).hxMax + 1e-6 || (high && ct.held < ct.perimeter)) continue;
          const run = columnSeismic(d, seismic, a, columnBars(d, a, c), ct, fmt, mpr.get(tieDia));
          if (!run.mpr) return { layout: a, iterations, ok: false };
          mpr.set(tieDia, run.mpr);
          if (['rcSheets.v.seisColSo', 'rcSheets.v.seisColAsh', 'rcSheets.v.seisColVe', 'rcSheets.v.seisColHx'].every((l) => run.checks.find((v) => v.label === l)?.ok !== false)) return { layout: a, iterations, ok: true };
        }
      }
    }
    const next = growSymmetric(d, bars, (side) => side - 2 * coverToBar(c, bars.tieDia, bars.corner));
    if (!fits(next)) break;
    bars = next;
  }
  return { layout: last, iterations, ok: false };
}

/**
 * The moment with every second-order effect over the first-order moment, the larger axis (§6.2.5.3):
 * the design moment against the larger first-order end moment, each never under Pu·(15 mm + 0.03·h).
 */
function secondOrderShare(d: ColumnDemand, r: CaseResult): number {
  const pu = Math.max(0, r.c.pu);
  if (pu <= 0) return 1;
  const first = r.c.first ?? r.c;
  const of = (a: AxisResult, depth: number, top: number, bot: number, firstTop: number, firstBot: number) => {
    const floor = pu * (0.015 + 0.03 * depth);
    const refTop = Math.max(Math.abs(firstTop), floor, 1e-9);
    const refBot = Math.max(Math.abs(firstBot), floor, 1e-9);
    return Math.max(Math.abs(top) / refTop, Math.abs(bot) / refBot, a.mc / Math.max(refTop, refBot));
  };
  return Math.max(of(r.x, d.h, r.magnified.mxTop, r.magnified.mxBot, first.mxTop, first.mxBot),
    of(r.y, d.b, r.magnified.myTop, r.magnified.myBot, first.myTop, first.myBot));
}

/** How the storey reads for sway: not read, braced, swaying with its δs, or already second order. */
export function swayStep(d: ColumnDemand, results: ReadonlyArray<Pick<CaseResult, 'c' | 'sway'>>, sways: boolean, k: number, klr: { x: number; y: number }, kMin: number, f: Fmt): Step {
  const s = d.sway;
  if (!s) return { label: 'rcSheets.s.nonSway', value: '' };
  const q = `Q = ${f(s.Q, 3)}${s.combo ? ` (${s.combo})` : ''}`;
  if (!sways) return { label: 'rcSheets.s.storeyBraced', formula: 'Q = ΣPu·Δo/(Vus·lc) ≤ 0.05 (§6.6.4.3(a))', value: q, ok: true };
  if (s.secondOrder) return { label: 'rcSheets.s.storeySecondOrder', formula: 'Q > 0.05 (§6.6.4.3(a)); P-Delta (§6.6.4.6.2)', value: q };
  const worst = results.reduce<Pick<CaseResult, 'c' | 'sway'> | undefined>((w, r) => (!w || r.sway.deltaS > w.sway.deltaS ? r : w), undefined);
  const kText = `k = ${f(k, 2)}${kMin > 1 ? ` ≥ ${f(kMin, 2)} (${CRITERION})` : ''}`;
  const delta = worst && Number.isFinite(worst.sway.deltaS) ? `δs = ${f(worst.sway.deltaS, 3)} (${worst.c.combo})` : 'δs = ∞';
  return {
    label: 'rcSheets.s.storeySway',
    formula: `${q} > 0.05; ${kText}; k·lu/r = ${f(klr.x, 1)} · ${f(klr.y, 1)} > 22 → M = Mns + δs·Ms; δs = 1/(1 − Q) ≤ 1.5 | 1/(1 − ΣPu/(0.75·ΣPc)) (§6.6.4.6)`,
    value: delta, ok: !!worst && Number.isFinite(worst.sway.deltaS),
  };
}

/** The Stabileo layout criteria (FIUBA §15.8): the thickest bars at the corners, and bars no farther apart along a face than the criterion, but for a narrow face with its two corner bars alone. */
function courseChecks(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted, f: Fmt): CheckLine[] {
  const cr = critOf(c);
  const faceMax = Math.max(a.nx > 0 ? a.dx : 0, a.ny > 0 ? a.dy : 0);
  const pitch = (side: number, n: number) => (side - 2 * coverToBar(c, a.tieDia, a.corner)) / (n + 1);
  const wide = (side: number, n: number) => pitch(side, n) > cr.columnBarPitch + 1e-6 && !(n === 0 && side <= cr.columnCornerOnlyFace + 1e-9);
  const widest = Math.max(pitch(d.b, a.nx), pitch(d.h, a.ny));
  return [
    check('rcSheets.v.colCornerLargest', a.corner >= faceMax, { clause: CRITERION, demand: `Ø${a.corner}`, capacity: `≥ Ø${faceMax}` }),
    check('rcSheets.v.colMaxPitch', !wide(d.b, a.nx) && !wide(d.h, a.ny), { clause: CRITERION, demand: `${f(widest * 100, 1)} cm`, capacity: `≤ ${f(cr.columnBarPitch * 100, 0)} cm` }),
  ];
}

function slenderSteps(g: CaseResult, f: Fmt): StepGroup {
  const ax = (name: string, r: AxisResult): Step[] => [
    { label: 'rcSheets.s.slenderness', formula: `${name}: k·lu/r = ${f(r.k, 2)}·lu/(0.3·h)`, value: `${f(r.klr, 1)} ≤ ${f(r.lim, 1)}?`, ok: !r.slender },
    { label: 'rcSheets.s.limit', formula: 'λlim = 34 + 12·M1/M2 ≤ 40', value: `M1 = ${f(-r.m1)} · M2 = ${f(r.m2)} kN·m` },
    ...(r.slender ? [{ label: 'rcSheets.s.magnifier', formula: 'δns = Cm/(1 − Pu/(0.75·Pc)); Mc = δns·max(M2; M2,min)', value: `${f(r.delta, 3)} → ${f(r.mc)} kN·m` }] : []),
  ];
  return { title: 'rcSheets.g.slenderness', steps: [{ label: 'rcSheets.s.governs', formula: '', value: g.c.combo }, ...ax('x', g.x), ...ax('y', g.y)] };
}

/** The smallest clear spacing between a layout's outer bars along any face, m. */
function outerClear(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted): number {
  const gap = (side: number, n: number, dia: number) => (side - 2 * coverToBar(c, a.tieDia, a.corner) - (n + 1) * dia / 1000) / (n + 1);
  return Math.min(gap(d.b, a.nx, Math.max(a.corner, a.dx)), gap(d.h, a.ny, Math.max(a.corner, a.dy)));
}

/**
 * The bars a column is proposed. A storey over another first keeps the pattern of the one below,
 * so every bar goes on up: the same bars on each face, of one diameter no larger than the largest
 * below, the rows inside the faces left out before they are kept. Otherwise, for each allowed diameter, the fewest bars that keep them
 * the Stabileo criterion's pitch apart at most (`COLUMN_PITCH` under chapter 18), grown symmetrically (`growSymmetric`) until they carry the demand; of
 * those that do with the practical clear spacing between them when any does, the lightest or one
 * with fewer bars and nearly as light (`pickPractical`). Rows inside the faces only when no outer
 * row alone does it. The ties of the smallest allowed diameter the code takes, as wide as §25.7.2.1
 * and the shear let them and never closer than the project's floor. Where no layout carries the
 * demand, the one with the most steel that fits (`exhausted`): the row fails and says so.
 */
function proposeColumn(d: ColumnDemand, c: ColumnContext, ast: number, dias: readonly number[], tuples: Tuple[], pattern: StackPlace['pattern'], tieOf: (longDia: number) => number, joint: { short: (a: ColumnAdopted) => boolean; rhoMax: number }): { layout: ColumnAdopted; iterations: number; exhausted?: true } {
  const demands = governing(tuples);
  const utilOver = (a: ColumnAdopted) => demands.length > 0 && utilisation(d, c, a, demands) > 1 + 1e-6;
  const over = (a: ColumnAdopted) => utilOver(a) || joint.short(a);
  const tooMuch = (a: ColumnAdopted) => columnArea(a) > joint.rhoMax * d.b * d.h * 1e4 + 1e-6;
  const floor = tieFloorOf(c);
  const spacingFor = (dia: number, tie: number) => Math.max(floor, roundDown(columnTieSpacing(EDITION, dia, tie, Math.min(d.b, d.h)).spacing));
  let strongest: { a: ColumnAdopted; dia: number; it: number } | null = null;
  let densest: { a: ColumnAdopted; dia: number; it: number } | null = null;
  const shearTies = (start: ColumnAdopted, dia: number, it: number): { layout: ColumnAdopted; iterations: number } => {
    let a = start;
    for (let guard = 0; guard < 40; guard++) {
      const ct = { x: crossties(d.b, a.nx, a.dx, a.corner, c, a.tieDia), y: crossties(d.h, a.ny, a.dy, a.corner, c, a.tieDia) };
      if (shearRatios(d, c, a, ct).every((x) => x.x <= 1 + 1e-6 && x.y <= 1 + 1e-6)) break;
      it++;
      if (a.tieSpacing > floor + 1e-9) { a = { ...a, tieSpacing: Math.max(floor, roundDown(a.tieSpacing - 0.025)) }; continue; }
      const thicker = nextTie(c, a.tieDia);
      if (!thicker) break;
      a = { ...a, tieDia: thicker, tieSpacing: Math.min(0.15, spacingFor(dia, thicker)) };
    }
    return { layout: a, iterations: it };
  };
  if (pattern) for (const inner of patternInner(pattern)) {
    for (const dia of [...dias].filter((x) => x <= pattern.maxDia).sort((p, q) => p - q)) {
      const tie = tieOf(dia);
      const a: ColumnAdopted = { corner: dia, nx: pattern.nx, dx: dia, ny: pattern.ny, dy: dia, tieDia: tie, tieSpacing: spacingFor(dia, tie), ...(inner ? { inner: { ...inner, dia } } : {}) };
      if (columnArea(a) < ast - 1e-6 || !clearOk(d, c, a) || tooMuch(a)) continue;
      if (over(a)) continue;
      const ct = { x: crossties(d.b, a.nx, a.dx, a.corner, c, a.tieDia), y: crossties(d.h, a.ny, a.dy, a.corner, c, a.tieDia) };
      if (!shearRatios(d, c, a, ct).every((x) => x.x <= 1 + 1e-6 && x.y <= 1 + 1e-6)) continue;
      return { layout: a, iterations: 0 };
    }
  }
  const span = (a: ColumnAdopted) => (side: number) => side - 2 * coverToBar(c, a.tieDia, a.corner);
  const grow = (a: ColumnAdopted, dia: number, inside: boolean): ColumnAdopted | null => growColumn(d, a, c.cover, dia, (x) => clearOk(d, c, x), inside, c.aggregate);
  const maxPitch = c.seismic ? COLUMN_PITCH.seismic : critOf(c).columnBarPitch;
  for (const inside of [false, true]) {
    const found: Array<{ a: ColumnAdopted; dia: number; it: number }> = [];
    for (const dia of [...(dias.length ? dias : [16])].sort((p, q) => p - q)) {
      const tie = tieOf(dia);
      const bare: ColumnAdopted = { corner: dia, nx: 0, dx: dia, ny: 0, dy: dia, tieDia: tie, tieSpacing: 0 };
      let a: ColumnAdopted = { ...bare, ...startCounts(d, span(bare), maxPitch) };
      if (!clearOk(d, c, a)) continue;
      let it = 0;
      for (let guard = 0; guard < 40 && columnArea(a) < ast - 1e-6; guard++) {
        const next = grow(a, dia, inside);
        if (!next) break;
        a = next;
      }
      if (clearOk(d, c, a) && !tooMuch(a) && (!densest || columnArea(a) > columnArea(densest.a))) densest = { a: { ...a, tieSpacing: spacingFor(dia, tie) }, dia, it: 0 };
      if (!clearOk(d, c, a) || columnArea(a) < ast - 1e-6 || tooMuch(a)) continue;
      a = { ...a, tieSpacing: spacingFor(dia, tie) };
      while (over(a) && it < 24) {
        it++;
        const next = grow(a, dia, inside);
        if (!next || tooMuch(next)) break;
        a = next;
      }
      if (tooMuch(a)) continue;
      if (over(a)) {
        if (!utilOver(a) && (!strongest || columnArea(a) > columnArea(strongest.a))) strongest = { a, dia, it };
        continue;
      }
      found.push({ a, dia, it });
    }
    const roomy = found.filter((x) => outerClear(d, c, x.a) >= COLUMN_PRACTICAL_CLEAR - 1e-4);
    const pick = pickPractical(roomy.length ? roomy : found, (x) => columnArea(x.a), (x) => barCount(x.a), (x) => x.dia);
    if (pick) return shearTies(pick.a, pick.dia, pick.it);
  }
  if (strongest) return shearTies(strongest.a, strongest.dia, strongest.it);
  if (densest) return { ...shearTies(densest.a, densest.dia, densest.it), exhausted: true };
  const dia = dias[dias.length - 1] ?? 25;
  const tie = tieOf(dia);
  return { layout: { ...evenLayout(d, c, dia, tie, 0.15), tieSpacing: spacingFor(dia, tie) }, iterations: 0, exhausted: true };
}

/** How far the top of a column storey's joint stands above its node, m: where the storey below is cast up to and the bars wait. */
export const jointRise = (d: Pick<ColumnDemand, 'joints'>, end: 'bottom' | 'top'): number =>
  (end === 'bottom' ? d.joints?.bottomRise : d.joints?.topRise) ?? (d.joints?.[end] ?? 0) / 2;

