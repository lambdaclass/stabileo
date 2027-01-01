import { layerClearBetween } from '../codes/cirsoc201/spacing';
import { confinementOf, deriveSheetDevelopment } from '../codes/cirsoc201/sheet-development';
import { deriveHookedDevelopment, deriveLap, concreteBelowTopBars, developmentSqrtFc, topBarFactor } from '../codes/cirsoc201/anchorage';
import { bentBarMandrel, minMandrelDiameter } from '../codes/cirsoc201/bar-geometry';
import { transverseSpacingLimits } from '../codes/cirsoc201/transverse-spacing';
import { cutoffStations, evaluateCutoff, type CutoffLegality } from './cutoff';
import { evaluateBeamSections } from '../engine/codes/argentina/cirsoc201-beam-kernel';
import { minFlexuralSteelCm2, shearFy } from '../engine/codes/argentina/cirsoc201-basis';
import { barArea, faceBars, faceLayout, groupsArea, groupsLabel, moreStirrup, roundDown, stirrupsLabel } from './bars';
import { hangerArea } from '../engine/design/beam-hangers';
import { memberMinimumRoute, requiredAreas, shortStretches, withMinimumBeside, type SteelStation } from './line-steel';
import { spanFlange, type SpanFlange } from './flange-bars';
import { beamSeismic, faceRule, jointBars } from './seismic';
import { CUT_103 } from '../codes/inpres103/beam';
import { hookNeed103 } from '../codes/inpres103/anchorage';
import { LINE_103, SECTION_103, given103 } from './inpres103/beam';
import { bottomThrough103, topReach103, type SpanEnd } from './inpres103/cuts';
import { extentOf, holds, outerOf } from './support-end';
import { COLUMN_BAR, postAcross } from './support-post';
import { beamContext, beamRow, phiMnOf, sectionQuery, type BeamContext, type BeamDemand, type BeamEnd, type BeamRow, type SupportPost } from './beam-row';
import type { Fmt } from './format';
import { CRITERION, critOf } from './criteria';
import { stockCutShapes, stockSpliceCentres } from './stock-cuts';
import { lessArea, otherSides, sideStress, torsionOnFace, webOf } from './side-bars';
import { lineSides, type LineSide, type SideHold, type SideRules, type SideSpan } from './line-sides';
import type { HookSite } from './aci318-19/hook';
import { twistShare } from './torsion-along';
import { STOCK_BAR, developedLength, hookedStraight, shapeWeight, type BarShape } from './shape';
import { BEAM_BAR_RANGE, check, governingRatio, GENEROUS_BELOW, isGenerous, listIn, nextTie, ratioOf, tieFloorOf, type BarGroup, type BeamAdopted, type CheckLine, type PerimeterBars, type RowStatus, type StepGroup, type Stirrups } from './types';

/** What a bar over a support keeps past its axis however short it is made, m. */
export const LEAST_REACH = 0.05;

const SHEAR_PHI = 0.75;

const EDITION = '2025' as const;
const STOCK_LENGTH = STOCK_BAR;
const step = (x: number) => Math.ceil(x / 0.05 - 1e-9) * 0.05;

/** One section of a span the line asks a capacity of: the bars in tension and in compression, and whether it sags (the flange then counts). */
export interface LineQuery { demand: Pick<BeamDemand, 'b' | 'h' | 'flange'>; tension: BarGroup[]; compression: BarGroup[]; sd: number; sagging: boolean; /** Axial force with the moment, kN, + compression. */ nc?: number; /** The torque the section weighs against its moment, kN·m, and the stirrups that take it. */ torque?: { td: number; stirrups: Stirrups } }

/** What a stopped bar's point needs (CIRSOC 201 and ACI 318 §9.7.3.5; another code its own rule), as `evaluateCutoff` takes it. */
export type CutoffInput = Omit<Parameters<typeof evaluateCutoff>[0], 'edition'> & {
  /** How far the cut bar runs past the last point, inward from the cut, where the bars that continue fall short of the envelope, and the bar's straight development length, m. */
  pastNeed: { length: number; development: number };
};

/** The code's rules a continuous beam's bars are laid out by: lengths in m, areas in cm², forces in kN and kN·m. */
export interface LineCode {
  memberSurplus?: true;
  /** The code reads the distance between bars wherever a face is in tension: its sections take the bars placed as well as those developed. */
  readsPlaced?: true;
  /** ld; with the bars of the layer (`count` across `width`, m), by the code's general expression where it has one. */
  development(c: BeamContext, dia: number, top: boolean, h: number, layer?: BarLayer): number;
  /** Whether a side bar `y` over the soffit of a member `h` deep is developed as a top one; more than 30 cm of fresh concrete under it (Table 25.4.2.5) when the code gives none here. */
  poorAt?(h: number, y: number): boolean;
  /** ldh; of a top bar in a member `h` deep where the code's bond reads the casting position. */
  hooked(c: BeamContext, dia: number, top?: boolean, h?: number): number;
  /** ldh where it depends on how the hooked bars stand, `hooked` being its worst case. Absent: `hooked` everywhere. */
  hookedAt?(c: BeamContext, dia: number, site: HookSite): number;
  /** A lap splice in tension: class B unless asked for class A (Table 25.5.2.1; another code its own rule). */
  lap(c: BeamContext, dia: number, top: boolean, h: number, spliceClass?: 'A' | 'B', layer?: BarLayer): number;
  /** `face`: the section and the side in tension, for a code whose least steel reads its cracking moment. */
  minBottom(c: BeamContext, b: number, d: number, face?: { demand: Pick<BeamDemand, 'b' | 'h' | 'flange'>; sagging: boolean }): number;
  /** Design moment capacity of each section. */
  moments(c: BeamContext, qs: readonly LineQuery[]): number[];
  /** Design shear capacity with the stirrups given, and the nominal one a cutoff rule reads. */
  shear(c: BeamContext, q: LineQuery, stirrups: Stirrups): { design: number; nominal: number };
  cutoff(input: CutoffInput): { legality: CutoffLegality; extraStirrups?: { length: number; maxSpacing: number; minAvOverS: number } | null };
  stirrupMax(c: BeamContext, b: number, d: number, stirrupDia: number): number;
  /** The bottom steel a simple end support anchors for its shear, cm²; 0,75·Vu/fy (the course's rule) when the code gives none here. */
  endAnchorArea?(c: BeamContext, vu: number, row: BeamRow): number;
  /** How far a bar runs past the point where the envelope no longer needs it, m; max(d; 12·db) (§9.7.3.3) when the code gives none here. */
  cutExtension?(c: BeamContext, dia: number, top: boolean, h: number, d: number): number;
  /** How far from each support's face the closer stirrups of the ends run at least, m; as far as the shear needs them when the code gives none here. */
  endZone?(d: BeamDemand): [number, number];
  /** The widest stirrups along a lap of `length` in a member `h` deep, m; the span's own when the code gives none here. */
  lapHoops?(h: number, length: number): number;
  /** Inside diameter a longitudinal bar is bent on, m; 6 bar diameters when the code gives none here. */
  mandrel?(dia: number): number;
  /** Straight leg past a 90° hook's bend, m; 12 bar diameters (Table 25.3.1) when the code gives none here. */
  hookExtension?(dia: number): number;
  /** Inside diameter a bent-up bar is bent on, m; the longitudinal mandrel when the code gives none here. */
  bentMandrel?(dia: number): number;
  /** Where the bottom run may stop straight at a support with no column: ld ≤ factor·Mn/Vu + ℓa from the support's axis, entering the support `into` m past its face. Absent: it is hooked. */
  straightAtSupport?: { factor: number; into: number };
  /** Straight leg past a 180° hook's bend, m, for an end whose 90° hook does not fit the depth. Absent: no 180° hooks. */
  hook180Extension?(dia: number): number;
  /**
   * A hooked end's anchorage is measured along the bar from the support face, bend and tail
   * included, and at a column the tail may run down the joint as far as the depth allows. Absent:
   * `hooked` is read horizontally from the face to the hook's outside, the tail its standard one.
   */
  alongBar?: boolean;
  /**
   * Where a standard hook's ldh does not fit an end column, the bar developed by its straight ld
   * along the bar, bend and a longer tail included (the FIUBA course's criterion at end supports,
   * §12.2); the clause it is cited by. Absent: the hook has to fit.
   */
  alongFallback?: { clause: string };
  /** A span designed with the bars the line gives it, as the code's rows verify them. Absent: the spans are not read back. */
  spanRow?(d: BeamDemand, c: BeamContext, a: BeamAdopted, fmt: Fmt): BeamRow;
  /** What a hook lying flat at mid-depth develops a side bar over, m, where the concrete round its plane shortens it. Absent: `hooked`. */
  flatHooked?(c: BeamContext, hook: FlatHook): number;
  /** The least length a hook is shortened to where its bar is short of its yield, m. Absent: a hook develops the bar whole, whatever its stress. */
  hookedPartly?(c: BeamContext, dia: number): number;
  /** What a hooked bar needs from the face of a column of a special moment frame, `depth` m along it, where the code gives it for its joints. */
  jointHooked?(c: BeamContext, dia: number, depth: number, site?: HookSite): number;
  /** The seismic provisions of a code with its own; absent, chapter 18's. */
  seismic?: LineSeismic;
  text: {
    cutoff: Record<CutoffLegality, string>;
    clause: { envelope: string; minimum?: string; bottomRun: string; fit: string; hooks: string; splices: string; shear: string; seismicBent?: string; integrity?: string; inflection?: string; straightEnd?: string; hook180?: string; jointHooks?: string };
    formula: { capacity: string; cut: string; third: string };
  };
}

/** A hook in plan: `turned`, of 180°; `behind`, the concrete past its outside, and `pitch`, from its plane to the nearest other's, m; `high`, in poor bond. */
export interface FlatHook { dia: number; high: boolean; h: number; turned: boolean; behind: number; pitch: number }

/** Whether a flat hook has the cover ACI 318 shortens it for: 65 mm to both sides of its plane, which mid-depth gives it, and 50 mm behind the tail of a 90° one. */
export const coveredHook = (hook: Pick<FlatHook, 'turned' | 'behind'>): boolean => hook.turned || hook.behind >= 0.05 - 1e-9;

type SpanSides = { top: BarGroup[]; bottom: BarGroup[] };
export interface LineSeismic {
  faces(d: BeamDemand, c: BeamContext, stirrupDia: number, start: SpanSides, span: SpanSides, end: SpanSides): { quarterOk: boolean; halfOk: boolean; more: { top: number; bottom: number } };
  hoops(d: BeamDemand, c: BeamContext, a: BeamAdopted, at: (s: 'start' | 'span' | 'end') => SpanSides, fmt: Fmt): { checks: CheckLine[]; sZone: number; ve: number; vg: number; ln: number; veCapped: boolean };
  /** The first hoop from the support's face, m, and the hogging steel's share the bottom run starts from. */
  first(c: BeamContext): number;
  share(c: BeamContext): { value: number; label: string; clause: string };
  /** The hoops along a lap at a section `d` deep, m. */
  lapHoops(c: BeamContext, d: number): number;
  /** What the hoops past the end zones carry against the capacity shear there, kN; absent, the code's own design shear. */
  middle?(d: BeamDemand, c: BeamContext, a: Pick<BeamAdopted, 'stirrups'>, at: (s: 'start' | 'span' | 'end') => SpanSides): number;
}

const CHAPTER_18: LineSeismic = {
  faces: faceRule,
  hoops: (d, c, a, at, fmt) => beamSeismic(d, { ...c, overstrength: c.seismic!.overstrength }, a, at, fmt),
  first: () => 0.05, // §18.6.4.4
  share: () => ({ value: 0.5, label: 'rcSheets.v.seisBeamHalf', clause: '§18.6.3.2' }),
  lapHoops: (_c, d) => Math.min(d / 4, 0.1),
};

/** The bars of one layer of a face: how many across what width, m. */
export interface BarLayer { count: number; width: number; pitch?: number }

const cirsocDevelopment = (c: BeamContext, dia: number, top: boolean, h: number, layer?: BarLayer) => {
  const psiT = top ? topBarFactor(concreteBelowTopBars(h, c.cover, c.stirrupDia, dia)) : 1;
  const clear = c.cover + c.stirrupDia / 1000;
  const confinement = layer ? confinementOf(dia, clear * 1000, (layer.pitch ?? (layer.count > 1 ? (layer.width - 2 * clear - dia / 1000) / (layer.count - 1) : layer.width)) * 1000) : undefined;
  return deriveSheetDevelopment({ diameterMm: dia, fy: c.mat.fy, fc: c.mat.fc, favourableSpacing: false, psiT, edition: EDITION, ...(confinement ? { confinement } : {}) });
};
const kernelQuery = (c: BeamContext, q: LineQuery, shear?: Stirrups) => sectionQuery(c, q.demand, q.tension, q.compression, q.sd, q.nc ?? 0, shear, q.sagging);

/** CIRSOC 201-2025, and ACI 318-19 whose provisions it adopts with the same numbering. */
export const CIRSOC_LINE: LineCode = {
  memberSurplus: true,
  development: (c, dia, top, h, layer) => cirsocDevelopment(c, dia, top, h, layer).ldM,
  hooked: (c, dia) => deriveHookedDevelopment({ diameterMm: dia, fy: c.mat.fy, fc: c.mat.fc, edition: EDITION }).ldhM,
  flatHooked: (c, hook) => deriveHookedDevelopment({ diameterMm: hook.dia, fy: c.mat.fy, fc: c.mat.fc, covered: coveredHook(hook), edition: EDITION }).ldhM,
  lap: (c, dia, top, h, spliceClass, layer) => deriveLap(cirsocDevelopment(c, dia, top, h, layer), { edition: EDITION, spliceClass }).lapM,
  minBottom: (c, b, d) => minFlexuralSteelCm2(c.mat.fc, c.mat.fy, b, d),
  moments: (c, qs) => (evaluateBeamSections(qs.map((q) => kernelQuery(c, q))) ?? []).map(phiMnOf),
  shear: (c, q, st) => {
    const r = evaluateBeamSections([kernelQuery(c, q, st)])?.[0];
    return r && r.shearValid ? { design: r.phiVn / 1e3, nominal: r.phiVn / 0.75 / 1e3 } : { design: 0, nominal: 0 };
  },
  cutoff: (input) => evaluateCutoff({ ...input, fy: shearFy(input.fy), edition: EDITION }),
  spanRow: beamRow,
  mandrel: (dia) => minMandrelDiameter(dia, 'longitudinal').value,
  straightAtSupport: { factor: 1.3, into: 0.15 },
  hook180Extension: (dia) => Math.max(4 * dia / 1000, 0.065),
  jointHooked: (c, dia, depth, site) => (c.seismic?.inpres ? hookNeed103(c.mat, dia, depth, site) : Math.max((c.mat.fy * dia) / (5.4 * developmentSqrtFc(c.mat.fc)), 8 * dia, 150) / 1000),
  cutExtension: (c, dia, _top, _h, d) => Math.max(c.seismic?.inpres ? CUT_103 * d : d, (12 * dia) / 1000),
  stirrupMax: (c, b, d, sd) => transverseSpacingLimits(EDITION, { VsRequired: 0, bw: b, d, fc: c.mat.fc, cover: c.cover, stirrupDiaMm: sd }).alongMax,
  text: {
    cutoff: { notInTension: '§9.7.3.5: M = 0', lowShear: '§9.7.3.5(a): Vu ≤ ⅔·φVn', doubleArea: '§9.7.3.5(b): As,cont ≥ 2·As,req; Vu ≤ ¾·φVn', extraStirrups: '§9.7.3.5(c): s ≤ d/8; Av/s ≥ 0.41·bw/fyt', illegal: '—' },
    clause: { envelope: '§9.7.3, §22.2', minimum: '§9.6.1.1, §9.6.1.3', bottomRun: '§9.7.3.8.1, §9.7.3.8.2', fit: '§25.2.1', hooks: '§25.4.3', splices: '§25.5.2', shear: '§22.5, §9.7.6.2.2', seismicBent: '§18.6.3', integrity: '§9.7.7.1, §9.7.7.5', inflection: '§9.7.3.8.3', straightEnd: '§9.7.3.8.1, §9.7.3.8.3(a)', hook180: '§25.3.1', jointHooks: '§18.8.5.1' },
    formula: { capacity: 'φMn(x) ≥ Mu(x) ∀x', cut: '§9.7.3.3, §9.7.3.2: x(φMn,cont = Mu) + max(d; 12·db) ≥ c + ld', third: '§9.7.3.8.4: As⁻/3 → x(M = 0) + max(d; 12·db; ln/16)' },
  },
};

/**
 * CIRSOC 201-2025 with the FIUBA course's mandrels for bent-up bars (9·db, 12·db, 15·db, §11.4),
 * which the code does not give, and its end anchorage where ldh does not fit the support: ld along
 * the bar, hook and a longer leg included (§12.2).
 */
export const CIRSOC_2025_LINE: LineCode = { ...CIRSOC_LINE, bentMandrel: bentBarMandrel, alongFallback: { clause: `§25.4.2; ${CRITERION}` } };

/** A continuous beam's bars: a run top and bottom over its whole length, extra top bars at each support and extra bottom bars in each span. */
export interface LineAdopted {
  bottom: BarGroup;
  top: BarGroup;
  supportTop: BarGroup[];
  spanBottom: BarGroup[];
  /** Span bars bent up over both supports of each span, where the line is laid out with bent bars. */
  bent?: BarGroup[];
  stirrups?: Stirrups[];
  /** Where the extra bars stop, set by hand; an end left out takes the code's own position. */
  cuts?: OwnCuts;
}

/** Per support, how far its extra top bars reach into the span before and after it, from its axis; per span, where its extra bottom bars start and stop, from the span's first axis. m. */
export interface OwnCuts {
  top?: Array<{ before?: number; after?: number } | null>;
  bottom?: Array<{ from?: number; to?: number } | null>;
}

/** An end set by hand against the shortest the code's extension, development and one-third rules allow, m from the axis it is read from (a span bar's: from its section of largest moment). */
export interface OwnCut { mark: string; face: 'top' | 'bottom'; x: number; placed: number; needed: number }

export interface LineBar {
  mark: string;
  face: 'top' | 'bottom';
  kind: 'continuous' | 'support' | 'span' | 'bent';
  bars: BarGroup;
  /** Along the line, m. */
  from: number; to: number;
  hooks: [boolean, boolean];
  /** The hooks bent through 180°, back along the bar, where a 90° one does not fit the depth. */
  hook180?: [boolean, boolean];
  /** Each hooked end anchored along the bar: its tail past the bend and the length it develops the bar over, m. */
  anchor?: [EndAnchor | null, EndAnchor | null];
  /** ldh at each end it hooks in, m, where the code reads the bars beside it (`hookedAt`). */
  hookNeed?: [number | null, number | null];
  /** One bar's cut length with its hooks, m, and the group's weight, kg. */
  length: number; weight: number;
  /** The bar as it is bent, in the elevation's plane: y up from the beam's soffit. */
  shape: BarShape;
  /** Where along the line it lies at a face and carries tension there; a straight bar has one run, a bent one three. */
  runs: Array<{ face: 'top' | 'bottom'; from: number; to: number }>;
  /** The supports or spans whose adopted group it is; absent on the continuous bars. */
  at?: number[];
  /** Of a span's extra bars, the section of the largest moment, which they always cover, m. */
  peak?: number;
}

/** The faces a bar works at x along the line: none on its inclined legs. */
export const barActsAt = (b: Pick<LineBar, 'runs'>, face: 'top' | 'bottom', x: number, tol = 1e-9): boolean =>
  b.runs.some((r) => r.face === face && x >= r.from - tol && x <= r.to + tol);

export interface EndAnchor { tail: number; need: number }

/** Why a line laid out with bent bars has none in a span (or anywhere, with no span). */
export type BentReason = 'seismic' | 'seismic21' | 'noSagging' | 'noHogging' | 'short' | 'adopted';

const BEND_ANGLE = 45;
/** The most bars the proposal puts in a continuous run before it takes a larger diameter. */
const RUN_BARS = 4;
/** Clear distance between the two halves of a staggered lap, m. */
const STAGGER_GAP = 0.1;
/** How much heavier, as a share of the line's steel, one diameter for the extras of a kind may make the line. */
const UNIFY_WEIGHT = 0.05;
/** How much more area one diameter may give any group of extras than the diameter it replaces. */
const UNIFY_AREA = 0.15;

