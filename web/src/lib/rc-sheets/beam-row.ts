import { reinforcementSheets } from '../features';
import { memberMinimumRoute, withMinimum, type MinimumRoute } from './line-steel';
import { engineFlexureDesign, checkSheetFlexure, checkShear, checkTorsion, type ConcreteDesignParams } from '../engine/codes/argentina/cirsoc201';
import { phiMnOf, sectionQuery } from './beam-section-query';
import { relievedFaceRatio } from './pulled-through';
import { keptReadings } from './kept-readings';
export { phiMnOf, sectionQuery } from './beam-section-query';
import { evaluateBeamSections, type BeamSectionQuery } from '../engine/codes/argentina/cirsoc201-beam-kernel';
import { beta1, minFlexuralSteelCm2, ductilityStrain, phiFromStrain, shearSqrtFc, tensionControlledStrain } from '../engine/codes/argentina/cirsoc201-basis';
import { crackControlMaxSpacing } from '../codes/cirsoc201/crack-control';
import { checkTorsion2025 } from '../codes/cirsoc201/torsion';
import { ConcurrentDemand, type ConcurrentSectionDemand } from '../engine/concurrent-demand';
import { transverseSpacingLimits } from '../codes/cirsoc201/transverse-spacing';
import { proposeSkin } from '../codes/cirsoc201/skin';
import { barArea, beamFaceWithBars, clearSpacingKey, faceBars, faceLayout, groupsArea, groupsLabel, mainCoverCheck, moreStirrup, oneBarMore, proposeBeamFace, proposeStirrups, roundDown, rowsInTwo, stirrupsLabel } from './bars';
import type { Fmt } from './format';
import type { TwistAlong } from './torsion-along';
import { faceHolds, facesAtLeast, firstAreas, flexuralCage, holdsSkin, perimeterBars, settled, sidesLabel, skinCheck, torsionSteelHeld, webOf, withTorsionShare, type FaceNeed, type SkinNeed, type TorsionNeed } from './side-bars';
import { beamSeismic, jointBars, seismicBeamDiameters, type Seismic } from './seismic';
import { SECTION_103, beamInpres103, given103 } from './inpres103/beam';
import { ACI_COLUMN, CIRSOC_COLUMN } from './column-row';
import { aciHeldSpacing, heldByDia, heldChecks, heldNeed, heldTie, type HeldNeed, type HeldRule } from './held-bars';
import { CRITERION, critOf, withCriterion, type Criteria } from './criteria';
import { BEAM_BAR_RANGE, check, flangeUnknownCheck, missingForceCheck, inRange, listIn, nextTie, ratioOf, tieFloorOf, type TransverseList, type BarGroup, type BeamAdopted, type CheckLine, type ComboTable, type Materials, type RowStatus, type Signed, type Step, type StepGroup, type Stirrups, type TorsionMode, isGenerous } from './types';

const EDITION = '2025' as const;
const PHI_V = 0.75, PHI_T = 0.9;
const MAX_ITERATIONS = 12;
/** The factor the compression steel a doubly reinforced section asks is raised by before bars are chosen (FIUBA §8.9). */
export const compressionMargin = (c: { criteria?: Criteria }): number => 1 + critOf(c).beamCompressionMargin;
/** How many pairs of faces `searchFaces` tries, the lightest first. */
const SEARCH_PAIRS = 600;

const shearTorsionMemo = new Map<string, ConcurrentSectionDemand>();
const exactKey = (x: number): string => (Object.is(x, -0) ? '-0' : String(x));
function shearTorsion(vu: number, tu: number, compression = 0): ConcurrentSectionDemand {
  const key = `${exactKey(vu)}|${exactKey(tu)}|${exactKey(compression)}`;
  let demand = shearTorsionMemo.get(key);
  if (demand) return demand;
  demand = ConcurrentDemand.fromStations({ elementId: 0, length: 1, stationTs: [0], comboResults: [{
    comboId: 0, comboName: '', stations: [{ t: 0, x: 0, n: -compression, my: 0, mz: 0, vy: vu, vz: 0, torsion: tu }],
  }] })[0]!.section('Mz');
  if (shearTorsionMemo.size >= 32768) shearTorsionMemo.clear();
  shearTorsionMemo.set(key, demand);
  return demand;
}

export type SectionName = 'start' | 'span' | 'end';
export const SECTION_NAMES: readonly SectionName[] = ['start', 'span', 'end'];

/** The envelope at one section: the largest sagging and hogging moment, kN·m, each with its combination and its axial force (kN, + compression). */
export interface SectionEnv { x: number; pos: Signed; neg: Signed; nPos: number; nNeg: number }

/** One combination on a span: signed moments at the three sections, its own peaks anywhere, and V and T peaks. */
export interface BeamStationAction { x: number; m: number; n: number; v: number; t: number; shear: boolean }

export interface BeamComboForces {
  stations?: BeamStationAction[];
  combo: string;
  seismic?: boolean;
  mStart: number; mSpan: number; mEnd: number;
  mPos: number; mNeg: number;
  /** Where along the span those peaks act, m. */
  xPos?: number; xNeg?: number;
  nStart: number; nSpan: number; nEnd: number;
  v: number; nV: number; t: number;
}

export interface BeamDemand {
  memberKeys?: readonly string[];
  /** A lintel coupling two piers: ACI 318-19 §18.10.7.1 spares it §18.6.2.1's proportions. */
  coupling?: true;
  key: string;
  name: string;
  level?: string;
  /** m. */
  length: number; b: number; h: number;
  start: SectionEnv; span: SectionEnv; end: SectionEnv;
  /** The largest hogging moment anywhere along the span. */
  negAny: Signed; nNegAny: number;
  vu: Signed; nAtV: number;
  tu: Signed;
  combos: BeamComboForces[];
  /** Taken at the support faces: their distance from the axes and where shear is read, m. */
  faces?: { start: number; end: number; shearAt: number };
  /**
   * The slab as a compression flange for sagging (Table 6.3.2.1), m: `reduced` 40 % for a
   * concentrated load on the span, `own` the flange of a T section the span is modelled with,
   * `twice` where slabs are modelled over that flange too, so the analysis counts it twice.
   */
  flange?: { bf: number; hf: number; kind?: 'T' | 'L'; reduced?: true; own?: true; twice?: true; /** The slab beside the web on each side the width was read from (clear distance to the next web, m); absent, unknown. */ sides?: ReadonlyArray<{ hf: number; clear: number }> };
  /** A piece of the span whose slab mesh does not establish whether a slab is beside it: no flange is taken and the row fails. */
  flangeUnknown?: true;
  /** The slabs beside the span, sides read along the line (+1 to its left), for its sections' drawing, m. */
  slabs?: ReadonlyArray<{ side: 1 | -1; hf: number; top: number; placed?: true }>;
  /** The physical beam this span belongs to and its place in it. */
  line?: { group: number; index: number; spans: number; startNode: number; endNode: number; lineName: string };
  /** Envelope along the span over all combinations: largest sagging, hogging (kN·m) and shear (kN), each with its axial force (kN, + compression). */
  env?: Array<{ x: number; pos: number; neg: number; v: number; vPos?: number; vNeg?: number; t?: number; nPos?: number; nNeg?: number; nV?: number }>;
  /** Half the support's extent along the beam at each end, m. */
  supportHalf?: { start: number; end: number };
  /** The gravity shear 1,2D + L from the solved cases, kN, larger end; NaN where the cases are not solved. */
  gravityShear?: number;
  /** The most shear of the combinations with the earthquake taken 2.5 times, kN (E.060 21.4.3 (b)). */
  amplifiedShear?: number;
  /** What INPRES-CIRSOC 103 Parte II reads from the frame. */
  inpres?: import('./inpres103/types').BeamFrame103;
  /** What holds each end of the span: a column or wall, a support alone, a beam it frames into, or nothing (a cantilever's tip). */
  ends?: { start: BeamEnd; end: BeamEnd };
  posts?: { start?: SupportPost; end?: SupportPost };
  /** Slab on one side of it at most: an edge beam, held to the integrity rules of perimeter beams (§9.7.7.1); absent, taken as one. */
  perimeter?: boolean;
  /** The combinations whose results lack a force of this span: its demand is incomplete. */
  missing?: string[];
  oblique?: string[];
}

export interface SupportPost { name: string; b: number; h: number }

export interface BeamEnd { kind: 'column' | 'support' | 'beam' | 'free'; /** A wall across the beam, which holds it as a column does and makes no beam-column joint. */ wall?: true; /** Half the holding member's extent along the beam, m: at a support with none of its own, the beam crossing it there; where the member stands off the node, from the node to its face toward the span. */ half: number; /** From the node to the holding member's far face, m, where it stands off the node: negative with the whole member inside the span. Absent, `half`. */ outer?: number; /** A column that stops at the joint: a frame corner, where the bars turn round it. */ corner?: boolean; /** Columns only above: the beam hangs from them, its end in tension. */ hanging?: boolean }

export interface BeamContext extends TransverseList {
  mat: Materials;
  /** m, clear cover to the stirrup. */
  cover: number;
  /** mm, the stirrup the depth arithmetic assumes. */
  stirrupDia: number;
  diameters: readonly number[];
  /** Those of its side bars where chapter 18 narrows the others: §18.6.4.4 reads the bars of flexure, not the skin's. */
  sideDiameters?: readonly number[];
  torsion: TorsionMode;
  /** The nominal size of the largest aggregate, mm. */
  aggregate?: number;
  /** The slabs' bars that pull with each span of its line, by the span's key (INPRES-CIRSOC 103 Parte II). */
  slabSteel?: Readonly<Record<string, import('./inpres103/types').SlabSteel[]>>;
  /** Special moment frame provisions (chapter 18), with the project's λo. */
  seismic?: Seismic;
  /** Span bars bent up over the supports, where a continuous beam's run is laid out. */
  bentBars?: boolean;
  /** Check the main bars' cover of CIRSOC 201 Table 20.5.1.3.1, under execution control or not. */
  coverTable?: { control: boolean };
  /** The Stabileo criteria where the code leaves room (FIUBA §8.1, §9.5, §9.6): the largest stirrup spacing where shear needs them, four legs in a wide web, hangers a share of the bottom bars' diameter, the most stirrup diameters along a beam. */
  course?: true;
  /** The Stabileo criteria in force; absent, their defaults. */
  criteria?: Criteria;
}

/** `nc`: the axial force with the moment, kN, + compression; a section with none of either asks nothing. */
export interface FlexureCheck { section: SectionName; sign: 'pos' | 'neg'; phiMn: number; mu: number; nc?: number; epsT: number; epsTMin: number; d: number; ok: boolean; ductile: boolean }