export interface LineLayout {
  key: string; group: number; name: string; level?: string;
  length: number;
  spans: Array<{ name: string; x0: number; x1: number; b: number; h: number; flange?: SpanFlange }>;
  /** Each support's extent along the line, m (0 where unknown). */
  supportWidths: number[];
  /** How far each support reaches before and after its axis, m. */
  supportFaces?: Array<[number, number]>;
  posts?: Array<SupportPost | null>;
  /** Clear cover to the stirrups, m. */
  cover: number;
  proposed: LineAdopted; adopted: LineAdopted; isAdopted: boolean; iterations: number;
  bars: LineBar[];
  /** The bars on the side faces: torsion's that are not on the top and bottom ones, and a deep web's skin. */
  sides?: LineSide[];
  /** Stirrups by zone; a zone set out from its end (`fromEnd`) or with its first stirrup at `first` holds a seismic end zone's spacing from the support face. */
  zones: Array<{ span: number; from: number; to: number; stirrups: Stirrups; first?: number; fromEnd?: boolean }>;
  /** Where each bar longer than a stock bar is lapped, the mark it belongs to, how many of its bars, the lap's length, m, and its class: half the bars a lap and a little apart from the other half where there are two or more. */
  splices: Array<{ cohort?: number; mark: string; face: 'top' | 'bottom'; x: number; length: number; bars: number; spliceClass: 'A' | 'B' }>;
  /** Extra top bars of neighbouring supports run on as one where the gap between the points they would stop at is shorter than the extension max(d; 12·db) a cut bar runs on by (§9.7.3.3; FIUBA §12.2, condition 2): the bar's mark, its extent, m, and the supports it joins. */
  joined: Array<{ mark: string; from: number; to: number; supports: [number, number] }>;
  /** Steel to hang an end that bears on another beam from it, in that beam: Vu there, cm² and closed stirrups of this line's. */
  hangers: Array<{ end: 'start' | 'end'; vu: number; area: number; count: number; stirrups: Stirrups }>;
  /** Where extra bars stop in a span, and which §9.7.3.5 provision allows it. A cut none allows is not made: the bar runs on to the support. */
  cutoffs: Array<{ mark: string; face: 'top' | 'bottom'; x: number; legality: CutoffLegality }>;
  ownCuts?: OwnCut[];
  anchorage: Array<{ dia: number; ld: number; ldTop: number; ldh: number; lap: number }>;
  envelope: Array<{ x: number; pos: number; neg: number; phiPos: number; phiNeg: number }>;
  steel?: SteelStation[];
  /** Shear along the line over all combinations, and the design capacity of the stirrups there, kN. */
  shear: Array<{ x: number; v: number; vPos: number; vNeg: number; phiVn: number; /** Within the stretch the shear is verified over. */ checked?: boolean }>;
  /** The capacity-design shear of each span between its faces, kN: at the faces, and the part of it that is gravity. */
  capacityShear?: Array<{ span: number; from: number; to: number; ve: number; vg: number }>;
  /** Where the bars that reach each end of the line stop, m along it (negative before the first axis), and what holds that end. */
  ends: { from: number; to: number; start?: BeamEnd; end?: BeamEnd };
  spanAdopted: BeamAdopted[];
  verifications: CheckLine[];
  /** With bent bars asked for, why each span left without them has none. */
  bentNotes: Array<{ span?: number; reason: BentReason; clause?: string }>;
  flexuralUtilization?: number;
  utilization: number;
  status: RowStatus;
  steps: StepGroup[];
}

interface Span { row: BeamRow; x0: number; L: number; b: number; h: number; d: number }

interface HookMisfit { mark: string; face: 'top' | 'bottom'; kind: LineBar['kind']; end: 0 | 1; dia: number; leg: number; room: number; depth: number }

/** An end of the bottom run left straight at a support with no column (§9.7.3.8.3(a)): ld against what the end develops, m. */
interface StraightEnd { mark: string; end: 0 | 1; ld: number; reach: number; la: number }

/**
 * Where a bar longer than a stock bar is lapped, m along the line: at the farthest of `candidates`
 * that keeps each piece with its share of the lap within a stock bar, else as far on as that allows;
 * with `stagger`, half the bars lap that far before the place and half that far after it.
 */
export function spliceAt(shape: BarShape, lap: number, candidates: readonly number[], stock = STOCK_LENGTH, stagger = 0): number[] {
  return stockSpliceCentres(shape, lap, candidates, stock, stagger);
}

/** Each piece's developed length a bar is cut into where `spliceAt` laps it, m; with `stagger`, the longer of each pair of staggered pieces. */
export function splicePieces(shape: BarShape, lap: number, at: readonly number[], stagger = 0): number[] {
  const lengths = (offset: number) => stockCutShapes(shape, at.map(x => ({ x: x + offset, length: lap }))).map(developedLength);
  const first = lengths(-stagger), second = stagger ? lengths(stagger) : first;
  return first.map((length, i) => Math.max(length, second[i]!));
}

/** The straight extension past a 90° hook's bend, m (Table 25.3.1). */
const HOOK_EXTENSION = (dia: number) => 12 * dia / 1000;

/** The bars a section holds, each diameter its own group: the extras of the run's diameter in its layer where they fit, the rest beside them. */
function sectionGroups(cont: BarGroup, extras: readonly BarGroup[], b: number, c: BeamContext, sd: number): BarGroup[] {
  const used = extras.filter((g) => g.count > 0);
  if (!used.length) return [cont];
  const same = used.find((g) => g.dia === cont.dia), others = used.filter((g) => g.dia !== cont.dia);
  if (same) {
    const merged = [{ count: cont.count + same.count, dia: cont.dia }, ...others];
    if (faceLayout(merged, b, c.cover, sd).fits) return merged;
  }
  return [cont, ...used];
}

function commonDia(groups: BarGroup[][], fallback: number): number {
  const counts = new Map<number, number>();
  for (const g of groups) for (const x of g) if (x.count > 0) counts.set(x.dia, (counts.get(x.dia) ?? 0) + x.count);
  return [...counts].sort((p, q) => q[1] - p[1] || q[0] - p[0])[0]?.[0] ?? fallback;
}

const markOf = (n: number): string => String.fromCharCode(65 + (n % 26)) + (n >= 26 ? String(Math.floor(n / 26)) : '');

const AREA_LABELS: ReadonlySet<string> = new Set(['rcSheets.v.minTop', 'rcSheets.v.minBottom']);
/** What a heavier run is raised for: a span's combinations, its areas and its flexure. */
const RAISED_FOR: ReadonlySet<string> = new Set([...AREA_LABELS, 'rcSheets.v.everyCombo', 'rcSheets.v.axialOnly', ...(['start', 'span', 'end'] as const).flatMap((x) => [`rcSheets.v.flexPos.${x}`, `rcSheets.v.flexNeg.${x}`])]);