/** A section with axial force and no moment: its check, failing where the bars and concrete cannot take the force at all. */
export const axialOnlyChecks = (flex: readonly FlexureCheck[], clause: string, fmt: Fmt): CheckLine[] =>
  flex.filter((x) => !(x.mu > 1e-6) && Math.abs(x.nc ?? 0) > 1e-6).reduce<FlexureCheck[]>((w, x) => {
    const i = w.findIndex((y) => y.section === x.section);
    if (i < 0) return [...w, x];
    return w[i]!.ok && !x.ok ? w.map((y, j) => (j === i ? x : y)) : w;
  }, [])
    .map((x) => check('rcSheets.v.axialOnly', x.ok, { clause, demand: `N = ${fmt(x.nc ?? 0)} kN (${x.section})` }));

export const zeroMomentRatio = (m: number, n: number, carries: () => boolean): number =>
  Math.abs(m) <= 1e-9 && Math.abs(n) > 1e-6 && !carries() ? Number.POSITIVE_INFINITY : 0;

export interface BeamRow {
  family: 'beam';
  key: string; name: string; level?: string;
  b: number; h: number; length: number;
  demand: BeamDemand;
  req: {
    minimumRoute?: MinimumRoute;
    bottom: number; top: number; bottomAt: SectionName; topAt: SectionName;
    /** cm²/m per stirrup leg, shear and torsion together. */
    stirrupPerLeg: number; legs: number; sMax: number;
    al: number; torsionNeglected: boolean; tuDesign: number;
    /** The torsion below which it may be neglected, kN·m, where the code gives one to read station by station. */
    tuNeglect?: number;
    /** Where along the span torsion asks `al`; absent, everywhere. */
    twist?: TwistAlong;
    /** The compression steel the doubly reinforced sections ask of each face, cm², already raised by the margin bars are chosen with; absent where none is. */
    compression?: { top: number; bottom: number };
    /** What each section asks of its tension face, cm². */
    serviceSteel?: Array<{ section: SectionName; sign: 'pos' | 'neg'; req: number; comp: number }>;
    bySection: Array<{ section: SectionName; sign: 'pos' | 'neg'; req: number }>;
  };
  proposed: BeamAdopted;
  adopted: BeamAdopted;
  isAdopted: boolean;
  /** Rounds the proposal took to verify, 0 for bars a person adopted. */
  iterations: number;
  flexure: FlexureCheck[];
  /** Where a face's cracks are wider, or its bars farther apart, than the code allows, m along the span; `run` where the bars that run the whole line are the ones to add. */
  wide?: ReadonlyArray<{ face: 'top' | 'bottom'; x: number; run?: boolean }>;
  verifications: CheckLine[];
  combos: ComboTable;
  status: RowStatus;
  /** Adopted steel more than 1,2 times what is needed somewhere: the sheets' «VER». */
  generous: boolean;
  steps: StepGroup[];
  /** The proposal took more steel than its strength asks, for its deflection. */
  byDeflection?: true;
}

const paramsOf = (d: BeamDemand, c: BeamContext, stirrupDia = c.stirrupDia): ConcreteDesignParams =>
  ({ fc: c.mat.fc, fy: c.mat.fy, cover: c.cover, b: d.b, h: d.h, stirrupDia });

const hoopPerimeter = (d: BeamDemand, c: BeamContext, sd: number) => 2 * ((d.b - 2 * c.cover - sd / 1000) + (d.h - 2 * c.cover - sd / 1000));

const sectionOf = (d: Pick<BeamDemand, 'start' | 'span' | 'end'>, s: SectionName) => (s === 'start' ? d.start : s === 'span' ? d.span : d.end);

const barsAt = (a: BeamAdopted, s: SectionName) => a.at?.[s] ?? { top: a.top, bottom: a.bottom };

/** The effective depth the stirrups work over, m: the shallowest tension face the adopted bars give at a section. */
export function shearDepth(d: BeamDemand, c: BeamContext, a: BeamAdopted, hogging: boolean): number {
  const sd = a.stirrups.dia;
  return Math.min(...SECTION_NAMES.flatMap((s) => {
    const g = barsAt(a, s);
    return [g.bottom, ...(hogging ? [g.top] : [])].filter((x) => x.some((y) => y.count > 0)).map((x) => d.h - faceLayout(x, d.b, c.cover, sd).centroidFromFace);
  }));
}

/** The section nearest to where a combination's peak moment acts, whose bars carry it; null where the demand does not say where. */
export function peakSection(d: Pick<BeamDemand, 'start' | 'span' | 'end'>, x: number | undefined): SectionName | null {
  if (x === undefined) return null;
  return SECTION_NAMES.reduce((w, s) => (Math.abs(sectionOf(d, s).x - x) < Math.abs(sectionOf(d, w).x - x) ? s : w));
}

function flexChecks(c: BeamContext, d: BeamDemand, cage: BeamAdopted): FlexureCheck[] {
  const a = flexuralCage(cage);
  const sd = a.stirrups.dia;
  const items: Array<{ section: SectionName; sign: 'pos' | 'neg'; mu: number; nc: number }> = [];
  for (const s of SECTION_NAMES) {
    const e = sectionOf(d, s);
    items.push({ section: s, sign: 'pos', mu: e.pos.value, nc: e.nPos }, { section: s, sign: 'neg', mu: e.neg.value, nc: e.nNeg });
  }
  if (d.negAny.value > Math.max(d.start.neg.value, d.span.neg.value, d.end.neg.value) + 1e-6) items.push({ section: peakSection(d, d.negAny.source?.x) ?? 'span', sign: 'neg', mu: d.negAny.value, nc: d.nNegAny });
  const answers = evaluateBeamSections(items.map((i) => { const g = barsAt(a, i.section); return i.sign === 'pos' ? sectionQuery(c, d, g.bottom, g.top, sd, i.nc, undefined, true) : sectionQuery(c, d, g.top, g.bottom, sd, i.nc); })) ?? [];
  return items.map((i, k) => {
    const r = answers[k];
    const phiMn = phiMnOf(r);
    const epsT = r?.epsilonT ?? 0, epsTMin = r?.epsilonTMin ?? 0;
    const pulledApart = i.nc < 0 && !Number.isFinite(epsT);
    const ductile = !(i.mu > 1e-6) || pulledApart || epsT >= epsTMin - 1e-9;
    const depth = d.h - faceLayout(i.sign === 'pos' ? barsAt(a, i.section).bottom : barsAt(a, i.section).top, d.b, c.cover, sd).centroidFromFace;
    const active = i.mu > 1e-6 || Math.abs(i.nc) > 1e-6;
    return { ...i, phiMn, epsT, epsTMin, d: depth, ductile, ok: !active || (!!r?.flexureValid && phiMn >= i.mu - 1e-6 && ductile) };
  });
}

/** What torsion asks with a stirrup of `sd` mm: the hoop's size sets Aoh, ph and the depth. */
interface TorsionReq { tor0: ReturnType<typeof checkTorsion>; tor: ReturnType<typeof checkTorsion>; tuDesign: number; atOverS: number; al: number; alMin: number; transverseMin: number; torSection: boolean; sMax: number }

interface Requirement { held: (a: BeamAdopted) => HeldNeed | null; bottom: number; top: number; skin: SkinNeed | null; neglect: boolean; torsion: (sd: number) => TorsionReq; bySection: FaceNeed[] }

interface Evaluation {
  held: HeldNeed | null;
  sShear: number;
  flex: FlexureCheck[];
  fitBottom: boolean; fitTop: boolean;
  areaBottom: boolean; areaTop: boolean;
  crackBottom: { s: number; max: number; ok: boolean }; crackTop: { s: number; max: number; ok: boolean };
  shear: ReturnType<typeof checkShear>;
  perLegProvided: number; perLegRequired: number; transverseMin: number; transverseProvided: number;
  torsion: TorsionReq;
  requiredLegs: number; supportedLegs: number; alProvided: number; alSpacing: number;
  /** The bars given, with what torsion asks of the faces. */
  cage: BeamAdopted; twist: TorsionNeed | null;
  ok: { spacing: boolean; stirrups: boolean; transverseMin: boolean; al: boolean; alSpacing: boolean; alDia: boolean; torsionSection: boolean; skin: boolean };
  all: boolean;
}

const ACI_TORSION_GAP = 0.3;

const barsAtX = (d: BeamDemand, a: BeamAdopted, x: number) => {
  const sec = SECTION_NAMES.find(name => Math.abs(sectionOf(d, name).x - x) < 1e-9);
  return sec ? barsAt(a, sec) : a.stations?.find(s => Math.abs(s.x - x) < 1e-9) ?? a;
};

/** The stations of every combination in which the code asks steel for the torsion somewhere along the span. */
function twistedStations(d: BeamDemand, c: BeamContext): Set<BeamStationAction> {
  const params = paramsOf(d, c, c.stirrupDia), read = new Map<string, boolean>();
  const asks = (p: BeamStationAction) => {
    const key = `${p.t}|${p.n}`;
    if (!read.has(key)) read.set(key, !checkTorsion(params, shearTorsion(0, p.t, p.n), EDITION).neglect);
    return read.get(key)!;
  };
  return new Set(d.combos.flatMap((k) => (k.stations?.some(asks) ? k.stations : [])));
}

type FaceBars = Pick<BeamAdopted, 'top' | 'bottom'>;
/** The bars at a section, all of them and those bending counts on where torsion takes its share, with what tells each face apart. */
interface StationBars { all: FaceBars; shared: FaceBars; whole: FaceKeys; less: FaceKeys; hoops: string; material: string }
interface FaceKeys { top: string; bottom: string }

function stationBars(d: BeamDemand, c: BeamContext, a: BeamAdopted, x: number): StationBars {
  const own = flexuralCage(a), all = barsAtX(d, a, x), shared = own === a ? all : barsAtX(d, own, x), st = a.stirrups;
  const face = (groups: readonly BarGroup[]) => groups.map((g) => `${g.count}x${g.dia}`).join('+');
  const keys = (bars: FaceBars): FaceKeys => ({ top: face(bars.top), bottom: face(bars.bottom) });
  const whole = keys(all), material = [st.dia, c.mat.fc, c.mat.fy, c.cover, clearSpacingKey()].join('|');
  return { all, shared, whole, less: shared === all ? whole : keys(shared), hoops: `${st.legs}|${st.spacing}|${c.torsion}`, material };
}

/** Bending and the axial force at a station, with the bars it counts on. */
function bendingCheck(d: BeamDemand, c: BeamContext, st: Stirrups, p: BeamStationAction, bars: FaceBars) {
  const sag = p.m >= 0, tension = sag ? bars.bottom : bars.top, comp = sag ? bars.top : bars.bottom;
  const result = evaluateBeamSections([sectionQuery(c, d, tension, comp, st.dia, p.n, undefined, sag)])?.[0];
  const active = p.m !== 0 || p.n !== 0;
  const flex = active && (!result?.flexureValid || (p.m !== 0 && result.epsilonT < result.epsilonTMin - 1e-9)) ? Infinity : ratioOf(Math.abs(p.m), phiMnOf(result));
  return { flex, relieved: relievedFaceRatio(p.n, Math.abs(p.m), { b: d.b, h: d.h, cover: c.cover, stirrupDia: st.dia }, tension, comp, PHI_T * c.mat.fy) };
}

/** Shear and torsion at a station that reads them, over the depth of the bars of the face in tension. */
function hoopCheck(d: BeamDemand, c: BeamContext, st: Stirrups, p: BeamStationAction, main: BarGroup[]) {
  const params = paramsOf(d, c, st.dia), depth = d.h - faceLayout(main, d.b, c.cover, st.dia).centroidFromFace;
  const sh = checkShear(params, p.v, p.n, { edition: EDITION, effectiveDepth: depth, AsTensionCm2: groupsArea(main) }, st);
  const evidence = { evaluatedShear: { primary: { phiVc: sh.phiVc, d: depth } } };
  const torsion = (tu: number) => checkTorsion(params, shearTorsion(p.v, tu, p.n), EDITION, undefined, evidence, depth);
  const original = torsion(p.t), tu = c.torsion === 'compatibility' ? Math.min(p.t, PHI_V * original.Tcr) : p.t, tor = tu === p.t ? original : torsion(tu);
  const perLeg = Math.max(sh.AvOverSReq ?? 0, sh.AvOverSMin) / st.legs + (tor.neglect ? 0 : tor.AtOverS);
  const stir = Math.max(ratioOf(perLeg, barArea(st.dia) / st.spacing), sh.ratio, tor.neglect ? 0 : tor.ratio);
  const limits = transverseSpacingLimits(EDITION, { VsRequired: sh.Vs, bw: d.b, d: sh.d, fc: c.mat.fc, cover: c.cover, stirrupDiaMm: st.dia });
  return { p, sh, tor, original, tu, perLeg, stir, limits };
}

const bendingReadings = keptReadings<BeamDemand, BeamStationAction, ReturnType<typeof bendingCheck>>();
const hoopReadings = keptReadings<BeamDemand, BeamStationAction, ReturnType<typeof hoopCheck>>();

/** Reads the stations of one span with any cage, calculating only what its bars and stirrups change. */
function stationReader(d: BeamDemand, c: BeamContext) {
  const bending = bendingReadings(d), hoops = hoopReadings(d), barsOf = new WeakMap<BeamAdopted, Map<number, StationBars>>();
  let twisted: Set<BeamStationAction> | undefined;
  const barsAlong = (cage: BeamAdopted, x: number) => {
    let along = barsOf.get(cage);
    if (!along) barsOf.set(cage, along = new Map());
    let at = along.get(x);
    if (!at) along.set(x, at = stationBars(d, c, cage, x));
    return at;
  };
  return {
    bending(cage: BeamAdopted, p: BeamStationAction) {
      const at = barsAlong(cage, p.x), less = at.shared !== at.all && (twisted ??= twistedStations(d, c)).has(p), keys = less ? at.less : at.whole;
      return bending(p, `${keys.top}|${keys.bottom}|${at.material}`, () => bendingCheck(d, c, cage.stirrups, p, less ? at.shared : at.all));
    },
    hoops(cage: BeamAdopted, p: BeamStationAction) {
      const at = barsAlong(cage, p.x), main = p.m >= 0 ? 'bottom' : 'top';
      return hoops(p, `${at.whole[main]}|${at.hoops}|${at.material}`, () => hoopCheck(d, c, cage.stirrups, p, at.all[main]));
    },
  };
}

type StationCheck = ReturnType<typeof stationReader>;

function evaluate(d: BeamDemand, c: BeamContext, a: BeamAdopted, req: Requirement, read: StationCheck): Evaluation {
  const sd = a.stirrups.dia;
  const fits = (face: 'top' | 'bottom') => SECTION_NAMES.every((s) => faceLayout(barsAt(a, s)[face], d.b, c.cover, sd).fits);
  const fb = { fits: fits('bottom') }, ft = { fits: fits('top') };
  const crackMax = crackControlMaxSpacing(EDITION, { fy: c.mat.fy, clearCoverToTensionFace: c.cover + sd / 1000 }).maxSpacing;
  const crack = (groups: BarGroup[], used: boolean) => {
    const outer = faceBars(groups, d.b, c.cover, sd).filter(bar => bar.row === 0);
    const s = !used ? 0 : outer.length < 2 ? d.b - 2 * (c.cover + sd / 1000) : Math.max(...outer.slice(1).map((p, i) => p.x - outer[i]!.x));
    return { s, max: crackMax, ok: !used || (outer.length > 0 && s <= crackMax + 1e-6) };
  };
  const hogUsed = req.top > 0;
  const actions = d.combos.flatMap(k => k.stations ?? []).filter(p => p.shear).map(p => read.hoops(a, p));
  const governing = actions.reduce<typeof actions[number] | undefined>((w, x) => !w || x.sh.ratio > w.sh.ratio ? x : w, undefined);
  const shear = governing?.sh ?? checkShear(paramsOf(d, c, sd), d.vu.value, d.nAtV, { edition: EDITION, AsTensionCm2: groupsArea(a.bottom) }, { legs: a.stirrups.legs, spacing: a.stirrups.spacing });
  const limits = actions.length ? actions.map(r => r.limits) : [transverseSpacingLimits(EDITION, { VsRequired: shear.Vs, bw: d.b, d: shear.d, fc: c.mat.fc, cover: c.cover, stirrupDiaMm: sd })];
  const requiredLegs = Math.max(...limits.map(l => l.requiredLegs));
  const supportedLegs = Math.min(...SECTION_NAMES.map(s => faceBars(barsAt(a, s).bottom, d.b, c.cover, sd).filter(b => b.row === 0).length));
  const ab = barArea(sd);
  const perLegProvided = a.stirrups.spacing > 0 ? ab / a.stirrups.spacing : 0;
  const legs = Math.max(1, a.stirrups.legs);
  const t = { ...req.torsion(sd) };
  if (actions.length) {
    const active = actions.filter(r => !r.tor.neglect);
    const pool = active.length ? active : actions;
    const worst = pool.reduce((w, r) => r.tor.ratio > w.tor.ratio ? r : w);
    Object.assign(t, { tor0: worst.original, tor: worst.tor, tuDesign: worst.tu, torSection: active.every(r => r.tor.status !== 'fail'), al: Math.max(0, ...active.map(r => r.tor.AlReq)),
      alMin: Math.max(0, ...active.map(r => checkTorsion2025({ b: d.b, h: d.h, d: r.sh.d, cover: c.cover, stirrupDiaMm: sd, fc: c.mat.fc, fy: c.mat.fy, fyt: c.mat.fy, demand: shearTorsion(r.p.v, r.tu, r.p.n) }).AlMin * 1e4)) });
  }
  const neglect = t.tor.neglect;
  const held = req.held(a);
  const sShear = Math.min(...limits.map(l => l.alongMax), neglect ? Infinity : Math.min(hoopPerimeter(d, c, sd) / 8, 0.3), c.course && shear.Vs > 1e-6 ? critOf(c).beamStirrupSpacing : Infinity);
  t.sMax = Math.min(held?.spacing ?? Infinity, sShear);
  const perLegRequired = actions.length ? Math.max(...actions.map(r => r.perLeg)) : Math.max(shear.AvOverSReq ?? 0, shear.AvOverSMin) / legs + (neglect ? 0 : t.atOverS);
  const transverseMin = neglect ? 0 : t.transverseMin;
  const transverseProvided = a.stirrups.spacing > 0 ? legs * ab / a.stirrups.spacing : 0;
  const twist: TorsionNeed | null = neglect ? null : { al: Math.max(t.al, t.alMin), gap: ACI_TORSION_GAP, dia: Math.max(0.042 * a.stirrups.spacing * 1000, 10) };
  const web = webOf(d, c.cover, sd), cage = settled(a, web, twist), al = torsionSteelHeld(cage, d.b, c.cover, web, twist);
  const flex = flexChecks(c, d, cage);
  const ok = {
    spacing: a.stirrups.spacing <= t.sMax + 1e-6,
    stirrups: perLegProvided >= perLegRequired - 1e-6,
    transverseMin: neglect || transverseProvided >= transverseMin - 1e-6,
    al: al.area, alSpacing: al.spacing, alDia: al.dia,
    torsionSection: actions.length ? actions.every(r => r.tor.neglect || r.tor.status !== 'fail') : neglect || t.torSection,
    skin: !req.skin || holdsSkin(cage, req.skin),
  };
  const worstCrack = (face: 'top' | 'bottom', used: boolean) => SECTION_NAMES.map((s) => crack(barsAt(a, s)[face], used)).reduce((w, x) => (x.s > w.s ? x : w));
  const sagUsed = Math.max(d.start.pos.value, d.span.pos.value, d.end.pos.value, ...(d.env ?? []).map((e) => e.pos)) > 1e-6;
  const crackBottom = worstCrack('bottom', sagUsed), crackTop = worstCrack('top', hogUsed);
  const areaOk = (sign: 'pos' | 'neg') => faceHolds(cage, req.bySection, sign);
  const areaBottom = areaOk('pos'), areaTop = areaOk('neg');
  const all = flex.every((f) => f.ok) && fb.fits && ft.fits && areaBottom && areaTop && crackBottom.ok && crackTop.ok
    && a.stirrups.legs >= requiredLegs && a.stirrups.legs <= supportedLegs && shear.status !== 'fail' && Object.values(ok).every(Boolean) && heldByDia(held, a);
  return { held, sShear, torsion: t, requiredLegs, supportedLegs, flex, fitBottom: fb.fits, fitTop: ft.fits, areaBottom, areaTop, crackBottom, crackTop, shear, perLegProvided, perLegRequired, transverseMin, transverseProvided, alProvided: al.provided, alSpacing: al.gap, cage, twist, ok, all };
}

/** The section that asks the most of a face's steel against the bars it holds there, with both, cm²: a line's span holds its support bars only at its ends. */
function areaAt(a: BeamAdopted, req: Pick<Requirement, 'bySection'>, sign: 'pos' | 'neg', fallback: number): { req: number; area: number } {
  const face = sign === 'pos' ? 'bottom' : 'top';
  const at = req.bySection.filter((x) => x.sign === sign).map((x) => ({ req: x.req, area: groupsArea(barsAt(a, x.section)[face]) }));
  return at.reduce((w, x) => (ratioOf(x.req, x.area) > ratioOf(w.req, w.area) ? x : w), at[0] ?? { req: fallback, area: groupsArea(a[face]) });
}

const LONG = (c: BeamContext) => c.diameters.filter((x) => inRange(x, BEAM_BAR_RANGE));

function bumpFace(groups: BarGroup[], d: BeamDemand, c: BeamContext, sd: number): BarGroup[] {
  const cur = groups.find((g) => g.count > 0)?.dia ?? 16;
  return proposeBeamFace(groupsArea(groups) + barArea(cur) * 0.999, d.b, d.h, c.cover, sd, LONG(c));
}