export function beamLine(rows: BeamRow[], given: BeamContext, adopted: LineAdopted | undefined, fmt: Fmt, code: LineCode = CIRSOC_LINE, settled = false): LineLayout {
  const c = beamContext(given.seismic?.inpres ? given103(given, rows.map((r) => r.demand), tieFloorOf(given)) : given.seismic && !code.seismic ? { ...given, diameters: jointBars(given.diameters, rows.map((r) => r.demand), given.mat.fy) } : given), seismicRules = given.seismic?.inpres ? LINE_103 : code.seismic ?? CHAPTER_18;
  const dev = (_c: BeamContext, dia: number, top: boolean, h: number, layer?: BarLayer) => code.development(c, dia, top, h, layer);
  const lapOf = (_c: BeamContext, dia: number, top: boolean, h: number, spliceClass?: 'A' | 'B', layer?: BarLayer) => code.lap(c, dia, top, h, spliceClass, layer);
  const sorted = [...rows].sort((p, q) => (p.demand.line?.index ?? 0) - (q.demand.line?.index ?? 0));
  const impossible = sorted.some((r) => ![r.req.bottom, r.req.top, r.req.compression?.top ?? 0, r.req.compression?.bottom ?? 0].every(Number.isFinite));
  const finite = (x: number) => (Number.isFinite(x) ? x : 0);
  let x = 0;
  const hoopDiameter = (k: number) => adopted?.stirrups?.[k]?.dia ?? sorted[k]?.proposed.stirrups.dia ?? c.stirrupDia;
  const spans: Span[] = sorted.map((row, k) => { const s = { row, x0: x, L: row.length, b: row.b, h: row.h, d: row.h - c.cover - hoopDiameter(k) / 1000 - 0.01 }; x += row.length; return s; });
  const total = x;
  const supports = [0, ...spans.map((s) => s.x0 + s.L)];
  const endStart = sorted[0]?.demand.ends?.start, endEnd = sorted[sorted.length - 1]?.demand.ends?.end;
  const inset = (k: number) => c.cover + hoopDiameter(k) / 1000 + COLUMN_BAR;
  const reachInto = (e: BeamEnd | undefined, k: number) => (!e ? 0 : e.kind === 'free' ? -c.cover : e.outer === undefined ? Math.max(0, e.half - inset(k)) : e.outer - inset(k));
  const xFrom = -reachInto(endStart, 0), xTo = total + reachInto(endEnd, spans.length - 1);
  const hMax = Math.max(...spans.map((s) => s.h)), bMin = Math.min(...spans.map((s) => s.b));
  const mandrelOf = (dia: number) => code.mandrel?.(dia) ?? 6 * dia / 1000;
  const extensionOf = (dia: number) => code.hookExtension?.(dia) ?? HOOK_EXTENSION(dia);
  const line = supports.map((_, j) => Math.max(spans[j - 1]?.row.demand.supportHalf?.end ?? 0, spans[j]?.row.demand.supportHalf?.start ?? 0));
  const faces = supports.map((_, j): [number, number] => {
    const before = spans[j - 1]?.row.demand.supportHalf?.end, after = spans[j]?.row.demand.supportHalf?.start;
    const far = (e: BeamEnd | undefined, near: number) => (e?.outer === undefined ? near : outerOf(e));
    if (after === undefined) return [before ?? 0, far(endEnd, before ?? 0)];
    return before === undefined ? [far(endStart, after), after] : [before || after, after || before];
  });
  const reqAt = (r: BeamRow, sign: 'pos' | 'neg', sec: 'start' | 'span' | 'end') =>
    Math.max(0, ...r.req.bySection.filter((x) => x.sign === sign && x.section === sec).map((x) => x.req));
  const botDia = commonDia(sorted.map((r) => r.proposed.bottom), 16), topDia = commonDia(sorted.map((r) => r.proposed.top), 16);
  const hanger = [...c.diameters].sort((p, q) => p - q).find((d) => d >= Math.max(c.stirrupDia, Math.ceil(botDia / 2))) ?? Math.max(...c.diameters);
  const negMax = Math.max(0, ...supports.map((_, j) => Math.max(j > 0 ? reqAt(sorted[j - 1]!, 'neg', 'end') : 0, j < sorted.length ? reqAt(sorted[j]!, 'neg', 'start') : 0)));
  const simpleEnd = (e: BeamEnd | undefined) => !!e && (e.kind === 'support' || e.kind === 'beam');
  const endShear = (k: number, atStart: boolean) => { const env = spans[k]?.row.demand.env ?? []; return (atStart ? env[0] : env[env.length - 1])?.v ?? spans[k]?.row.demand.vu.value ?? 0; };
  const perimeter = sorted.some((r) => r.demand.perimeter !== false);
  /** The bottom run's area the supports ask, cm²: a quarter of each span's into the supports, a third at a simple one and the shear's anchorage there (`endAnchorArea`). */
  const bottomRunNeed = () => {
    const last = spans.length - 1;
    const at = (e: BeamEnd | undefined, k: number, atStart: boolean) => (simpleEnd(e) ? Math.max(sorted[k]!.req.bottom / 3, code.endAnchorArea?.(c, Math.abs(endShear(k, atStart)), sorted[k]!) ?? (0.75 * endShear(k, atStart) * 10) / c.mat.fy) : 0);
    return Math.max(0.25 * Math.max(...sorted.map((r) => r.req.bottom)), spans.length ? at(endStart, 0, true) : 0, spans.length ? at(endEnd, last, false) : 0);
  };

  let bentNotes: LineLayout['bentNotes'] = [];
  const faceNeg = Math.max(0, ...sorted.flatMap((r) => [reqAt(r, 'neg', 'start'), reqAt(r, 'neg', 'end')]));
  const longs = ((l) => (l.length ? l : [...c.diameters].sort((p, q) => p - q)))(listIn(c.diameters, BEAM_BAR_RANGE));
  const inTwo = (g: BarGroup[], width: number, sd = c.stirrupDia) => faceLayout(g, width, c.cover, sd).fits && new Set(faceBars(g, width, c.cover, sd).map((x) => x.row)).size <= 2;
  /**
   * The extra bars for an area beside a run, in the thinnest diameter from `least` that lays the
   * face in two layers: the run's own or one next to it in the list first, so a face holds one
   * diameter or two consecutive ones (FIUBA §8.1), any other only where none of those lays out.
   */
  const extraBars = (area: number, least: number, run: BarGroup, width: number): BarGroup => {
    if (area <= 1e-6) return { dia: least, count: 0 };
    const dias = longs.filter((d) => d >= least);
    const at = longs.indexOf(run.dia);
    const near = at < 0 ? [] : [longs[at - 1], longs[at], longs[at + 1]].filter((d): d is number => d !== undefined && d >= least);
    const of = (dia: number) => ({ dia, count: Math.ceil(area / barArea(dia) - 1e-9) });
    const lays = (dia: number) => inTwo(sectionGroups(run, [of(dia)], width, c, c.stirrupDia), width);
    return of(near.find(lays) ?? dias.find(lays) ?? dias[dias.length - 1] ?? least);
  };
  /** The bars a run keeps on its face along the line: two, or as many as torsion's spacing asks of the widest twisted web. */
  const runLeast = Math.max(2, ...sorted.map((r) => r.proposed.torsionLong?.faceLeast ?? 0));
  /** The bottom run as proposed and the area it answers, cm²: a run set in another bar answers the area, not the bars it was rounded to. */
  let proposedRun: { bars: BarGroup; need: number } | null = null;
  const inBar = (g: BarGroup, dia: number): BarGroup => {
    const area = proposedRun?.bars.dia === g.dia && proposedRun.bars.count === g.count ? proposedRun.need : g.count * barArea(g.dia);
    return { dia, count: Math.max(runLeast, Math.ceil(area / barArea(dia) - 1e-9)) };
  };
  const propose = (floor: { top: number; bottom: number }): LineAdopted => {
    // The rows' bottom requirement already includes §9.6.1.3's 4/3·As.
    const minBottom = Math.min(Math.max(...spans.flatMap((s) => [code.minBottom(c, s.b, s.d, { demand: s.row.demand, sagging: true }), torsionShare(s)])), Math.max(...sorted.map((r) => r.req.bottom)));
    const seis = c.seismic ? { top: 0.25 * faceNeg, bottom: seismicRules.share(c).value * faceNeg } : { top: 0, bottom: 0 };
    const comp = sorted.reduce((m, r) => ({ top: Math.max(m.top, finite(r.req.compression?.top ?? 0)), bottom: Math.max(m.bottom, finite(r.req.compression?.bottom ?? 0)) }), { top: 0, bottom: 0 });
    const share = Math.max(0, ...spans.map(torsionShare)), held = (area: number) => (area > 0 ? area + share : share);
    const aCb = Math.max(minBottom, bottomRunNeed(), seis.bottom, floor.bottom, held(comp.bottom));
    const narrowest = Math.min(...spans.map((s) => s.b));
    const runDia = longs.filter((d) => d >= botDia)
      .find((d) => Math.ceil(aCb / barArea(d) - 1e-9) <= RUN_BARS && inTwo([{ dia: d, count: Math.max(runLeast, Math.ceil(aCb / barArea(d) - 1e-9)) }], narrowest)) ?? botDia;
    const bottom = { dia: runDia, count: Math.max(runLeast, Math.ceil(aCb / barArea(runDia) - 1e-9)) };
    proposedRun = { bars: bottom, need: aCb };
    const spanHog = Math.max(0, ...sorted.map((r) => reqAt(r, 'neg', 'span')));
    const topNeed = Math.max(spanHog, negMax / 6, seis.top, floor.top, held(comp.top)), hangers = Math.max(runLeast, Math.ceil(topNeed / barArea(hanger) - 1e-9));
    const top = hangers <= Math.max(3, runLeast) ? { dia: hanger, count: hangers } : { dia: topDia, count: Math.max(runLeast, Math.ceil(topNeed / barArea(topDia) - 1e-9)) };
    const supportTop = supports.map((_, j) => {
      const left = j > 0 ? reqAt(sorted[j - 1]!, 'neg', 'end') : 0, right = j < sorted.length ? reqAt(sorted[j]!, 'neg', 'start') : 0;
      const width = Math.min(...[spans[j - 1]?.b, spans[j]?.b].filter((x): x is number => x !== undefined));
      return extraBars(Math.max(left, right) - groupsArea([top]), topDia, top, width);
    });
    const spanBottom = sorted.map((r, k) => extraBars(r.req.bottom - groupsArea([bottom]), botDia, bottom, spans[k]!.b));
    bentNotes = [];
    if (!c.bentBars) return { bottom, top, supportTop, spanBottom, stirrups: sorted.map((r) => r.proposed.stirrups) };
    if (c.seismic) {
      bentNotes = [{ reason: code.seismic ? 'seismic21' : 'seismic', clause: code.text.clause.seismicBent ?? '' }];
      return { bottom, top, supportTop, spanBottom, stirrups: sorted.map((r) => r.proposed.stirrups) };
    }
    const bentDia = topDia, bentA = barArea(bentDia);
    const last = supports.length - 1;
    const hogShare = (j: number): number | null => {
      const area = (supportTop[j]?.count ?? 0) * barArea(supportTop[j]?.dia ?? bentDia);
      if (j === 0 || j === last) return area > 1e-6 ? area : null;
      return area / 2;
    };
    const bent = sorted.map((r, k) => {
      const sag = Math.max(0, ...(r.demand.env ?? []).map((e) => e.pos), r.demand.span.pos.value);
      const hogs = [hogShare(k), hogShare(k + 1)].filter((x): x is number => x !== null);
      const hog = hogs.length ? Math.min(...hogs) : 0;
      const s = spans[k]!, rise = s.h - 2 * (c.cover + c.stirrupDia / 1000) - bentDia / 1000;
      const reason: BentReason | null = sag <= 1e-6 ? 'noSagging' : hog <= 1e-6 ? 'noHogging' : s.L < 2 * rise + 0.2 - 1e-9 ? 'short' : null;
      if (reason) { bentNotes.push({ span: k, reason }); return { dia: bentDia, count: 0 }; }
      return { dia: bentDia, count: Math.max(1, Math.floor(hog / bentA + 1e-9)) };
    });
    sorted.forEach((r, k) => {
      const rest = r.req.bottom - groupsArea([bottom]) - bent[k]!.count * barArea(bentDia);
      spanBottom[k] = rest > 1e-6 ? { dia: bentDia, count: Math.ceil(rest / barArea(bentDia) - 1e-9) } : { dia: botDia, count: 0 };
    });
    supports.forEach((_, j) => {
      const arriving = ((bent[j - 1]?.count ?? 0) + (bent[j]?.count ?? 0)) * barArea(bentDia);
      const left = j > 0 ? reqAt(sorted[j - 1]!, 'neg', 'end') : 0, right = j < sorted.length ? reqAt(sorted[j]!, 'neg', 'start') : 0;
      const extra = Math.max(left, right) - groupsArea([top]) - arriving;
      supportTop[j] = { dia: topDia, count: extra > 1e-6 ? Math.ceil(extra / barArea(topDia) - 1e-9) : 0 };
    });
    return { bottom, top, supportTop, spanBottom, bent, stirrups: sorted.map((r) => r.proposed.stirrups) };
  };

  const strengths = new Map<string, number>(), demandIds = new Map<LineQuery['demand'], number>();
  /** Design strengths, each asked of the code once: the bars tried on a line ask for the same sections over and over. */
  const capQueries = (qs: LineQuery[]): number[] => {
    const keys = qs.map(({ demand, ...rest }) => {
      if (!demandIds.has(demand)) demandIds.set(demand, demandIds.size);
      return `${demandIds.get(demand)}|${JSON.stringify(rest)}`;
    });
    const asked = new Map(qs.flatMap((q, i) => (strengths.has(keys[i]!) ? [] : [[keys[i]!, q] as const])));
    const got = asked.size ? code.moments(c, [...asked.values()]) : [];
    if (got.length < asked.size) return code.moments(c, qs);
    [...asked.keys()].forEach((key, i) => strengths.set(key, got[i]!));
    return keys.map((key) => strengths.get(key)!);
  };
  const shearQuery = (s: Span, tension: BarGroup[], compression: BarGroup[], sd: number, sagging: boolean, nc = 0): LineQuery => ({ demand: s.row.demand, tension, compression, sd, sagging, nc });
  /** What torsion takes of each face of a span, cm²: flexure does not count on it. */
  const torsionShare = (s: Span) => torsionOnFace(s.row.proposed.torsionLong);
  const twists = new Map<Span, Map<number, number>>(spans.map((s) => [s, new Map()]));
  /** How much of a span's torsion steel is asked `x` m along it. */
  const twistAt = (s: Span, x: number): number => {
    const known = twists.get(s)!, hit = known.get(x);
    if (hit !== undefined) return hit;
    const share = twistShare(s.row.demand.env, s.row.req.twist, x, s.b + s.d);
    known.set(x, share);
    return share;
  };
  const torsionShareAt = (s: Span, x: number) => torsionShare(s) * twistAt(s, x);
  /** A section's capacities `x` m along its span, with what torsion asks of its faces there left out. */
  const query = (s: Span, x: number, tension: BarGroup[], compression: BarGroup[], sd: number, sagging: boolean, nc = 0): LineQuery => {
    const share = torsionShareAt(s, x);
    const q = shearQuery(s, lessArea(tension, share), lessArea(compression, share), sd, sagging, nc);
    return s.row.req.twist?.beside ? { ...q, torque: { td: s.row.req.tuDesign * twistAt(s, x), stirrups: s.row.proposed.stirrups } } : q;
  };
  const axialOver = (s: Span, from: number, to: number) => Math.min(0, ...(s.row.demand.env ?? []).filter((e) => e.x >= from - 1e-6 && e.x <= to + 1e-6).map((e) => e.nV ?? 0));
  const faceS = line[0] ?? 0, faceE = total - (line[line.length - 1] ?? 0);
  const endOfLine = (i: 0 | 1) => (i === 0 ? endStart : endEnd);
  /** What a hooked bar ending at a support needs: ldh, or the joint's under chapter 18 at a column; a bent bar's ends are top bars. */
  const anchorNeed = (dia: number, top: boolean, e: BeamEnd | undefined, site?: HookSite) =>
    (c.seismic && code.jointHooked && e?.kind === 'column' ? code.jointHooked(c, dia, extentOf(e), site) : site && code.hookedAt ? code.hookedAt(c, dia, site) : code.hooked(c, dia, top, hMax));
  const ldhOf = (b: Pick<LineBar, 'bars' | 'face' | 'kind' | 'hookNeed'>, i: 0 | 1) => b.hookNeed?.[i] ?? anchorNeed(b.bars.dia, b.face === 'top' || b.kind === 'bent', endOfLine(i));
  /** How `count` bars of a face stand where they hook at an end of the line, with stirrups of `sd`. */
  const hookSite = (i: 0 | 1, count: number, dia: number, sd: number): HookSite => {
    const s = spans[i === 0 ? 0 : spans.length - 1]!, e = endOfLine(i), post = i === 0 ? s.row.demand.posts?.start : s.row.demand.posts?.end, clear = c.cover + sd / 1000;
    const pitch = count > 1 ? Math.max(0, (s.b - 2 * clear - dia / 1000) / (count - 1)) : Infinity;
    if (e?.kind === 'beam' || e?.wall) return { pitch, side: Infinity };
    return { pitch, side: Math.max(0, clear + (post && e ? (postAcross(post, extentOf(e)) - s.b) / 2 : 0)), core: e?.kind === 'column', behind: inset(i === 0 ? 0 : spans.length - 1) };
  };
  const withHookNeeds = (bars: LineBar[], sdOf: (k: number) => number) => {
    if (!code.hookedAt && !c.seismic?.inpres) return;
    for (const i of [0, 1] as const) for (const top of [true, false]) {
      const hooked = bars.filter((b) => b.hooks[i] && (b.face === 'top' || b.kind === 'bent') === top), n = hooked.reduce((t, b) => t + b.bars.count, 0);
      for (const b of hooked) (b.hookNeed ??= [null, null])[i] = anchorNeed(b.bars.dia, top, endOfLine(i), hookSite(i, n, b.bars.dia, sdOf(i === 0 ? 0 : spans.length - 1)));
    }
  };

  const bendRadius = (dia: number) => (mandrelOf(dia) + dia / 1000) / 2;
  const legOf = (dia: number) => bendRadius(dia) + extensionOf(dia);
  const rise180 = (dia: number) => mandrelOf(dia) + dia / 1000;
  const roomOf = (k: number, dia: number, sd: number) => spans[k]!.h - 2 * (c.cover + sd / 1000) - dia / 2000;
  /** A column end's room from its face to the outside of a hook inside it, m. */
  const columnRoom = (e: BeamEnd, k: number) => extentOf(e) - inset(k);
  /** What a hook anchors along the bar from `horizontal` m before its outside: its straight part, the bend's quarter arc and `tail`. */
  const alongReach = (dia: number, horizontal: number, tail: number) => {
    const r = bendRadius(dia);
    return Math.max(0, horizontal - dia / 2000 - r) + (Math.PI * r) / 2 + tail;
  };
  /** The length a hook anchored along the bar at `e` develops it over: the code's own, or the straight ld where it falls back to it; null where neither applies. */
  const alongNeed = (dia: number, top: boolean, e: BeamEnd | undefined, layer: BarLayer): number | null =>
    (code.alongBar ? anchorNeed(dia, top, e) : code.alongFallback && !(c.seismic && code.jointHooked) && e?.kind === 'column' ? dev(c, dia, top, hMax, layer) : null);
  /** The tail a hook at a column needs past its bend to develop `need` along the bar, from the standard one up to the beam's depth, m; null when not even that does. */
  const tailFor = (dia: number, need: number, e: BeamEnd, k: number, sd: number): number | null => {
    const std = extensionOf(dia), base = alongReach(dia, columnRoom(e, k), 0);
    const tail = Math.max(std, Math.ceil((need - base) / 0.01 - 1e-9) * 0.01);
    return tail <= Math.max(std, roomOf(k, dia, sd) - bendRadius(dia)) + 1e-9 ? tail : null;
  };
  /** How a bar of `dia` hooked at a column end anchors there: null with a standard hook that fits, its along-the-bar anchorage, or `false` where neither does. */
  const columnAnchor = (dia: number, top: boolean, e: BeamEnd, k: number, sd: number, count: number, site?: HookSite): EndAnchor | null | false => {
    if (!code.alongBar && anchorNeed(dia, top, e, site) <= columnRoom(e, k) + 1e-6) return null;
    const need = alongNeed(dia, top, e, { count, width: spans[k]!.b });
    const tail = need === null ? null : tailFor(dia, need, e, k, sd);
    return tail === null || need === null ? false : { tail, need };
  };
  /** Whether a bar of `dia` hooked at each column end of the line anchors there; with `standard`, by a standard hook of the code alone. */
  const anchorsAtColumns = (dia: number, top: boolean, standard: boolean, on: LineAdopted) => ([0, 1] as const).every((i) => {
    const e = endOfLine(i), k = i === 0 ? 0 : spans.length - 1;
    if (!e || e.kind !== 'column' || !holds(e) || !spans[k]) return true;
    const inUpTo = (g: BarGroup | undefined) => (!g || g.count <= 0 ? 0 : g.dia <= dia ? g.count : Math.max(2, Math.ceil((g.count * barArea(g.dia)) / barArea(dia) - 1e-9)));
    const beside = Math.max(2, inUpTo(on.bottom), inUpTo(on.top) + inUpTo(on.supportTop[i === 0 ? 0 : on.supportTop.length - 1]));
    const a = columnAnchor(dia, top, e, k, hoopDiameter(k), 2, hookSite(i, beside, dia, hoopDiameter(k)));
    return standard && !code.alongBar ? a === null : a !== false;
  });
  const anchorNeedOf = (b: Pick<LineBar, 'anchor' | 'bars' | 'face' | 'kind' | 'hookNeed'>, i: 0 | 1) => b.anchor?.[i]?.need ?? ldhOf(b, i);
  const anchorReachOf = (b: Pick<LineBar, 'anchor' | 'bars'>, i: 0 | 1, horizontal: number) => {
    const a = b.anchor?.[i];
    return a ? alongReach(b.bars.dia, horizontal, a.tail) : horizontal;
  };
  let allow180 = false;
  let joinTops = false;
  const certifyCut = (a: LineAdopted, st: Stirrups, local: (x: number) => { top: BarGroup[]; bottom: BarGroup[] }, k: number, x: number, face: 'top' | 'bottom', dia: number, towardEnd: boolean) => {
    const s = spans[k]!, env = s.row.demand.env ?? [];
    const adjacent = cutoffStations(env, x), ext = code.cutExtension?.(c, dia, face === 'top', s.h, s.d) ?? Math.max(s.d, 12 * dia / 1000);
    if (!adjacent.length) return { legality: 'illegal' as const, ok: false };
    const capacity = (e: typeof adjacent[number]) => Math.min(...(['top', 'bottom'] as const).map(f =>
      code.shear(c, shearQuery(s, local(e.x)[f], local(e.x)[f === 'top' ? 'bottom' : 'top'], st.dia, f === 'bottom', e.nV ?? 0), st).design));
    const sag = face === 'bottom';
    const inward = env.map((e) => {
      const cont = capQueries([query(s, e.x, local(e.x)[face], local(e.x)[sag ? 'top' : 'bottom'], st.dia, sag, sag ? e.nPos ?? 0 : e.nNeg ?? 0)])[0] ?? 0;
      return { dist: towardEnd ? x - e.x : e.x - x, excess: (sag ? e.pos : e.neg) - cont };
    }).filter((p) => p.dist >= -1e-9).sort((p, q) => p.dist - q.dist);
    const short = inward.findIndex((p) => p.excess > 1e-6);
    const before = inward[short - 1], at = inward[short];
    const pastNeed = short < 0 ? Infinity : !before || !at ? 0 : before.dist + ((at.dist - before.dist) * -before.excess) / (at.excess - before.excess);
    const r = code.cutoff({
      pastNeed: { length: pastNeed, development: dev(c, dia, face === 'top', s.h) },
      theoretical: towardEnd ? x - ext : x + ext, d: s.d, diameterMm: dia, stations: adjacent.map(e => ({ x, v: e.v })),
      placedAt: x, vn: Math.min(...adjacent.map(capacity)), b: s.b, fy: c.mat.fy,
      continuingDoubleArea: adjacent.every(e => {
        const sag = face === 'bottom', m = sag ? e.pos : e.neg;
        const half = { ...a[face], count: a[face].count / 2 };
        const cap = capQueries([query(s, e.x, [half], [a[sag ? 'top' : 'bottom']], st.dia, sag, sag ? e.nPos : e.nNeg)])[0];
        return cap !== undefined && cap >= m;
      }),
      inTensionZone: adjacent.some(e => (face === 'bottom' ? e.pos : e.neg) > 0 || (e.nV ?? 0) < 0), towardEnd,
    });
    if (!r.extraStirrups) return { legality: r.legality, ok: r.legality !== 'illegal' };
    const extra = r.extraStirrups;
    const otherEnd = towardEnd ? x - extra.length : x + extra.length;
    const limits = cutoffStations(env, otherEnd);
    const region = [...adjacent, ...limits, ...env.filter(e => e.x > Math.min(x, otherEnd) && e.x < Math.max(x, otherEnd))];
    const spare = SHEAR_PHI * extra.minAvOverS * shearFy(c.mat.fy) * 1000 * s.d;
    return { legality: r.legality, ok: limits.length > 0 && st.spacing <= extra.maxSpacing && region.every(e => capacity(e) >= Math.abs(e.v) + spare) };
  };

  const layout = (a: LineAdopted) => {
    const sdOf = (k: number) => a.stirrups?.[k]?.dia ?? c.stirrupDia;
    const bars: LineBar[] = [];
    const laps: LineLayout['splices'] = [];
    const misfits: HookMisfit[] = [];
    const straight: StraightEnd[] = [];
    const overStock: Array<{ mark: string; length: number }> = [];
    const straightEnd = (g: BarGroup, i: 0 | 1, e: BeamEnd): Omit<StraightEnd, 'mark' | 'end'> | null => {
      const rule = code.straightAtSupport;
      if (!rule) return null;
      const k = i === 0 ? 0 : spans.length - 1, s = spans[k]!;
      const la = Math.max(reachInto(e, k), rule.into - e.half);
      const ld = dev(c, g.dia, false, s.h, { count: g.count, width: s.b });
      const vu = endShear(k, i === 0);
      const mn = (capQueries([query(s, i === 0 ? 0 : s.L, [a.bottom], [a.top], sdOf(k), true)])[0] ?? 0) / 0.9;
      const reach = vu > 1e-6 ? rule.factor * mn / vu + la : Infinity;
      return ld <= reach + 1e-6 ? { ld, reach, la } : null;
    };
    let mark = 0;
    const next = () => markOf(mark++);
    /** Hooks turn toward the joint's mid-depth (R18.8.5; the course's end support): top bars down, bottom bars up, their tail held to the beam's depth (`tailFor`). */
    const turnOf = (face: 'top' | 'bottom'): 1 | -1 => (face === 'top' ? -1 : 1);
    const add = (face: 'top' | 'bottom', kind: LineBar['kind'], g: BarGroup, from: number, to: number, hooksAsked: [boolean, boolean], bent?: { shape: BarShape; runs: LineBar['runs'] }, at?: number[]) => {
      if (g.count <= 0 || to - from < 1e-6) return;
      const inner = c.cover + sdOf(0) / 1000 + g.dia / 2000;
      const ends = [turnOf(face), turnOf(face)] as [1 | -1, 1 | -1];
      const id = next();
      const hooks: [boolean, boolean] = [...hooksAsked];
      const hook180: [boolean, boolean] = [false, false];
      const short: Array<Omit<HookMisfit, 'mark'>> = [];
      ([0, 1] as const).forEach((i) => {
        const e = i === 0 ? endStart : endEnd, k = i === 0 ? 0 : spans.length - 1;
        if (!hooks[i] || !spans[k] || e?.kind === 'column') return;
        const sd = sdOf(k), room = roomOf(k, g.dia, sd);
        if (bent) {
          const p = bent.shape.pts, leg = Math.abs(i === 0 ? p[0]![1] - p[1]![1] : p[p.length - 1]![1] - p[p.length - 2]![1]);
          if (leg > room + 1e-6) short.push({ face, kind, end: i, dia: g.dia, leg, room, depth: spans[k]!.h - room + leg });
          return;
        }
        if (legOf(g.dia) <= room + 1e-6) return;
        const st = face === 'bottom' && kind === 'continuous' && e?.kind === 'support' ? straightEnd(g, i, e) : null;
        if (st) {
          hooks[i] = false;
          if (i === 0) from = Math.min(from, -st.la); else to = Math.max(to, total + st.la);
          straight.push({ mark: id, end: i, ...st });
          return;
        }
        if (allow180 && code.hook180Extension && rise180(g.dia) <= room + 1e-6) { hook180[i] = true; return; }
        const leg = allow180 && code.hook180Extension ? rise180(g.dia) : legOf(g.dia);
        short.push({ face, kind, end: i, dia: g.dia, leg, room, depth: spans[k]!.h - room + leg });
      });
      for (const m of short) misfits.push({ mark: id, ...m });
      const tail: [number, number] = [extensionOf(g.dia), extensionOf(g.dia)];
      const anchor: [EndAnchor | null, EndAnchor | null] = [null, null];
      if (!bent) ([0, 1] as const).forEach((i) => {
        const e = endOfLine(i), k = i === 0 ? 0 : spans.length - 1;
        if (!hooks[i] || !e || !spans[k] || hook180[i]) return;
        const top = face === 'top' || kind === 'bent';
        if (e.kind !== 'column' || !holds(e)) {
          if (code.alongBar) anchor[i] = { tail: tail[i], need: anchorNeed(g.dia, top, e) };
          return;
        }
        const own = columnAnchor(g.dia, top, e, k, sdOf(k), g.count);
        if (own) { anchor[i] = own; tail[i] = own.tail; return; }
        if (own === false && code.alongBar) {
          tail[i] = Math.max(tail[i], roomOf(k, g.dia, sdOf(k)) - bendRadius(g.dia));
          anchor[i] = { tail: tail[i], need: anchorNeed(g.dia, top, e) };
        }
      });
      const y = face === 'top' ? hMax - inner : inner;
      let shape = bent?.shape ?? hookedStraight(from, to, y, g.dia, mandrelOf(g.dia), hooks, ends, tail);
      if (!bent && (hook180[0] || hook180[1])) {
        const r = rise180(g.dia), back = r / 2 + code.hook180Extension!(g.dia), pts = shape.pts;
        if (hook180[0]) pts.splice(0, 1, [from + back, y + ends[0] * r], [from, y + ends[0] * r]);
        if (hook180[1]) pts.splice(pts.length - 1, 1, [to, y + ends[1] * r], [to - back, y + ends[1] * r]);
      }
      const runs = bent?.runs ?? [{ face, from, to }];
      bars.push({ mark: id, face, kind, bars: g, from, to, hooks, ...(hook180[0] || hook180[1] ? { hook180 } : {}), ...(anchor[0] || anchor[1] ? { anchor } : {}), length: developedLength(shape), weight: shapeWeight(shape, g.count), shape, runs, ...(at ? { at } : {}) });
    };
    add('bottom', 'continuous', a.bottom, xFrom, xTo, [true, true]);
    add('top', 'continuous', a.top, xFrom, xTo, [true, true]);
    const contCap = (sign: 'pos' | 'neg') => spans.map((s, k) => capQueries((s.row.demand.env ?? []).map((e) => (sign === 'pos' ? query(s, e.x, [a.bottom], [a.top], sdOf(k), true, e.nPos ?? 0) : query(s, e.x, [a.top], [a.bottom], sdOf(k), false, e.nNeg ?? 0)))));
    const capPos = contCap('pos'), capNeg = contCap('neg');
    const stOf = (k: number) => a.stirrups?.[k] ?? spans[k]!.row.proposed.stirrups;
    const extOf = (s: { d: number; h: number }, dia: number, top: boolean) => code.cutExtension?.(c, dia, top, s.h, s.d) ?? Math.max(s.d, 12 * dia / 1000);
    const legality = (k: number, x: number, face: 'top' | 'bottom', dia: number, towardEnd: boolean) =>
      certifyCut(a, stOf(k), () => ({ top: [a.top], bottom: [a.bottom] }), k, x, face, dia, towardEnd);
    const cuts: Array<{ face: 'top' | 'bottom'; x: number; legality: CutoffLegality; bar: number }> = [];
    const joined: Array<{ bar: number; from: number; to: number; supports: [number, number] }> = [];
    type Cut = { x: number; legality: CutoffLegality; own?: { placed: number; needed: number } };
    const own: Array<Omit<OwnCut, 'mark'> & { bar: number }> = [];
    const noteCut = (face: 'top' | 'bottom', cut: Cut) => {
      cuts.push({ face, x: cut.x, legality: cut.legality, bar: bars.length });
      if (cut.own) own.push({ face, x: cut.x, ...cut.own, bar: bars.length });
    };
    const faceSteel = (j: number, k: number): SpanSides => ({ top: sectionGroups(a.top, a.supportTop[j] ? [a.supportTop[j]!] : [], spans[k]!.b, c, sdOf(k)), bottom: [a.bottom] });
    const hinged = c.seismic?.inpres ? (k: number): Record<SpanEnd, SpanSides> => ({ start: faceSteel(k, k), end: faceSteel(k + 1, k) }) : null;
    const tops = supports.map((xs, j) => {
      const g = a.supportTop[j];
      if (!g || g.count <= 0) return null;
      const ld = dev(c, g.dia, true, hMax, { count: g.count + a.top.count, width: bMin });
      const reach = (k: number, fromStart: boolean): { dist: number; cut?: Cut } => {
        const s = spans[k]!, env = s.row.demand.env ?? [];
        const ext = extOf(s, g.dia, true);
        const ordered = env.map((e, i) => ({ ...e, i, dist: fromStart ? e.x : s.L - e.x })).sort((p, q) => p.dist - q.dist);
        let need = 0, inflection = s.L;
        for (const e of ordered) if (e.neg <= 1e-6) { inflection = e.dist; break; }
        for (const e of ordered) if (e.dist <= inflection + 1e-9 && e.neg > (capNeg[k]![e.i] ?? 0) + 1e-6) need = e.dist;
        const ln = Math.max(0, s.L - (line[k] ?? 0) - (line[k + 1] ?? 0));
        const third = groupsArea([a.top]) < (groupsArea([a.top]) + groupsArea([g])) / 3 ? inflection + Math.max(ext, ln / 16) : 0;
        const face = (fromStart ? s.row.demand.faces?.start : s.row.demand.faces?.end) ?? 0;
        const needed = Math.max(need + ext, face + ld, third, hinged ? face + topReach103(s.row.demand, c, { end: fromStart ? 'start' : 'end', faces: hinged(k), run: a.top, sd: sdOf(k), ld, depth: s.d }) : 0);
        const set = a.cuts?.top?.[j]?.[fromStart ? 'after' : 'before'];
        const dist = Math.min(s.L, set === undefined ? step(needed) : Math.max(LEAST_REACH, set));
        if (dist >= s.L - 1e-6) return { dist };
        const x = fromStart ? dist : s.L - dist, l = legality(k, x, 'top', g.dia, fromStart);
        if (set !== undefined) return { dist, cut: { x: s.x0 + x, legality: l.ok ? l.legality : 'illegal', own: { placed: dist, needed: Math.min(s.L, needed) } } };
        if (!l.ok) return { dist: s.L };
        return { dist, cut: { x: s.x0 + x, legality: l.legality } };
      };
      const l = j > 0 ? reach(j - 1, false) : { dist: -xFrom }, r = j < spans.length ? reach(j, true) : { dist: xTo - total };
      return { j, g, ld, from: xs - l.dist, to: xs + r.dist, cuts: [l.cut, r.cut] as [Cut | undefined, Cut | undefined] };
    });
    const addTop = (g: BarGroup, from: number, to: number, hooks: [boolean, boolean], ends: Array<Cut | undefined>, at: number[]) => {
      for (const x of ends) if (x) noteCut('top', x);
      add('top', 'support', g, from, to, hooks, undefined, at);
    };
    const lastSupport = supports.length - 1;
    for (let j = 0; j <= lastSupport; j++) {
      const t = tops[j];
      if (!t) continue;
      let j1 = j;
      for (let n = tops[j1 + 1]; joinTops && n && n.g.dia === t.g.dia && !tops[j1]!.cuts[1]?.own && !n.cuts[0]?.own && n.from - tops[j1]!.to < extOf(spans[j1]!, t.g.dia, true) - 1e-6; n = tops[j1 + 1]) j1++;
      if (j1 === j) { addTop(t.g, t.from, t.to, [j === 0, j === lastSupport], t.cuts, [j]); continue; }
      const chain = tops.slice(j, j1 + 1) as Array<NonNullable<(typeof tops)[number]>>;
      const n = Math.min(...chain.map((x) => x.g.count));
      joined.push({ bar: bars.length, from: t.from, to: chain[chain.length - 1]!.to, supports: [j, j1] });
      addTop({ count: n, dia: t.g.dia }, t.from, chain[chain.length - 1]!.to, [j === 0, j1 === lastSupport], [t.cuts[0], chain[chain.length - 1]!.cuts[1]], chain.map((x) => x.j));
      for (const x of chain) if (x.g.count > n) addTop({ count: x.g.count - n, dia: x.g.dia }, x.from, x.to, [x.j === 0, x.j === lastSupport], x.cuts, [x.j]);
      j = j1;
    }
    const bottoms = spans.map((s, k) => {
      const g = a.spanBottom[k];
      if (!g || g.count <= 0) return null;
      const env = s.row.demand.env ?? [];
      const over = env.map((e, i) => ({ e, i })).filter(({ e, i }) => e.pos > (capPos[k]![i] ?? 0) + 1e-6);
      const ld = dev(c, g.dia, false, s.h, { count: g.count + a.bottom.count, width: s.b });
      const ext = extOf(s, g.dia, false);
      const xStar = s.row.demand.span.x;
      const xa = over.length ? Math.min(...over.map((o) => o.e.x)) : xStar, xb = over.length ? Math.max(...over.map((o) => o.e.x)) : xStar;
      const least = { from: Math.max(0, Math.min(xa - ext, xStar - ld)), to: Math.min(s.L, Math.max(xb + ext, xStar + ld)) };
      const set = a.cuts?.bottom?.[k];
      let from = set?.from !== undefined ? Math.min(Math.max(0, set.from), xStar) : Math.max(0, Math.floor(Math.min(xa - ext, xStar - ld) / 0.05 + 1e-9) * 0.05);
      let to = set?.to !== undefined ? Math.max(Math.min(s.L, set.to), xStar) : Math.min(s.L, step(Math.max(xb + ext, xStar + ld)));
      if (to - from < LEAST_REACH) { to = Math.min(s.L, from + LEAST_REACH); from = Math.max(0, to - LEAST_REACH); }
      if (set?.from === undefined && from < (line[k] ?? 0) - 1e-9) from = 0;
      if (set?.to === undefined && to > s.L - (line[k + 1] ?? 0) + 1e-9) to = s.L;
      if (hinged && bottomThrough103(s.row.demand, c, hinged(k), a.bottom, sdOf(k))) { if (set?.from === undefined) from = 0; if (set?.to === undefined) to = s.L; }
      const lf = from > 1e-6 ? legality(k, from, 'bottom', g.dia, false) : null, lt = to < s.L - 1e-6 ? legality(k, to, 'bottom', g.dia, true) : null;
      if (lf && !lf.ok && set?.from === undefined) from = 0;
      if (lt && !lt.ok && set?.to === undefined) to = s.L;
      const cuts: [Cut | null, Cut | null] = [
        lf && (lf.ok || set?.from !== undefined) ? { x: s.x0 + from, legality: lf.ok ? lf.legality : 'illegal', ...(set?.from !== undefined ? { own: { placed: xStar - from, needed: xStar - least.from } } : {}) } : null,
        lt && (lt.ok || set?.to !== undefined) ? { x: s.x0 + to, legality: lt.ok ? lt.legality : 'illegal', ...(set?.to !== undefined ? { own: { placed: to - xStar, needed: least.to - xStar } } : {}) } : null,
      ];
      const short = (x: number) => over.some((o) => Math.abs(o.e.x - x) <= 1e-6);
      return { k, g, from: s.x0 + from, to: s.x0 + to, cuts, peak: s.x0 + xStar, meets: [from <= 1e-6 && set?.from === undefined && short(0), to >= s.L - 1e-6 && set?.to === undefined && short(s.L)] };
    });
    type Bottom = NonNullable<(typeof bottoms)[number]>;
    const addBottom = (g: BarGroup, first: Bottom, last: Bottom, at: number[], peak: number) => {
      for (const cut of [first.cuts[0], last.cuts[1]]) if (cut) noteCut('bottom', cut);
      add('bottom', 'span', g, first.from, last.to, [false, false], undefined, at);
      bars[bars.length - 1]!.peak = peak;
    };
    for (let k = 0; k < bottoms.length; k++) {
      const p = bottoms[k];
      if (!p) continue;
      const chain = [p];
      for (let n = bottoms[k + 1]; n && n.g.dia === p.g.dia && (chain.at(-1)!.meets[1] || n.meets[0]) && chain.at(-1)!.to >= n.from - 1e-6 && n.to - p.from <= STOCK_LENGTH; n = bottoms[++k + 1]) chain.push(n);
      if (chain.length === 1) { addBottom(p.g, p, p, [p.k], p.peak); continue; }
      const count = Math.min(...chain.map((x) => x.g.count));
      addBottom({ count, dia: p.g.dia }, p, chain.at(-1)!, chain.map((x) => x.k), spans[chain[1]!.k]!.x0);
      for (const x of chain) if (x.g.count > count) addBottom({ count: x.g.count - count, dia: x.g.dia }, x, x, [x.k], x.peak);
    }
    spans.forEach((s, k) => {
      const g = a.bent?.[k];
      if (!g || g.count <= 0) return;
      const inner = c.cover + sdOf(k) / 1000 + g.dia / 2000;
      const yLow = hMax - s.h + inner, yHigh = hMax - inner;
      const run = (yHigh - yLow) / Math.tan((BEND_ANGLE * Math.PI) / 180);
      const env = s.row.demand.env ?? [];
      const ext = extOf(s, g.dia, false);
      const bendAt = (fromStart: boolean) => {
        const half = env.map((e, i) => ({ e, i, dist: fromStart ? e.x : s.L - e.x })).filter((o) => o.dist <= s.L / 2 + 1e-9);
        const posNeed = Math.min(s.L / 2, ...half.filter((o) => o.e.pos > (capPos[k]![o.i] ?? 0) + 1e-6).map((o) => o.dist));
        const negNeed = Math.max(0, ...half.filter((o) => o.e.neg > (capNeg[k]![o.i] ?? 0) + 1e-6).map((o) => o.dist));
        const room = s.L / 2 - run - 0.05, want = Math.max(negNeed + ext, s.L / 7);
        const upper = Math.min(room, posNeed - ext - run);
        return Math.max(0, Math.floor(Math.min(upper >= 0.05 ? upper : room, want) / 0.05 + 1e-9) * 0.05);
      };
      const xl = s.x0 + bendAt(true), xr = s.x0 + s.L - bendAt(false);
      if (xr - xl < 2 * run + 0.1 || xl - s.x0 < 0.05 || s.x0 + s.L - xr < 0.05) return;
      const ldTop = dev(c, g.dia, true, s.h, { count: g.count + a.top.count, width: s.b });
      const reachOver = (j: number) => step(ldTop + (line[j] ?? 0));
      const from = k === 0 ? xFrom : s.x0 - reachOver(k), to = k === spans.length - 1 ? xTo : s.x0 + s.L + reachOver(k + 1);
      const hooks: [boolean, boolean] = [k === 0, k === spans.length - 1];
      const bentMandrel = code.bentMandrel?.(g.dia) ?? mandrelOf(g.dia);
      const leg = (bentMandrel + g.dia / 1000) / 2 + extensionOf(g.dia);
      const pts: Array<[number, number]> = [
        ...(hooks[0] ? [[from, yHigh - leg] as [number, number]] : []),
        [from, yHigh], [xl, yHigh], [xl + run, yLow], [xr - run, yLow], [xr, yHigh], [to, yHigh],
        ...(hooks[1] ? [[to, yHigh - leg] as [number, number]] : []),
      ];
      add('bottom', 'bent', g, from, to, hooks, {
        shape: { pts, mandrel: bentMandrel, dia: g.dia },
        runs: [{ face: 'top', from, to: xl }, { face: 'bottom', from: xl + run, to: xr - run }, { face: 'top', from: xr, to }],
      }, [k]);
    });
    for (const bar of bars) {
      if (bar.length <= STOCK_LENGTH) continue;
      const { bars: g, face, kind, runs, mark: id } = bar;
      let shape = bar.shape;
      const cands = kind === 'support' ? spans.map((s) => s.x0 + s.L / 2) : kind !== 'continuous' ? [] : face === 'bottom' && !c.seismic ? supports.slice(1, -1) : spans.map((s) => s.x0 + s.L / 2);
      let increased = false;
      let lap = step(lapOf(c, g.dia, face === 'top' || kind === 'bent', hMax));
      let off = 0, at: number[] = [];
      const bounds = (x: number) => ({ from: x - off - lap / 2, to: x + off + lap / 2 });
      for (;;) {
        off = g.count >= 2 ? lap / 2 + STAGGER_GAP / 2 : 0;
        at = spliceAt(shape, lap, cands, STOCK_LENGTH, off);
        if (!at.length) break;
        const needed = placedLap(a, bars, bar, at.map(bounds), 'B');
        if (needed === lap || (increased && needed <= lap)) break;
        increased = needed > lap;
        lap = needed;
      }
      if (c.seismic) {
        if (!at.length) lap = placedLap(a, bars, bar, spans.map((s) => ({ from: s.x0 + s.L / 2, to: s.x0 + s.L / 2 })), 'B');
        let cohorts: number[][] = [];
        for (;;) {
          let allowed = spans.map((s, k) => ({ low: s.x0 + line[k]! + 2 * s.h + lap / 2, high: s.x0 + s.L - line[k + 1]! - 2 * s.h - lap / 2 }));
          cohorts = [];
          for (let group = 0; group < Math.min(2, g.count); group++) {
            const spots = stockSpliceCentres(shape, lap, [], STOCK_LENGTH, 0, allowed);
            if (!spots.length) break;
            cohorts.push(spots);
            for (const x of spots) allowed = allowed.flatMap(r => [
              { low: r.low, high: Math.min(r.high, x - lap - STAGGER_GAP) },
              { low: Math.max(r.low, x + lap + STAGGER_GAP), high: r.high },
            ]).filter(r => r.high >= r.low);
          }
          if (cohorts.length !== Math.min(2, g.count)) break;
          const need = placedLap(a, bars, bar, cohorts.flat().map(x => ({ from: x - lap / 2, to: x + lap / 2 })), 'B');
          if (need <= lap) break;
          lap = need;
        }
        if (cohorts.length !== Math.min(2, g.count)) {
          overStock.push({ mark: id, length: bar.length });
          continue;
        }
        let totalLength = 0;
        for (const [cohort, spots] of cohorts.entries()) {
          const count = cohort === 0 ? Math.ceil(g.count / 2) : Math.floor(g.count / 2);
          for (const x of spots) laps.push({ mark: id, face: runs.find(r => x >= r.from && x <= r.to)?.face ?? face, x, length: lap, bars: count, spliceClass: 'B', cohort });
          totalLength += (bar.length + spots.length * lap) * count;
        }
        bar.shape = { ...shape, laps: { count: Math.max(...cohorts.map(group => group.length)), length: lap } };
        bar.weight = shapeWeight(shape, g.count) * totalLength / (bar.length * g.count);
        bar.length = totalLength / g.count;
        continue;
      }
      const pieces = at.length ? splicePieces(shape, lap, at, off) : [developedLength(shape)];
      if (Math.max(...pieces) > STOCK_LENGTH + 1e-6) overStock.push({ mark: id, length: Math.max(...pieces) });
      if (at.length) {
        shape = { ...shape, laps: { count: at.length, length: lap } };
        const faceAt = (x: number) => runs.find((r) => x >= r.from - 1e-9 && x <= r.to + 1e-9)?.face ?? face;
        for (const x of at) {
          if (!off) { laps.push({ mark: id, face: faceAt(x), x, length: lap, bars: g.count, spliceClass: 'B' }); continue; }
          laps.push({ mark: id, face: faceAt(x - off), x: x - off, length: lap, bars: Math.ceil(g.count / 2), spliceClass: 'B' });
          laps.push({ mark: id, face: faceAt(x + off), x: x + off, length: lap, bars: Math.floor(g.count / 2), spliceClass: 'B' });
        }
      }
      bar.shape = shape;
      bar.length = developedLength(shape);
      bar.weight = shapeWeight(shape, g.count);
    }
    lastCuts = cuts.map((x) => ({ mark: bars[x.bar]?.mark ?? '', face: x.face, x: x.x, legality: x.legality }));
    lastOwn = own.map(({ bar, ...x }) => ({ mark: bars[bar]?.mark ?? '', ...x }));
    lastJoined = joined.map((x) => ({ mark: bars[x.bar]?.mark ?? '', from: x.from, to: x.to, supports: x.supports }));
    withHookNeeds(bars, sdOf);
    lastSplices = laps; lastMisfits = misfits; lastStraight = straight; lastOverStock = overStock;
    return bars;
  };
  let lastCuts: LineLayout['cutoffs'] = [];
  let lastJoined: LineLayout['joined'] = [];
  let lastOwn: OwnCut[] = [];
  let lastSplices: LineLayout['splices'] = [];
  let lastMisfits: HookMisfit[] = [];
  let lastStraight: StraightEnd[] = [];
  let lastOverStock: Array<{ mark: string; length: number }> = [];

  /** The bars crossing `xl`, or the support's face where `xl` is inside an end support: a column on the floor's edge has its axis on its outer face, which no bar reaches. */
  const actingAt = (bars: readonly LineBar[], face: 'top' | 'bottom', xl: number, tol?: number) => bars.filter((b) => barActsAt(b, face, Math.min(Math.max(xl, faceS), faceE), tol));

  /** The bars working at `xl`, each counted by how much of its strength it has developed there: a straight end over ld, a hooked one over ldh from its hook, read at the support face from inside the support. */
  const effective = (bars: LineBar[], face: 'top' | 'bottom', xl: number, ldOf: (g: BarGroup) => number) => {
    const groups: BarGroup[] = [];
    for (const b of actingAt(bars, face, xl)) {
      const ld = ldOf(b.bars);
      const fromStart = b.hooks[0] ? anchorReachOf(b, 0, Math.max(xl, faceS) - b.from) / anchorNeedOf(b, 0) : (xl - b.from) / ld;
      const fromEnd = b.hooks[1] ? anchorReachOf(b, 1, b.to - Math.min(xl, faceE)) / anchorNeedOf(b, 1) : (b.to - xl) / ld;
      const f = Math.min(1, fromStart, fromEnd);
      if (f > 1e-3) groups.push({ count: b.bars.count * f, dia: b.bars.dia });
    }
    return groups;
  };

  const stations = () => {
    const pts: Array<{ k: number; i: number; xl: number; pos: number; neg: number; nPos: number; nNeg: number }> = [];
    spans.forEach((s, k) => (s.row.demand.env ?? []).forEach((e, i) => pts.push({ k, i, xl: s.x0 + e.x, pos: e.pos, neg: e.neg, nPos: e.nPos ?? 0, nNeg: e.nNeg ?? 0 })));
    return pts;
  };
  const stationBars = (a: LineAdopted, bars: LineBar[], p: { k: number; xl: number }) => {
    const s = spans[p.k]!, sd = a.stirrups?.[p.k]?.dia ?? c.stirrupDia;
    const layerOf = (face: 'top' | 'bottom') => ({ count: actingAt(bars, face, p.xl).reduce((n, b) => n + b.bars.count, 0), width: s.b });
    return { s, sd, bot: effective(bars, 'bottom', p.xl, (g) => dev(c, g.dia, false, s.h, layerOf('bottom'))), top: effective(bars, 'top', p.xl, (g) => dev(c, g.dia, true, s.h, layerOf('top'))) };
  };
  const verify = (a: LineAdopted, bars: LineBar[]) => {
    const pts = stations();
    const qs: LineQuery[] = [];
    for (const p of pts) {
      const { s, sd, bot, top } = stationBars(a, bars, p);
      qs.push(query(s, p.xl - s.x0, bot.length ? bot : [{ count: 0, dia: 10 }], top, sd, true, p.nPos), query(s, p.xl - s.x0, top.length ? top : [{ count: 0, dia: 10 }], bot, sd, false, p.nNeg));
    }
    const cap = capQueries(qs);
    return pts.map((p, n) => ({ ...p, phiPos: cap[2 * n] ?? 0, phiNeg: cap[2 * n + 1] ?? 0 }));
  };
  const steelOf = (a: LineAdopted, bars: LineBar[]): SteelStation[] => {
    const pts = stations();
    const at = pts.map((p) => ({ p, ...stationBars(a, bars, p) }));
    const asks = at.flatMap(({ p, bot, top }) => [{ mu: p.pos, tension: bot, dia: a.bottom.dia }, { mu: p.neg, tension: top, dia: a.top.dia }]);
    const req = requiredAreas(asks, (list) => capQueries(list.map(({ i, tension }) => {
      const { p, s, sd, bot, top } = at[Math.floor(i / 2)]!;
      return i % 2 === 0 ? query(s, p.xl - s.x0, tension, top, sd, true, p.nPos) : query(s, p.xl - s.x0, tension, bot, sd, false, p.nNeg);
    })));
    const route = code.memberSurplus && spans.every(s => s.row.demand.env?.length && !s.row.demand.missing?.length)
      ? memberMinimumRoute(at.flatMap(({ p, s, bot, top }, n) => [[bot, req[2 * n]!] as const, [top, req[2 * n + 1]!] as const].map(([g, need]) => ((share) => groupsArea(g) - share >= (4 / 3) * (need - share))(need > 0 ? torsionShareAt(s, p.xl - s.x0) : 0))))
      : 'ordinary';
    return at.map(({ p, s, sd }, n) => {
      const face = (side: 'top' | 'bottom', strength: number) => {
        const steel = actingAt(bars, side, p.xl).map((b) => b.bars);
        const depth = s.h - faceLayout(steel, s.b, c.cover, sd).centroidFromFace;
        const share = torsionShareAt(s, p.xl - s.x0), flexure = Math.max(0, strength - share);
        return { provided: groupsArea(steel), strength: flexure + share, withMin: withMinimumBeside(flexure, share, code.minBottom(c, s.b, depth, { demand: s.row.demand, sagging: side === 'bottom' }), route) };
      };
      return { x: p.xl, bottom: face('bottom', req[2 * n]!), top: face('top', req[2 * n + 1]!) };
    });
  };

  /** Where the placed steel falls short of the strength or the minimum (§9.6.1.1, unless 4/3 of the strength's), as the steel chart draws it: the spans and supports it falls in and its length, m. */
  const minShortOf = (a: LineAdopted, laid: LineBar[]) => {
    const steel = steelOf(a, laid), bottom = shortStretches(steel, 'bottom'), top = shortStretches(steel, 'top');
    const spansShort = new Set<number>(), supportsShort = new Set<number>();
    for (const [x0, x1] of bottom) spans.forEach((sp, k) => { if (x1 >= sp.x0 - 1e-9 && x0 <= sp.x0 + sp.L + 1e-9) spansShort.add(k); });
    for (const [x0, x1] of top) {
      const xm = (x0 + x1) / 2, k = Math.max(0, spans.findIndex((sp) => xm <= sp.x0 + sp.L + 1e-9)), sp = spans[k]!;
      supportsShort.add(xm - sp.x0 < sp.L / 2 ? k : k + 1);
    }
    return { spans: spansShort, supports: supportsShort, length: [...bottom, ...top].reduce((t, [p0, p1]) => t + Math.max(p1 - p0, 0.01), 0), steel };
  };
  const lacking = (steel: SteelStation[]) => steel.reduce((t, x) => t + Math.max(0, x.bottom.withMin - x.bottom.provided) + Math.max(0, x.top.withMin - x.top.provided), 0);
  type MinShort = ReturnType<typeof minShortOf>;
  /** Shorter in length or, under a code's own seismic chapter, no longer and lacking less area: one bar more may leave the whole face still short. */
  const lessShort = (next: MinShort, was: MinShort) => next.length < was.length - 1e-9
    || (!!(c.seismic && code.seismic) && next.length <= was.length + 1e-9 && lacking(next.steel) < lacking(was.steel) - 1e-9);
  /** The positive bars' ld against Mn/Vu + ℓa at every point of inflection (§9.7.3.8.3(b)), the continuous bars running ℓa = max(d; 12·db) past it. */
  const inflectionsOf = (pts0: typeof env, g: BarGroup) => spans.flatMap((s, k) => {
    const pts = pts0.filter((e) => e.k === k), stations = s.row.demand.env ?? [];
    const out: Array<{ x: number; ld: number; reach: number }> = [];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1]!, q = pts[i]!;
      const [sag, pi] = p.pos > 1e-6 && q.pos <= 1e-6 && q.neg > 1e-6 ? [p, q] : q.pos > 1e-6 && p.pos <= 1e-6 && p.neg > 1e-6 ? [q, p] : [null, null];
      if (!sag || !pi) continue;
      const vu = stations[pi.i]?.v ?? 0;
      if (vu <= 1e-6) continue;
      out.push({ x: pi.xl, ld: dev(c, g.dia, false, s.h, { count: g.count, width: s.b }), reach: sag.phiPos / 0.9 / vu + Math.max(s.d, 12 * g.dia / 1000) });
    }
    return out;
  });
  /** Each span's bars as its row reads them: the runs, and at its start, middle and end what else acts there. */
  const sectionCage = (a: LineAdopted, bars: LineBar[], k: number, xl: number) => {
    const s = spans[k]!;
    const sd = a.stirrups?.[k]?.dia ?? c.stirrupDia;
    const full = (face: 'top' | 'bottom'): BarGroup[] => {
      const by = new Map<number, number>();
      for (const b of actingAt(bars, face, xl, 1e-6)) if (b.kind !== 'continuous') by.set(b.bars.dia, (by.get(b.bars.dia) ?? 0) + b.bars.count);
      return [...by].sort((p, q) => q[0] - p[0]).map(([dia, count]) => ({ dia, count }));
    };
    return { top: sectionGroups(a.top, full('top'), s.b, c, sd), bottom: sectionGroups(a.bottom, full('bottom'), s.b, c, sd) };
  };
  const placedLap = (a: LineAdopted, bars: LineBar[], bar: LineBar, intervals: { from: number; to: number }[], spliceClass: 'A' | 'B') => {
    let required = 0;
    for (const interval of intervals) for (const [k, span] of spans.entries()) {
      const low = Math.max(span.x0, interval.from), high = Math.min(span.x0 + span.L, interval.to);
      if (low > high) continue;
      const sd = a.stirrups?.[k]?.dia ?? hoopDiameter(k);
      const bounds = [...new Set([low, high, ...bars.flatMap(b => b.runs.flatMap(r => [r.from, r.to])).filter(x => x > low && x < high)])].sort((l,r) => l-r);
      for (const x of [...bounds, ...bounds.slice(1).map((v,i) => (v + bounds[i]!) / 2)]) {
        const face = bar.runs.find(r => x >= r.from && x <= r.to)?.face ?? bar.face;
        const layout = faceBars(sectionCage(a, bars, k, x)[face], span.b, c.cover, sd);
        let pitch = span.b;
        for (const [i, b] of layout.entries()) if (b.dia === bar.bars.dia) {
          for (const [j, other] of layout.entries()) if (i !== j) pitch = Math.min(pitch, Math.hypot(b.x - other.x, b.depth - other.depth));
        }
        required = Math.max(required, code.lap({ ...c, stirrupDia: sd }, bar.bars.dia, face === 'top', span.h, spliceClass, { count: layout.length, width: span.b, pitch }));
      }
    }
    return step(required);
  };
  const spanAdoptedOf = (a: LineAdopted, bars: LineBar[]): BeamAdopted[] => spans.map((s, k) => {
    const at = (xl: number) => sectionCage(a, bars, k, xl);
    const own = s.row.proposed;
    const named = [s.row.demand.start.x, s.row.demand.span.x, s.row.demand.end.x];
    const xs = [...new Set(s.row.demand.combos.flatMap((q) => q.stations ?? []).map((p) => p.x))].filter((x) => !named.some((n) => Math.abs(n - x) < 1e-9));
    const stations = xs.map((x) => {
      const { bot, top } = stationBars(a, bars, { k, xl: s.x0 + x });
      return { x, top: top.length ? top : [{ count: 0, dia: 10 }], bottom: bot.length ? bot : [{ count: 0, dia: 10 }], ...(code.readsPlaced ? { placed: at(s.x0 + x) } : {}) };
    });
    return {
      bottom: [a.bottom], top: [a.top], stirrups: a.stirrups?.[k] ?? own.stirrups,
      ...(own.torsionLong ? { torsionLong: own.torsionLong } : {}),
      at: { start: at(s.x0 + (s.row.demand.start.x)), span: at(s.x0 + s.row.demand.span.x), end: at(s.x0 + s.row.demand.end.x) },
      ...(stations.length ? { stations } : {}),
    };
  });
  /**
   * The runs a span short of ductility with the line's bars asks, cm²: a sagging section not
   * ductile asks the top run its own proposal holds there in compression, a hogging one the bottom
   * run; 0 where the line's runs already hold that much or the span is ductile.
   */
  const spanRows = new Map<string, BeamRow>();
  const spanRowOf = (k: number, sa: BeamAdopted): BeamRow => {
    const key = `${k}|${JSON.stringify(sa)}`;
    let row = spanRows.get(key);
    if (!row) { row = code.spanRow!(spans[k]!.row.demand, given, sa, fmt); spanRows.set(key, row); }
    return row;
  };
  const minimumShort = (sa: BeamAdopted[]): { top: number; bottom: number } => spans.reduce((m, _, k) => {
    const row = spanRowOf(k, sa[k]!);
    const short = (label: string) => row.verifications.some((v) => v.label === label && !v.ok);
    return {
      top: short('rcSheets.v.minTop') && row.req.top > groupsArea([proposed.top]) + 1e-6 ? Math.max(m.top, row.req.top) : m.top,
      bottom: short('rcSheets.v.minBottom') && row.req.bottom > groupsArea([proposed.bottom]) + 1e-6 ? Math.max(m.bottom, row.req.bottom) : m.bottom,
    };
  }, { top: 0, bottom: 0 });
  const compressionShort = (sa: BeamAdopted[]): { top: number; bottom: number } => spans.reduce((m, s, k) => {
    const row = spanRowOf(k, sa[k]!);
    const bad = row.flexure.filter((f) => f.mu > 1e-6 && !f.ductile);
    const own = (sec: 'start' | 'span' | 'end') => s.row.proposed.at?.[sec] ?? s.row.proposed;
    const top = Math.max(0, ...bad.filter((f) => f.sign === 'pos').map((f) => groupsArea(own(f.section).top)));
    const bottom = Math.max(0, ...bad.filter((f) => f.sign === 'neg').map((f) => groupsArea(own(f.section).bottom)));
    return {
      top: top > groupsArea([proposed.top]) + 1e-6 ? Math.max(m.top, top) : m.top,
      bottom: bottom > groupsArea([proposed.bottom]) + 1e-6 ? Math.max(m.bottom, bottom) : m.bottom,
    };
  }, { top: 0, bottom: 0 });
  /**
   * A line laid out from its spans' own proposals, for one that iterating its runs leaves short: the
   * bottom run the spans' most common outer bars and each span's rest as its extras; a top run
   * that holds the compression a doubly reinforced span's proposal keeps on top; the supports' and
   * stirrups as they are.
   */
  const fromSpans = (p: LineAdopted): LineAdopted => {
    const outer = sorted.map((r) => r.proposed.bottom.find((g) => g.count > 0) ?? p.bottom);
    const common = [...outer].sort((x, y) => outer.filter((o) => o.dia === y.dia && o.count === y.count).length - outer.filter((o) => o.dia === x.dia && o.count === x.count).length || groupsArea([x]) - groupsArea([y]))[0] ?? p.bottom;
    const run = { dia: common.dia, count: Math.max(common.count, runLeast, Math.ceil(bottomRunNeed() / barArea(common.dia) - 1e-9)) };
    const spanBottom = sorted.map((r) => {
      const rest = groupsArea(r.proposed.bottom) - groupsArea([run]);
      const dia = r.proposed.bottom[1]?.dia ?? run.dia;
      return rest > 1e-6 ? { dia, count: Math.ceil(rest / barArea(dia) - 1e-9) } : { dia, count: 0 };
    });
    const compressed = sorted.filter((r) => (r.req.compression?.top ?? 0) > 0);
    const need = Math.max(0, ...compressed.map((r) => groupsArea(r.proposed.at?.span?.top ?? r.proposed.top)));
    const dia = Math.max(0, ...compressed.flatMap((r) => r.proposed.top.map((g) => g.dia)));
    const top = compressed.length ? { dia, count: Math.max(runLeast, Math.ceil(need / barArea(dia) - 1e-9)) } : p.top;
    return { ...p, bottom: run, spanBottom, top, ...(p.bent ? { bent: p.bent.map((g) => ({ ...g, count: 0 })) } : {}) };
  };
  let floor = { top: 0, bottom: 0 };
  let proposed = adopted ?? propose(floor), iterations = 0;
  let bars = layout(proposed), env = verify(proposed, bars);
  const worstOf = (e: typeof env) => e.reduce((w, x) => Math.max(w, ratioOf(x.pos, x.phiPos), ratioOf(x.neg, x.phiNeg)), 0);
  const thicker = (g: BarGroup): BarGroup => {
    const dia = longs.find((d) => d > g.dia);
    return dia && g.count > 0 ? { dia, count: Math.ceil((g.count * barArea(g.dia)) / barArea(dia) - 1e-9) } : { dia: g.dia, count: g.count + 1 };
  };
  const more = (n: number) => (g: BarGroup): BarGroup => ({ dia: g.dia, count: g.count + n }), oneMore = more(1);
  const inTwoLayers = (a: LineAdopted, laid: LineBar[]) => spanAdoptedOf(a, laid).every((sa, k) => (['start', 'span', 'end'] as const).every((sec) => (['top', 'bottom'] as const).every((f) => inTwo(sa.at![sec]![f], spans[k]!.b, sa.stirrups.dia))));
  /** The hooked ends no anchorage of the code holds in their column. */
  const unanchored = (laid: LineBar[]) => laid.reduce((n, b) => n + ([0, 1] as const).filter((i) => {
    const e = endOfLine(i);
    if (!b.hooks[i] || !e || e.kind !== 'column' || !holds(e)) return false;
    const room = columnRoom(e, i === 0 ? 0 : spans.length - 1);
    return anchorNeedOf(b, i) > anchorReachOf(b, i, room) + 1e-6;
  }).length, 0);
  /** Those, and the span's straight bars that run into an end column too thin for them. */
  const looseEnds = (laid: LineBar[]) => unanchored(laid) + laid.filter((b) => b.kind === 'span').reduce((n, b) => n + ([0, 1] as const).filter((i) => {
    const e = endOfLine(i);
    if (b.hooks[i] || !e || e.kind !== 'column' || !holds(e) || (i === 0 ? b.from > xFrom + 1e-6 : b.to < xTo - 1e-6)) return false;
    return ldhOf(b, i) > columnRoom(e, i === 0 ? 0 : spans.length - 1) + 1e-6;
  }).length, 0);
  /**
   * Where the envelope is short: one bar more at the span or support, the same area there in a
   * thicker bar, then the same two on the run along the line, the first that raises the worst
   * station and still lays each face in two layers. A grade beam on soil, bent the other way, is short at its
   * supports in the bottom, which only the run reaches. A run short of the minimum may need two or
   * three bars at once: one alone leaves the same length short.
   */
  const iterate = () => {
    while (iterations < 16) {
      const bad = env.filter((e) => e.pos > e.phiPos + 1e-6 || e.neg > e.phiNeg + 1e-6);
      const short = bad.length ? null : minShortOf(proposed, bars);
      if (!bad.length && !short!.length) break;
      iterations++;
      const spansBad = new Set([...bad.filter((e) => e.pos > e.phiPos + 1e-6).map((e) => e.k), ...(short?.spans ?? [])]);
      const supportsBad = new Set([...bad.filter((e) => e.neg > e.phiNeg + 1e-6).map((e) => (e.xl - spans[e.k]!.x0 < spans[e.k]!.L / 2 ? e.k : e.k + 1)), ...(short?.supports ?? [])]);
      const local = (step: (g: BarGroup) => BarGroup): LineAdopted => {
        const next: LineAdopted = JSON.parse(JSON.stringify(proposed));
        for (const k of spansBad) next.spanBottom[k] = step(next.spanBottom[k]!);
        for (const j of supportsBad) next.supportTop[j] = step(next.supportTop[j]!);
        return next;
      };
      const run = (step: (g: BarGroup) => BarGroup): LineAdopted => {
        const next: LineAdopted = JSON.parse(JSON.stringify(proposed));
        const kept = (g: BarGroup): BarGroup => ({ ...g, count: Math.max(runLeast, g.count) });
        if (spansBad.size) next.bottom = kept(step(next.bottom));
        if (supportsBad.size) next.top = kept(step(next.top));
        return next;
      };
      const lacking = (side: 'top' | 'bottom') => Math.max(0, ...(short?.steel ?? []).map((x) => x[side].withMin - x[side].provided)) / barArea(proposed[side].dia);
      const enough = (): LineAdopted => ({ ...run((g) => g), bottom: more(Math.ceil(lacking('bottom') - 1e-9))(proposed.bottom), top: more(Math.ceil(lacking('top') - 1e-9))(proposed.top) });
      const before = worstOf(env), fitted = inTwoLayers(proposed, bars);
      const loose = looseEnds(bars);
      let taken: LineAdopted | null = null, looser: LineAdopted | null = null;
      for (const next of [local(oneMore), local(thicker), run(oneMore), run(thicker), ...(short ? [run(more(2)), run(more(3)), enough()] : [])]) {
        const nextBars = layout(next), nextEnv = verify(next, nextBars);
        const better = short ? worstOf(nextEnv) <= 1 + 1e-6 && lessShort(minShortOf(next, nextBars), short) : worstOf(nextEnv) < before - 1e-9;
        if (!better || (fitted && !inTwoLayers(next, nextBars))) continue;
        if (looseEnds(nextBars) > loose) { looser ??= next; continue; }
        taken = next;
        break;
      }
      taken ??= looser;
      if (taken) proposed = taken;
      bars = layout(proposed);
      if (!taken) break;
      env = verify(proposed, bars);
    }
  };
  const fitsFaces = (a: LineAdopted, laid: LineBar[]) => spanAdoptedOf(a, laid).every((sa, k) => (['start', 'span', 'end'] as const).every((sec) => faceLayout(sa.at![sec]!.top, spans[k]!.b, c.cover, sa.stirrups.dia).fits && faceLayout(sa.at![sec]!.bottom, spans[k]!.b, c.cover, sa.stirrups.dia).fits));
  /** Drops the bars over a support or in a span that a twisted line's runs, raised after them, no longer need. */
  const dropSpare = () => {
    if (!spans.some((s) => torsionShare(s) > 0) || worstOf(env) > 1 + 1e-6 || minShortOf(proposed, bars).length) return;
    for (const at of ['supportTop', 'spanBottom'] as const) proposed[at].forEach((_, i) => {
      for (let whole = true; proposed[at][i]!.count > 0; whole = false) {
        const next: LineAdopted = JSON.parse(JSON.stringify(proposed)), g = next[at][i]!;
        g.count = whole ? 0 : g.count - 1;
        const laid = layout(next), misfits = lastMisfits.length, e = verify(next, laid);
        const holds = worstOf(e) <= 1 + 1e-6 && !minShortOf(next, laid).length && unanchored(laid) <= unanchored(bars) && endsShort(laid) <= endsShort(bars);
        bars = layout(proposed);
        if (holds && misfits <= lastMisfits.length) { proposed = next; bars = layout(proposed); env = verify(proposed, bars); } else if (!whole) break;
      }
    });
  };
  /** Hooks too deep for the beam: the same area in a smaller diameter whose 90° hook fits, where the face still holds it. */
  const depthTrade = () => {
    if (!lastMisfits.length) return;
    const kept = { proposed, bars, env, iterations, misfits: lastMisfits.length };
    const next: LineAdopted = JSON.parse(JSON.stringify(proposed));
    const swap = (g: BarGroup | undefined, m: HookMisfit, least: number): BarGroup | undefined => {
      if (!g || g.count <= 0 || g.dia !== m.dia) return g;
      const k = m.end === 0 ? 0 : spans.length - 1, sd = next.stirrups?.[k]?.dia ?? c.stirrupDia;
      const dia = [...c.diameters].filter((d) => d >= 10 && d < m.dia && legOf(d) <= roomOf(k, d, sd) + 1e-6).sort((p, q) => q - p)[0];
      return dia ? { dia, count: Math.max(least, Math.ceil((g.count * barArea(g.dia)) / barArea(dia) - 1e-9)) } : g;
    };
    for (const m of lastMisfits) {
      if (m.kind === 'continuous') { if (m.face === 'bottom') next.bottom = swap(next.bottom, m, 2)!; else next.top = swap(next.top, m, 2)!; }
      else if (m.kind === 'support') { const j = m.end === 0 ? 0 : next.supportTop.length - 1; next.supportTop[j] = swap(next.supportTop[j], m, 1)!; }
      else if (m.kind === 'bent' && next.bent?.length) { const j = m.end === 0 ? 0 : next.bent.length - 1; next.bent[j] = swap(next.bent[j], m, 1)!; }
    }
    if (JSON.stringify(next) === JSON.stringify(proposed)) return;
    proposed = next; bars = layout(proposed); env = verify(proposed, bars); iterate();
    if (lastMisfits.length >= kept.misfits || !fitsFaces(proposed, bars)) { ({ proposed, bars, env, iterations } = kept); layout(proposed); }
  };
  const lineWeight = (laid: LineBar[]) => laid.reduce((t, b) => t + b.weight, 0);
  /** The ends a standard hook does not hold, those nothing holds before any other. */
  const endsShort = (laid: LineBar[]) => 1000 * unanchored(laid) + ([[endStart, xFrom, true], [endEnd, xTo, false]] as const).reduce((n, [e, xe, first]) => {
    if (!e || e.kind !== 'column' || !holds(e)) return n;
    const room = columnRoom(e, first ? 0 : spans.length - 1);
    return n + laid.filter((b) => (first ? b.from <= xe + 1e-6 : b.to >= xe - 1e-6) && ldhOf(b, first ? 0 : 1) > room + 1e-6).length;
  }, 0);
  /**
   * The supports' extra bars in one diameter along the line where that costs little: of the
   * diameters from the thinnest they use to the thickest, the one that keeps the envelope, the faces in two layers and the hooks as
   * they were for the least steel, no group more than `UNIFY_AREA` heavier and the line within
   * `UNIFY_WEIGHT`. Then a joined bar that covers every support becomes the top run where every
   * section keeps the area its span row asks.
   */
  /** Every section's area its span row asks still there wherever it was. */
  const reqsHold = (was: BeamAdopted[], now: BeamAdopted[]) => spans.every((s, k) => s.row.req.bySection.every((x) => {
    const f = x.sign === 'pos' ? 'bottom' : 'top', area = (a: BeamAdopted[]) => groupsArea(a[k]!.at![x.section]![f]);
    return area(now) >= x.req - 1e-6 || area(was) < x.req - 1e-6;
  }));
  const unify = () => {
    const w0 = lineWeight(bars), worst0 = Math.max(1, worstOf(env)), misfits0 = lastMisfits.length, short0 = endsShort(bars), fitted = inTwoLayers(proposed, bars), min0 = minShortOf(proposed, bars).length;
    const used = [...new Set(proposed.supportTop.filter((g) => g.count > 0).map((g) => g.dia))];
    if (used.length >= 2) {
      let best: { a: LineAdopted; laid: LineBar[]; e: typeof env; w: number } | null = null;
      for (const dia of c.diameters.filter((x) => x >= Math.min(...used) && x <= Math.max(...used))) {
        const next: LineAdopted = JSON.parse(JSON.stringify(proposed));
        next.supportTop = next.supportTop.map((g) => (g.count > 0 && g.dia !== dia ? { dia, count: Math.ceil((g.count * barArea(g.dia)) / barArea(dia) - 1e-9) } : g));
        if (next.supportTop.some((g, i) => groupsArea([g]) > (1 + UNIFY_AREA) * groupsArea([proposed.supportTop[i]!]) + 1e-9)) continue;
        const laid = layout(next), e = verify(next, laid), w = lineWeight(laid);
        if (worstOf(e) > worst0 + 1e-9 || !reqsHold(spanAdoptedOf(proposed, bars), spanAdoptedOf(next, laid)) || lastMisfits.length > misfits0 || endsShort(laid) > short0 || (fitted && !inTwoLayers(next, laid)) || minShortOf(next, laid).length > min0 + 1e-9) continue;
        if (w > w0 * (1 + UNIFY_WEIGHT) + 1e-9 || (best && w >= best.w - 1e-9)) continue;
        best = { a: next, laid, e, w };
      }
      if (best) { proposed = best.a; bars = best.laid; env = best.e; }
    }
    bars = layout(proposed);
    const whole = lastJoined.find((x) => x.supports[0] === 0 && x.supports[1] === supports.length - 1);
    const run = whole && bars.find((b) => b.mark === whole.mark)?.bars;
    if (run && run.count >= runLeast) {
      const next: LineAdopted = JSON.parse(JSON.stringify(proposed));
      next.top = { ...run };
      next.supportTop = next.supportTop.map((g) => ({ dia: g.dia, count: Math.max(0, g.count - run.count) }));
      const laid = layout(next), e = verify(next, laid);
      if (reqsHold(spanAdoptedOf(proposed, bars), spanAdoptedOf(next, laid)) && worstOf(e) <= Math.max(1, worstOf(env)) + 1e-9 && lastMisfits.length <= misfits0 && endsShort(laid) <= endsShort(bars) && lineWeight(laid) <= lineWeight(bars) + 1e-9 && (!fitted || inTwoLayers(next, laid)) && minShortOf(next, laid).length <= minShortOf(proposed, bars).length + 1e-9) { proposed = next; bars = laid; env = e; }
      bars = layout(proposed);
    }
    env = verify(proposed, bars);
  };
  /**
   * A run with too few bars across a wide web for what a span asks of their spacing, or for its
   * stirrups' legs, where the span's own bars had enough: one or two more on the face in the
   * thinnest diameter, whichever leaves fewer checks short and then weighs less, with the
   * envelope, the minimum, the two layers and the hooks as they were.
   */
  const spreadRuns = () => {
    const failing = (sa: BeamAdopted, k: number) => spanRowOf(k, sa).verifications.filter((v) => !v.ok && v.label !== 'rcSheets.v.everyCombo').length;
    const over = (p: LineAdopted, laid: LineBar[]) => spanAdoptedOf(p, laid).reduce((n, sa, k) => {
      const now = failing(sa, k);
      return now > 0 ? n + Math.max(0, now - failing(sorted[k]!.proposed, k)) : n;
    }, 0);
    const spread = (g: BarGroup): BarGroup[] => [g, ...[1, 2].flatMap((n) => [...new Set([0.9, 1].map((share) => longs.find((d) => d <= g.dia && (g.count + n) * barArea(d) >= share * groupsArea([g]) - 1e-9)))]
      .flatMap((dia) => (dia ? [{ dia, count: g.count + n }] : [])))];
    const wider = (sa: BeamAdopted): BeamAdopted => {
      const add = (g: BarGroup[], run: BarGroup) => (g.some((x) => x.dia === run.dia) ? g.map((x) => (x.dia === run.dia ? { ...x, count: x.count + 2 } : x)) : [...g, { dia: run.dia, count: 2 }]);
      const face = (x: { top: BarGroup[]; bottom: BarGroup[] }) => ({ top: add(x.top, proposed.top), bottom: add(x.bottom, proposed.bottom) });
      return { ...sa, ...face(sa), at: { start: face(sa.at!.start!), span: face(sa.at!.span!), end: face(sa.at!.end!) } };
    };
    if (!spanAdoptedOf(proposed, bars).some((sa, k) => failing(sa, k) > 0 && failing(wider(sa), k) < failing(sa, k))) return;
    let left = over(proposed, bars);
    for (let guard = 0; left > 0 && guard < 3; guard++) {
      const worst = Math.max(1, worstOf(env)), short = minShortOf(proposed, bars).length, ends = endsShort(bars), fitted = inTwoLayers(proposed, bars);
      let best: { p: LineAdopted; laid: LineBar[]; e: typeof env; n: number; w: number } | null = null;
      for (const bottom of spread(proposed.bottom)) for (const top of spread(proposed.top)) {
        const next: LineAdopted = { ...proposed, bottom, top };
        const laid = layout(next), n = over(next, laid), w = lineWeight(laid);
        if (n >= left || (best && (n > best.n || (n === best.n && w >= best.w - 1e-9)))) continue;
        const e = verify(next, laid);
        if (worstOf(e) > worst + 1e-9 || minShortOf(next, laid).length > short + 1e-9 || endsShort(laid) > ends || (fitted && !inTwoLayers(next, laid))) continue;
        best = { p: next, laid, e, n, w };
      }
      if (!best) break;
      proposed = best.p; iterations++; left = best.n;
    }
    bars = layout(proposed); env = verify(proposed, bars);
  };
  /** The combinations a span's bars do not carry with its stirrups as close as they go: the ones a closer stirrup solves are left to that step. */
  const shortCombos = (k: number, sa: BeamAdopted) => {
    const short = (x: BeamAdopted) => spanRowOf(k, x).combos?.rows.filter((q) => !q.ok).map((q) => q.combo) ?? [];
    return short(sa).length ? short(closed(sa)) : [];
  };
  const closed = (sa: BeamAdopted): BeamAdopted => ({ ...sa, stirrups: { ...sa.stirrups, spacing: Math.min(sa.stirrups.spacing, tieFloorOf(given)) } });
  /** Whether a combination the line is short of pulls it. */
  const pulledShort = () => spanAdoptedOf(proposed, bars).some((sa, k) => {
    const failing = new Set(shortCombos(k, sa));
    return spans[k]!.row.demand.combos.some((x) => failing.has(x.combo) && [x.nStart, x.nSpan, x.nEnd, ...(x.stations ?? []).map((p) => p.n)].some((n) => n < -1e-6));
  });
  /** A span short only of one combination, that bends it a little less than the governing one but pulls it more: one bar more in the span, over a support or in the bottom run, the lightest that carries it. */
  const carryCombos = () => {
    const failing = (p: LineAdopted, laid: LineBar[]) => spanAdoptedOf(p, laid).map((sa, k) => spanRowOf(k, sa).verifications.filter((v) => !v.ok));
    const total = (bad: ReturnType<typeof failing>) => bad.reduce((n, x) => n + x.length, 0);
    for (let guard = 0; guard < 4; guard++) {
      const bad = failing(proposed, bars), ks = bad.flatMap((x, k) => (x.length === 1 && x[0]!.label === 'rcSheets.v.everyCombo' ? [k] : []));
      if (!ks.length) return;
      const at = (list: BarGroup[], k: number) => list.map((g, i) => (i === k ? oneMore(g) : g));
      const tried: LineAdopted[] = [...ks.flatMap((k) => [{ ...proposed, spanBottom: at(proposed.spanBottom, k) }, { ...proposed, supportTop: at(proposed.supportTop, k) }, { ...proposed, supportTop: at(proposed.supportTop, k + 1) }]), { ...proposed, bottom: oneMore(proposed.bottom) }, ...(pulledShort() ? [1, 2].map((n) => ({ ...proposed, top: more(n)(proposed.top) })) : [])];
      const was = { worst: Math.max(1, worstOf(env)), short: minShortOf(proposed, bars).length, ends: endsShort(bars), fitted: inTwoLayers(proposed, bars), n: total(bad) };
      const first = new Map(ks.map((k) => {
        const row = spanRowOf(k, spanAdoptedOf(proposed, bars)[k]!), short = row.combos?.rows.find((x) => !x.ok)?.combo;
        return [k, { ...spans[k]!.row.demand, combos: spans[k]!.row.demand.combos.filter((x) => x.combo === short) }] as const;
      }));
      const eases = (p: LineAdopted, laid: LineBar[]) => spanAdoptedOf(p, laid).some((sa, k) => {
        const demand = first.get(k);
        return !!demand && !!code.spanRow!(demand, given, sa, fmt).combos?.rows.every((x) => x.ok);
      });
      const taken = tried.map((p) => ({ p, w: lineWeight(layout(p)) })).sort((x, y) => x.w - y.w).find(({ p }) => {
        const laid = layout(p);
        if ((was.fitted && !inTwoLayers(p, laid)) || endsShort(laid) > was.ends || minShortOf(p, laid).length > was.short + 1e-9 || worstOf(verify(p, laid)) > was.worst + 1e-9) return false;
        return eases(p, laid) && total(failing(p, laid)) < was.n;
      });
      if (taken) { proposed = taken.p; iterations++; }
      bars = layout(proposed); env = verify(proposed, bars);
      if (!taken) return;
    }
  };
  /** `from` with every bar that hooks in an end column no thicker than anchors there. */
  const anchoring = (from: LineAdopted): LineAdopted => {
    if (![endStart, endEnd].some((e) => !!e && e.kind === 'column' && holds(e))) return from;
    const standard = [...c.diameters].some((d) => d >= 10 && anchorsAtColumns(d, true, true, from));
    const fits = (dia: number) => anchorsAtColumns(dia, true, standard, from);
    const best = [...c.diameters].filter((d) => d >= 10 && fits(d)).sort((p, q) => q - p)[0];
    const shrink = (g: BarGroup | undefined): BarGroup | undefined => {
      if (!g || !best || g.count <= 0 || fits(g.dia)) return g;
      return { dia: best, count: Math.max(2, Math.ceil((g.count * barArea(g.dia)) / barArea(best) - 1e-9)) };
    };
    const next: LineAdopted = JSON.parse(JSON.stringify(from)), last = next.supportTop.length - 1;
    next.bottom = best && !fits(next.bottom.dia) ? inBar(next.bottom, best) : next.bottom; next.top = shrink(next.top)!;
    next.supportTop[0] = shrink(next.supportTop[0])!; next.supportTop[last] = shrink(next.supportTop[last])!;
    for (const k of new Set([0, next.spanBottom.length - 1])) next.spanBottom[k] = shrink(next.spanBottom[k])!;
    if (next.bent?.length) { next.bent[0] = shrink(next.bent[0])!; next.bent[next.bent.length - 1] = shrink(next.bent[next.bent.length - 1])!; }
    return next;
  };
  const combosShort = () => (code.spanRow ? spanAdoptedOf(proposed, bars).reduce((n, sa, k) => n + shortCombos(k, sa).length, 0) : 0);
  const twistedOrPulled = spans.some((s) => torsionShare(s) > 0 || s.row.demand.combos.some((x) => [x.nStart, x.nSpan, x.nEnd].some((n) => n < -1e-6)));
  const areasShort = () => (code.spanRow ? spanAdoptedOf(proposed, bars).reduce((n, sa, k) => n + spanRowOf(k, sa).verifications.filter((v) => !v.ok && AREA_LABELS.has(v.label)).length, 0) : 0);
  /** What the runs leave short: combinations, and for a twisted or pulled line faces under the area their span asks and metres under the minimum, a point as one combination. */
  const runsShort = () => combosShort() + (twistedOrPulled ? areasShort() + 100 * minShortOf(proposed, bars).length : 0);
  /** What else fails in the line as laid out: bars that do not fit, cuts the code does not allow, hooks too long for the depth. */
  const flaws = () => lastCuts.filter((x) => x.legality === 'illegal').length + lastMisfits.length + spanAdoptedOf(proposed, bars).reduce((n, sa, k) => n + (spanRowOf(k, sa).verifications.every((v) => v.ok) ? 0 : spanRowOf(k, closed(sa)).verifications.filter((v) => !v.ok && !RAISED_FOR.has(v.label)).length), 0);
  /** Heavier runs where a combination that pulls the line, or the minimum of a twisted or pulled one, leaves them short and one more bar at a support or in a span does not do. */
  const raiseRuns = () => {
    if (!code.spanRow || !(pulledShort() || runsShort() > combosShort())) return;
    const before = { proposed, bars, env, iterations };
    carryCombos();
    const light = runsShort() < 1e-6;
    ({ proposed, bars, env, iterations } = before);
    bars = layout(proposed); env = verify(proposed, bars);
    if (light) return;
    if (spanAdoptedOf(proposed, bars).some((sa, k) => spanRowOf(k, sa).flexure.some((f) => !f.ok && !((f.nc ?? 0) < -1e-6)))) return;
    for (let guard = 0, short = runsShort(); short > 1e-6 && guard < 6; guard++) {
      const kept = { proposed, bars, env, iterations, allow180, floor };
      const seen = new Set<string>(), ends = endsShort(kept.bars), flawed = flaws();
      let carried = false;
      const raised = (face: 'top' | 'bottom', n: number) => ({ ...kept.floor, [face]: Math.max(kept.floor[face], groupsArea([more(n)(kept.proposed[face])])) });
      const ofSpans = (face: 'top' | 'bottom') => Math.max(kept.floor[face], ...spans.map((x) => groupsArea(x.row.proposed[face])));
      const floors = [raised('top', 1), raised('top', 2), raised('top', 4), raised('top', 6), raised('bottom', 1), raised('bottom', 2), { top: raised('top', 1).top, bottom: raised('bottom', 1).bottom }, { top: ofSpans('top'), bottom: kept.floor.bottom }, { top: ofSpans('top'), bottom: ofSpans('bottom') }];
      const tried = floors.flatMap((asked) => {
        if (carried) return [];
        floor = asked;
        proposed = propose(floor);
        const from = JSON.stringify([proposed, proposedRun?.need]);
        if (seen.has(from)) return [];
        seen.add(from);
        bars = layout(proposed); env = verify(proposed, bars);
        designFrom();
        if (endsShort(bars) > ends || worstOf(env) > Math.max(1, worstOf(kept.env)) + 1e-9 || !fitsFaces(proposed, bars)) return [];
        const left = runsShort();
        return left < short - 1e-6 && flaws() <= flawed ? (carried = left < 1e-6, [{ proposed, floor, left, weight: lineWeight(bars) }]) : [];
      }).sort((x, y) => x.left - y.left || x.weight - y.weight)[0];
      ({ proposed, bars, env, iterations, allow180, floor } = kept);
      if (tried) { ({ proposed, floor } = tried); short = tried.left; iterations++; }
      bars = layout(proposed); env = verify(proposed, bars);
      if (!tried) return;
    }
  };
  const designFrom = () => {
    allow180 = false;
    const unraised = proposed, spent = iterations;
    iterate();
    const thin = anchoring(proposed);
    if (JSON.stringify(thin) !== JSON.stringify(proposed)) {
      const again = (from: LineAdopted) => { proposed = from; bars = layout(proposed); env = verify(proposed, bars); iterate(); };
      const total = iterations;
      again(thin);
      const kept = { proposed, bars, env, iterations }, misfits = lastMisfits.length;
      iterations = spent;
      again(anchoring(unraised));
      const lighter = worstOf(env) <= Math.max(1, worstOf(kept.env)) + 1e-9 && endsShort(bars) <= endsShort(kept.bars) && lastMisfits.length <= misfits && lineWeight(bars) < lineWeight(kept.bars) - 1e-9;
      if (lighter) iterations = Math.max(total, iterations);
      else { ({ proposed, bars, env, iterations } = kept); bars = layout(proposed); }
    }
    const piOk = () => inflectionsOf(env, proposed.bottom).every((x) => x.ld <= x.reach + 1e-6);
    if (!piOk()) {
      const kept = { proposed, bars, env, iterations };
      let found = false;
      for (const dia of [...c.diameters].filter((d) => d >= 10 && d < kept.proposed.bottom.dia).sort((p, q) => q - p)) {
        const next: LineAdopted = JSON.parse(JSON.stringify(kept.proposed));
        next.bottom = inBar(kept.proposed.bottom, dia);
        proposed = next; bars = layout(proposed); env = verify(proposed, bars); iterate();
        if (piOk()) { found = true; break; }
      }
      if (!found) ({ proposed, bars, env, iterations } = kept);
    }
    dropSpare();
    depthTrade();
    if (lastMisfits.length && code.hook180Extension) { allow180 = true; bars = layout(proposed); env = verify(proposed, bars); }
  };
  if (!adopted) {
    designFrom();
    for (let guard = 0; c.seismic && guard < 8; guard++) {
      const more = spanAdoptedOf(proposed, bars).reduce((m, sa, k) => {
        const r = seismicRules.faces(spans[k]!.row.demand, c, sa.stirrups.dia, sa.at!.start!, sa.at!.span!, sa.at!.end!).more;
        return { top: Math.max(m.top, r.top), bottom: Math.max(m.bottom, r.bottom) };
      }, { top: 0, bottom: 0 });
      if (more.top <= 1e-6 && more.bottom <= 1e-6) break;
      floor = {
        top: more.top > 1e-6 ? Math.max(floor.top, groupsArea([proposed.top]) + more.top) : floor.top,
        bottom: more.bottom > 1e-6 ? Math.max(floor.bottom, groupsArea([proposed.bottom]) + more.bottom) : floor.bottom,
      };
      iterations++;
      proposed = propose(floor); bars = layout(proposed); env = verify(proposed, bars);
      designFrom();
    }
    for (let guard = 0; code.spanRow && guard < 4; guard++) {
      const more = compressionShort(spanAdoptedOf(proposed, bars));
      if (more.top <= 1e-6 && more.bottom <= 1e-6) break;
      floor = { top: Math.max(floor.top, more.top), bottom: Math.max(floor.bottom, more.bottom) };
      iterations++;
      proposed = propose(floor); bars = layout(proposed); env = verify(proposed, bars);
      designFrom();
    }
    for (let guard = 0; code.spanRow && guard < 4; guard++) {
      const more = minimumShort(spanAdoptedOf(proposed, bars));
      if (more.top <= 1e-6 && more.bottom <= 1e-6) break;
      floor = { top: Math.max(floor.top, more.top), bottom: Math.max(floor.bottom, more.bottom) };
      iterations++;
      proposed = propose(floor); bars = layout(proposed); env = verify(proposed, bars);
      designFrom();
    }
    raiseRuns();
    for (let guard = 0; code.spanRow && guard < 6; guard++) {
      const sa = spanAdoptedOf(proposed, bars);
      const next: LineAdopted = JSON.parse(JSON.stringify(proposed));
      const raised = new Set<string>();
      spans.forEach((_, k) => {
        for (const f of spanRowOf(k, sa[k]!).flexure) {
          if (!(f.mu > 1e-6) || f.ok || !f.ductile) continue;
          const at = f.sign === 'pos' ? `b${k}` : f.section === 'start' ? `t${k}` : f.section === 'end' ? `t${k + 1}` : 'run';
          if (raised.has(at)) continue;
          raised.add(at);
          if (at === 'run') next.top = oneMore(next.top);
          else if (f.sign === 'pos') next.spanBottom[k] = oneMore(next.spanBottom[k]!);
          else { const j = Number(at.slice(1)); next.supportTop[j] = oneMore(next.supportTop[j]!); }
        }
      });
      if (!raised.size) break;
      proposed = next; bars = layout(proposed); env = verify(proposed, bars); iterations++;
    }
    for (let guard = 0; code.spanRow && guard < 12; guard++) {
      const sa = spanAdoptedOf(proposed, bars);
      const next: LineAdopted = JSON.parse(JSON.stringify(proposed));
      const raised = new Set<string>();
      const nearEnd = (x: number, L: number) => Math.min(x, L - x) < L / 6;
      if (spans.some((s, k) => (spanRowOf(k, sa[k]!).wide ?? []).some((w) => !w.run && w.face === 'bottom' && nearEnd(w.x, s.L) && groupsArea([proposed.spanBottom[k]!]) > 0))) {
        const run = { ...floor, bottom: Math.max(floor.bottom, groupsArea([oneMore(proposed.bottom)])) }, tried = propose(run), laid = layout(tried);
        if (fitsFaces(tried, laid)) {
          floor = run; proposed = tried; bars = laid; env = verify(proposed, bars); iterations++;
          designFrom();
          continue;
        }
      }
      spans.forEach((s, k) => {
        for (const w of spanRowOf(k, sa[k]!).wide ?? []) {
          const at = w.run ? `run-${w.face}` : w.face === 'bottom' ? `b${k}` : Math.abs(w.x - s.L / 2) < s.L / 6 ? 'run' : `t${w.x < s.L / 2 ? k : k + 1}`;
          if (raised.has(at)) continue;
          raised.add(at);
          if (at === 'run' || at === 'run-top') next.top = oneMore(next.top);
          else if (at === 'run-bottom') next.bottom = oneMore(next.bottom);
          else if (w.face === 'bottom') next.spanBottom[k] = oneMore(next.spanBottom[k]!);
          else { const j = Number(at.slice(1)); next.supportTop[j] = oneMore(next.supportTop[j]!); }
        }
      });
      if (!raised.size) break;
      const nextBars = layout(next);
      if (fitsFaces(proposed, bars) && !fitsFaces(next, nextBars)) { bars = layout(proposed); break; }
      proposed = next; bars = nextBars; env = verify(proposed, bars); iterations++;
    }
    if (code.spanRow) {
      const score = (p: LineAdopted) => {
        const laid = layout(p), e = verify(p, laid), sa = spanAdoptedOf(p, laid);
        return { p, laid, e, ends: endsShort(laid), bad: spans.filter((_, k) => spanRowOf(k, sa[k]!).status === 'fail').length, worst: worstOf(e), short: minShortOf(p, laid).length };
      };
      const now = score(proposed);
      if (now.bad > 0 || now.worst > 1 + 1e-6) {
        proposedRun = null;
        const alt = fromSpans(proposed), thin = anchoring(alt);
        const better = [alt, ...(JSON.stringify(thin) === JSON.stringify(alt) ? [] : [thin])].map(score)
          .filter((x) => x.worst <= Math.max(1 + 1e-6, now.worst) && x.short <= now.short + 1e-9 && x.ends <= now.ends && (x.bad < now.bad || (x.bad === now.bad && now.worst > 1 + 1e-6 && x.worst < now.worst - 1e-6)))
          .sort((x, y) => x.bad - y.bad || lineWeight(x.laid) - lineWeight(y.laid))[0];
        if (better) { proposed = better.p; iterations++; }
        bars = layout(proposed); env = verify(proposed, bars);
      }
    }
    for (let guard = 0; c.seismic && guard < 8; guard++) {
      const more = spanAdoptedOf(proposed, bars).reduce((m, sa, k) => {
        const r = seismicRules.faces(spans[k]!.row.demand, c, sa.stirrups.dia, sa.at!.start!, sa.at!.span!, sa.at!.end!).more;
        return { top: Math.max(m.top, r.top), bottom: Math.max(m.bottom, r.bottom) };
      }, { top: 0, bottom: 0 });
      if (more.top <= 1e-6 && more.bottom <= 1e-6) break;
      const runs = (g: BarGroup, area: number): BarGroup => (area > 1e-6 ? { ...g, count: g.count + Math.ceil(area / barArea(g.dia) - 1e-9) } : g);
      proposed = { ...proposed, top: runs(proposed.top, more.top), bottom: runs(proposed.bottom, more.bottom) };
      bars = layout(proposed); env = verify(proposed, bars); iterations++;
    }
  }
  joinTops = true;
  if (!adopted) {
    const held = worstOf(env) <= 1 + 1e-6;
    unify();
    if (held && worstOf(env) > 1 + 1e-6) iterate();
    if (code.spanRow) { spreadRuns(); carryCombos(); raiseRuns(); }
  }
  const a = adopted ?? proposed;
  const adoptedBentNotes = (): LineLayout['bentNotes'] => {
    if (!c.bentBars) return [];
    if (c.seismic) return [{ reason: code.seismic ? 'seismic21' : 'seismic', clause: code.text.clause.seismicBent ?? '' }];
    return a.bent?.some((g) => g.count > 0) ? [] : [{ reason: 'adopted' }];
  };
  if (adopted) { allow180 = true; bars = layout(a); env = verify(a, bars); }
  const nearest = (x: number) => env.reduce((b, e) => (Math.abs(e.xl - x) < Math.abs(b.xl - x) ? e : b), env[0]!);
  const classA = (b: LineBar) => !c.seismic && !perimeter && env.length > 0 && b.kind === 'continuous' && lastSplices.filter((sp) => sp.mark === b.mark).every((sp) => {
    if (sp.bars * 2 > b.bars.count) return false;
    const over = env.filter((e) => Math.abs(e.xl - sp.x) <= sp.length / 2 + 1e-9);
    return (over.length ? over : [nearest(sp.x)]).every((e) => {
      const m = b.face === 'bottom' ? e.pos : e.neg, cap = b.face === 'bottom' ? e.phiPos : e.phiNeg;
      return m <= 1e-6 || cap >= 2 * m - 1e-6;
    });
  });
  bars = bars.map((b) => {
    if (!b.shape.laps || !classA(b)) return b;
    const lapA = placedLap(a, bars, b, lastSplices.filter(sp => sp.mark === b.mark).map(sp => ({ from: sp.x - sp.length / 2, to: sp.x + sp.length / 2 })), 'A');
    const shape = { ...b.shape, laps: { count: b.shape.laps.count, length: lapA } };
    lastSplices = lastSplices.map((sp) => (sp.mark === b.mark ? { ...sp, length: lapA, spliceClass: 'A' as const } : sp));
    return { ...b, shape, length: developedLength(shape), weight: shapeWeight(shape, b.bars.count) };
  });
  const hangers: LineLayout['hangers'] = ([[endStart, 0, true, 'start'], [endEnd, spans.length - 1, false, 'end']] as const).flatMap(([e, k, atStart, end]) => {
    if (e?.kind !== 'beam' || !spans[k]) return [];
    const vu = endShear(k, atStart), area = hangerArea(vu, c.mat.fy), st = a.stirrups?.[k] ?? spans[k]!.row.proposed.stirrups;
    return area > 0 ? [{ end, vu, area, count: Math.max(1, Math.ceil(area / (Math.max(2, st.legs) * barArea(st.dia)) - 1e-9)), stirrups: st }] : [];
  });

  const initialHoops = a.stirrups?.map(st => ({ ...st }));
  const spanAdopted: BeamAdopted[] = spanAdoptedOf(a, bars);
  /** Where the line ends at a column that stops there, a frame corner (FIUBA §16.1): the top bars' bend against the lever arm, and their ratio. */
  const knees = ([[endStart, 0, 'start'], [endEnd, spans.length - 1, 'end']] as const).flatMap(([e, k, sec]) => {
    const s = spans[k], top = spanAdopted[k]?.at?.[sec]?.top.filter((g) => g.count > 0) ?? [];
    if (e?.kind !== 'column' || !e.corner || !s || !top.length) return [];
    const dia = Math.max(...top.map((g) => g.dia));
    return [{ end: sec, dia, D: mandrelOf(dia), jd: 0.8 * s.d, rho: (groupsArea(top) * 1e-4) / (s.b * s.d) }];
  });

  const quakeShear = new Map<number, NonNullable<LineLayout['capacityShear']>[number]>();
  const seismicZones = (k: number): LineLayout['zones'] | null => {
    if (!c.seismic) return null;
    const s = spans[k]!, sa = spanAdopted[k]!, st = sa.stirrups;
    const faceL = Math.min(line[k] ?? 0, s.L / 2), faceR = Math.max(faceL, s.L - (line[k + 1] ?? 0));
    const first = seismicRules.first(c);
    const seisOf = (x: Stirrups) => seismicRules.hoops(s.row.demand, c, { ...sa, stirrups: x }, (sec) => sa.at![sec]!, fmt);
    const holds = (r: ReturnType<typeof seisOf>) => r.checks.every((v) => (v.label !== 'rcSheets.v.seisBeamVe' && v.label !== 'rcSheets.v.seisBeamHoops') || v.ok);
    const floor = tieFloorOf(c);
    let end = st, seis = seisOf(end);
    for (let guard = 0; !adopted && !holds(seis) && guard < 24; guard++) {
      const closer = Math.max(floor, roundDown(Math.min(end.spacing - 0.025, seis.sZone)));
      const thicker = nextTie(c, end.dia);
      if (closer < end.spacing - 1e-9) end = { ...end, spacing: closer };
      else if (thicker) end = { ...end, dia: thicker };
      else if (!seis.veCapped && end.legs + 2 <= Math.max(2, sa.bottom[0]?.count ?? 0)) end = { ...end, legs: end.legs + 2 };
      else break;
      seis = seisOf(end);
    }
    if (Number.isFinite(seis.ve)) quakeShear.set(k, { span: k, from: s.x0 + faceL, to: s.x0 + faceR, ve: seis.ve, vg: seis.vg });
    const zone = Math.min(2 * s.h, (faceR - faceL) / 2);
    const vMid = seis.ve - seis.vg + seis.vg * Math.max(0, 1 - (2 * zone) / seis.ln);
    const perLeg = s.row.req.stirrupPerLeg;
    let mid = { ...end, spacing: Math.max(end.spacing, roundDown(Math.min(s.row.req.sMax, s.d / 2, perLeg > 0 ? barArea(end.dia) / perLeg : Infinity))) };
    const inSpan = lastSplices.filter(sp => sp.x + sp.length / 2 > s.x0 + faceL && sp.x - sp.length / 2 < s.x0 + faceR);
    if (inSpan.length) {
      const limit = Math.min(...inSpan.map(sp => seismicRules.lapHoops(c, s.h - faceLayout(sectionCage(a, bars, k, sp.x)[sp.face], s.b, c.cover, end.dia).centroidFromFace)));
      mid.spacing = Math.min(mid.spacing, adopted ? Math.max(st.spacing, roundDown(limit)) : Math.max(floor, roundDown(limit)));
    }
    const nMid = axialOver(s, faceL + zone, faceR - zone);
    while (mid.spacing > end.spacing + 1e-9 && (seismicRules.middle?.(s.row.demand, c, { stirrups: mid }, (sec) => sa.at![sec]!) ?? code.shear(c, shearQuery(s, [a.bottom], [a.top], mid.dia, false, nMid), mid).design) < vMid - 1e-6) mid = { ...mid, spacing: Math.max(end.spacing, mid.spacing - 0.025) };
    sa.stirrups = end;
    if (!adopted && a.stirrups) a.stirrups[k] = end;
    if (faceR - faceL - 2 * zone < 0.05) return [{ span: k, from: s.x0 + faceL, to: s.x0 + faceR, stirrups: end, first }];
    return [
      { span: k, from: s.x0 + faceL, to: s.x0 + faceL + zone, stirrups: end, first },
      { span: k, from: s.x0 + faceL + zone, to: s.x0 + faceR - zone, stirrups: mid },
      { span: k, from: s.x0 + faceR - zone, to: s.x0 + faceR, stirrups: end, first, fromEnd: true },
    ];
  };

  const actualCut = (cut: LineLayout['cutoffs'][number], k: number, st: Stirrups) => {
    const s = spans[k]!, bar = bars.find(b => b.mark === cut.mark)!;
    const local = (x: number) => sectionCage(a, bars.filter(b => b !== bar), k, s.x0 + x);
    return certifyCut(a, st, local, k, cut.x - s.x0, cut.face, bar.bars.dia, Math.abs(cut.x - bar.to) < Math.abs(cut.x - bar.from));
  };
  const withLapHoops = (zones: LineLayout['zones']): LineLayout['zones'] => (!code.lapHoops || !lastSplices.length ? zones : zones.flatMap((z) => {
    const laps = lastSplices.map((p) => ({ from: p.x - p.length / 2, to: p.x + p.length / 2, s: roundDown(code.lapHoops!(spans[z.span]!.h, p.length)) }))
      .filter((l) => l.s < z.stirrups.spacing - 1e-9 && l.to > z.from + 1e-6 && l.from < z.to - 1e-6);
    if (!laps.length) return [z];
    const cuts = [...new Set([z.from, z.to, ...laps.flatMap((l) => [Math.max(z.from, l.from), Math.min(z.to, l.to)])])].sort((p, q) => p - q);
    return cuts.slice(1).map((to, i) => {
      const from = cuts[i]!, over = laps.filter((l) => l.from < to - 1e-9 && l.to > from + 1e-9);
      return { ...z, from, to, stirrups: { ...z.stirrups, spacing: Math.min(z.stirrups.spacing, ...over.map((l) => l.s)) } };
    });
  }));
  const zonesOf = (): LineLayout['zones'] => withLapHoops(spans.flatMap((s, k) => {
    const seismicZone = seismicZones(k);
    if (seismicZone) return seismicZone;
    const st = a.stirrups?.[k] ?? s.row.proposed.stirrups;
    const env1 = s.row.demand.env ?? [];
    const faceL = Math.min(line[k] ?? 0, s.L / 2), faceR = Math.max(faceL, s.L - (line[k + 1] ?? 0));
    const whole = [{ span: k, from: s.x0 + faceL, to: s.x0 + faceR, stirrups: st }];
    const row1 = code.stirrupMax(c, s.b, s.d, st.dia);
    const sWide = roundDown(Math.min(row1, s.row.req.sMax > 0 ? Math.max(s.row.req.sMax, st.spacing) : row1));
    const extra = lastCuts.some((x) => x.legality === 'extraStirrups' && x.x >= s.x0 - 1e-6 && x.x <= s.x0 + s.L + 1e-6);
    const tLimit = s.row.req.torsionNeglected ? Infinity : s.row.req.tuNeglect;
    if (extra || tLimit === undefined || sWide <= st.spacing + 1e-9 || !env1.length) return whole;
    const phiVnMid = (e: (typeof env1)[number]) => code.shear(c, shearQuery(s, [a.bottom], [a.top], st.dia, false, e.nV ?? 0), { ...st, spacing: sWide }).design;
    const needs = (e: (typeof env1)[number]) => e.v > phiVnMid(e) + 1e-6 || (e.t ?? Infinity) > tLimit + 1e-6;
    const need = env1.filter(needs);
    const left = need.filter((e) => e.x < s.L / 2), right = need.filter((e) => e.x >= s.L / 2);
    const [hoopsL, hoopsR] = code.endZone?.(s.row.demand) ?? [0, 0];
    const xa = Math.max(faceL + hoopsL, left.length ? step(Math.max(faceL, ...left.map((e) => e.x)) + 0.05) : 0);
    const xb = Math.min(faceR - hoopsR, right.length ? s.L - step(s.L - Math.min(faceR, ...right.map((e) => e.x)) + 0.05) : s.L);
    if (xa >= xb - 0.1 || !env1.some((e) => e.x > xa && e.x < xb && !needs(e))) return whole;
    const placed = Math.min(s.d, ...env1.filter((e) => e.x >= xa - 1e-6 && e.x <= xb + 1e-6).flatMap((e) => {
      const cage = sectionCage(a, bars, k, e.x);
      return [...(e.pos > 1e-6 ? [cage.bottom] : []), ...(e.neg > 1e-6 ? [cage.top] : [])].map((g) => s.h - faceLayout(g, s.b, c.cover, st.dia).centroidFromFace);
    }));
    const sMid = Math.min(sWide, roundDown(code.stirrupMax(c, s.b, placed, st.dia)));
    if (sMid <= st.spacing + 1e-9) return whole;
    if (lastCuts.some(cut => cut.x >= s.x0 + xa && cut.x <= s.x0 + xb && !actualCut(cut, k, { ...st, spacing: sMid }).ok)) return whole;
    return [
      ...(xa > faceL + 1e-6 ? [{ span: k, from: s.x0 + faceL, to: s.x0 + xa, stirrups: st }] : []),
      { span: k, from: s.x0 + xa, to: s.x0 + xb, stirrups: { ...st, spacing: sMid } },
      ...(xb < faceR - 1e-6 ? [{ span: k, from: s.x0 + xb, to: s.x0 + faceR, stirrups: st }] : []),
    ];
  }));

  /** Where each span's row reads its shear: d from a support face, from the face where it frames into a beam (§9.4.3.2). */
  const shearWindow = (s: Span): [number, number] => {
    const d = s.row.demand, f = d.faces;
    if (!f) return [0, s.L];
    return [d.ends?.start.kind === 'beam' ? f.start : Math.min(f.start + f.shearAt, s.L / 2), d.ends?.end.kind === 'beam' ? s.L - f.end : Math.max(s.L - f.end - f.shearAt, s.L / 2)];
  };
  const shearAlong = (zones: LineLayout['zones']) => spans.flatMap((s, k) => (s.row.demand.env ?? []).map((e) => {
    const xl = s.x0 + e.x;
    const zi = zones.reduce((best, z, i) => (z.span !== k ? best : best < 0 || Math.max(0, z.from - xl, xl - z.to) < Math.max(0, zones[best]!.from - xl, xl - zones[best]!.to) ? i : best), -1);
    const z = zones[zi];
    const at = (face: 'top' | 'bottom'): BarGroup[] => {
      const by = new Map<number, number>();
      for (const b of actingAt(bars, face, xl, 1e-6)) by.set(b.bars.dia, (by.get(b.bars.dia) ?? 0) + b.bars.count);
      return [...by].sort((p, q) => q[0] - p[0]).map(([dia, count]) => ({ dia, count }));
    };
    const tension = e.neg > e.pos ? 'top' : 'bottom';
    const phiVn = z ? code.shear(c, shearQuery(s, at(tension), at(tension === 'top' ? 'bottom' : 'top'), z.stirrups.dia, false, e.nV ?? 0), z.stirrups).design : 0;
    const [w0, w1] = shearWindow(s);
    return { x: xl, v: e.v, vPos: e.vPos ?? e.v, vNeg: e.vNeg ?? e.v, phiVn, checked: e.x >= w0 - 1e-6 && e.x <= w1 + 1e-6, span: k };
  }));
  let zones = zonesOf(), along = shearAlong(zones);
  for (let guard = 0; !adopted && guard < 16; guard++) {
    const short = new Set(along.filter((x) => x.checked && x.v > x.phiVn + 1e-6).map((x) => x.span));
    let moved = false;
    for (const k of short) {
      const more = a.stirrups?.[k] ? moreStirrup(a.stirrups[k]!, c, 0.15) : null;
      if (!more) continue;
      a.stirrups![k] = more; spanAdopted[k]!.stirrups = more; moved = true;
    }
    if (!moved) break;
    zones = zonesOf(); along = shearAlong(zones);
  }
  /** Whether other stirrups clear the worst combination of a span that fails in nothing else, read without the others. Alone it is never worse than beside them, whose torsion takes bars from it. */
  const clearsWorst = (k: number, sa: BeamAdopted): ((st: Stirrups) => boolean) | null => {
    const row = spanRowOf(k, sa), failed = row.verifications.filter((v) => !v.ok && !SECTION_103.has(v.label)), demand = spans[k]!.row.demand;
    if (failed.length !== 1 || failed[0]!.label !== 'rcSheets.v.everyCombo' || !row.combos) return null;
    const worst = row.combos.rows.reduce((w, x) => (x.ratio > w.ratio ? x : w)), alone = { ...demand, combos: demand.combos.filter((x) => x.combo === worst.combo) };
    return (st) => code.spanRow!(alone, given, { ...sa, stirrups: st }, fmt).combos?.rows.every((x) => x.ok) ?? true;
  };
  /** Closer stirrups in every span whose own checks ask for them with the line's bars. */
  const tighten = () => {
    if (adopted || !code.spanRow || !a.stirrups) return;
    const failing = (k: number, st: Stirrups) => spanRowOf(k, { ...spanAdopted[k]!, stirrups: st }).verifications.filter((v) => !v.ok && !SECTION_103.has(v.label)).length;
    let moved = false;
    spans.forEach((_, k) => {
      let best = a.stirrups![k]!, least = failing(k, best), st = best;
      const clears = least > 0 ? clearsWorst(k, { ...spanAdopted[k]!, stirrups: best }) : null;
      for (let guard = 0; least > 0 && guard < 12; guard++) {
        const more = moreStirrup(st, c, 0.15);
        if (!more) break;
        st = more;
        if (clears && !clears(st)) continue;
        const n = failing(k, st);
        if (n < least) { best = st; least = n; }
      }
      if (best !== a.stirrups![k]) { a.stirrups![k] = best; spanAdopted[k]!.stirrups = best; moved = true; }
    });
    if (moved) { zones = zonesOf(); along = shearAlong(zones); }
  };
  tighten();
  if (!adopted && c.course && a.stirrups) {
    const used = [...new Set(a.stirrups.map((st) => st.dia))].sort((p, q) => p - q);
    const most = critOf(c).beamStirrupDiameters;
    if (used.length > most) {
      const least = used[used.length - most]!;
      a.stirrups = a.stirrups.map((st) => (st.dia < least ? { ...st, dia: least } : st));
      spanAdopted.forEach((sa, k) => { sa.stirrups = a.stirrups![k]!; });
      zones = zonesOf(); along = shearAlong(zones);
    }
  }
  if (!adopted && a.stirrups && new Set(a.stirrups.map((st) => st.dia)).size > 1) {
    const dia = Math.max(...a.stirrups.map((st) => st.dia));
    a.stirrups = a.stirrups.map((st) => ({ ...st, dia }));
    spanAdopted.forEach((sa, k) => { sa.stirrups = a.stirrups![k]!; });
    zones = zonesOf(); along = shearAlong(zones);
    tighten();
  }
  if (!adopted && initialHoops?.some((st, k) => {
    const final = a.stirrups![k]!;
    return final.dia !== st.dia || final.spacing !== st.spacing || final.legs !== st.legs;
  })) {
    const failing = (l: LineLayout) => [l.verifications, ...(code.spanRow ? l.spanAdopted.map((sa, k) => spanRowOf(k, sa).verifications) : [])].reduce((n, vs) => n + vs.filter((v) => !v.ok).length, 0);
    const checked = beamLine(rows, given, a, fmt, code);
    if (!settled && failing(checked) > 0) {
      const anew = beamLine(sorted.map((r, k) => ({ ...r, proposed: { ...r.proposed, stirrups: a.stirrups![k]! } })), given, undefined, fmt, code, true);
      if (failing(anew) < failing(checked)) return anew;
    }
    for (const group of checked.steps) for (const step of group.steps) {
      if (step.label === 'rcSheets.s.iterations') step.value = String(iterations);
    }
    return { ...checked, proposed: a, isAdopted: false, iterations, bentNotes };
  }
  const shear = along.map(({ span: _span, ...x }) => x);
  const worstShear = shear.filter((x) => x.checked).reduce<(typeof shear)[number] | undefined>((w, x) => (!w || ratioOf(x.v, x.phiVn) > ratioOf(w.v, w.phiVn) ? x : w), undefined);
  const inflections = inflectionsOf(env, a.bottom);
  const endAnchors = ([[endStart, xFrom, 0], [endEnd, xTo, 1]] as const).flatMap(([e, xe, i]) => {
    if (!e || e.kind !== 'column' || !holds(e)) return [];
    const room = columnRoom(e, i === 0 ? 0 : spans.length - 1);
    const reaching = bars.filter((b) => (i === 0 ? b.from <= xe + 1e-6 : b.to >= xe - 1e-6));
    return reaching.map((b) => ({ dia: b.bars.dia, ldh: anchorNeedOf(b, i), room: anchorReachOf(b, i, room), along: b.anchor?.[i] ?? null }));
  });
  /** Each hook at an end the line rests on: the room from the support face to the hook against ldh, and whether the bars there carry the face's moment with what they develop in it. */
  const hookEnds = bars.flatMap((b) => ([0, 1] as const).filter((i) => b.hooks[i]).flatMap((i) => {
    const e = i === 0 ? endStart : endEnd;
    if (!e || e.kind === 'free') return [];
    const room = anchorReachOf(b, i, i === 0 ? faceS - b.from : b.to - faceE);
    const sign = b.face === 'top' || b.kind === 'bent' ? 'neg' : 'pos';
    const held = env.filter((p) => (i === 0 ? p.xl <= faceS + 1e-6 : p.xl >= faceE - 1e-6)).every((p) => (sign === 'pos' ? p.pos <= p.phiPos + 1e-6 : p.neg <= p.phiNeg + 1e-6));
    return [{ mark: b.mark, end: i, dia: b.bars.dia, ldh: anchorNeedOf(b, i), room, held }];
  }));
  const shortHook = hookEnds.filter((x) => x.ldh > x.room + 1e-6).reduce<(typeof hookEnds)[number] | undefined>((w, x) => (!w || x.ldh / Math.max(x.room, 1e-6) > w.ldh / Math.max(w.room, 1e-6) ? x : w), undefined);
  const dias = [...new Set(bars.map((b) => b.bars.dia))].sort((p, q) => p - q);
  const anchorage = dias.map((dia) => {
    const ld = dev(c, dia, false, hMax), ldTop = dev(c, dia, true, hMax);
    const read = bars.flatMap((b) => (b.bars.dia === dia ? b.hookNeed ?? [] : [])).filter((x) => x !== null);
    return { dia, ld, ldTop, ldh: read.length ? Math.max(...read) : code.hooked(c, dia), lap: lapOf(c, dia, true, hMax) };
  });
  const splices = lastSplices;
  for (const cut of lastCuts) {
    const touching = zones.filter(z => cut.x >= z.from - 1e-6 && cut.x <= z.to + 1e-6);
    const results = touching.map(z => actualCut(cut, z.span, z.stirrups));
    const rank: CutoffLegality[] = ['notInTension', 'lowShear', 'doubleArea', 'extraStirrups', 'illegal'];
    cut.legality = results.length && results.every(r => r.ok) ? results.reduce((worst, r) => rank.indexOf(r.legality) > rank.indexOf(worst) ? r.legality : worst, 'notInTension' as CutoffLegality) : 'illegal';
  }
  const seismicLapFits = !c.seismic || splices.every(sp => {
    const lo = sp.x - sp.length / 2, hi = sp.x + sp.length / 2;
    return spans.some((s, k) => {
      if (sp.x < s.x0 + line[k]! + 2 * s.h + sp.length / 2 - 1e-9 || sp.x > s.x0 + s.L - line[k + 1]! - 2 * s.h - sp.length / 2 + 1e-9) return false;
      const covering = zones.filter(z => z.span === k && z.to > lo + 1e-9 && z.from < hi - 1e-9);
      return covering.length > 0 && covering.every(z => {
        const cage = sectionCage(a, bars, k, sp.x);
        const depth = s.h - faceLayout(cage[sp.face], s.b, c.cover, z.stirrups.dia).centroidFromFace;
        return z.stirrups.spacing <= seismicRules.lapHoops(c, depth) + 1e-9;
      });
    });
  });
  const worstPi = inflections.reduce<(typeof inflections)[number] | undefined>((w, x) => (!w || x.ld / x.reach > w.ld / w.reach ? x : w), undefined);
  const runNeed = bottomRunNeed();
  const integrityTop = Math.max(2 * barArea(a.top.dia), negMax / 6);

  const worst = env.reduce((w, e) => Math.max(w, ratioOf(e.pos, e.phiPos), ratioOf(e.neg, e.phiNeg)), 0);
  const lineSteel = steelOf(a, bars);
  const hookOk = hookEnds.every((x) => x.ldh <= x.room + 1e-6 || x.held);
  const uniformFaces = spans.every((s, k) => s.h === hMax && spanAdopted[k]!.stirrups.dia === spanAdopted[0]!.stirrups.dia);
  const fitOk = uniformFaces && spans.every((s, k) => {
    const sd = spanAdopted[k]!.stirrups.dia;
    const bounds = [...new Set([s.x0, s.x0 + s.L, ...bars.flatMap(b => b.runs.flatMap(r => [r.from, r.to])),
      ...splices.flatMap(sp => [sp.x - sp.length / 2, sp.x + sp.length / 2])])].filter(x => x >= s.x0 && x <= s.x0 + s.L).sort((l, r) => l - r);
    return [...bounds, ...bounds.slice(1).map((x, i) => (x + bounds[i]!) / 2)].every(x => {
      const cage = sectionCage(a, bars, k, x);
      for (const lap of splices) if (Math.abs(x - lap.x) <= lap.length / 2) {
        const bar = bars.find(b => b.mark === lap.mark)!;
        cage[lap.face].push({ count: lap.bars, dia: bar.bars.dia });
      }
      const depths = (groups: BarGroup[]) => faceBars(groups, s.b, c.cover, sd)
        .reduce((deep, p) => p.depth + p.dia / 2000 > deep.edge ? { edge: p.depth + p.dia / 2000, dia: p.dia } : deep, { edge: 0, dia: 0 });
      const top = depths(cage.top), bottom = depths(cage.bottom);
      return faceLayout(cage.top, s.b, c.cover, sd).fits && faceLayout(cage.bottom, s.b, c.cover, sd).fits &&
        s.h - top.edge - bottom.edge >= layerClearBetween('2025', top.dia, bottom.dia) - 1e-12;
    });
  });
  const missingStations = spans.filter((s, k) => {
    const points = s.row.demand.env ?? [];
    return !!s.row.demand.missing?.length || !points.some(p => Math.abs(p.x) <= 1e-6) || !points.some(p => Math.abs(p.x - s.L) <= 1e-6) || !along.some(p => p.span === k && p.checked);
  });
  const cutRule = c.seismic?.inpres ? `${code.text.formula.cut}; INPRES-CIRSOC 103-II 2.2.9.3: x(Mo,i → Mn,j) + 1.3·d ≥ c + ld + d` : code.text.formula.cut;
  const seismicStrength = c.seismic ? spanAdopted.map((sa, k) => seismicRules.faces(spans[k]!.row.demand, c, sa.stirrups.dia, sa.at!.start!, sa.at!.span!, sa.at!.end!)) : [];
  const verifications: CheckLine[] = [
    ...(seismicStrength.length ? [
      check('rcSheets.v.seisBeamQuarter', seismicStrength.every(r => r.quarterOk), { clause: seismicRules.share(c).clause }),
      check(seismicRules.share(c).label, seismicStrength.every(r => r.halfOk), { clause: seismicRules.share(c).clause }),
    ] : []),
    ...(missingStations.length ? [check('rcSheets.v.lineStations', false, { demand: missingStations.map(s => s.row.name).join(', ') })] : []),
    check('rcSheets.v.lineEnvelope', !impossible && !missingStations.length && worst <= 1 + 1e-6, { clause: code.text.clause.envelope, ratio: impossible ? Infinity : worst }),
    ...((sh) => (sh ? [check('rcSheets.v.lineMinimum', false, { clause: code.text.clause.minimum ?? code.text.clause.envelope, demand: `${sh.face === 'bottom' ? '↓' : '↑'} ${fmt(sh.need)} cm² (x = ${fmt(sh.x)} m)`, capacity: `${fmt(sh.provided)} cm²`, ratio: sh.need / Math.max(1e-9, sh.provided) })] : [check('rcSheets.v.lineMinimum', true, { clause: code.text.clause.minimum ?? code.text.clause.envelope })]))(shortestOf(lineSteel)),
    check('rcSheets.v.lineBottomRun', groupsArea([a.bottom]) >= runNeed - 1e-6 && a.bottom.count >= 2, { clause: code.text.clause.bottomRun, demand: `≥ ${fmt(runNeed)} cm²`, capacity: `${fmt(groupsArea([a.bottom]))} cm²`, ratio: runNeed / Math.max(1e-9, groupsArea([a.bottom])) }),
    ...(perimeter ? [check('rcSheets.v.lineIntegrity', groupsArea([a.top]) >= integrityTop - 1e-6 && a.top.count >= 2 && a.bottom.count >= 2, { clause: code.text.clause.integrity, demand: `↑ ≥ ${fmt(integrityTop)} cm²`, capacity: `${fmt(groupsArea([a.top]))} cm²` })] : []),
    ...(worstPi ? [check('rcSheets.v.lineInflectionLd', worstPi.ld <= worstPi.reach + 1e-6, { clause: code.text.clause.inflection, demand: `ld Ø${a.bottom.dia} = ${fmt(worstPi.ld * 100, 0)} cm`, capacity: `Mn/Vu + ℓa = ${fmt(worstPi.reach * 100, 0)} cm (x = ${fmt(worstPi.x)} m)`, ratio: worstPi.ld / Math.max(1e-9, worstPi.reach) })] : []),
    ...(hangers.length ? [check('rcSheets.v.lineHangers', false, { clause: '—', capacity: hangers.map((h) => `${h.end === 'start' ? '←' : '→'} Vu = ${fmt(h.vu)} kN: ${fmt(h.area)} cm² · ${h.count} × ${stirrupsLabel(h.stirrups).replace(/ c\/\d+$/, '')}`).join(' · ') })] : []),
    ...(lastCuts.some(cut => cut.legality === 'illegal') ? [check('rcSheets.s.lineCutoff', false, { demand: lastCuts.filter(cut => cut.legality === 'illegal').map(cut => cut.mark).join(', ') })] : []),
    ...((w) => (w ? [check('rcSheets.v.lineOwnCut', w.placed >= w.needed - 1e-6, {
      clause: cutRule, demand: `${w.mark} (x = ${fmt(w.x)} m): ≥ ${fmt(w.needed)} m`, capacity: `${fmt(w.placed)} m`, ratio: ratioOf(w.needed, w.placed),
    })] : []))(lastOwn.reduce<OwnCut | undefined>((w, x) => (!w || x.needed - x.placed > w.needed - w.placed ? x : w), undefined)),
    check('rcSheets.v.lineFit', fitOk, { clause: code.text.clause.fit }),
    check('rcSheets.v.lineHooks', hookOk, { clause: code.text.clause.hooks, ...(shortHook ? { demand: `${shortHook.mark} ${shortHook.end === 0 ? '←' : '→'}: ldh Ø${shortHook.dia} = ${fmt(shortHook.ldh * 100, 0)} cm > ${fmt(Math.max(0, shortHook.room) * 100, 0)} cm` } : {}), capacity: anchorage.map((x) => `Ø${x.dia}: ldh ${fmt(x.ldh * 100, 0)} cm`).join(' · ') }),
    ...(worstShear ? [check('rcSheets.v.lineShear', !missingStations.length && ratioOf(worstShear.v, worstShear.phiVn) <= 1 + 1e-6, { clause: code.text.clause.shear, demand: `${fmt(worstShear.v)} kN (x = ${fmt(worstShear.x)} m)`, capacity: `${fmt(worstShear.phiVn)} kN`, ratio: ratioOf(worstShear.v, worstShear.phiVn) })] : []),
    ...(endAnchors.length ? [((worstEnd) => check('rcSheets.v.lineEndAnchor', endAnchors.every((x) => x.ldh <= x.room + 1e-6), {
      clause: c.seismic?.inpres ? '2.2.9.1, 2.2.9.4' : c.seismic && code.jointHooked ? code.text.clause.jointHooks ?? code.text.clause.hooks : !code.alongBar && endAnchors.some((x) => x.along) && code.alongFallback ? code.alongFallback.clause : code.text.clause.hooks,
      demand: `${worstEnd.along && !code.alongBar ? 'ld' : 'ldh'} Ø${worstEnd.dia} = ${fmt(worstEnd.ldh * 100, 0)} cm`,
      capacity: worstEnd.along ? `${fmt(worstEnd.room * 100, 0)} cm (↓ ${fmt(worstEnd.along.tail * 100, 0)} cm)` : `${fmt(worstEnd.room * 100, 0)} cm`, ratio: worstEnd.ldh / Math.max(1e-6, worstEnd.room),
    }))(endAnchors.reduce((w, x) => (x.ldh / x.room > w.ldh / w.room ? x : w)))] : []),
    ...(lastMisfits.length ? [((w) => check('rcSheets.v.lineHookFit', false, {
      clause: code.text.clause.hooks, demand: `${w.mark}: Ø${w.dia} ${fmt(w.leg * 100, 0)} cm`, capacity: `${fmt(w.room * 100, 0)} cm · h ≥ ${fmt(Math.ceil(w.depth * 100 - 1e-9), 0)} cm`, ratio: w.leg / Math.max(1e-6, w.room),
    }))(lastMisfits.reduce((w, x) => (x.leg / x.room > w.leg / w.room ? x : w)))] : []),
    ...(splices.length || lastOverStock.length ? [check('rcSheets.v.lineSplices', !lastOverStock.length && seismicLapFits, { clause: code.text.clause.splices, ...(lastOverStock.length ? { demand: lastOverStock.map((x) => `${x.mark}: ${fmt(x.length)} m > ${fmt(STOCK_LENGTH, 0)} m`).join(' · ') } : {}), capacity: splices.map((sp) => `${sp.mark} ${sp.bars}× ${sp.face === 'top' ? '↑' : '↓'} x = ${fmt(sp.x)} m, ${fmt(sp.length * 100, 0)} cm (${sp.spliceClass})`).join(' · ') || '—' })] : []),
    ...(c.seismic && bars.some((b) => b.kind === 'bent') ? [check(code.seismic ? 'rcSheets.v.lineSeismicBent21' : 'rcSheets.v.lineSeismicBent', false, { clause: code.text.clause.seismicBent, demand: bars.filter((b) => b.kind === 'bent').map((b) => b.mark).join(', ') })] : []),
  ];
  /** How far a span's near face at an end stands from its axis there, m: 0 where its moments are read at the axis. */
  const nearFace = (k: number, i: 0 | 1): number => (spans[i === 0 ? k - 1 : k + 1] || (i === 0 ? endStart : endEnd)?.kind !== 'free' ? Math.min(line[k + i] ?? 0, spans[k]!.L / 2) : 0);
  const sideHold = (k: number, i: 0 | 1): SideHold => {
    const s = spans[k]!, next = spans[i === 0 ? k - 1 : k + 1], e = i === 0 ? endStart : endEnd;
    const post = i === 0 ? s.row.demand.posts?.start : s.row.demand.posts?.end, at = faces[k + i]!, extent = next ? at[0] + at[1] : e ? extentOf(e) : 0, past = nearFace(k, i) + (next ? at[i] : e ? outerOf(e) : 0);
    if (next && next.b >= s.b - 1e-6 && next.h >= s.h - 1e-6) return { reach: Infinity, across: 0 };
    if (!next && e?.kind === 'free') return { reach: -c.cover, across: 0, free: true };
    const wide = post ? postAcross(post, extent) : s.b;
    const open = !next && e?.kind === 'beam';
    return {
      reach: Math.max(0, past - inset(k)), across: open ? Infinity : (Math.min(wide, s.b) + s.b) / 2 - inset(k) - c.cover,
      behind: inset(k), turned: Math.max(0, past - inset(k) + COLUMN_BAR), between: open ? Infinity : wide - 2 * inset(k),
    };
  };
  const sideSpan = (k: number, g: PerimeterBars | undefined): SideSpan => {
    const s = spans[k]!, stirrupDia = spanAdopted[k]!.stirrups.dia;
    return {
      b: s.b, h: s.h, from: s.x0 + nearFace(k, 0), to: s.x0 + s.L - nearFace(k, 1), cover: c.cover, stirrupDia, bars: g,
      stress: s.row.req.torsionNeglected ? 0 : s.row.req.twist?.beside ? 1 : sideStress(g, webOf(s, c.cover, stirrupDia)), ends: [sideHold(k, 0), sideHold(k, 1)],
      asked: [twistAt(s, Math.min(line[k] ?? 0, s.L / 2)), twistAt(s, s.L - Math.min(line[k + 1] ?? 0, s.L / 2))],
    };
  };
  const sideRules: SideRules = {
    poor: code.poorAt ?? ((_h, y) => y > 0.3 + 1e-9), development: (dia, high, h, layer) => dev(c, dia, high, h, layer),
    hook: ({ end, reach, tail, layer, ...hook }) => {
      const e = endOfLine(end), joint = c.seismic && code.jointHooked && e?.kind === 'column';
      const need = joint || !code.flatHooked ? anchorNeed(hook.dia, hook.high, e, joint ? { pitch: Infinity, side: Infinity, behind: hook.turned ? Infinity : hook.behind } : undefined) : code.flatHooked(c, hook);
      if (code.alongBar) return { need, gives: alongReach(hook.dia, reach, tail) };
      return need <= reach + 1e-9 || hook.turned || joint || !code.alongFallback ? { need, gives: reach } : { need: dev(c, hook.dia, hook.high, hook.h, layer), gives: alongReach(hook.dia, reach, tail) };
    },
    least: (dia) => code.hookedPartly?.(c, dia) ?? null,
    tail: extensionOf, turnedTail: code.hook180Extension ?? null, longTail: !!(code.alongBar || code.alongFallback), mandrel: mandrelOf, lap: (dia, high, h, layer) => lapOf(c, dia, high, h, undefined, layer),
  };
  const failingWith = (k: number, sa: BeamAdopted) => spanRowOf(k, sa).verifications.filter((v) => !v.ok).length;
  if (code.spanRow) spanAdopted.forEach((sa, k) => {
    const g = sa.torsionLong;
    if (!g || !lineSides([sideSpan(k, g)], sideRules, () => '').short.length) return;
    const held = otherSides(g, webOf(spans[k]!, c.cover, sa.stirrups.dia), c.sideDiameters ?? c.diameters).find((x) => !lineSides([sideSpan(k, x)], sideRules, () => '').short.length && failingWith(k, { ...sa, torsionLong: x }) <= failingWith(k, sa));
    if (held) spanAdopted[k] = { ...sa, torsionLong: held };
  });
  const placedSides = lineSides(spans.map((_, k) => sideSpan(k, spanAdopted[k]!.torsionLong)), sideRules, ((n) => () => markOf(bars.length + n++))(0));
  if (placedSides.short.length) verifications.push(((w) => check('rcSheets.v.sideAnchor', false, {
    clause: code.text.clause.hooks, demand: `${w.mark} Ø${w.dia}: ${fmt(w.need * 100, 0)} cm`, capacity: `${fmt(w.gives * 100, 0)} cm`, ratio: w.need / Math.max(1e-6, w.gives),
  }))(placedSides.short.reduce((w, x) => (x.need / Math.max(1e-6, x.gives) > w.need / Math.max(1e-6, w.gives) ? x : w))));
  else if (placedSides.sides.some((x) => x.torsion)) verifications.push(check('rcSheets.v.sideAnchor', true, { clause: code.text.clause.hooks }));
  const ok = verifications.every((v) => v.ok);
  const steps: StepGroup[] = [
    {
      title: 'rcSheets.g.lineMethod',
      steps: [
        { label: 'rcSheets.s.lineRun', formula: 'As,cont ≥ max(As,min; As⁺max/4)', value: `${groupsLabel([a.bottom])} · ${groupsLabel([a.top])}` },
        { label: 'rcSheets.s.lineCut', formula: cutRule, value: '' },
        { label: 'rcSheets.s.lineThird', formula: code.text.formula.third, value: '' },
        { label: 'rcSheets.s.lineDev', formula: 'As,ef(x) = As·min(1; dist/ld)', value: '' },
        ...lastJoined.map((x) => ({ label: 'rcSheets.s.lineJoined', formula: `${x.mark} ↑ x = ${fmt(x.from)} → ${fmt(x.to)} m (${x.supports[0] + 1}–${x.supports[1] + 1})`, value: CRITERION })),
        ...lastCuts.map((x) => ({ label: 'rcSheets.s.lineCutoff', formula: `${x.mark} ${x.face === 'top' ? '↑' : '↓'} x = ${fmt(x.x)} m`, value: code.text.cutoff[x.legality] })),
        ...bars.filter((b) => b.kind === 'bent').map((b) => ({ label: 'rcSheets.s.lineBent', formula: `${b.mark}: ${b.bars.count} Ø${b.bars.dia} · ${BEND_ANGLE}° · x = ${fmt(b.runs[0]!.to)} → ${fmt(b.runs[2]!.from)} m`, value: '' })),
        { label: 'rcSheets.s.iterations', formula: code.text.formula.capacity, value: adopted ? '—' : String(iterations), ok: worst <= 1 + 1e-6 },
      ],
    },
    {
      title: 'rcSheets.g.anchorage',
      steps: [
        ...anchorage.map((x) => ({ label: 'rcSheets.s.ldRow', formula: `Ø${x.dia}`, value: `ld = ${fmt(x.ld * 100, 0)} · ld,top = ${fmt(x.ldTop * 100, 0)} · ldh = ${fmt(x.ldh * 100, 0)} · ls,B = ${fmt(x.lap * 100, 0)} cm` })),
        ...lastStraight.map((x) => ({ label: 'rcSheets.s.lineStraightEnd', formula: `${x.mark} ${x.end === 0 ? '←' : '→'}: ld = ${fmt(x.ld * 100, 0)} cm ≤ ${fmt(code.straightAtSupport!.factor)}·Mn/Vu + ℓa = ${fmt(Math.min(x.reach, 99.99) * 100, 0)} cm; ℓa = ${fmt(x.la * 100, 0)} cm`, value: code.text.clause.straightEnd ?? '', ok: true })),
        ...knees.map((x) => ({ label: 'rcSheets.s.lineKnee', formula: `${x.end === 'start' ? '←' : '→'} Ø${x.dia}: D/2 = ${fmt(x.D * 50, 1)} cm ≤ jd ≈ 0.8·d = ${fmt(x.jd * 100, 0)} cm · ρ = ${fmt(x.rho * 100, 2)} %`, value: CRITERION, ok: x.D / 2 <= x.jd + 1e-9 })),
        ...knees.filter((x) => x.rho >= critOf(c).beamKneeHaunch - 1e-9).map((x) => ({ label: 'rcSheets.s.lineKneeHaunch', formula: `${x.end === 'start' ? '←' : '→'}: ρ = ${fmt(x.rho * 100, 2)} % ≥ ${fmt(critOf(c).beamKneeHaunch * 100, 2)} %`, value: CRITERION })),
        ...bars.flatMap((b) => ([0, 1] as const).filter((i) => b.hook180?.[i]).map((i) => ({ label: 'rcSheets.s.lineHook180', formula: `${b.mark} ${i === 0 ? '←' : '→'}: ${b.bars.count} Ø${b.bars.dia} · 180° · ${fmt(code.hook180Extension!(b.bars.dia) * 100, 0)} cm`, value: code.text.clause.hook180 ?? '' }))),
      ],
    },
  ];
  return {
    key: `line:${sorted[0]?.demand.line?.group ?? sorted[0]?.key}`, group: sorted[0]?.demand.line?.group ?? 0,
    name: sorted[0]?.demand.line?.lineName ?? sorted[0]?.name ?? '', level: sorted[0]?.level, length: total,
    spans: spans.map((s) => ({ name: s.row.name, x0: s.x0, x1: s.x0 + s.L, b: s.b, h: s.h, ...((fl) => (fl ? { flange: fl } : {}))(spanFlange(s.row.demand)) })),
    cover: c.cover,
    supportWidths: faces.map(([p, q]) => p + q),
    supportFaces: faces,
    posts: supports.map((_, j) => spans[j - 1]?.row.demand.posts?.end ?? spans[j]?.row.demand.posts?.start ?? null),
    proposed, adopted: a, isAdopted: !!adopted, iterations: adopted ? 0 : iterations, bars, ...(placedSides.sides.length ? { sides: placedSides.sides } : {}), zones, splices, joined: lastJoined, hangers, cutoffs: lastCuts, ...(lastOwn.length ? { ownCuts: lastOwn } : {}), anchorage,
    envelope: env.map((e) => ({ x: e.xl, pos: e.pos, neg: e.neg, phiPos: e.phiPos, phiNeg: e.phiNeg })), shear, steel: lineSteel, ...(quakeShear.size ? { capacityShear: [...quakeShear.values()] } : {}),
    ends: { from: Math.min(xFrom, ...bars.map((b) => b.from)), to: Math.max(xTo, ...bars.map((b) => b.to)), ...(endStart ? { start: endStart } : {}), ...(endEnd ? { end: endEnd } : {}) },
    spanAdopted, verifications, bentNotes: adopted ? adoptedBentNotes() : bentNotes, flexuralUtilization: worst, utilization: Math.max(0, ...verifications.map(v => v.ratio ?? 0)), status: ok ? (isGenerous(verifications) ? 'warn' : 'ok') : 'fail', steps,
  };
}