function finerFace(groups: BarGroup[], d: BeamDemand, c: BeamContext, sd: number): BarGroup[] {
  const cur = groups.find((g) => g.count > 0)?.dia ?? 16;
  const pool = LONG(c).filter((x) => x < cur);
  return pool.length ? proposeBeamFace(groupsArea(groups), d.b, d.h, c.cover, sd, pool) : oneBarMore(groups);
}

/** Vs beyond 0.66·√f'c·bw·d (§22.5.1.2): no stirrup helps, only a larger section. */
const shearCapped = (vs: number, b: number, d: number, fc: number) => vs > 0.66 * shearSqrtFc(fc) * b * d * 1000 + 1e-6;

/** The legs Table 9.7.6.2.2 asks across the width for the steel shear left to the stirrups `dia`. */
/** Two legs more still each hold a bar of the outer bottom layer. */
const moreLegsHold = (a: BeamAdopted) => a.stirrups.legs + 2 <= Math.max(2, a.bottom[0]?.count ?? 0);

function improve(a: BeamAdopted, e: Evaluation, d: BeamDemand, c: BeamContext, skin: SkinNeed | null): BeamAdopted {
  const sd = a.stirrups.dia;
  const next: BeamAdopted = JSON.parse(JSON.stringify(a));
  const pos = e.flex.filter((f) => f.sign === 'pos' && !f.ok), neg = e.flex.filter((f) => f.sign === 'neg' && !f.ok);
  if (pos.some((f) => !f.ductile)) next.top = bumpFace(next.top, d, c, sd);
  else if (pos.length || !e.areaBottom) next.bottom = bumpFace(next.bottom, d, c, sd);
  if (neg.some((f) => !f.ductile)) next.bottom = bumpFace(next.bottom, d, c, sd);
  else if (neg.length || !e.areaTop) next.top = bumpFace(next.top, d, c, sd);
  if (!e.crackBottom.ok) next.bottom = finerFace(next.bottom, d, c, sd);
  else if (!e.fitBottom) next.bottom = proposeBeamFace(groupsArea(next.bottom), d.b, d.h, c.cover, sd, LONG(c));
  if (!e.crackTop.ok) next.top = finerFace(next.top, d, c, sd);
  else if (!e.fitTop) next.top = proposeBeamFace(groupsArea(next.top), d.b, d.h, c.cover, sd, LONG(c));
  if (e.held && !heldByDia(e.held, next)) next.stirrups.dia = heldTie(e.held, next, c);
  if (!e.ok.spacing) next.stirrups.spacing = Math.min(next.stirrups.spacing, Math.max(tieFloorOf(c), roundDown(e.torsion.sMax)));
  const asked = e.requiredLegs;
  const face = asked > next.stirrups.legs && asked > (next.bottom[0]?.count ?? 0) ? beamFaceWithBars(groupsArea(next.bottom), asked, d.b, c.cover, sd, LONG(c)) : next.bottom;
  if (asked > next.stirrups.legs && face) {
    next.bottom = face;
    next.stirrups.legs = asked;
  } else if ((e.shear.status === 'fail' && !shearCapped(e.shear.Vs, d.b, e.shear.d, c.mat.fc)) || !e.ok.stirrups || !e.ok.transverseMin) {
    const more = moreStirrup(next.stirrups, c, 0.15);
    if (more) next.stirrups = more;
    else if (moreLegsHold(next)) next.stirrups.legs += 2;
  }
  if (!e.ok.al || !e.ok.alSpacing || !e.ok.alDia || !e.ok.skin) next.torsionLong = perimeterBars(webOf(d, c.cover, sd), e.twist, skin, (f) => beamBarWhere(sideList(c), f));
  Object.assign(next, facesAtLeast(next, (g, n) => beamFaceWithBars(groupsArea(g), n, d.b, c.cover, sd, LONG(c)) ?? g));
  return next;
}

export function improveSeismic(a: BeamAdopted, s: Pick<ReturnType<typeof beamSeismic>, 'checks' | 'sZone' | 'veCapped' | 'more'>, d: BeamDemand, c: BeamContext): BeamAdopted {
  const next: BeamAdopted = JSON.parse(JSON.stringify(a));
  const bad = (label: string) => s.checks.some((k) => k.label === label && !k.ok);
  if (bad('rcSheets.v.seisBeamHoops') || bad('rcSheets.v.seisBeamVe')) {
    const target = Math.max(tieFloorOf(c), roundDown(Math.min(next.stirrups.spacing - 0.025, s.sZone)));
    const thicker = nextTie(c, next.stirrups.dia);
    if (target < next.stirrups.spacing - 1e-9) next.stirrups.spacing = target;
    else if (thicker) next.stirrups = { ...next.stirrups, dia: thicker };
    else if (!s.veCapped && moreLegsHold(next)) next.stirrups.legs += 2;
  }
  if (bad('rcSheets.e060.v.legs')) {
    const asked = next.stirrups.legs + 1;
    const face = asked > (next.bottom[0]?.count ?? 0) ? beamFaceWithBars(groupsArea(next.bottom), asked, d.b, c.cover, next.stirrups.dia, LONG(c)) : next.bottom;
    if (face) { next.bottom = face; next.stirrups.legs = asked; }
  }
  if (bad('rcSheets.v.seisBeamHalf') || bad('rcSheets.e060.v.beamThird') || bad('rcSheets.v.seisBeamQuarter') || bad('rcSheets.e060.v.continuous') || bad('rcSheets.inpres.v.compression') || bad('rcSheets.inpres.v.run')) {
    const more = s.more;
    if (more.bottom > 1e-6) next.bottom = bumpFace(next.bottom, d, c, next.stirrups.dia);
    if (more.top > 1e-6) next.top = bumpFace(next.top, d, c, next.stirrups.dia);
  }
  return next;
}

/**
 * Bottom and top bars that carry every section's moment ductile, where raising one face at a time
 * does not get there (a doubly reinforced section whose bars took a second layer): each face one
 * diameter or two consecutive ones (FIUBA §8.1), laid out in at most two layers, from what the
 * sections ask up to three times as much; the lightest pairs first, up to `SEARCH_PAIRS` of them.
 * Where none does, any two diameters of the list. Null when none does either.
 */
export function searchFaces(a: BeamAdopted, bottom: number, top: number, d: Pick<BeamDemand, 'b' | 'h'>, c: BeamContext, ok: (x: BeamAdopted) => boolean): BeamAdopted | null {
  const sd = a.stirrups.dia;
  const dias = LONG(c).sort((p, q) => p - q);
  const hanger = groupsArea([{ count: 2, dia: hangerBar(c) }]);
  const consecutive = (g: BarGroup[]) => g.length < 2 || dias.indexOf(g[0]!.dia) - dias.indexOf(g[1]!.dia) === 1;
  const faces = (need: number): BarGroup[][] => {
    const lo = Math.max(need, hanger), hi = 3 * lo;
    const out: BarGroup[][] = [];
    for (const [i, big] of dias.entries()) {
      for (let n = 2; n <= 12; n++) {
        out.push([{ count: n, dia: big }]);
        for (const small of dias.slice(0, i)) for (let m = 1; m <= 6; m++) out.push([{ count: n, dia: big }, { count: m, dia: small }]);
      }
    }
    return out.filter((g) => groupsArea(g) >= lo - 1e-9 && groupsArea(g) <= hi && rowsInTwo(g, d.b, c.cover, sd).fits);
  };
  const lightest = (bs: BarGroup[][], ts: BarGroup[][], wanted: (b: BarGroup[], t: BarGroup[]) => boolean): BeamAdopted | null => {
    const pairs = bs.flatMap((b) => ts.filter((t) => wanted(b, t)).map((t) => ({ b, t, area: groupsArea(b) + groupsArea(t) }))).sort((x, y) => x.area - y.area);
    for (const x of pairs.slice(0, SEARCH_PAIRS)) {
      const next: BeamAdopted = { ...a, bottom: x.b, top: x.t };
      if (ok(next)) return next;
    }
    return null;
  };
  const bs = faces(bottom), ts = faces(top);
  return lightest(bs.filter(consecutive), ts.filter(consecutive), () => true) ?? lightest(bs, ts, (b, t) => !consecutive(b) || !consecutive(t));
}

/** The context a beam is designed in: under chapter 18 only bars whose 6·db leaves room for hoops at the project's floor (`seismicBeamDiameters`). */
export const beamContext = (c: BeamContext): BeamContext => (c.seismic ? { ...c, diameters: seismicBeamDiameters(c.diameters, tieFloorOf(c)), sideDiameters: c.sideDiameters ?? c.diameters } : c);

function placedMinimumRoute(d: BeamDemand, c: BeamContext, a: BeamAdopted): MinimumRoute {
  if ((d.line?.spans ?? 1) > 1 || a.at || d.missing?.length) return 'ordinary';
  const checks: Array<{ mu: number; tension: boolean; axial: number }> = [];
  const record = (pos: number, neg: number, nPos: number, nNeg: number) => {
    if (pos > 0) checks.push({ mu: pos, tension: true, axial: nPos });
    if (neg > 0) checks.push({ mu: neg, tension: false, axial: nNeg });
  };
  for (const key of SECTION_NAMES) {
    const p = sectionOf(d, key);
    record(p.pos.value, p.neg.value, p.nPos, p.nNeg);
  }
  record(0, d.negAny.value, 0, d.nNegAny);
  for (const p of d.env ?? []) record(p.pos, p.neg, p.nPos ?? 0, p.nNeg ?? 0);
  for (const combo of d.combos) {
    if (combo.nStart !== combo.nSpan || combo.nEnd !== combo.nSpan) return 'ordinary';
    record(combo.mPos, combo.mNeg, combo.nSpan, combo.nSpan);
  }
  const own = flexuralCage(a);
  const answers = evaluateBeamSections(checks.map(s => {
    const q = sectionQuery(c, d, s.tension ? own.bottom : own.top, s.tension ? own.top : own.bottom, a.stirrups.dia, s.axial, undefined, s.tension);
    return { ...q, As: q.As * 0.75 };
  }));
  return memberMinimumRoute(checks.map((s, i) => phiMnOf(answers?.[i]) >= s.mu));
}

/** §9.7.2.3's bars on both side faces, over the whole web: a frame beam is in tension at its bottom in the span and at its top at the supports. */
function webSkin(d: Pick<BeamDemand, 'b' | 'h'>, c: BeamContext): SkinNeed | null {
  const s = proposeSkin(EDITION, d.h, c.mat.fy, c.cover, c.stirrupDia);
  return s && { perSide: Math.max(1, Math.ceil(webOf(d, c.cover, c.stirrupDia).h / s.spacing - 1e-9) - 1), dia: torsionBar(c, s.diameter), area: 0 };
}

export function beamRow(d: BeamDemand, given: BeamContext, adopted: BeamAdopted | undefined, fmt: Fmt): BeamRow {
  const context = beamContext(given);
  let route: MinimumRoute = 'ordinary';
  if (reinforcementSheets() && (d.line?.spans ?? 1) === 1 && !d.missing?.length) {
    route = adopted ? placedMinimumRoute(d, context, adopted) : 'surplus';
  }
  const row = designBeamRow(d, given, adopted, fmt, route);
  if (row.req.minimumRoute === 'surplus' && placedMinimumRoute(d, context, row.adopted) === 'ordinary') {
    return designBeamRow(d, given, adopted, fmt, 'ordinary');
  }
  return row;
}

const heldBy = (tieDia: (dia: number) => number): HeldRule => ({ spacingClause: '§9.7.6.4.3', diaClause: '§9.7.6.4.2', tieDia, spacing: aciHeldSpacing });
const CIRSOC_HELD = heldBy((dia) => CIRSOC_COLUMN.tieDia(dia)), ACI_HELD = heldBy((dia) => ACI_COLUMN.tieDia(dia));

function designBeamRow(d: BeamDemand, given: BeamContext, adopted: BeamAdopted | undefined, fmt: Fmt, route: MinimumRoute): BeamRow {
  const c = beamContext(given.seismic?.inpres ? given103(given, [d], tieFloorOf(given)) : given.seismic ? { ...given, diameters: jointBars(given.diameters, [d], given.mat.fy) } : given);
  const skin = webSkin(d, c);
  const p = paramsOf(d, c);
  const fc = c.mat.fc, fy = c.mat.fy;
  const read = stationReader(d, c);

  const flexReq = (mu: number, nc: number, sagging = false) => checkSheetFlexure(p, mu, nc, sagging ? d.flange : undefined);
  const posReq = SECTION_NAMES.map((s) => ({ s, r: flexReq(sectionOf(d, s).pos.value, sectionOf(d, s).nPos, true), env: sectionOf(d, s).pos, n: sectionOf(d, s).nPos }));
  const negList = SECTION_NAMES.map((s) => ({ s, r: flexReq(sectionOf(d, s).neg.value, sectionOf(d, s).nNeg), env: sectionOf(d, s).neg, n: sectionOf(d, s).nNeg }));
  if (d.negAny.value > Math.max(...negList.map((x) => x.env.value)) + 1e-6) negList.push({ s: peakSection(d, d.negAny.source?.x) ?? 'span', r: flexReq(d.negAny.value, d.nNegAny), env: d.negAny, n: d.nNegAny });
  const sections = [...posReq, ...negList];
  const minimumRoute = !adopted && route === 'surplus'
    ? memberMinimumRoute(sections.map(({ r }) => (4 / 3) * r.AsFlexural <= r.AsMin))
    : route;
  for (const [face, demands] of [['bottom', posReq], ['top', negList]] as const) {
    for (const section of demands) {
      const depth = adopted ? d.h - faceLayout(barsAt(adopted, section.s)[face], d.b, c.cover, adopted.stirrups.dia).centroidFromFace : section.r.d;
      const minimum = minFlexuralSteelCm2(fc, fy, d.b, depth);
      section.r = { ...section.r, AsMin: minimum, AsReq: withMinimum(section.r.AsFlexural, minimum, minimumRoute) };
    }
  }
  const heavier = <T extends { r: { AsReq: number }; env: Signed }>(a: T, b: T) => (b.r.AsReq > a.r.AsReq + 1e-9 || (Math.abs(b.r.AsReq - a.r.AsReq) <= 1e-9 && b.env.value > a.env.value) ? b : a);
  const gPos = posReq.reduce(heavier);
  const hogging = negList.filter((x) => x.env.value > 1e-6);
  const gNeg = (hogging.length ? hogging : negList).reduce(heavier);
  const bottomReq = gPos.r.AsReq;
  const topReq = hogging.length ? gNeg.r.AsReq : 0;

  const shear = checkShear(p, d.vu.value, d.nAtV, { edition: EDITION, AsTensionCm2: bottomReq });
  const cr = critOf(c);
  const courseCap = c.course && shear.Vs > 1e-6 ? cr.beamStirrupSpacing : Infinity;
  const torsionCache = new Map<number, TorsionReq>();
  const torsionAt = (sd: number): TorsionReq => {
    const hit = torsionCache.get(sd);
    if (hit) return hit;
    const pp = paramsOf(d, c, sd);
    const t0 = checkTorsion(pp, shearTorsion(d.vu.value, d.tu.value), EDITION);
    const tuD = !t0.neglect && c.torsion === 'compatibility' ? Math.min(d.tu.value, PHI_V * t0.Tcr) : d.tu.value;
    const t = tuD === d.tu.value ? t0 : checkTorsion(pp, shearTorsion(d.vu.value, tuD), EDITION);
    const dd = checkShear(pp, d.vu.value, d.nAtV, { edition: EDITION, AsTensionCm2: bottomReq }).d;
    const t25 = (Tu: number) => checkTorsion2025({ b: d.b, h: d.h, d: dd, cover: c.cover, stirrupDiaMm: sd, fc, fy, fyt: fy, demand: shearTorsion(0, Tu) });
    const tt = t25(tuD);
    const lim = transverseSpacingLimits(EDITION, { VsRequired: shear.Vs, bw: d.b, d: dd, fc, cover: c.cover, stirrupDiaMm: sd });
    const r: TorsionReq = {
      tor0: t0, tor: t, tuDesign: tuD, atOverS: t.neglect ? 0 : t.AtOverS, al: t.neglect ? 0 : t.AlReq, alMin: t.neglect ? 0 : tt.AlMin * 1e4,
      transverseMin: t25(0).transverseRequired * 1e4, torSection: t.status !== 'fail', sMax: Math.min(lim.alongMax, t.neglect ? Infinity : tt.sMax, courseCap),
    };
    torsionCache.set(sd, r);
    return r;
  };
  const torsion0 = torsionAt(c.stirrupDia), { tor } = torsion0;
  const limits = transverseSpacingLimits(EDITION, { VsRequired: shear.Vs, bw: d.b, d: shear.d, fc, cover: c.cover, stirrupDiaMm: c.stirrupDia });
  const legs = Math.max(2, shear.stirrupLegs, limits.requiredLegs, c.course && d.b > cr.beamFourLegsWidth + 1e-9 ? 4 : 2);

  const perLeg = Math.max(shear.AvOverSReq ?? 0, shear.AvOverSMin) / legs + torsion0.atOverS;
  const sMax = torsion0.sMax;
  const need = (r: { AsReq: number; AsFlexural: number }) => ({ req: r.AsReq, ...(minimumRoute === 'ordinary' ? { strength: r.AsFlexural } : {}) });
  const bySection = [
    ...posReq.filter((x) => x.env.value > 1e-6 || x.s === 'span').map((x) => ({ section: x.s, sign: 'pos' as const, ...need(x.r) })),
    ...negList.filter((x) => x.env.value > 1e-6).map((x) => ({ section: x.s, sign: 'neg' as const, ...need(x.r) })),
  ];

  const compression = (list: Array<{ r: { isDoublyReinforced: boolean; AsCompReq?: number }; env: Signed }>) =>
    compressionMargin(c) * Math.max(0, ...list.filter((x) => x.env.value > 1e-6 && x.r.isDoublyReinforced).map((x) => x.r.AsCompReq ?? 0));
  const provisionalTop = compression(posReq), provisionalBottom = compression(negList);
  const compressionAt = (cage: BeamAdopted, sag: boolean) => {
    const list = sag ? posReq : negList;
    return Math.max(0, ...list.filter(x => x.env.value > 0).map(x => {
      const bars = barsAt(cage, x.s), sd = cage.stirrups.dia;
      const tension = faceLayout(sag ? bars.bottom : bars.top, d.b, c.cover, sd);
      const opposite = faceLayout(sag ? bars.top : bars.bottom, d.b, c.cover, sd);
      const result = engineFlexureDesign(EDITION, fc, fy, d.b, d.h, d.h - tension.centroidFromFace, opposite.centroidFromFace, x.env.value, x.n, sag ? d.flange : undefined);
      return result.kind === 'impossible' ? Infinity : compressionMargin(c) * result.AsComp;
    }));
  };
  const req: Requirement = {
    bottom: bottomReq, top: topReq, skin, neglect: tor.neglect, torsion: torsionAt, bySection,
    held: (cage) => heldNeed(cage, { top: compressionAt(cage, true) > 1e-6, bottom: compressionAt(cage, false) > 1e-6 }, Math.min(d.b, d.h), c.course ? CIRSOC_HELD : ACI_HELD),
  };
  const sides: Pick<BeamAdopted, 'torsionLong'> = tor.neglect && !skin ? {} : { torsionLong: perimeterBars(webOf(d, c.cover, c.stirrupDia), tor.neglect ? null : { al: Math.max(torsion0.al, torsion0.alMin), gap: ACI_TORSION_GAP, dia: 10 }, skin, (f) => beamBarWhere(sideList(c), f)) };
  const areasFor = (dia: number) => firstAreas(req, { top: provisionalTop, bottom: provisionalBottom }, sides, 2 * barArea(dia));
  const bottom0 = proposeBeamFace(areasFor(0).bottom, d.b, d.h, c.cover, c.stirrupDia, c.diameters);
  const hanger = c.course ? torsionBar(c, Math.max(10, c.stirrupDia, Math.ceil(Math.max(...bottom0.map((g) => g.dia)) * cr.beamHangerShare))) : hangerBar(c);
  const first = areasFor(hanger);
  const initial: BeamAdopted = {
    bottom: bottom0,
    top: first.top > 0 ? proposeBeamFace(first.top, d.b, d.h, c.cover, c.stirrupDia, c.diameters) : [{ count: 2, dia: hanger }],
    stirrups: proposeStirrups(perLeg, legs, roundDown(sMax), c),
    ...sides,
  };
  const seisOf = (x: BeamAdopted) => (c.seismic?.inpres ? beamInpres103(d, c, x, (sec) => barsAt(x, sec), fmt) : c.seismic ? beamSeismic(d, { ...c, overstrength: c.seismic.overstrength }, x, (sec) => barsAt(x, sec), fmt) : null);
  let proposed = initial, iterations = 0;
  if (!adopted && (provisionalTop > 0 || provisionalBottom > 0)) {
    const faces = searchFaces(initial, first.bottom, first.top || barArea(hanger) * 2, d, c, cage =>
      flexChecks(c, d, cage).every(f => f.ok)
      && groupsArea(cage.top) >= compressionAt(cage, true)
      && groupsArea(cage.bottom) >= compressionAt(cage, false));
    if (faces) proposed = faces;
  }
  let ev = evaluate(d, c, proposed, req, read); proposed = ev.cage;
  let seis = seisOf(proposed);
  const holds = () => ev.all && (!seis || seis.checks.every((k) => k.ok || (!!c.seismic?.inpres && SECTION_103.has(k.label))));
  const loop = () => {
    for (let k = 0; !holds() && k < MAX_ITERATIONS; k++) {
      iterations++;
      proposed = improve(proposed, ev, d, c, req.skin);
      if (seis) proposed = improveSeismic(proposed, seis, d, c);
      ev = evaluate(d, c, proposed, req, read); proposed = ev.cage;
      seis = seisOf(proposed);
    }
  };
  const loopCombos = () => {
    for (let k = 0; holds() && k < MAX_ITERATIONS; k++) {
      const t = comboTable(d, c, proposed, fmt, read);
      if (t.rows.every((r) => r.ok)) return;
      const next = improveForCombos(proposed, t, d, c);
      if (JSON.stringify(next) === JSON.stringify(proposed)) return;
      iterations++;
      proposed = next;
      ev = evaluate(d, c, proposed, req, read); proposed = ev.cage; seis = seisOf(proposed);
      loop();
    }
  };
  loop();
  if (!adopted && !ev.flex.every((f) => f.ok)) {
    const faces = searchFaces(proposed, first.bottom, first.top, d, c, (x) => flexChecks(c, d, x).every((f) => f.ok));
    proposed = faces ?? { ...proposed, bottom: initial.bottom, top: initial.top };
    ev = evaluate(d, c, proposed, req, read); proposed = ev.cage; seis = seisOf(proposed);
    if (faces) loop();
  }
  if (!adopted) loopCombos();
  const e = adopted ? evaluate(d, c, adopted, req, read) : ev, a = e.cage;
  const compTop = compressionAt(a, true), compBottom = compressionAt(a, false);
  const seisA = adopted ? seisOf(a) : seis;
  const ta = e.torsion;
  const { al: alReq, alMin } = ta, sMaxA = ta.sMax;

  const f2 = (v: number) => fmt(v);
  const combos = comboTable(d, c, a, fmt, read);
  const missing = missingForceCheck(d.missing, d.combos.length, d.oblique), asked = withTorsionShare(req, a);
  const verifications: CheckLine[] = [
    ...(missing ? [missing] : []),
    ...flangeUnknownCheck(d),
    ...(d.combos.some(ambiguousSummary) ? [check('rcSheets.v.concurrentBeamStations', false, { demand: d.combos.filter(ambiguousSummary).map(k => k.combo).join(', ') })] : []),
    ...e.flex.filter((x) => x.mu > 1e-6).map((x) => check(x.sign === 'pos' ? `rcSheets.v.flexPos.${x.section}` : `rcSheets.v.flexNeg.${x.section}`, x.ok, {
      clause: '§22.2, §21.2', demand: `${f2(x.mu)} kN·m`, capacity: `${f2(x.phiMn)} kN·m`, ratio: ratioOf(x.mu, x.phiMn),
    })),
    ...e.flex.filter((x) => x.mu > 1e-6 && !x.ductile).map((x) => check('rcSheets.v.ductility', false, { clause: '§9.3.3.1', demand: `εt = ${fmt(x.epsT * 1000)} ‰`, capacity: `≥ ${fmt(x.epsTMin * 1000)} ‰` })),
    ...axialOnlyChecks(e.flex, '§22.4, §22.2', fmt),
    ((g) => check('rcSheets.v.minBottom', e.areaBottom, { clause: '§9.6.1.2, §9.6.1.3', demand: `${f2(g.req)} cm²`, capacity: `${f2(g.area)} cm²`, ratio: ratioOf(g.req, g.area) }))(areaAt(a, asked, 'pos', asked.bottom)),
    ...(asked.top > 0 ? [((g) => check('rcSheets.v.minTop', e.areaTop, { clause: '§9.6.1.2, §9.6.1.3', demand: `${f2(g.req)} cm²`, capacity: `${f2(g.area)} cm²`, ratio: ratioOf(g.req, g.area) }))(areaAt(a, asked, 'neg', asked.top))] : []),
    check('rcSheets.v.fitBottom', e.fitBottom, { clause: '§25.2.1' }),
    check('rcSheets.v.fitTop', e.fitTop, { clause: '§25.2.1' }),
    check('rcSheets.v.crack', e.crackBottom.ok && e.crackTop.ok, { clause: '§24.3.2', demand: `s = ${fmt(Math.max(e.crackBottom.s, topReq > 0 ? e.crackTop.s : 0) * 100, 1)} cm`, capacity: `≤ ${fmt(e.crackBottom.max * 100, 1)} cm` }),
    check('rcSheets.v.shear', e.shear.status !== 'fail', { clause: '§22.5', demand: `${f2(e.shear.Vu)} kN`, capacity: `${f2(e.shear.phiVn)} kN`, ratio: e.shear.ratio }),
    ...((j) => (j ? [check('rcSheets.v.flangeJoint', false, { clause: withCriterion('§22.9'), demand: `vu = ${f2(j.vu)} kN/m → Avf ≥ ${f2(j.avf)} cm²/m`, capacity: `φ·min(0,2f'c; 5,5 MPa)·hf = ${f2(j.cap)} kN/m`, ratio: ratioOf(j.vu, j.cap) })] : []))(flangeJoint(d, c, e.shear.d)),
    check('rcSheets.v.stirrupLegs', a.stirrups.legs >= e.requiredLegs && a.stirrups.legs <= e.supportedLegs, { clause: '§9.7.6.2.2', demand: String(a.stirrups.legs), capacity: `${e.requiredLegs} ≤ n ≤ ${e.supportedLegs}` }),
    check('rcSheets.v.stirrupSpacing', a.stirrups.spacing <= e.sShear + 1e-6, { clause: `${ta.tor.neglect ? '§9.7.6.2.2' : '§9.7.6.2.2, §9.7.6.3.3'}${e.sShear >= courseCap - 1e-9 ? `; ${CRITERION}` : ''}`, demand: `${fmt(a.stirrups.spacing * 100, 1)} cm`, capacity: `≤ ${fmt(e.sShear * 100, 1)} cm` }),
    ...heldChecks(e.held, a, fmt),
    ...(ta.tor.neglect ? [check('rcSheets.v.torsionNeglect', true, { clause: '§22.7.1', demand: `${f2(d.tu.value)} kN·m`, capacity: `< ${f2(PHI_V * ta.tor0.Tcr / 4)} kN·m` })] : [
      check('rcSheets.v.stirrupsVT', e.ok.stirrups, { clause: '§22.5.8, §22.7.6', demand: `${f2(e.perLegRequired)} cm²/m`, capacity: `${f2(e.perLegProvided)} cm²/m`, ratio: ratioOf(e.perLegRequired, e.perLegProvided) }),
      check('rcSheets.v.transverseMin', e.ok.transverseMin, { clause: '§9.6.4.2', demand: `${f2(e.transverseMin)} cm²/m`, capacity: `${f2(e.transverseProvided)} cm²/m`, ratio: ratioOf(e.transverseMin, e.transverseProvided) }),
      check('rcSheets.v.al', e.ok.al, { clause: '§22.7.6.1, §9.6.4.3', demand: `${f2(Math.max(alReq, alMin))} cm²`, capacity: `${f2(e.alProvided)} cm²`, ratio: ratioOf(Math.max(alReq, alMin), e.alProvided) }),
      check('rcSheets.v.alSpacing', e.ok.alSpacing, { clause: '§9.7.5.1', demand: `${fmt(Number.isFinite(e.alSpacing) ? e.alSpacing * 100 : 0, 1)} cm`, capacity: '≤ 30 cm' }),
      check('rcSheets.v.alDia', e.ok.alDia, { clause: '§9.7.5.2', demand: a.torsionLong?.perSide ? `Ø${a.torsionLong.dia}` : '—', capacity: `≥ Ø${fmt(e.twist?.dia ?? 0, 1)}` }),
      check('rcSheets.v.torsionSection', e.ok.torsionSection, { clause: '§22.7.7.1' }),
    ]),
    ...(c.course && d.b > cr.beamFourLegsWidth + 1e-9 ? [check('rcSheets.v.wideLegs', a.stirrups.legs >= 4, { clause: withCriterion(), demand: `bw = ${fmt(d.b * 100, 0)} cm > ${fmt(cr.beamFourLegsWidth * 100, 0)} cm: ${a.stirrups.legs}`, capacity: '≥ 4' })] : []),
    ...(c.coverTable ? [mainCoverCheck(c.cover, a.stirrups.dia, largestBar(a), c.coverTable.control, fmt)] : []),
    ...(skin ? [skinCheck('rcSheets.v.skin', '§9.7.2.3', a, skin, fmt)] : []),
    ...(seisA?.checks ?? []),
    ...((w) => (w ? [check('rcSheets.v.everyCombo', w.ok, { clause: '§22.2, §22.5, §22.7', demand: w.combo, ratio: w.ratio })] : []))(worstCombo(combos)),
  ];
  const allOk = verifications.every((v) => v.ok);
  const generous = isGenerous(verifications);

  const steps: StepGroup[] = [
    dataSteps(d, c, fmt),
    flexureSteps('rcSheets.g.flexBottom', d, c, gPos.r, gPos.env, gPos.n, `rcSheets.sec.${gPos.s}`, barsAt(a, gPos.s).bottom, minimumRoute, e.flex.filter((x) => x.sign === 'pos'), fmt),
    ...(topReq > 0 ? [flexureSteps('rcSheets.g.flexTop', d, c, gNeg.r, gNeg.env, gNeg.n, `rcSheets.sec.${gNeg.s}`, barsAt(a, gNeg.s).top, minimumRoute, e.flex.filter((x) => x.sign === 'neg'), fmt)] : []),
    shearSteps(d, c, shear, e.shear, a.stirrups, e.sShear, fmt),
    torsionSteps(d, ta.tor0, ta.tor, ta.tuDesign, e, alReq, alMin, a, fmt),
    ...(seisA ? [{ title: c.seismic?.inpres ? 'rcSheets.g.seismic103' : 'rcSheets.g.seismic', steps: seisA.steps }] : []),
    {
      title: 'rcSheets.g.proposal',
      steps: [
        adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'As(d) → φMn ≥ Mu; εt ≥ εt,min; s ≤ s,max', value: String(iterations), ok: ev.all },
      ],
    },
  ];

  return {
    family: 'beam', key: d.key, name: d.name, level: d.level, b: d.b, h: d.h, length: d.length, demand: d,
    req: { minimumRoute, bottom: asked.bottom, top: asked.top, bottomAt: gPos.s, topAt: gNeg.s, stirrupPerLeg: e.perLegRequired, legs: e.requiredLegs, sMax: sMaxA, al: Math.max(alReq, alMin), torsionNeglected: ta.tor.neglect, tuDesign: ta.tuDesign, tuNeglect: PHI_V * ta.tor0.Tcr / 4, twist: { none: PHI_V * ta.tor0.Tcr / 4 }, bySection: asked.bySection, ...(compTop > 0 || compBottom > 0 ? { compression: { top: compTop, bottom: compBottom } } : {}) },
    proposed, adopted: a, isAdopted: !!adopted, iterations: adopted ? 0 : iterations, flexure: e.flex, verifications, combos: { headers: combos.headers, rows: combos.rows.map(({ short: _, ...r }) => r) },
    status: allOk ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
  };
}