/** A line's row: failing when it or a span fails, generous when every check of the line and its spans has room to spare. */
export function lineRowStatus(line: Pick<LineLayout, 'status' | 'verifications'>, spans: ReadonlyArray<Pick<BeamRow, 'status' | 'verifications'>>): RowStatus {
  if (line.status === 'fail' || spans.some((r) => r.status === 'fail')) return 'fail';
  if (line.status === 'none' || spans.some((r) => r.status === 'none')) return 'none';
  return governingRatio([...line.verifications, ...spans.flatMap((r) => r.verifications)]) < GENEROUS_BELOW ? 'warn' : 'ok';
}

/** The station where the placed steel falls furthest short of the strength or the minimum, none where it holds everywhere. */
function shortestOf(steel: readonly SteelStation[]): { face: 'top' | 'bottom'; x: number; need: number; provided: number } | null {
  let out: { face: 'top' | 'bottom'; x: number; need: number; provided: number } | null = null;
  for (const st of steel) for (const face of ['bottom', 'top'] as const) {
    const f = st[face];
    if (f.withMin <= f.provided * (1 + 1e-3) + 1e-6) continue;
    if (!out || f.withMin / Math.max(1e-9, f.provided) > out.need / Math.max(1e-9, out.provided)) out = { face, x: st.x, need: f.withMin, provided: f.provided };
  }
  return out;
}