const largestBar = (a: BeamAdopted): number =>
  Math.max(0, ...[...a.top, ...a.bottom, ...Object.values(a.at ?? {}).flatMap((x) => [...x.top, ...x.bottom])].filter((g) => g.count > 0).map((g) => g.dia));

const ambiguousSummary = (k: BeamComboForces) => !k.stations && ((k.v !== 0 && k.t !== 0) || [k.nSpan, k.nEnd, ...(k.v !== 0 ? [k.nV] : [])].some(n => n !== k.nStart));

function comboTable(d: BeamDemand, c: BeamContext, a: BeamAdopted, fmt: Fmt, read: StationCheck): { headers: string[]; rows: Array<ComboTable['rows'][number] & { short: { bottom: boolean; top: boolean; stirrups: boolean } }> } {
  const sd = a.stirrups.dia;
  const p = paramsOf(d, c, sd);
  const own = flexuralCage(a), S = barsAt(own, 'start'), M = barsAt(own, 'span'), E = barsAt(own, 'end');
  const qs: BeamSectionQuery[] = [];
  for (const k of d.combos) {
    qs.push(sectionQuery(c, d, M.bottom, M.top, sd, k.nSpan, undefined, true), sectionQuery(c, d, S.top, S.bottom, sd, k.nStart), sectionQuery(c, d, E.top, E.bottom, sd, k.nEnd),
      sectionQuery(c, d, S.bottom, S.top, sd, k.nStart, undefined, true), sectionQuery(c, d, E.bottom, E.top, sd, k.nEnd, undefined, true), sectionQuery(c, d, M.top, M.bottom, sd, k.nSpan));
  }
  const ans = evaluateBeamSections(qs) ?? [];
  const cap = (i: number) => phiMnOf(ans[i]);
  const legs = Math.max(1, a.stirrups.legs);
  const perLegProvided = a.stirrups.spacing > 0 ? barArea(sd) / a.stirrups.spacing : 0;
  const tcr = checkTorsion(p, shearTorsion(0, 0), EDITION).Tcr;
  const rows = d.combos.map((k, i) => {
    if (k.stations) {
      const checked = k.stations.map((p) => {
        const b = read.bending(a, p), stir = p.shear ? read.hoops(a, p).stir : 0;
        return { p, ...b, stir, ratio: Math.max(b.flex, b.relieved, stir) };
      });
      const worst = checked.reduce<typeof checked[number] | undefined>((w, r) => !w || r.ratio > w.ratio ? r : w, undefined);
      const ratio = worst?.ratio ?? Infinity;
      return { combo: k.combo, values: [fmt(k.mStart, 1), fmt(k.mSpan, 1), fmt(k.mEnd, 1), fmt(worst?.p.v ?? 0, 1), fmt(worst?.p.t ?? 0, 1), fmt(worst?.p.n ?? 0, 1)],
        ratio, ok: ratio <= 1 + 1e-6, short: { bottom: checked.some(r => (r.p.m >= 0 ? r.flex : r.relieved) > 1), top: checked.some(r => (r.p.m < 0 ? r.flex : r.relieved) > 1), stirrups: checked.some(r => r.stir > 1) } };
    }
    if (ambiguousSummary(k)) return { combo: k.combo, values: [k.mStart, k.mSpan, k.mEnd, k.v, k.t, k.nV].map(v => fmt(v, 1)),
      ratio: Infinity, ok: false, short: { bottom: false, top: false, stirrups: false } };
    const o = i * 6;
    const mRatio = (m: number, iPos: number, iNeg: number) => (m >= 0 ? ratioOf(m, cap(iPos)) : ratioOf(-m, cap(iNeg)));
    const posAt = { start: o + 3, span: o, end: o + 4 }, negAt = { start: o + 1, span: o + 5, end: o + 2 };
    const sp = peakSection(d, k.xPos) ?? 'span', sn = peakSection(d, k.xNeg);
    const axial = Math.max(zeroMomentRatio(k.mStart, k.nStart, () => !!ans[o + 3]?.flexureValid), zeroMomentRatio(k.mSpan, k.nSpan, () => !!ans[o]?.flexureValid), zeroMomentRatio(k.mEnd, k.nEnd, () => !!ans[o + 4]?.flexureValid));
    const flex = Math.max(axial, mRatio(k.mStart, o + 3, o + 1), mRatio(k.mSpan, o, o + 5), mRatio(k.mEnd, o + 4, o + 2), ratioOf(k.mPos, cap(posAt[sp])),
      ratioOf(k.mNeg, sn ? cap(negAt[sn]) : Math.min(cap(o + 1), cap(o + 2), cap(o + 5))));
    const sh = checkShear(p, k.v, k.nV, { edition: EDITION, AsTensionCm2: groupsArea(a.bottom) }, { legs: a.stirrups.legs, spacing: a.stirrups.spacing });
    const t = c.torsion === 'compatibility' ? Math.min(k.t, PHI_V * tcr) : k.t;
    const tor = checkTorsion(p, shearTorsion(k.v, t), EDITION);
    const stir = ratioOf((sh.AvOverSReq ?? 0) / legs + (tor.neglect ? 0 : tor.AtOverS), perLegProvided);
    const ratio = Math.max(flex, stir, ratioOf(k.v, sh.phiVn));
    const sag = Math.max(mRatio(Math.max(0, k.mStart), o + 3, o + 1), mRatio(Math.max(0, k.mSpan), o, o + 5), mRatio(Math.max(0, k.mEnd), o + 4, o + 2), ratioOf(k.mPos, cap(posAt[sp])));
    const short = { bottom: sag > 1 + 1e-6, top: flex > 1 + 1e-6 && sag <= flex - 1e-9, stirrups: Math.max(stir, ratioOf(k.v, sh.phiVn)) > 1 + 1e-6 };
    return { combo: k.combo, values: [fmt(k.mStart, 1), fmt(k.mSpan, 1), fmt(k.mEnd, 1), fmt(k.v, 1), fmt(k.t, 1), fmt(k.nSpan, 1)], ratio, ok: ratio <= 1 + 1e-6, short };
  });
  return { headers: ['M i', 'M x*', 'M j', 'V', 'T', 'N'], rows };
}

/** The combination the adopted bars fit worst, when one of them does not. */
const worstCombo = (t: ReturnType<typeof comboTable>) => t.rows.reduce<(typeof t.rows)[number] | undefined>((w, x) => (!w || x.ratio > w.ratio ? x : w), undefined);

/** More of what a failing combination lacks: steel on the face its moment pulls, or stirrups. */
function improveForCombos(a: BeamAdopted, t: ReturnType<typeof comboTable>, d: BeamDemand, c: BeamContext): BeamAdopted {
  const next: BeamAdopted = JSON.parse(JSON.stringify(a));
  const bad = t.rows.filter((r) => !r.ok);
  const sd = next.stirrups.dia;
  if (bad.some((r) => r.short.bottom)) next.bottom = bumpFace(next.bottom, d, c, sd);
  if (bad.some((r) => r.short.top)) next.top = bumpFace(next.top, d, c, sd);
  if (bad.some((r) => r.short.stirrups)) {
    const more = moreStirrup(next.stirrups, c, 0.15);
    if (more) next.stirrups = more;
    else if (moreLegsHold(next)) next.stirrups.legs += 2;
  }
  return next;
}

/** The thinnest of the beams' bars in the project's list that `ok` takes, else the thickest of them, mm. */
export function beamBarWhere(c: Pick<BeamContext, 'diameters'>, ok: (dia: number) => boolean): number {
  const own = listIn(c.diameters, BEAM_BAR_RANGE);
  const pool = own.length ? own : [...c.diameters].sort((p, q) => p - q);
  return pool.find(ok) ?? pool[pool.length - 1] ?? 25;
}

const sideList = (c: BeamContext) => ({ diameters: c.sideDiameters ?? c.diameters });

export const torsionBar = (c: Pick<BeamContext, 'diameters'>, least: number): number => beamBarWhere(c, (x) => x >= least - 1e-9);

/** The two top bars a beam with no hogging moment carries its stirrups on: the thinnest of the list from Ø10. */
export const hangerBar = (c: Pick<BeamContext, 'diameters'>): number => torsionBar(c, 10);

function dataSteps(d: BeamDemand, c: BeamContext, f: Fmt): StepGroup {
  const src = (s: Signed) => (s.source ? ` (${s.source.combo})` : '');
  const sec = (name: SectionName, e: SectionEnv): Step => ({
    label: `rcSheets.sec.${name}`, formula: `x = ${f(e.x)} m`,
    value: `M⁺ = ${f(e.pos.value)}${src(e.pos)} · M⁻ = ${f(e.neg.value)}${src(e.neg)} kN·m`,
  });
  return {
    title: 'rcSheets.g.data',
    steps: [
      { label: 'rcSheets.s.section', formula: 'b × h · L', value: `${f(d.b * 100, 0)} × ${f(d.h * 100, 0)} cm · ${f(d.length)} m` },
      { label: 'rcSheets.s.materials', formula: "f'c · fy", value: `${f(c.mat.fc, 0)} · ${f(c.mat.fy, 0)} MPa` },
      { label: 'rcSheets.s.cover', formula: 'r', value: `${f(c.cover * 100, 1)} cm` },
      d.faces ? { label: 'rcSheets.s.atFaces', formula: 'Mu(x = c) · Vu, Tu(x = c + d)', value: `${f(d.faces.start * 100, 0)} · ${f(d.faces.end * 100, 0)} cm; d = ${f(d.faces.shearAt * 100, 0)} cm` } : { label: 'rcSheets.s.assumptionAxis', value: '' },
      ...(d.flange ? [{ label: 'rcSheets.s.flange', formula: `${d.flange.kind === 'L' ? 'bf = bw + min(6hf; sw/2; ln/12)' : 'bf = bw + Σ min(8hf; sw/2; ln/8)'} (6.3.2.1)${d.flange.own ? '; T' : ''}${d.flange.reduced ? `; bf − 40 % (${CRITERION})` : ''}`, value: `bf = ${f(d.flange.bf * 100, 0)} cm; hf = ${f(d.flange.hf * 100, 0)} cm` }] : []),
      sec('start', d.start), sec('span', d.span), sec('end', d.end),
      ...(d.negAny.value > Math.max(d.start.neg.value, d.span.neg.value, d.end.neg.value) + 1e-6
        ? [{ label: 'rcSheets.s.negAny', formula: `x = ${f(d.negAny.source?.x ?? 0)} m`, value: `M⁻ = ${f(d.negAny.value)} kN·m${src(d.negAny)}` }] : []),
      { label: 'rcSheets.s.vu', formula: 'Vu', value: `${f(d.vu.value)} kN${src(d.vu)}` },
      { label: 'rcSheets.s.tu', formula: 'Tu', value: `${f(d.tu.value)} kN·m${src(d.tu)}` },
    ],
  };
}

function flexureSteps(
  title: string, d: BeamDemand, c: BeamContext, r: ReturnType<typeof checkSheetFlexure>, mu: Signed, nc: number, where: string,
  bars: BarGroup[], minimumRoute: MinimumRoute, checks: FlexureCheck[], f: Fmt,
): StepGroup {
  const fy = c.mat.fy, fc = c.mat.fc;
  const b1 = beta1(fc);
  const etc = tensionControlledStrain(fy, EDITION);
  const epsMin = ductilityStrain(fy, EDITION);
  const mus = mu.value + nc * (r.d - d.h / 2);
  const a = r.aReq, flange = title === 'rcSheets.g.flexBottom' ? d.flange : undefined;
  const wingDepth = Math.min(a, flange?.hf ?? 0);
  const wingArea = Math.max(0, (flange?.bf ?? d.b) - d.b) * wingDepth;
  const area = a * d.b + wingArea;
  const cc = 0.85 * fc * 1000 * area;
  const centroid = area > 0 ? (a * d.b * a + wingArea * wingDepth) / (2 * area) : 0;
  const phi = r.epsilonT > 0 ? phiFromStrain(r.epsilonT, fy, 'ties', EDITION) : 0.9;
  const steps: Step[] = [
    { label: where, formula: `Mu = ${f(mu.value)} kN·m; Nu = ${f(nc)} kN`, value: mu.source?.combo ?? '' },
    { label: 'rcSheets.s.d', formula: 'd = h − r − Øe − Øl/2', value: `${f(r.d * 100, 1)} cm` },
    { label: 'rcSheets.s.mus', formula: 'Mus = Mu + Nu·(d − h/2)', value: `${f(mus)} kN·m` },
    { label: 'rcSheets.s.hypA', formula: `εc = 3 ‰, εt ≥ εty + 3 ‰ = ${f(etc * 1000, 2)} ‰ → φ = 0.90`, value: '' },
    { label: 'rcSheets.s.alphaBeta', formula: 'α1 · β1', value: `${f(0.85)} · ${f(b1, 3)}` },
  ];
  if (mu.value <= 1e-6) {
    steps.push({ label: 'rcSheets.s.noMoment', value: '' });
  } else {
    steps.push(
      { label: 'rcSheets.s.c', formula: flange ? "a = β1·c" : "Cc = α1·f'c·β1·c·b → c", value: `${f(r.c * 100, 2)} cm` },
      { label: 'rcSheets.s.cc', formula: flange ? "Cc = α1·f'c·[a·bw + min(a,hf)·(bf−bw)]; jdc = d − ȳc" : "Cc = α1·f'c·a·b; jdc = d − a/2", value: `${f(cc, 1)} kN; ${f((r.d - centroid) * 100, 1)} cm` },
      { label: 'rcSheets.s.epsT', formula: 'εt = εc·(d − c)/c', value: `${f(r.epsilonT * 1000, 2)} ‰ → φ = ${f(phi, 3)}`, ok: r.epsilonT >= epsMin - 1e-9 },
    );
    if (r.isDoublyReinforced && r.AsComp) steps.push({ label: 'rcSheets.s.compression', formula: "A's (Cs = ΔM/jds)", value: `${f(r.AsComp)} cm²` });
    steps.push({ label: 'rcSheets.s.asStrength', formula: 'T = Mus/(φ·jdc) − Nu/φ; As = T/fy', value: `${f(r.AsFlexural)} cm²` });
  }
  steps.push(
    { label: 'rcSheets.s.asMin', formula: "As,min = max(√f'c/(4·fy); 1.4/fy)·bw·d", value: `${f(r.AsMin)} cm²` },
    { label: 'rcSheets.s.asReq', formula: minimumRoute === 'surplus' ? 'As,nec = 4/3·As (§9.6.1.3)' : 'As,nec = max(As; As,min) (§9.6.1.2)', value: `${f(r.AsReq)} cm²` },
    { label: 'rcSheets.s.adopted', formula: groupsLabel(bars), value: `${f(groupsArea(bars))} cm²`, ok: groupsArea(bars) >= r.AsReq - 1e-6 },
  );
  for (const k of checks.filter((x) => x.mu > 1e-6)) {
    steps.push({ label: `rcSheets.sec.${k.section}`, formula: `d = ${f(k.d * 100, 1)} cm; εt = ${f(k.epsT * 1000, 2)} ‰ ≥ ${f(k.epsTMin * 1000, 2)} ‰`, value: `φMn = ${f(k.phiMn)} ≥ ${f(k.mu)} kN·m`, ok: k.ok });
  }
  return { title, steps };
}

function shearSteps(d: BeamDemand, c: BeamContext, s: ReturnType<typeof checkShear>, sa: ReturnType<typeof checkShear>, st: Stirrups, sMax: number, f: Fmt): StepGroup {
  const sq = shearSqrtFc(c.mat.fc);
  const vc = s.phiVc / PHI_V;
  const l1 = 0.33 * sq * d.b * s.d * 1000, l2 = 0.66 * sq * d.b * s.d * 1000;
  const zone = s.Vs <= 1e-9 ? 'rcSheets.s.zone1' : s.Vs <= l1 ? 'rcSheets.s.zone2' : s.Vs <= l2 ? 'rcSheets.s.zone3' : 'rcSheets.s.zoneOver';
  return {
    title: 'rcSheets.g.shear',
    steps: [
      { label: 'rcSheets.s.vu', formula: 'Vu', value: `${f(d.vu.value)} kN${d.vu.source ? ` (${d.vu.source.combo})` : ''}` },
      { label: 'rcSheets.s.vc', formula: 'Vc (Tabla 22.5.5.1)', value: `${f(vc)} kN` },
      { label: 'rcSheets.s.vs', formula: 'Vs = Vu/φ − Vc', value: `${f(s.Vs)} kN` },
      { label: zone, formula: `0.33·√f'c·bw·d = ${f(l1, 1)} kN; 0.66·√f'c·bw·d = ${f(l2, 1)} kN`, value: `s,max = ${f(sMax * 100, 1)} cm`, ok: s.Vs <= l2 + 1e-6 },
      { label: 'rcSheets.s.avMin', formula: 'Av,min/s (§9.6.3.4)', value: `${f(s.AvOverSMin)} cm²/m` },
      { label: 'rcSheets.s.avReq', formula: 'Av/s = Vs/(fyt·d)', value: `${f(s.AvOverSReq ?? 0)} cm²/m` },
      { label: 'rcSheets.s.stirrups', formula: stirrupsLabel(st), value: '' },
      { label: 'rcSheets.s.verifyShear', formula: 'φVn = φ·(Vc + Av·fyt·d/s)', value: `${f(sa.phiVn)} ≥ Vu = ${f(d.vu.value)} kN`, ok: sa.status !== 'fail' },
    ],
  };
}

function torsionSteps(
  d: BeamDemand, t0: ReturnType<typeof checkTorsion>, t: ReturnType<typeof checkTorsion>, tuDesign: number,
  e: Evaluation, alReq: number, alMin: number, a: BeamAdopted, f: Fmt,
): StepGroup {
  const th = PHI_V * t0.Tcr / 4;
  const steps: Step[] = [
    { label: 'rcSheets.s.tth', formula: "φ·Tth = φ·0.083·√f'c·Acp²/pcp", value: `${f(th)} kN·m` },
  ];
  if (t0.neglect) {
    steps.push({ label: 'rcSheets.s.torsionNeglected', formula: `Tu = ${f(d.tu.value)} < φ·Tth`, value: '', ok: true });
  } else {
    if (tuDesign < d.tu.value) steps.push({ label: 'rcSheets.s.compatibility', formula: "Tu ≤ φ·0.33·√f'c·Acp²/pcp (§22.7.3.2)", value: `${f(tuDesign)} kN·m` });
    steps.push(
      { label: 'rcSheets.s.atReq', formula: 'At/s = Tu/(φ·2·A0·fyt·cotθ), A0 = 0.85·Aoh', value: `${f(t.AtOverS)} cm²/m` },
      { label: 'rcSheets.s.legReq', formula: 'Av/(n·s) + At/s', value: `${f(e.perLegRequired)} cm²/m` },
      { label: 'rcSheets.s.legProv', formula: `${stirrupsLabel(a.stirrups)}: Ab/s`, value: `${f(e.perLegProvided)} cm²/m`, ok: e.ok.stirrups },
      { label: 'rcSheets.s.transverseMin', formula: "(Av + 2At)/s ≥ max(0.062·√f'c; 0.35)·bw/fyt", value: `${f(e.transverseMin)} ≤ ${f(e.transverseProvided)} cm²/m`, ok: e.ok.transverseMin },
      { label: 'rcSheets.s.alReq', formula: 'Al = (At/s)·ph·(fyt/fy)', value: `${f(alReq)} cm²` },
      { label: 'rcSheets.s.alMin', formula: "Al,min = 0.42·√f'c·Acp/fy − (At/s)·ph·fyt/fy", value: `${f(alMin)} cm²` },
      { label: 'rcSheets.s.alProv', formula: sidesLabel(a.torsionLong, f), value: `${f(e.alProvided)} cm²`, ok: e.ok.al && e.ok.alSpacing && e.ok.alDia },
      { label: 'rcSheets.s.torsionSection', formula: "√((Vu/bw·d)² + (Tu·ph/1.7·Aoh²)²) ≤ φ·(Vc/bw·d + 0.66·√f'c)", value: '', ok: e.ok.torsionSection },
    );
  }
  return { title: 'rcSheets.g.torsion', steps };
}

/**
 * The shear along the joint of a flange with its web (§22.9, shear friction across the joint;
 * FIUBA §8.11): the compression an overhang takes enters it along the span, a share of Vu/jd; the
 * slab's bars across the beam carry it, `avf` cm² a metre with μ = 1,4 (cast monolithically).
 */
export function flangeJoint(d: Pick<BeamDemand, 'flange' | 'b' | 'vu'>, c: Pick<BeamContext, 'mat'>, dEff: number): { vu: number; cap: number; avf: number } | null {
  const f = d.flange;
  if (!f || f.bf <= d.b + 1e-6 || d.vu.value <= 0) return null;
  const share = ((f.bf - d.b) / f.bf) * (f.kind === 'L' ? 1 : 0.5);
  const vu = (d.vu.value / Math.max(1e-3, dEff - f.hf / 2)) * share;
  const phi = 0.75, mu = 1.4;
  const cap = phi * Math.min(0.2 * c.mat.fc, 5.5) * 1000 * f.hf;
  return { vu, cap, avf: (vu / (phi * mu * c.mat.fy * 1000)) * 1e4 };
}

