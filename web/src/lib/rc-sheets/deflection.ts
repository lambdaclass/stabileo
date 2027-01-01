/**
 * Deflections of the beams and slabs the sheets design, under each code's own rules: the depth
 * that needs no calculation, and otherwise the deflection on the cracked section under the
 * unfactored loads, immediate and long-term, against the code's limit. A code's rules arrive
 * through `codes/index.ts`; this module only knows their shape.
 *
 * The analysis gives the service response. A beam's comes from its own moment diagram: the chord
 * deflection of a span is ∫∫M/EI, so `k = ∫∫M` (kN·m³) under each load group is what the span
 * carries, and on an effective inertia Ie it deflects k/(Ec·Ie). A slab's comes from its shells'
 * displacements, `k = δ·E·h³/12` per metre. Both stay put when the section changes, which is what
 * lets a resize ask a smaller or deeper member the same question.
 */
import { offAlong, type OffLine } from './plan-support';
import type { Aci08Set, NtcRules } from './aci318-08/basis';
import { DEFLECTION_ROOF_SERVICE } from './missing-input';
import type { BeamDemand, BeamRow } from './beam-row';
import type { SlabDemand, SlabFace, SlabRow } from './slab-row';
import type { Fmt } from './format';
import { faceLayout, groupsArea, meshArea, proposeBeamFace, proposeMesh } from './bars';
import { DEFLECTION_SUPPORTS, LOAD_MONTHS, type DeflectionSettings, type DeflectionSupport, type LoadMonths } from './design-options';
import { check, isGenerous, type BeamAdopted, type CheckLine, type SlabAdopted, type Step, type StepGroup } from './types';
import { nameText, withCriterion } from './criteria';
import { ktOf } from './is456/basis';
import { nbrMat } from './nbr6118/basis';
import { INDOOR_HUMIDITY, creepOf, SPAN_CURVATURE, shrinkageDeflection } from './ec2/shrinkage-deflection';

export { DEFLECTION_SUPPORTS, LOAD_MONTHS, type DeflectionSettings, type DeflectionSupport, type LoadMonths };

export const DEFAULT_SUPPORTS: DeflectionSupport = 'nonFragile';
export const DEFAULT_MONTHS: LoadMonths = 60;
/** The live load's sustained share where neither the design data nor a sustained service combination states one: EN 1990 Table A1.1's ψ2 for dwellings and offices. */
export const DEFAULT_SUSTAINED = 0.3;

/** One load group on a span: `k` its chord deflection times the flexural stiffness (kN·m³ for a beam, kN·m³/m for a slab strip), `m` its moment where the effective inertia is read (kN·m, or kN·m/m). */
export interface LoadState { k: number; m: number }

/** The unfactored response of a span by load group: dead, live, and roof live, snow and rain. */
export interface ServiceSpan {
  states?: { sustained: LoadState; total: LoadState };
  alternatives?: ServiceSpan[];
  dead: LoadState; live: LoadState; roof: LoadState;
  /** Each group's moment along a beam span (sagging positive), where its supports' hogging is read. */
  along?: { dead: number[]; live: number[]; roof: number[]; /** The stations, m from the span's start. */ x?: number[] };
  /** [mx, my, mxy] by element key, kN·m/m, sagging positive, to be combined across groups at each element before Wood–Armer, never as per-group peaks; absent for a cantilever. */
  faces?: Record<'dead' | 'live' | 'roof', Record<string, readonly [number, number, number]>>;
  /** A slab whose groups' element fields do not list the same elements: no face and no strip moment is read from it. */
  invalidFields?: true;
  unsolved?: true;
  /** The load cases of each group, as the steps name them. */
  names: { dead: string; live: string; roof: string };
  /** The live load's sustained share in the project's sustained service combination, where it has one. */
  psiCombo?: number;
  generatedShare?: number;
  /** A slab: the strip whose bars the effective inertia reads, and the reference its sag was measured from. */
  strip?: { face: SlabFace; reference: 'edges' | 'corners' | 'root' };
}

/** A slab edge: shared with another panel, and what holds it (its stiffness ratio αf, §8.10.2.7; 0 where nothing, large for a wall). */
export interface SlabEdge { continuous: boolean; kind: 'beam' | 'wall' | 'columns' | 'free'; alpha: number; half: number }
export interface SlabEdges { x0: SlabEdge; x1: SlabEdge; y0: SlabEdge; y1: SlabEdge }

/** What a demand carries for its deflection: absent, the member is not checked (a foundation on the ground). */
export interface Serviceable { service?: ServiceSpan; edges?: SlabEdges; serviceOff?: true; serviceRefusal?: ServiceRefusal }

export interface ServiceRefusal { cases: string[]; message?: string; composite?: true; combination?: string; liveShare?: true; uncovered?: true; exclusive?: true; selection?: true }

export type SpanEnds = 'simple' | 'oneEnd' | 'both' | 'cantilever';

/** The section the effective inertia is read at, m and m²: midspan, or the root of a cantilever. */
export interface DeflectionSection { b: number; h: number; d: number; dPrime: number; As: number; AsPrime: number; AsReq: number; AsPrimeReq?: number; flange?: { bf: number; hf: number; tension?: boolean } }

export interface DeflectionInput {
  member: 'beam' | 'slab';
  flatRoof?: boolean;
  section: DeflectionSection;
  /** The span the tables and the limit read, m. */
  L: number;
  ends: SpanEnds;
  /** A two-way slab panel. */
  twoWay?: TwoWay;
  /** Flange width over web for EN 1992 §7.4.2(2). */
  flangeRatio?: number;
  fc: number; fy: number;
  service?: ServiceSpan;
  refusal?: ServiceRefusal;
  settings: DeflectionSettings;
  /** The sections over a beam span's continuous supports, bottom bars as `As`, for a code that averages their inertia with midspan's. */
  atSupports?: { start?: DeflectionSection; end?: DeflectionSection };
}

export interface TwoWay {
  unknownSupports?: true;
  /** Clear spans, m: the longer and the shorter. */
  lnLong: number; lnShort: number;
  /** Mean αf of the edges where all four have beams or walls; null otherwise. */
  alphaFm: number | null;
  exterior: boolean; edgeBeams: boolean;
  /** Discontinuous edges with no beam of αf ≥ 0.8 (§8.3.1.2.1). */
  bareEdges: number;
  /** No beam or wall on any edge. */
  flat: boolean;
  /** Share of the perimeter that is continuous (TS 500 αs). */
  continuousShare: number;
}

export interface DeflectionOutcome { line: CheckLine; group: StepGroup; ok: boolean; computed: boolean }

export interface DeflectionMechanics {
  /** The cracked transformed inertia of a rectangular section, m⁴. */
  crackedInertia(i: { b: number; h: number; d: number; dPrime: number; As: number; AsPrime: number; n: number }): { Icr: number; kd: number };
  /** The effective inertia of ACI 318-19 and CIRSOC 201-2025 Table 24.2.3.5 (Bischoff). */
  effectiveInertia(Ig: number, Icr: number, Mcr: number, Ma: number): number;
}

export function sectionStiffness(section: DeflectionSection, n: number, moment: number, strength: number, mech: Pick<DeflectionMechanics, 'crackedInertia'>) {
  const { b, h, flange } = section;
  const reverse = moment < 0;
  const d = reverse ? h - section.dPrime : section.d, dc = reverse ? h - section.d : section.dPrime;
  const As = reverse ? section.AsPrime : section.As, Ac = reverse ? section.As : section.AsPrime;
  if (!flange || flange.bf === b) {
    const Ig = b * h ** 3 / 12;
    const { Icr, kd } = mech.crackedInertia({ b, h, d, dPrime: dc, As, AsPrime: Ac, n });
    return { Ig, Mcr: strength * Ig / (h / 2), Icr, As, Ac, d, dc, centroid: h / 2, x: kd };
  }
  const { hf, bf } = flange;
  const start = Boolean(flange.tension) !== reverse ? h - hf : 0;
  const width = bf - b;
  const centre = start + hf / 2;
  const centroid = (b * h ** 2 / 2 + width * hf * centre) / (b * h + width * hf);
  const Ig = b * h * (h ** 2 / 12 + (h / 2 - centroid) ** 2) + width * hf * (hf ** 2 / 12 + (centre - centroid) ** 2);
  const Mcr = strength * Ig / (h - centroid);
  const clipped = (x: number) => Math.min(hf, Math.max(0, x - start));
  const transformed = (x: number, y: number, area: number) => (n - Number(y < x)) * area;
  const balance = (x: number) => {
    const cf = clipped(x);
    return b * x ** 2 / 2 + width * cf * (x - start - cf / 2)
      + transformed(x, d, As) * (x - d) + transformed(x, dc, Ac) * (x - dc);
  };
  let lo = 0, hi = h;
  for (let i = 0; i < 64; i++) {
    const x = (lo + hi) / 2;
    if (balance(x) > 0) hi = x;
    else lo = x;
  }
  const x = (lo + hi) / 2, cf = clipped(x);
  const Icr = b * x ** 3 / 3 + width * cf * (cf ** 2 / 12 + (x - start - cf / 2) ** 2)
    + transformed(x, d, As) * (x - d) ** 2 + transformed(x, dc, Ac) * (x - dc) ** 2;
  return { Ig, Mcr, Icr, As, Ac, d, dc, centroid, x };
}

export interface DeflectionCode {
  check(x: DeflectionInput, fmt: Fmt): DeflectionOutcome;
}

const refusedForRoof = (s: ServiceSpan): boolean => !!s.unsolved || (!s.alternatives?.length && !s.states && (s.roof.k !== 0 || s.roof.m !== 0 || !!s.names.roof));

export function serviceChecks(checkOne: DeflectionCode['check']): DeflectionCode {
  return { check(input, fmt) {
    const s = input.service;
    if (s?.alternatives?.length) {
      return s.alternatives.map(service => checkOne({ ...input, service }, fmt)).reduce((worst, next) =>
        (!next.ok && worst.ok) || (next.ok === worst.ok && (next.line.ratio ?? 0) > (worst.line.ratio ?? 0)) ? next : worst);
    }
    if (s && refusedForRoof(s)) {
      const result = checkOne({ ...input, service: undefined }, fmt);
      if (result.ok) return result;
      const steps = result.group.steps.filter((x) => x.label !== 'rcSheets.s.defl.noService');
      return { ...result, line: { ...result.line, label: DEFLECTION_ROOF_SERVICE }, group: { ...result.group, steps: [...steps, { label: 'rcSheets.s.defl.roofCases', value: nameText(s.names.roof), ok: false }] } };
    }
    return checkOne(input, fmt);
  } };
}

const ES = 200000;
const XI: Record<LoadMonths, number> = { 3: 1.0, 6: 1.2, 12: 1.4, 60: 2.0 };

/** The settings with their defaults, the sustained share from the service combination when the design data state none. */
export function resolved(s: DeflectionSettings | undefined, service?: ServiceSpan): Required<Omit<DeflectionSettings, 'always' | 'flatRoofGroups' | 'creep'>> & { always: boolean; sustainedFrom: 'option' | 'combination' | 'default' } {
  const own = s?.sustained;
  const sustainedFrom = own !== undefined ? 'option' : service?.psiCombo !== undefined ? 'combination' : 'default';
  return {
    supports: s?.supports ?? DEFAULT_SUPPORTS, months: s?.months ?? DEFAULT_MONTHS,
    sustained: own ?? service?.psiCombo ?? DEFAULT_SUSTAINED, always: s?.always === true, sustainedFrom,
  };
}

/** The sustained and total states: D + ψ·L, and D + L + (Lr, S, R) at 1.0. */
export function combinedStates(sv: ServiceSpan, psi: number): { dead: LoadState; sustained: LoadState; total: LoadState } {
  if (sv.states) return { dead: sv.dead, ...sv.states };
  const add = (...xs: Array<[LoadState, number]>): LoadState => ({ k: xs.reduce((s, [x, f]) => s + f * x.k, 0), m: xs.reduce((s, [x, f]) => s + f * x.m, 0) });
  return { dead: sv.dead, sustained: add([sv.dead, 1], [sv.live, psi]), total: add([sv.dead, 1], [sv.live, 1], [sv.roof, 1]) };
}

export function sustainedAlong(sv: ServiceSpan, psi: number): number[] | null {
  const a = sv.along;
  if (!a) return null;
  return sv.states ? [...a.live] : a.dead.map((m, i) => m + psi * (a.live[i] ?? 0));
}

/** The moments of the dead, sustained and total states at a span's two ends. */
function endMoments(sv: ServiceSpan, psi: number): Record<'dead' | 'sustained' | 'total', { start: number; end: number }> | null {
  const a = sv.along, last = (a?.dead.length ?? 0) - 1;
  if (!a || last < 1) return null;
  const at = (i: number) => {
    const d = a.dead[i] ?? 0, l = a.live[i] ?? 0, r = a.roof[i] ?? 0;
    return sv.states ? { dead: d, sustained: l, total: r } : { dead: d, sustained: d + psi * l, total: d + l + r };
  };
  const p = at(0), q = at(last);
  return { dead: { start: p.dead, end: q.dead }, sustained: { start: p.sustained, end: q.sustained }, total: { start: p.total, end: q.total } };
}

/**
 * The deflection relative to the chord along a span times its flexural stiffness, from the
 * moments `ms` at `xs` (sagging positive), positive downward: ∫ G(x, ξ)·M(ξ) dξ with the simple
 * span's influence function; for a cantilever held at `root`, from the tangent at the root.
 */
export function chordCurve(xs: readonly number[], ms: readonly number[], L: number, root?: 'start' | 'end') {
  const slopes = [0], values = [0];
  for (let i = 1; i < xs.length; i++) {
    const h = xs[i]! - xs[i - 1]!, left = ms[i - 1]!, right = ms[i]!;
    values.push(values[i - 1]! + slopes[i - 1]! * h - h * h * (2 * left + right) / 6);
    slopes.push(slopes[i - 1]! - h * (left + right) / 2);
  }
  const slope = root === 'start' || !(L > 0) ? 0 : root === 'end' ? -slopes.at(-1)! : -values.at(-1)! / L;
  const base = root === 'end' ? -values.at(-1)! - slope * L : 0;
  function at(x: number) {
    let lo = 0, hi = xs.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1;
      if (xs[mid]! <= x) lo = mid;
      else hi = mid;
    }
    const h = x - xs[lo]!, m = ms[lo]!, span = (xs[lo + 1] ?? xs[lo]!) - xs[lo]!;
    const gradient = span > 0 ? (ms[lo + 1]! - m) / span : 0;
    return {
      k: base + slope * (x - xs[0]!) + values[lo]! + h * (slopes[lo]! - h * (m / 2 + h * gradient / 6)),
      slope: slope + slopes[lo]! - h * (m + gradient * h / 2),
      moment: m + h * gradient,
    };
  }
  return { at, xs };
}

export function chordDeflectionEI(xs: readonly number[], ms: readonly number[], L: number, root?: 'start' | 'end'): number[] {
  if (xs.length < 2 || !(L > 0)) return xs.map(() => 0);
  const curve = chordCurve(xs, ms, L, root);
  return xs.map(x => curve.at(x).k);
}

export function governingChordStations(curves: readonly ReturnType<typeof chordCurve>[]) {
  const knots = [...new Set(curves.flatMap(curve => curve.xs))].sort((a, b) => a - b);
  const candidates = [...knots];
  const sum = (key: 'k' | 'slope' | 'moment', x: number) => curves.reduce((total, curve) => total + curve.at(x)[key], 0);
  for (let i = 1; i < knots.length; i++) {
    const left = knots[i-1]!, width = knots[i]! - left;
    const c = sum('slope', left), mid = sum('slope', left + width / 2), end = sum('slope', knots[i]!);
    const a = 2 * (c + end - 2 * mid), b = end - c - a;
    const disc = b * b - 4 * a * c;
    if (disc < 0) continue;
    const q = -0.5 * (b + (b < 0 ? -1 : 1) * Math.sqrt(disc));
    const roots = a === 0 ? [-c / b] : [q / a, c / q];
    for (const t of roots) if (t > 0 && t < 1) candidates.push(left + width * t);
  }
  const peak = (points: number[], key: 'k' | 'moment') => points.reduce((best, x) => Math.abs(sum(key, x)) > Math.abs(sum(key, best)) ? x : best);
  return { displacement: peak(candidates, 'k'), moment: peak(knots, 'moment') };
}

const xiOf = (m: LoadMonths) => XI[m] ?? 2;
const cm = (f: Fmt, v: number) => `${f(v * 100, 1)} cm`;
export const mm = (f: Fmt, v: number) => `${f(v * 1000, 1)} mm`;
const reading = (s: DeflectionSupport) => (s === 'none' ? 360 : s === 'nonFragile' ? 240 : 480);

/**
 * The FIUBA course's two readings of the immediate deflection (§18.3, §18.4): a camber equal and
 * opposite to the dead load's, and the floor's natural frequency f ≈ 5.6/√δ, δ in cm, to compare
 * with what excites it.
 */
export function courseSteps(deadImmediate: number, sustainedImmediate: number, f: Fmt): Step[] {
  const cmS = sustainedImmediate * 100;
  return [
    { label: 'rcSheets.s.defl.camber', formula: 'Δi(D)', value: mm(f, deadImmediate) },
    ...(cmS > 1e-6 ? [{ label: 'rcSheets.s.defl.frequency', formula: 'f ≈ 5.6/√δ(D + ψL), δ [cm]', value: `${f(5.6 / Math.sqrt(cmS), 1)} Hz` }] : []),
  ];
}

/** Why the deflection is calculated where the depth table would spare it. */
function whyStep(tableOk: boolean, s: ReturnType<typeof resolved>): Step | null {
  // cirsocShrinkFailsDeflection relies on a depth shortfall requiring service under every setting.
  if (!tableOk) return { label: 'rcSheets.s.defl.why.short', value: '' };
  if (s.supports === 'fragile') return { label: 'rcSheets.s.defl.why.fragile', value: '' };
  if (s.always) return { label: 'rcSheets.s.defl.why.always', value: '' };
  return null;
}

export function loadsStep(x: DeflectionInput, s: ReturnType<typeof resolved>, f: Fmt): Step {
  const n = x.service!.names;
  const share = x.service!.generatedShare;
  if (x.service!.states) return { label: 'rcSheets.s.defl.loads.combination', formula: `D = ${nameText(n.dead)}; S = ${share !== undefined ? `D + ${f(share, 2)} L` : nameText(n.live)}; T = ${nameText(n.roof)}`, value: '' };
  return {
    label: `rcSheets.s.defl.loads.${s.sustainedFrom}`,
    formula: `D = ${n.dead ? nameText(n.dead) : '—'}; L = ${n.live ? nameText(n.live) : '—'}${n.roof ? `; Lr/S/R = ${nameText(n.roof)}` : ''}`,
    value: `ψ = ${f(s.sustained, 2)}`,
  };
}

export function methodStep(x: DeflectionInput): Step {
  const strip = x.service?.strip;
  if (x.member === 'beam') return { label: x.ends === 'cantilever' ? 'rcSheets.s.defl.method.cantilever' : 'rcSheets.s.defl.method.beam', value: '' };
  return { label: `rcSheets.s.defl.method.slab.${strip?.reference ?? 'corners'}`, formula: strip ? `${strip.face}` : '', value: '' };
}

const spared = (line: CheckLine, depthStep: Step): DeflectionOutcome => ({ line, group: { title: 'rcSheets.g.deflection', steps: [depthStep, { label: 'rcSheets.s.defl.spared', value: '' }] }, ok: true, computed: false });

const names = (cases: readonly string[], separator: string): string => cases.map(nameText).join(separator);

/** A failing line for a member whose depth does not spare the calculation and whose service response is unknown. */
export function noService(label: string, clause: string, steps: Step[], refusal?: ServiceRefusal): DeflectionOutcome {
  const why: Step = !refusal ? { label: 'rcSheets.s.defl.noService', value: '', ok: false }
    : refusal.uncovered ? { label: 'rcSheets.s.defl.roofUncovered', value: names(refusal.cases, ', '), ok: false }
    : refusal.selection ? { label: 'rcSheets.s.defl.roofSelection', value: names(refusal.cases, ' + '), ok: false }
    : refusal.exclusive ? { label: 'rcSheets.s.defl.roofExclusive', formula: nameText(refusal.combination ?? ''), value: names(refusal.cases, ', '), ok: false }
    : refusal.combination !== undefined ? { label: refusal.liveShare ? 'rcSheets.s.defl.staleShare' : 'rcSheets.s.defl.staleCombination', formula: nameText(refusal.combination), value: names(refusal.cases, ', '), ok: false }
    : refusal.composite ? { label: 'rcSheets.s.defl.composite', value: names(refusal.cases, ', '), ok: false }
    : refusal.message === undefined ? { label: 'rcSheets.s.defl.caseUnsolved', value: names(refusal.cases, ', '), ok: false }
    : { label: 'rcSheets.s.defl.notSummed', formula: names(refusal.cases, ' + '), value: refusal.message, ok: false };
  return { line: check(label, false, { clause }), group: { title: 'rcSheets.g.deflection', steps: [...steps, why] }, ok: false, computed: false };
}

/** The minimum depth tables of ACI 318-19 and CIRSOC 201-2025: Tables 9.3.1.1 (beams), 7.3.1.1 (one-way slabs), 8.3.1.1 and 8.3.1.2 (two-way slabs). */
function aciMinDepth(x: Pick<DeflectionInput, 'member' | 'L' | 'ends' | 'fy' | 'twoWay'>, cirsoc: boolean, f: Fmt, old?: Aci08Set): { h: number; formula: string; clause: string } {
  const fyF = 0.4 + x.fy / 700;
  const t = (en: string, es: string) => (cirsoc ? es : en);
  if (x.member === 'beam' || !x.twoWay) {
    const beam = x.member === 'beam';
    const den = beam ? { simple: 16, oneEnd: 18.5, both: 21, cantilever: 8 }[x.ends] : { simple: 20, oneEnd: 24, both: 28, cantilever: 10 }[x.ends];
    return { h: (x.L / den) * fyF, formula: `ℓ/${f(den, den % 1 ? 1 : 0)}·(0.4 + fy/700) = ${f(x.L, 2)}/${f(den, den % 1 ? 1 : 0)}·${f(fyF, 2)}`, clause: old ? old.ref('Tabla 9.5(a)') : beam ? t('Table 9.3.1.1', 'Tabla 9.3.1.1') : t('Table 7.3.1.1', 'Tabla 7.3.1.1') };
  }
  const w = x.twoWay;
  const floorB = cirsoc ? 0.12 : old?.ntc && w.alphaFm !== null && w.alphaFm > 0.2 ? 0.13 : 0.125;
  if (w.alphaFm !== null && w.alphaFm > 0.2) {
    const beta = w.lnLong / Math.max(w.lnShort, 1e-6);
    const top = w.lnLong * (0.8 + x.fy / 1400);
    const raw = w.alphaFm <= 2 ? top / (36 + 5 * beta * (w.alphaFm - 0.2)) : top / (36 + 9 * beta);
    const floor = w.alphaFm <= 2 ? floorB : 0.09;
    const bump = w.bareEdges > 0 ? 1.1 : 1;
    const h = Math.max(raw, floor) * bump;
    const shape = w.alphaFm <= 2 ? `ℓn·(0.8 + fy/1400)/(36 + 5β(αfm − 0.2))` : `ℓn·(0.8 + fy/1400)/(36 + 9β)`;
    return { h, formula: `max(${shape}; ${f(floor * 1000, 0)} mm)${bump > 1 ? '·1.1' : ''}; αfm = ${f(w.alphaFm, 2)}, β = ${f(beta, 2)}, ℓn = ${f(w.lnLong, 2)} m`, clause: old ? old.ref('9.5.3.3') : t('Table 8.3.1.2, §8.3.1.2.1', 'Tabla 8.3.1.2, §8.3.1.2.1') };
  }
  const rows: Array<[number, [number, number, number]]> = [[280, [33, 36, 36]], [420, [30, 33, 33]], old?.ntc ? [560, [27, 30, 30]] : old ? [520, [28, 31, 31]] : [550, [27, 30, 30]]];
  const col = !w.exterior ? 2 : w.edgeBeams ? 1 : 0;
  const at = (fy: number) => {
    const [a, b] = fy <= 420 ? [rows[0]!, rows[1]!] : [rows[1]!, rows[2]!];
    return a[1][col]! + ((b[1][col]! - a[1][col]!) * (fy - a[0])) / (b[0] - a[0]);
  };
  const den = at(x.fy);
  const h = Math.max(w.lnLong / den, floorB);
  return { h, formula: `ℓn/${f(den, 1)} ≥ ${f(floorB * 1000, 0)} mm; ℓn = ${f(w.lnLong, 2)} m`, clause: old ? old.ref('Tabla 9.5(c)') : t('Table 8.3.1.1', 'Tabla 8.3.1.1') };
}

const meetsTableDepth = (h: number, minimum: number) => h >= minimum - 1e-6;

/** With an unsolved roof case and no service alternatives, serviceChecks can only
 * spare a CIRSOC beam by depth. A shallower trial cannot pass by adding steel. */
export function cirsocShrinkFailsDeflection(d: BeamDemand & Serviceable, fy: number, fmt: Fmt): boolean {
  if (d.serviceOff || !d.service?.unsolved || d.service.alternatives?.length) return false;
  if (![d.h, d.length, fy].every((v) => Number.isFinite(v) && v > 0)) return false;
  const min = aciMinDepth({ member: 'beam', L: d.length, ends: beamEnds(d), fy }, true, fmt);
  return Number.isFinite(min.h) && !meetsTableDepth(d.h, min.h);
}

/** ACI 318-08 (9-8): the gross section up to Mcr. */
export function bransonInertia(Ig: number, Icr: number, Mcr: number, Ma: number): number {
  const r = Ma > Mcr ? (Mcr / Ma) ** 3 : 1;
  return Math.min(Ig, r * Ig + (1 - r) * Icr);
}

/** E.060 9.6.2.3: the cracked section once the moment passes Mcr, the gross one before. */
export const crackedPastMcr = (Ig: number, Icr: number, Mcr: number, Ma: number): number => (Ma > Mcr ? Math.min(Ig, Icr) : Ig);

/** E.060 (9-13) and (9-14): midspan's inertia counted twice with that of each continuous end. */
export const averagedInertia = (middle: number, ends: readonly number[]): number => (2 * middle + ends.reduce((t, x) => t + x, 0)) / (2 + ends.length);

/** ACI 318-19 and CIRSOC 201-2025 §24.2: Ie of Table 24.2.3.5 at midspan (§24.2.3.7), λΔ = ξ/(1 + 50ρ′) (§24.2.4.1), the limits of Table 24.2.2. */
export function aciDeflection(mech: DeflectionMechanics, edition: 'aci' | 'cirsoc' | Aci08Set): DeflectionCode {
  const old = typeof edition === 'object' ? edition : undefined, cirsoc = edition === 'cirsoc';
  const T = (en: string, es: string, before: string) => (old ? old.ref(before) : cirsoc ? es : en);
  const cracked = !!old?.crackedInertia, ntc = old?.ntc;
  const inertia: DeflectionMechanics['effectiveInertia'] = cracked ? crackedPastMcr : old && !ntc ? bransonInertia : mech.effectiveInertia;
  return serviceChecks((x, f) => {
      const s = resolved(x.settings, x.service);
      const min = aciMinDepth(x, cirsoc, f, old);
      const sec = x.section;
      const tableOk = !x.twoWay?.unknownSupports && meetsTableDepth(sec.h, min.h);
      const depthStep: Step = { label: 'rcSheets.s.defl.minDepth', formula: `h ≥ ${min.formula} (${min.clause})`, value: `${cm(f, sec.h)} ≥ ${cm(f, min.h)}`, ok: tableOk };
      const why = whyStep(tableOk, s);
      if (!why) {
        return spared(check('rcSheets.v.deflectionDepth', true, { clause: old ? min.clause : `${min.clause}, §24.2.1`, demand: `${cm(f, min.h)}`, capacity: `h = ${cm(f, sec.h)}`, ratio: min.h / sec.h }), depthStep);
      }
      const clause = T('§24.2, Table 24.2.2', '§24.2, Tabla 24.2.2', '9.5.2, Tabla 9.5(b)');
      if (!x.service) return noService('rcSheets.v.deflectionNoService', clause, [depthStep, why], x.refusal);
      const st = combinedStates(x.service, s.sustained);
      const Ec = (ntc?.ec(x.fc) ?? 4700 * Math.sqrt(x.fc)) * 1000;
      const n = ES / (Ec / 1000);
      const stiffness = (moment: number, at = sec) => sectionStiffness(at, n, moment, (ntc?.fr(x.fc) ?? 0.62 * Math.sqrt(x.fc)) * 1000, mech);
      const totalSection = stiffness(st.total.m);
      const { Ig, Mcr, Icr } = totalSection;
      const ends = (cracked || ntc) && x.atSupports ? endMoments(x.service, s.sustained) : null;
      const effective = (state: 'dead' | 'sustained' | 'total', level: 'dead' | 'total') => {
        const at = (orientation: number, magnitude: number, section = sec) => {
          const props = stiffness(orientation, section);
          return inertia(Ig, props.Icr, props.Mcr, Math.abs(magnitude));
        };
        const middle = at(st[state].m, st[level].m);
        if (!ends) return middle;
        return averagedInertia(middle, (['start', 'end'] as const).flatMap((e) => { const own = x.atSupports![e]; return own ? [at(ends[state][e], ends[level][e], own)] : []; }));
      };
      const IeT = effective('total', 'total'), IeD = effective('dead', 'dead');
      const dT = st.total.k / (Ec * IeT), dD = st.dead.k / (Ec * IeD), dS = st.sustained.k / (Ec * effective('sustained', 'total'));
      const sustained = stiffness(st.sustained.m);
      const rhoP = sustained.Ac / (sec.b * sustained.d);
      const xi = xiOf(s.months), lambda = xi / (1 + 50 * rhoP);
      const dL = dT - dD;
      const after = lambda * dS + (dT - dS);
      const nLim = x.flatRoof && s.supports === 'none' ? 180 : reading(s.supports);
      const longTerm = ntc ? ntcReading(ntc, x.L, s.supports === 'fragile', dT + lambda * dS, after) : undefined;
      const delta = longTerm?.delta ?? Math.abs(s.supports === 'none' ? dL : after);
      const limit = longTerm?.limit ?? x.L / nLim, limitText = longTerm?.text ?? `ℓ/${nLim}`;
      const ok = delta <= limit + 1e-9;
      const steps: Step[] = [
        depthStep, why, methodStep(x), loadsStep(x, s, f),
        { label: 'rcSheets.s.defl.ec', formula: `Ec = ${ntc?.ecText(x.fc) ?? "4700·√f'c"} (${T('§19.2.2.1', '§19.2.2.1', '8.5.1')}); n = Es/Ec`, value: `${f(Ec / 1000, 0)} MPa; n = ${f(n, 2)}` },
        { label: 'rcSheets.s.defl.mcr', formula: `Mcr = fr·Ig/yt; fr = ${ntc?.frText(x.fc) ?? '0.62'}·√f'c (${T('§19.2.3.1', '§19.2.3.1', '9.5.2.3')}); Ig = ∫(y−ȳ)² dA`, value: `${f(Mcr, 1)} kN·m${x.member === 'slab' ? '/m' : ''}; Ig = ${f(Ig * 1e8, 0)} cm⁴` },
        { label: 'rcSheets.s.defl.icr', formula: `As = ${f(totalSection.As * 1e4, 2)} cm², A's = ${f(totalSection.Ac * 1e4, 2)} cm², d = ${cm(f, totalSection.d)}`, value: `Icr = ${f(Icr * 1e8, 0)} cm⁴` },
        { label: cracked ? 'rcSheets.s.defl.ieCracked' : old && !ntc ? 'rcSheets.s.defl.ieBranson' : 'rcSheets.s.defl.ie', formula: cracked ? `Ma ≤ Mcr → Ig; Ma > Mcr → Icr; Ie = (ΣIe,i + 2·Ie,0)/(2 + i) (9.6.2.3, 9.6.2.4)` : old && !ntc ? `Ie = (Mcr/Ma)³·Ig + [1 − (Mcr/Ma)³]·Icr ≤ Ig (${old.ref('9.5.2.3')})` : `Ie = Icr/(1 − (⅔·Mcr/Ma)²·(1 − Icr/Ig)) ≤ Ig (${ntc ? '13.4.3.2, 13.4.3.5' : `${cirsoc ? 'Tabla' : 'Table'} 24.2.3.5`})`, value: `Ma(D + L) = ${f(Math.abs(st.total.m), 1)} → Ie = ${f(IeT * 1e8, 0)} cm⁴; Ma(D) = ${f(Math.abs(st.dead.m), 1)} → ${f(IeD * 1e8, 0)} cm⁴` },
        { label: 'rcSheets.s.defl.immediate', formula: 'Δi = K/(Ec·Ie)', value: `Δ(D + L) = ${mm(f, dT)}; Δ(D) = ${mm(f, dD)}; Δ(D + ψL) = ${mm(f, dS)}; Δ(L) = ${mm(f, dL)}` },
        { label: 'rcSheets.s.defl.longTerm', formula: `λΔ = ξ/(1 + 50ρ'); ξ = ${f(xi, 1)} (${s.months} ${old || cirsoc ? 'meses' : 'months'}, ${T('Table 24.2.4.1.3', 'Tabla 24.2.4.1.3', '9.5.2.5')}); ρ' = ${f(rhoP * 100, 2)} %`, value: `λΔ = ${f(lambda, 2)}` },
        {
          label: longTerm && !longTerm.after ? 'rcSheets.s.defl.reading.ntcTotal' : `rcSheets.s.defl.reading.${s.supports}`,
          formula: longTerm ? `${longTerm.formula} ≤ ${limitText}` : s.supports === 'none' ? `Δ(L) ≤ ℓ/${nLim}` : `λΔ·Δ(D + ψL) + [Δ(D + L) − Δ(D + ψL)] ≤ ℓ/${nLim}`,
          value: `${mm(f, delta)} ≤ ${mm(f, limit)}`, ok,
        },
        ...courseSteps(dD, dS, f),
      ];
      return {
        line: check('rcSheets.v.deflection', ok, { clause, demand: `Δ = ${mm(f, delta)}`, capacity: `≤ ${limitText} = ${mm(f, limit)}`, ratio: delta / limit }),
        group: { title: 'rcSheets.g.deflection', steps }, ok, computed: true,
      };
  });
}

/** NTC-Concreto 13.4.1.1: the whole long-term deflection against ℓ/240 + 5 mm and, under what it would damage, the part that follows against ℓ/480 + 3 mm; the worse of the two. */
function ntcReading(ntc: NtcRules, span: number, fragile: boolean, total: number, after: number) {
  const whole = { delta: Math.abs(total), limit: ntc.deflectionLimit(span, false), text: 'ℓ/240 + 5 mm', formula: 'Δ(D + L) + λΔ·Δ(D + ψL)', after: false };
  const later = { delta: Math.abs(after), limit: ntc.deflectionLimit(span, true), text: 'ℓ/480 + 3 mm', formula: 'λΔ·Δ(D + ψL) + [Δ(D + L) − Δ(D + ψL)]', after: true };
  return fragile && later.delta / later.limit > whole.delta / whole.limit ? later : whole;
}

/** EN 1992-1-1 §7.4: the span-to-depth ratio of §7.4.2 (Table 7.4N), else the interpolation of §7.4.3 (7.18) with the effective modulus for creep, against span/250 (§7.4.1(4)) and, under brittle partitions, span/500 after construction (§7.4.1(5)). */
export function ec2Deflection(mech: DeflectionMechanics, annex: { ldMaxK?: number } = {}): DeflectionCode {
  return serviceChecks((x, f) => {
      const s = resolved(x.settings, x.service);
      const sec = x.section;
      const fck = x.fc, fyk = x.fy;
      const flat = !!x.twoWay?.flat;
      const K = x.ends === 'cantilever' ? 0.4 : flat ? 1.2 : { simple: 1.0, oneEnd: 1.3, both: 1.5 }[x.ends];
      const rho0 = 1e-3 * Math.sqrt(fck);
      const rho = Math.max(sec.AsReq, 1e-9) / (sec.b * sec.d);
      const compression = (sec.AsPrimeReq ?? 0) / (sec.b * sec.d);
      const light = rho <= rho0;
      const base = light
        ? K * (11 + (1.5 * Math.sqrt(fck) * rho0) / rho + 3.2 * Math.sqrt(fck) * Math.max(0, rho0 / rho - 1) ** 1.5)
        : compression >= 0 && compression < rho ? K * (11 + 1.5 * Math.sqrt(fck) * rho0 / (rho - compression) + Math.sqrt(fck * compression / rho0) / 12) : 0;
      const steel = Math.min(1.5, (500 / fyk) * (sec.As / Math.max(sec.AsReq, 1e-12)));
      const flange = (x.flangeRatio ?? 1) > 3 ? 0.8 : 1;
      const longSpan = s.supports === 'fragile' ? (flat ? (x.L > 8.5 ? 8.5 / x.L : 1) : x.L > 7 ? 7 / x.L : 1) : 1;
      const ceiling = annex.ldMaxK !== undefined ? annex.ldMaxK * K : Infinity;
      const limitLd = Math.min(base * steel * flange * longSpan, ceiling);
      const ld = x.L / sec.d;
      const tableOk = !x.twoWay?.unknownSupports && ld <= limitLd + 1e-9;
      const depthStep: Step = {
        label: 'rcSheets.s.defl.ld',
        formula: `l/d ≤ K·[${light ? '11 + 1.5√fck·ρ0/ρ + 3.2√fck·(ρ0/ρ − 1)^1.5' : '11 + 1.5√fck·ρ0/(ρ−ρ′) + √(fck·ρ′/ρ0)/12'}]·(310/σs)${flange < 1 ? '·0.8' : ''}${longSpan < 1 ? `·${flat ? '8.5' : '7'}/l` : ''} (${light ? '7.16a' : '7.16b'}, 7.17)${Number.isFinite(ceiling) ? ` ≤ ${annex.ldMaxK}·K (NA Table NA.5, note 6)` : ''}; ρ′ = ${f(compression * 100, 2)} %, K = ${f(K, 1)}, ρ0 = ${f(rho0 * 100, 2)} %, ρ = ${f(rho * 100, 2)} %, 310/σs = ${f(steel, 2)}`,
        value: `${f(ld, 1)} ≤ ${f(limitLd, 1)}`, ok: tableOk,
      };
      if (tableOk && !s.always) {
        return spared(check('rcSheets.v.deflectionDepth', true, { clause: '7.4.2', demand: `l/d = ${f(ld, 1)}`, capacity: `≤ ${f(limitLd, 1)}`, ratio: ld / limitLd }), depthStep);
      }
      const why: Step = tableOk ? { label: 'rcSheets.s.defl.why.always', value: '' } : { label: 'rcSheets.s.defl.why.short', value: '' };
      const clause = '7.4.1, 7.4.3';
      if (!x.service) return noService('rcSheets.v.deflectionNoService', clause, [depthStep, why], x.refusal);
      const st = combinedStates(x.service, s.sustained);
      const fcm = fck + 8;
      const Ecm = 22000 * (fcm / 10) ** 0.3 * 1000;
      const fctm = (fck <= 50 ? 0.3 * fck ** (2 / 3) : 2.12 * Math.log(1 + fcm / 10)) * 1000;
      const creep = creepOf(x.settings, x.fc, x.member, sec);
      const Eeff = Ecm / (1 + creep);
      const sustained = sectionStiffness(sec, ES / (Eeff / 1000), st.sustained.m, fctm, mech);
      const dead = sectionStiffness(sec, ES / (Ecm / 1000), st.dead.m, fctm, mech);
      const { Ig, Mcr } = sustained, IIeff = sustained.Icr, II0 = dead.Icr;
      const zeta = (m: number, beta: number, mcr: number) => (Math.abs(m) > mcr ? 1 - beta * (mcr / Math.abs(m)) ** 2 : 0);
      const defl = (k: number, E: number, III: number, z: number) => (k / E) * ((z ? z / III : 0) + (1 - z) / Ig);
      const zQ = zeta(st.sustained.m, 0.5, Mcr), zD = zeta(st.dead.m, 1, dead.Mcr);
      const dQ = defl(st.sustained.k, Eeff, IIeff, zQ);
      const dD = defl(st.dead.k, Ecm, II0, zD);
      const shrink = shrinkageDeflection(x, sec, sustained, ES / (Eeff / 1000), zQ);
      const after = Math.abs(dQ - dD) + shrink.delta;
      const total = Math.abs(dQ) + shrink.delta;
      const limQ = x.L / 250, limA = x.L / 500;
      const okQ = total <= limQ + 1e-9, okA = s.supports !== 'fragile' || after <= limA + 1e-9;
      const ok = okQ && okA;
      const ratio = Math.max(total / limQ, s.supports === 'fragile' ? after / limA : 0);
      const afterGoverns = s.supports === 'fragile' && after / limA > total / limQ;
      const steps: Step[] = [
        depthStep, why, methodStep(x), loadsStep(x, s, f),
        { label: 'rcSheets.s.defl.ecm', formula: `Ecm = 22·(fcm/10)^0.3; fctm (Tab. 3.1); Ec,eff = Ecm/(1 + φ) (7.20); φ = ${f(creep, 2)}${x.settings?.creep === undefined ? ` (RH ${INDOOR_HUMIDITY} %, t0 = 28 d, B.1)` : ''}`, value: `${f(Ecm / 1000, 0)} · ${f(fctm / 1000, 2)} · ${f(Eeff / 1000, 0)} MPa` },
        { label: 'rcSheets.s.defl.mcr', formula: 'Mcr = fctm·Ig/yt', value: `${f(Mcr, 1)} kN·m${x.member === 'slab' ? '/m' : ''}` },
        { label: 'rcSheets.s.defl.icr', formula: `As = ${f(sustained.As * 1e4, 2)} cm², A's = ${f(sustained.Ac * 1e4, 2)} cm², d = ${cm(f, sustained.d)}`, value: `III(Ec,eff) = ${f(IIeff * 1e8, 0)}; III(Ecm) = ${f(II0 * 1e8, 0)} cm⁴` },
        { label: 'rcSheets.s.defl.zeta', formula: 'δ = ζ·δII + (1 − ζ)·δI; ζ = 1 − β·(Mcr/M)² (7.18, 7.19)', value: `ζ(qp, β = 0.5) = ${f(zQ, 2)}; ζ(G, β = 1) = ${f(zD, 2)}` },
        { label: 'rcSheets.s.defl.shrinkage', formula: `1/rcs = εcs·αe·S/I (7.21); εcs(RH ${INDOOR_HUMIDITY} %, h0 = ${f(shrink.h0, 0)} mm) = ${f(shrink.eps * 1000, 2)} ‰ (3.1.4, B.2); δcs = ${SPAN_CURVATURE[x.ends]}·(1/rcs)·l²`, value: mm(f, shrink.delta) },
        { label: 'rcSheets.s.defl.reading.ec2Total', formula: 'δ(G + ψ2·Q, ∞) + δcs ≤ l/250 (7.4.1(4))', value: `${mm(f, total)} ≤ ${mm(f, limQ)}`, ok: okQ },
        ...(s.supports === 'fragile' ? [{ label: 'rcSheets.s.defl.reading.ec2After', formula: 'δ(∞) − δ(G, t0) + δcs ≤ l/500 (7.4.1(5))', value: `${mm(f, after)} ≤ ${mm(f, limA)}`, ok: okA }] : []),
      ];
      return {
        line: check('rcSheets.v.deflection', ok, { clause, demand: `δ = ${mm(f, afterGoverns ? after : total)}`, capacity: afterGoverns ? `≤ l/500 = ${mm(f, limA)}` : `≤ l/250 = ${mm(f, limQ)}`, ratio }),
        group: { title: 'rcSheets.g.deflection', steps }, ok, computed: true,
      };
  });
}

/** TS 500 Table 13.1: the span over the depth below which no deflection is calculated. */
const TS500_NO_CALCULATION = {
  beam: { simple: 10, oneEnd: 12, both: 15, cantilever: 5 },
  oneWay: { simple: 20, oneEnd: 25, both: 30, cantilever: 10 },
  twoWay: { simple: 25, oneEnd: 30, both: 35, cantilever: 10 },
} as const;

/** TS 500 13.2.2: midspan's inertia averaged with the mean of its continuous supports'. */
export const ts500Inertia = (middle: number, ends: readonly number[]): number => (ends.length ? (middle + ends.reduce((t, x) => t + x, 0) / ends.length) / 2 : middle);

/**
 * TS 500 §13.2: Table 13.1 spares the calculation where nothing deflection-sensitive is carried;
 * otherwise (13.1) with Mcr = 2.5·fctd·Ic/y, δt = δi + λ·δig with λ = γt/(1 + 50ρ′), and Table 13.3,
 * whose ℓ/240 and ℓ/480 read the whole deflection under the sustained load, immediate and long-term,
 * and the immediate one of the rest. A slab's inertia is midspan's alone: its supports' steel is not read.
 */
export function ts500Deflection(mech: Pick<DeflectionMechanics, 'crackedInertia'>): DeflectionCode {
  return serviceChecks((x, f) => {
      const s = resolved(x.settings, x.service);
      const sec = x.section;
      const over = TS500_NO_CALCULATION[x.member === 'beam' ? 'beam' : x.twoWay ? 'twoWay' : 'oneWay'][x.ends];
      const span = x.twoWay ? x.twoWay.lnShort : x.L, hMin = span / over;
      const tableOk = !x.twoWay?.unknownSupports && meetsTableDepth(sec.h, hMin);
      const depthStep: Step = { label: 'rcSheets.s.defl.minDepth', formula: `h ≥ ℓn/${over} (Çizelge 13.1); ℓn = ${f(span, 2)} m`, value: `${cm(f, sec.h)} ≥ ${cm(f, hMin)}`, ok: tableOk };
      const why = whyStep(tableOk, s);
      if (!why) {
        return spared(check('rcSheets.v.deflectionDepth', true, { clause: '13.2.1, Çizelge 13.1', demand: cm(f, hMin), capacity: `h = ${cm(f, sec.h)}`, ratio: hMin / sec.h }), depthStep);
      }
      const clause = '13.2, Çizelge 13.3';
      if (!x.service) return noService('rcSheets.v.deflectionNoService', clause, [depthStep, why], x.refusal);
      const st = combinedStates(x.service, s.sustained);
      const Ec = (3250 * Math.sqrt(x.fc) + 14000) * 1000;
      const n = ES / (Ec / 1000);
      const stiffness = (moment: number, at = sec) => sectionStiffness(at, n, moment, (2.5 * 0.35 * Math.sqrt(x.fc) * 1000) / 1.5, mech);
      const totalSection = stiffness(st.total.m);
      const { Mcr, Icr } = totalSection;
      const ends = x.atSupports ? endMoments(x.service, s.sustained) : null;
      const effective = (state: 'dead' | 'sustained' | 'total', level: 'dead' | 'total') => {
        const at = (orientation: number, magnitude: number, section = sec) => {
          const p = stiffness(orientation, section);
          return bransonInertia(p.Ig, p.Icr, p.Mcr, Math.abs(magnitude));
        };
        return ts500Inertia(at(st[state].m, st[level].m), !ends ? [] : (['start', 'end'] as const).flatMap((e) => { const own = x.atSupports![e]; return own ? [at(ends[state][e], ends[level][e], own)] : []; }));
      };
      const IeT = effective('total', 'total'), IeD = effective('dead', 'dead');
      const dT = st.total.k / (Ec * IeT), dD = st.dead.k / (Ec * IeD), dS = st.sustained.k / (Ec * effective('sustained', 'total'));
      const sustained = stiffness(st.sustained.m);
      const rhoP = sustained.Ac / (sec.b * sustained.d);
      const gamma = xiOf(s.months), lambda = gamma / (1 + 50 * rhoP);
      const dL = dT - dD;
      const nLim = x.flatRoof && s.supports === 'none' ? 180 : reading(s.supports);
      const delta = Math.abs(s.supports === 'none' ? dL : dT + lambda * dS);
      const limit = x.L / nLim;
      const ok = delta <= limit + 1e-9;
      const steps: Step[] = [
        depthStep, why, methodStep(x), loadsStep(x, s, f),
        { label: 'rcSheets.s.defl.ec', formula: 'Ec = 3250·√fck + 14000; n = Es/Ec', value: `${f(Ec / 1000, 0)} MPa; n = ${f(n, 2)}` },
        { label: 'rcSheets.s.defl.mcr', formula: 'Mcr = 2.5·fctd·Ic/y (13.2)', value: `${f(Mcr, 1)} kN·m${x.member === 'slab' ? '/m' : ''}` },
        { label: 'rcSheets.s.defl.icr', formula: `As = ${f(totalSection.As * 1e4, 2)} cm², A's = ${f(totalSection.Ac * 1e4, 2)} cm², d = ${cm(f, totalSection.d)}`, value: `Icr = ${f(Icr * 1e8, 0)} cm⁴` },
        { label: 'rcSheets.s.defl.ieBranson', formula: `Ief = (Mcr/Mmax)³·Ic + [1 − (Mcr/Mmax)³]·Icr (13.1)${ends ? '; (Ief,m + Ief,sup)/2' : ''}`, value: `${f(IeT * 1e8, 0)} · ${f(IeD * 1e8, 0)} cm⁴` },
        { label: 'rcSheets.s.defl.immediate', formula: 'δi = K/(Ec·Ief)', value: `δ(G + Q) = ${mm(f, dT)}; δ(G) = ${mm(f, dD)}; δ(G + ψQ) = ${mm(f, dS)}; δ(Q) = ${mm(f, dL)}` },
        { label: 'rcSheets.s.defl.longTerm', formula: `λ = γt/(1 + 50ρ') (13.4); γt = ${f(gamma, 1)} (Çizelge 13.2); ρ' = ${f(rhoP * 100, 2)} %`, value: `λ = ${f(lambda, 2)}` },
        { label: `rcSheets.s.defl.reading.${s.supports}`, formula: s.supports === 'none' ? `δ(Q) ≤ ℓn/${nLim}` : `(1 + λ)·δ(G + ψQ) + [δ(G + Q) − δ(G + ψQ)] ≤ ℓn/${nLim}`, value: `${mm(f, delta)} ≤ ${mm(f, limit)}`, ok },
        ...courseSteps(dD, dS, f),
      ];
      return {
        line: check('rcSheets.v.deflection', ok, { clause, demand: `δ = ${mm(f, delta)}`, capacity: `≤ ℓn/${nLim} = ${mm(f, limit)}`, ratio: delta / limit }),
        group: { title: 'rcSheets.g.deflection', steps }, ok, computed: true,
      };
  });
}

/**
 * IS 456 23.2: the span-to-depth ratios of 23.2.1, kt of Fig. 4 by its usual closed form (a criterion,
 * the figure being a chart) and kc of Fig. 5 taken as 1; otherwise the deflection by Annex C. Ieff = Ir/(1.2 − (Mr/M)·(z/d)·(1 − x/d)·(bw/b)) within
 * Ir … Igr with Mr from fcr = 0.7·√fck (C-2.1, 6.2.2) and Ec = 5000·√fck (6.2.3.1); creep of the
 * permanent load on Ece = Ec/(1 + θ), θ = 1.6 at 28 days unless the design data state another (C-4,
 * 6.2.5.1); shrinkage k3·ψcs·ℓ², ψcs = k4·εcs/D, εcs = 0.0003 (C-3, 6.2.4.1). Against span/250 for
 * the final deflection and, with partitions or finishes, span/350 or 20 mm for what follows them.
 */
export function is456Deflection(mech: Pick<DeflectionMechanics, 'crackedInertia'>): DeflectionCode {
  return serviceChecks((x, f) => {
    const s = resolved(x.settings, x.service);
    const sec = x.section;
    const basic = x.ends === 'cantilever' ? 7 : x.ends === 'both' ? 26 : 20;
    const long = x.L > 10 && x.ends !== 'cantilever' ? 10 / x.L : 1;
    const ptReq = 100 * Math.max(sec.AsReq, 1e-9) / (sec.b * sec.d);
    const { kt, fs } = ktOf(x.fy, sec.AsReq, sec.As, ptReq);
    const bwbf = x.flangeRatio && x.flangeRatio > 1 ? 1 / x.flangeRatio : 1;
    const kf = bwbf <= 0.3 ? 0.8 : 0.8 + 0.2 * (bwbf - 0.3) / 0.7;
    const cantileverLong = x.ends === 'cantilever' && x.L > 10;
    const limitLd = basic * long * kt * kf;
    const ld = x.L / sec.d;
    const tableOk = !x.twoWay?.unknownSupports && !cantileverLong && ld <= limitLd + 1e-9;
    const depthStep: Step = {
      label: 'rcSheets.s.defl.ld',
      formula: `ℓ/d ≤ ${basic}${long < 1 ? `·10/ℓ` : ''}·kt${kf < 1 ? `·${f(kf, 2)}` : ''} (23.2.1); kt = 1/(0.225 + 0.00322·fs − 0.625·log(1/pt)) ≤ 2 = ${f(kt, 2)}, ${withCriterion('Fig. 4')}; kc = 1 (Fig. 5); pt = ${f(ptReq, 2)} %, fs = ${f(fs, 0)} MPa`,
      value: `${f(ld, 1)} ≤ ${f(limitLd, 1)}`, ok: tableOk,
    };
    if (tableOk && !s.always) return spared(check('rcSheets.v.deflectionDepth', true, { clause: '23.2.1', demand: `ℓ/d = ${f(ld, 1)}`, capacity: `≤ ${f(limitLd, 1)}`, ratio: ld / limitLd }), depthStep);
    if (!x.service) return noService('rcSheets.v.deflectionNoService', '23.2, Annex C', [depthStep], x.refusal);
    const st = combinedStates(x.service, s.sustained);
    const Ec = 5000 * Math.sqrt(x.fc) * 1000, fcr = 0.7 * Math.sqrt(x.fc) * 1000;
    const theta = x.settings?.creep ?? 1.6;
    const Ece = Ec / (1 + theta);
    const ieff = (moment: number, E: number) => {
      const n = ES / (E / 1000);
      const props = sectionStiffness(sec, n, moment, fcr, mech);
      const m = Math.abs(moment);
      if (m <= props.Mcr + 1e-12) return { I: props.Ig, props };
      const compression = sec.flange && !sec.flange.tension === moment >= 0 ? sec.flange.bf : sec.b;
      const kd = mech.crackedInertia({ b: compression, h: sec.h, d: props.d, dPrime: moment >= 0 ? sec.dPrime : sec.h - sec.d, As: props.As, AsPrime: props.Ac, n }).kd;
      const z = props.d - kd / 3;
      const den = 1.2 - (props.Mcr / m) * (z / props.d) * (1 - kd / props.d) * (sec.b / compression);
      const I = den > 1e-9 ? Math.min(props.Ig, Math.max(props.Icr, props.Icr / den)) : props.Ig;
      return { I, props };
    };
    const total = ieff(st.total.m, Ec), dead = ieff(st.dead.m, Ec), perm = ieff(st.sustained.m, Ec), permLong = ieff(st.sustained.m, Ece);
    const dT = st.total.k / (Ec * total.I), dD = st.dead.k / (Ec * dead.I);
    const dP = st.sustained.k / (Ec * perm.I), dPlong = st.sustained.k / (Ece * permLong.I);
    const creep = Math.max(0, dPlong - dP);
    const bd = sec.b * total.props.d;
    const pt = 100 * total.props.As / bd, pc = 100 * total.props.Ac / bd;
    const net = Math.max(0, pt - pc);
    const k4 = Math.min(1, pt > 0 ? (net >= 1 ? 0.65 : 0.72) * net / Math.sqrt(pt) : 0);
    const k3 = { cantilever: 0.5, simple: 0.125, oneEnd: 0.086, both: 0.063 }[x.ends];
    const shrink = k3 * k4 * 0.0003 / sec.h * x.L * x.L;
    const final = Math.abs(dT) + creep + shrink;
    const after = creep + shrink + Math.abs(dT - dD);
    const limFinal = x.L / 250, limAfter = Math.min(x.L / 350, 0.02);
    const partitions = s.supports !== 'none';
    const okFinal = final <= limFinal + 1e-9, okAfter = !partitions || after <= limAfter + 1e-9;
    const ok = okFinal && okAfter;
    const afterGoverns = partitions && after / limAfter > final / limFinal;
    const ratio = Math.max(final / limFinal, partitions ? after / limAfter : 0);
    const unit = x.member === 'slab' ? '/m' : '';
    const steps: Step[] = [
      depthStep, ...((w) => (w ? [w] : []))(whyStep(tableOk, s)), methodStep(x), loadsStep(x, s, f),
      { label: 'rcSheets.s.defl.ec', formula: 'Ec = 5000·√fck (6.2.3.1); fcr = 0.7·√fck (6.2.2)', value: `${f(Ec / 1000, 0)} · ${f(fcr / 1000, 2)} MPa` },
      { label: 'rcSheets.s.defl.mcr', formula: 'Mr = fcr·Igr/yt', value: `${f(total.props.Mcr, 1)} kN·m${unit}` },
      { label: 'rcSheets.is456.s.deflIeff', formula: 'Ieff = Ir/(1.2 − (Mr/M)·(z/d)·(1 − x/d)·(bw/b)), Ir ≤ Ieff ≤ Igr (C-2.1)', value: `${f(total.I * 1e8, 0)} · ${f(dead.I * 1e8, 0)} cm⁴` },
      { label: 'rcSheets.s.defl.immediate', formula: 'Δi = K/(Ec·Ieff)', value: `Δ(D + L) = ${mm(f, dT)}; Δ(D) = ${mm(f, dD)}; Δ(D + ψL) = ${mm(f, dP)}` },
      { label: 'rcSheets.is456.s.deflCreep', formula: `Ece = Ec/(1 + θ), θ = ${f(theta, 2)}; a,cc = a(Ece) − a(Ec) (C-4)`, value: mm(f, creep) },
      { label: 'rcSheets.is456.s.deflShrink', formula: `k3·k4·εcs/D·ℓ²; k3 = ${f(k3, 3)}, k4 = ${f(k4, 3)}, εcs = 0.0003 (C-3, 6.2.4.1)`, value: mm(f, shrink) },
      { label: 'rcSheets.is456.s.deflFinal', formula: 'Δ(D + L) + a,cc + a,cs ≤ ℓ/250 (23.2(a))', value: `${mm(f, final)} ≤ ${mm(f, limFinal)}`, ok: okFinal },
      ...(partitions ? [{ label: 'rcSheets.is456.s.deflAfter', formula: 'Δ(L) + a,cc + a,cs ≤ min(ℓ/350; 20 mm) (23.2(b))', value: `${mm(f, after)} ≤ ${mm(f, limAfter)}`, ok: okAfter }] : []),
      ...courseSteps(dD, dP, f),
    ];
    return {
      line: check('rcSheets.v.deflection', ok, { clause: '23.2, Annex C', demand: `δ = ${mm(f, afterGoverns ? after : final)}`, capacity: afterGoverns ? `≤ min(ℓ/350; 20 mm) = ${mm(f, limAfter)}` : `≤ ℓ/250 = ${mm(f, limFinal)}`, ratio }),
      group: { title: 'rcSheets.g.deflection', steps }, ok, computed: true,
    };
  });
}

/** ξ(t) of NBR 6118 17.3.2.1.2 (2014), t in months: 0.68·0.996^t·t^0.32 up to 70, 2 past it. */
const xiNbr = (t: number): number => (t > 70 ? 2 : 0.68 * 0.996 ** t * t ** 0.32);

/**
 * NBR 6118: the limits of Tabela 13.3 (2023) on the quasi-permanent combination, ℓ/250 for the total
 * and ℓ/350 for the live load, ℓ/500 and 10 mm after masonry walls, ℓ/250 and 25 mm after light
 * partitions; the deflection by 17.3.2.1 as the 2014 edition gives it (Branson's Ie with Mr = α·fct,m·Ic/yt,
 * α = 1.5 rectangular and 1.2 flanged, Ecs; long term (1 + αf), αf = Δξ/(1 + 50·ρ′)), each line to be
 * confirmed against the 2023 text.
 */
export function nbr6118Deflection(mech: Pick<DeflectionMechanics, 'crackedInertia'>): DeflectionCode {
  return serviceChecks((x, f) => {
    const s = resolved(x.settings, x.service);
    const sec = x.section;
    const depthStep: Step = { label: 'rcSheets.nbr6118.u.deflNoTable', value: '' };
    if (!x.service) return noService('rcSheets.v.deflectionNoService', '17.3.2', [depthStep], x.refusal);
    const st = combinedStates(x.service, s.sustained);
    const fck = x.fc;
    const nm = nbrMat({ fc: fck, fy: x.fy }), ecs = nm.ecs * 1000, fctm = nm.fctm * 1000;
    const alpha = sec.flange && sec.flange.bf > sec.b ? 1.2 : 1.5;
    const n = ES / (ecs / 1000);
    const branson = (moment: number) => {
      const p = sectionStiffness(sec, n, moment, alpha * fctm, mech);
      const r = Math.abs(moment) > p.Mcr ? (p.Mcr / Math.abs(moment)) ** 3 : 1;
      return { I: Math.min(p.Ig, r * p.Ig + (1 - r) * p.Icr), p };
    };
    const qp = branson(st.sustained.m), tot = branson(st.total.m), dead = branson(st.dead.m);
    const dQp = st.sustained.k / (ecs * qp.I), dT = st.total.k / (ecs * tot.I), dD = st.dead.k / (ecs * dead.I);
    const rhoPrime = qp.p.Ac / (sec.b * qp.p.d);
    const t0 = 1;
    const af = (xiNbr(71) - xiNbr(t0)) / (1 + 50 * rhoPrime);
    const total = Math.abs((1 + af) * dQp);
    const live = Math.abs(dT - dD);
    const after = Math.abs((1 + af) * dQp - dD);
    const limTotal = x.L / 250, limLive = x.L / 350;
    const walls = s.supports === 'fragile' ? Math.min(x.L / 500, 0.01) : s.supports === 'nonFragile' ? Math.min(x.L / 250, 0.025) : Infinity;
    const okTotal = total <= limTotal + 1e-9, okLive = live <= limLive + 1e-9, okAfter = after <= walls + 1e-9;
    const ok = okTotal && okLive && okAfter;
    const ratios = [total / limTotal, live / limLive, Number.isFinite(walls) ? after / walls : 0];
    const worst = ratios.indexOf(Math.max(...ratios));
    const unit = x.member === 'slab' ? '/m' : '';
    const steps: Step[] = [
      depthStep, methodStep(x), loadsStep(x, s, f),
      { label: 'rcSheets.s.defl.ec', formula: 'Ecs = αi·5600·√fck (8.2.8); n = Es/Ecs', value: `${f(ecs / 1000, 0)} MPa; n = ${f(n, 2)}` },
      { label: 'rcSheets.s.defl.mcr', formula: `Mr = α·fct,m·Ic/yt, α = ${f(alpha, 1)}`, value: `${f(qp.p.Mcr, 1)} kN·m${unit}` },
      { label: 'rcSheets.s.defl.ieBranson', formula: 'Ie = (Mr/Ma)³·Ic + [1 − (Mr/Ma)³]·III ≤ Ic', value: `${f(qp.I * 1e8, 0)} · ${f(tot.I * 1e8, 0)} cm⁴` },
      { label: 'rcSheets.s.defl.immediate', formula: 'δi = K/(Ecs·Ie)', value: `δ(CQP) = ${mm(f, dQp)}; δ(D + L) = ${mm(f, dT)}; δ(D) = ${mm(f, dD)}` },
      { label: 'rcSheets.nbr6118.u.deflLong', formula: `αf = Δξ/(1 + 50·ρ′), ξ(t) = 0.68·0.996^t·t^0.32, t0 = ${t0} (17.3.2.1.2)`, value: `αf = ${f(af, 3)}` },
      { label: 'rcSheets.nbr6118.s.deflTotal', formula: '(1 + αf)·δ(CQP) ≤ ℓ/250 (13.3)', value: `${mm(f, total)} ≤ ${mm(f, limTotal)}`, ok: okTotal },
      { label: 'rcSheets.nbr6118.s.deflLive', formula: 'δ(L) ≤ ℓ/350 (13.3)', value: `${mm(f, live)} ≤ ${mm(f, limLive)}`, ok: okLive },
      ...(Number.isFinite(walls) ? [{ label: 'rcSheets.nbr6118.s.deflWalls', formula: s.supports === 'fragile' ? '(1 + αf)·δ(CQP) − δ(D) ≤ min(ℓ/500; 10 mm) (13.3)' : '(1 + αf)·δ(CQP) − δ(D) ≤ min(ℓ/250; 25 mm) (13.3)', value: `${mm(f, after)} ≤ ${mm(f, walls)}`, ok: okAfter }] : []),
      ...courseSteps(dD, dQp, f),
    ];
    const demand = [total, live, after][worst]!, limit = [limTotal, limLive, walls][worst]!;
    return {
      line: check('rcSheets.nbr6118.u.deflection', ok, { clause: '13.3, 17.3.2', demand: `δ = ${mm(f, demand)}`, capacity: `≤ ${mm(f, limit)}`, ratio: Math.max(...ratios) }),
      group: { title: 'rcSheets.g.deflection', steps }, ok, computed: true,
    };
  });
}

type Ctx = { deflection?: DeflectionSettings; mat: { fc: number; fy: number }; cover: number; diameters: readonly number[] };
type BeamCtx = Ctx & { stirrupDia: number };
type BeamFn = (d: BeamDemand, c: never, adopted: BeamAdopted | undefined, fmt: Fmt) => BeamRow;
type SlabFn = (d: SlabDemand, c: never, adopted: SlabAdopted | undefined, fmt: Fmt) => SlabRow;

/** A beam span's ends as the depth tables read them: continuous where the line goes on past it, free at a cantilever's tip. */
export function beamEnds(d: Pick<BeamDemand, 'ends' | 'line'>): SpanEnds {
  if (d.ends?.start.kind === 'free' || d.ends?.end.kind === 'free') return 'cantilever';
  const l = d.line;
  const n = (l && l.index > 0 ? 1 : 0) + (l && l.index < l.spans - 1 ? 1 : 0);
  return n === 2 ? 'both' : n === 1 ? 'oneEnd' : 'simple';
}

/** The bisection finds the least steel at the depth of the bars proposed; the bars that carry it may sit a little higher. */
const MARGINS = [1, 1.1, 1.25];

const atSpan = (a: BeamAdopted, s: 'start' | 'span' | 'end') => a.at?.[s] ?? { top: a.top, bottom: a.bottom };

/** The section a beam's Ie is read at with bars `a`: midspan, or the root of a cantilever where its top bars are in tension. */
export function beamSection(d: BeamDemand, c: BeamCtx, a: BeamAdopted, reqBottom: number, reqTop: number, local?: BeamRow['req']['serviceSteel']): DeflectionSection {
  const ends = beamEnds(d);
  const sd = a.stirrups.dia;
  const required = (section: 'start' | 'end' | 'span', sign: 'pos' | 'neg', fallback: number) => {
    const items = local?.filter(i => i.section === section && i.sign === sign);
    return { AsReq: (items?.length ? Math.max(...items.map(i => i.req)) : fallback) * 1e-4,
      AsPrimeReq: Math.max(0, ...(items ?? []).map(i => i.comp)) * 1e-4 };
  };
  if (ends === 'cantilever') {
    const root = d.ends?.start.kind === 'free' ? 'end' : 'start';
    const g = atSpan(a, root);
    return { b: d.b, h: d.h, d: d.h - faceLayout(g.top, d.b, c.cover, sd).centroidFromFace, dPrime: faceLayout(g.bottom, d.b, c.cover, sd).centroidFromFace, As: groupsArea(g.top) * 1e-4, AsPrime: groupsArea(g.bottom) * 1e-4, ...(d.flange ? { flange: { ...d.flange, tension: true } } : {}), ...required(root, 'neg', reqTop) };
  }
  const g = atSpan(a, 'span');
  return { b: d.b, h: d.h, d: d.h - faceLayout(g.bottom, d.b, c.cover, sd).centroidFromFace, dPrime: faceLayout(g.top, d.b, c.cover, sd).centroidFromFace, As: groupsArea(g.bottom) * 1e-4, AsPrime: groupsArea(g.top) * 1e-4, ...(d.flange ? { flange: d.flange } : {}), ...required('span', 'pos', reqBottom) };
}

/** The sections over the supports the line goes on past, as (9-13) and (9-14) of E.060 read them. */
function supportSections(d: BeamDemand, c: BeamCtx, a: BeamAdopted): DeflectionInput['atSupports'] {
  const l = d.line, sd = a.stirrups.dia;
  if (!l || beamEnds(d) === 'cantilever') return undefined;
  const at = (end: 'start' | 'end'): DeflectionSection => {
    const g = atSpan(a, end), bottom = groupsArea(g.bottom) * 1e-4;
    return { b: d.b, h: d.h, d: d.h - faceLayout(g.bottom, d.b, c.cover, sd).centroidFromFace, dPrime: faceLayout(g.top, d.b, c.cover, sd).centroidFromFace, As: bottom, AsPrime: groupsArea(g.top) * 1e-4, AsReq: bottom, ...(d.flange ? { flange: d.flange } : {}) };
  };
  return { ...(l.index > 0 ? { start: at('start') } : {}), ...(l.index < l.spans - 1 ? { end: at('end') } : {}) };
}

/** The row with its deflection: one more verification, its steps, and the status it then has. */
export function withOutcome<R extends { verifications: CheckLine[]; steps: StepGroup[]; status: string; generous: boolean }>(row: R, o: DeflectionOutcome): R {
  const verifications = [...row.verifications, o.line];
  const generous = isGenerous(verifications);
  const failed = row.status === 'fail' || !o.ok;
  const proposal = row.steps.findIndex((g) => g.title === 'rcSheets.g.proposal');
  const steps = proposal >= 0 ? [...row.steps.slice(0, proposal), o.group, ...row.steps.slice(proposal)] : [...row.steps, o.group];
  return { ...row, verifications, steps, generous, status: failed ? 'fail' : generous ? 'warn' : 'ok' };
}

const proposalNote = (row: { steps: StepGroup[] }, note: Step): StepGroup[] =>
  row.steps.map((g) => (g.title === 'rcSheets.g.proposal' ? { ...g, steps: [...g.steps.filter((s) => s.label !== 'rcSheets.s.adoptedByUser'), note] } : g));

/**
 * A code's beam rows with their deflection checked. A proposal that does not meet the deflection
 * takes more tension steel, and compression steel for the long term, the least of them that meets
 * it and keeps every other verification; where none does it fails, and resizing offers a deeper
 * section. The steel the deflection asks for is the span's requirement too, which a continuous
 * beam's run reads.
 */
export function withBeamDeflection(base: BeamFn, code: DeflectionCode): BeamFn {
  return (d, ctx, adopted, fmt) => {
    const row = base(d, ctx, adopted, fmt);
    const sv = d as BeamDemand & Serviceable;
    if (sv.serviceOff) return row;
    const c = ctx as unknown as BeamCtx;
    const ends = beamEnds(d);
    const input = (sec: DeflectionSection, atSupports: DeflectionInput['atSupports']): DeflectionInput => ({
      member: 'beam', atSupports, flatRoof: !!d.line && c.deflection?.flatRoofGroups?.includes(d.line.group), section: sec, L: d.length, ends, fc: c.mat.fc, fy: c.mat.fy, service: sv.service, ...(sv.serviceRefusal ? { refusal: sv.serviceRefusal } : {}), settings: c.deflection ?? {},
      ...(d.flange ? { flangeRatio: d.flange.bf / d.b } : {}),
    });
    const sectionOf = (a: BeamAdopted) => beamSection(d, c, a, row.req.bottom, row.req.top, row.req.serviceSteel);
    let out = code.check(input(sectionOf(row.adopted), supportSections(d, c, row.adopted)), fmt);
    let chosen = row;
    let need: { tension: number; compression: number } | null = null;
    if (!adopted && !out.ok && out.computed) {
      const sec0 = sectionOf(row.proposed), over = supportSections(d, c, row.proposed);
      const passes = (As: number, AsPrime: number) => code.check(input({ ...sec0, As, AsPrime }, over), fmt).ok;
      const cap = 0.04 * d.b * sec0.d;
      const tries: Array<{ tension: number; compression: number }> = [];
      for (const share of [0, 0.25, 0.5, 0.75, 1]) {
        let lo = sec0.As, hi = cap;
        const AsP = (x: number) => Math.max(sec0.AsPrime, share * x);
        if (!passes(hi, AsP(hi))) continue;
        for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (passes(mid, AsP(mid))) hi = mid; else lo = mid; }
        tries.push({ tension: hi, compression: AsP(hi) });
      }
      tries.sort((p, q) => p.tension + p.compression - (q.tension + q.compression));
      const tensionFace = ends === 'cantilever' ? 'top' : 'bottom';
      for (const t of tries.slice(0, 3).flatMap((x) => MARGINS.map((k) => ({ tension: x.tension * k, compression: x.compression * k })))) {
        const face = (area: number) => proposeBeamFace(area * 1e4, d.b, d.h, c.cover, row.proposed.stirrups.dia, c.diameters);
        const p0 = row.proposed;
        const comp = tensionFace === 'bottom' ? p0.top : p0.bottom;
        const cand: BeamAdopted = {
          ...p0,
          [tensionFace]: face(t.tension),
          [tensionFace === 'bottom' ? 'top' : 'bottom']: groupsArea(comp) * 1e-4 >= t.compression - 1e-9 ? comp : face(t.compression),
        };
        delete cand.at;
        const r2 = base(d, ctx, cand, fmt);
        if (r2.status === 'fail') continue;
        const o2 = code.check(input(sectionOf(cand), supportSections(d, c, cand)), fmt);
        if (!o2.ok) continue;
        need = t;
        out = o2;
        chosen = { ...r2, isAdopted: false, proposed: cand, iterations: row.iterations + 1, byDeflection: true, steps: proposalNote(r2, { label: 'rcSheets.s.defl.proposal', formula: `As = ${fmt(t.tension * 1e4)} cm²; A's = ${fmt(t.compression * 1e4)} cm²`, value: '', ok: true }) };
        break;
      }
    }
    const result = withOutcome(chosen, out);
    if (!need) return result;
    const tCm = need.tension * 1e4, cCm = need.compression * 1e4;
    const req = { ...result.req, bySection: [...result.req.bySection] };
    if (ends === 'cantilever') {
      req.top = Math.max(req.top, tCm);
    } else {
      req.bottom = Math.max(req.bottom, tCm);
      req.bySection = req.bySection.map((s) => (s.section === 'span' && s.sign === 'pos' ? { ...s, req: Math.max(s.req, tCm) } : s));
      if (cCm > 1e-9) {
        const at = req.bySection.findIndex((s) => s.section === 'span' && s.sign === 'neg');
        if (at >= 0) req.bySection[at] = { ...req.bySection[at]!, req: Math.max(req.bySection[at]!.req, cCm) };
        else req.bySection.push({ section: 'span', sign: 'neg', req: cCm });
      }
    }
    return { ...result, req };
  };
}

export function supportedSpanAxis(edges: SlabEdges | undefined): 'x' | 'y' | undefined {
  if (!edges) return undefined;
  const supported = (e: SlabEdge) => e.kind === 'beam' || e.kind === 'wall' || e.continuous;
  const x = supported(edges.x0) && supported(edges.x1);
  const y = supported(edges.y0) && supported(edges.y1);
  if (x && !supported(edges.y0) && !supported(edges.y1)) return 'x';
  if (y && !supported(edges.x0) && !supported(edges.x1)) return 'y';
  return undefined;
}

/** The strip a slab's Ie is read in: the bottom face of the direction with the larger service moment, the top face of a cantilever's direction. */
export function slabStrip(d: SlabDemand & Serviceable, row: SlabRow): SlabFace {
  const axis = supportedSpanAxis(d.edges);
  if (axis && d.service?.strip?.reference !== 'root') return axis === 'x' ? 'bottomX' : 'bottomY';
  return d.service?.strip?.face ?? (row.oneWay ? (row.lx <= row.ly ? 'bottomX' : 'bottomY') : d.m.bottomX.value >= d.m.bottomY.value ? 'bottomX' : 'bottomY');
}

const SLAB_FACE_LIST: readonly SlabFace[] = ['bottomX', 'bottomY', 'topX', 'topY'];
const other = (f: SlabFace): SlabFace => (f.startsWith('bottom') ? `top${f.slice(6)}` : `bottom${f.slice(3)}`) as SlabFace;

/** How a slab panel spans for the depth tables, from its edges: the span and ends of a one-way panel, or a two-way panel's clear spans and beams. */
export function slabSpanInput(row: Pick<SlabRow, 'lx' | 'ly' | 'oneWay'>, edges: SlabEdges | undefined, cantilever?: { dir: 'x' | 'y'; length: number }): { L: number; ends: SpanEnds; twoWay?: TwoWay } {
  if (cantilever) return { L: cantilever.length, ends: 'cantilever' };
  const axis = supportedSpanAxis(edges);
  const xMain = axis ? axis === 'x' : row.lx <= row.ly;
  const across = (dir: 'x' | 'y') => (edges ? (dir === 'x' ? [edges.x0, edges.x1] : [edges.y0, edges.y1]) : []);
  const endsOf = (dir: 'x' | 'y'): SpanEnds => {
    const n = across(dir).filter((e) => e.continuous).length;
    return n === 2 ? 'both' : n === 1 ? 'oneEnd' : 'simple';
  };
  if (row.oneWay || axis) return { L: xMain ? row.lx : row.ly, ends: endsOf(xMain ? 'x' : 'y') };
  if (!edges) return { L: Math.max(row.lx, row.ly), ends: 'simple', twoWay: {
    unknownSupports: true, lnLong: Math.max(row.lx, row.ly), lnShort: Math.min(row.lx, row.ly),
    alphaFm: null, exterior: true, edgeBeams: false, bareEdges: 4, flat: false, continuousShare: 0,
  } };
  const all = [edges.x0, edges.x1, edges.y0, edges.y1];
  const clear = (dir: 'x' | 'y') => (dir === 'x' ? row.lx : row.ly) - across(dir).reduce((s, e) => s + e.half, 0);
  const lnX = clear('x'), lnY = clear('y');
  const held = all.every((e) => e.kind === 'beam' || e.kind === 'wall');
  const discontinuous = all.filter((e) => !e.continuous);
  return {
    L: Math.max(row.lx, row.ly), ends: endsOf(xMain ? 'x' : 'y'),
    twoWay: {
      lnLong: Math.max(lnX, lnY), lnShort: Math.min(lnX, lnY),
      alphaFm: held ? all.reduce((s, e) => s + e.alpha, 0) / 4 : null,
      exterior: discontinuous.length > 0, edgeBeams: discontinuous.length > 0 && discontinuous.every((e) => e.alpha >= 0.8),
      bareEdges: discontinuous.filter((e) => e.alpha < 0.8).length,
      flat: all.every((e) => e.kind !== 'beam' && e.kind !== 'wall'),
      continuousShare: (['x0', 'x1', 'y0', 'y1'] as const).reduce((s, k) => s + (edges[k].continuous ? (k.startsWith('x') ? row.ly : row.lx) : 0), 0) / (2 * (row.lx + row.ly)),
    },
  };
}

/** The limit's span of a two-way panel measured from its supporting edges is its shorter one; from its corners (no beams all round), its longer one. */
const slabLimitSpan = (row: Pick<SlabRow, 'lx' | 'ly'>, span: ReturnType<typeof slabSpanInput>, reference: 'edges' | 'corners' | 'root' | undefined) =>
  span.twoWay && reference === 'edges' ? Math.min(row.lx, row.ly) : span.L;

/** A code's slab rows with their deflection checked; a proposal short of it takes more steel in the strip the effective inertia reads. */
export function withSlabDeflection(base: SlabFn, code: DeflectionCode): SlabFn {
  return (d, ctx, adopted, fmt) => {
    const row = base(d, ctx, adopted, fmt);
    const sv = d as SlabDemand & Serviceable;
    if (sv.serviceOff) return row;
    const c = ctx as unknown as Ctx & { span?: { kind: 'cantilever'; dir: 'x' | 'y'; length: number } };
    const cant = c.span?.kind === 'cantilever' ? { dir: c.span.dir, length: c.span.length } : undefined;
    const face: SlabFace = cant ? (`top${cant.dir === 'x' ? 'X' : 'Y'}` as SlabFace) : slabStrip(sv, row);
    const span = slabSpanInput(row, sv.edges, cant);
    const service = sv.service && (refusedForRoof(sv.service) || !!cant === (sv.service.strip?.reference === 'root')) ? sv.service : undefined;
    const L = slabLimitSpan(row, span, service?.strip?.reference);
    // The top mesh of a span lies over its supports only; at a cantilever's root the bottom mesh runs through and counts as compression steel.
    const sectionOf = (r: SlabRow, a: SlabAdopted): DeflectionSection => ({
      b: 1, h: d.h, d: r.faces[face].d, dPrime: d.h - r.faces[other(face)].d, As: meshArea(a[face]) * 1e-4, AsPrime: cant ? meshArea(a[other(face)]) * 1e-4 : 0, AsReq: r.faces[face].asReq * 1e-4,
    });
    const input = (sec: DeflectionSection): DeflectionInput => ({ member: 'slab', flatRoof: c.deflection?.flatRoofGroups?.some(id => d.key === `slab:${id}`), section: sec, L, ends: span.ends, ...(span.twoWay ? { twoWay: span.twoWay } : {}), fc: c.mat.fc, fy: c.mat.fy, service, ...(sv.serviceRefusal ? { refusal: sv.serviceRefusal } : {}), settings: c.deflection ?? {} });
    let out = code.check(input(sectionOf(row, row.adopted)), fmt);
    let chosen = row;
    if (!adopted && !out.ok && out.computed) {
      const sec0 = sectionOf(row, row.proposed);
      const passes = (As: number, AsPrime: number) => code.check(input({ ...sec0, As, AsPrime }), fmt).ok;
      const cap = 0.02 * sec0.d;
      const tries: Array<{ tension: number; compression: number }> = [];
      for (const share of cant ? [0, 0.5, 1] : [0]) {
        const AsP = (x: number) => Math.max(sec0.AsPrime, share * x);
        let lo = sec0.As, hi = cap;
        if (!passes(hi, AsP(hi))) continue;
        for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (passes(mid, AsP(mid))) hi = mid; else lo = mid; }
        tries.push({ tension: hi, compression: AsP(hi) });
      }
      tries.sort((p, q) => p.tension + p.compression - (q.tension + q.compression));
      const back = other(face);
      search: for (const t of tries) {
        for (const margin of MARGINS) {
          let cand: SlabAdopted = { ...row.proposed, [face]: proposeMesh(t.tension * margin * 1e4, row.faces[face].sMax, c.diameters) };
          if (meshArea(cand[back]) * 1e-4 < t.compression * margin - 1e-9) cand = { ...cand, [back]: proposeMesh(t.compression * margin * 1e4, row.faces[back].sMax, c.diameters) };
          let r2 = base(d, ctx, cand, fmt);
          for (let k = 0; k < 2 && r2.status === 'fail'; k++) {
            const short = SLAB_FACE_LIST.filter((g) => g !== face && meshArea(cand[g]) < r2.faces[g].asReq - 1e-6);
            if (!short.length) break;
            cand = { ...cand, ...Object.fromEntries(short.map((g) => [g, proposeMesh(r2.faces[g].asReq * 1.02, r2.faces[g].sMax, c.diameters)])) };
            r2 = base(d, ctx, cand, fmt);
          }
          const o2 = code.check(input(sectionOf(r2, cand)), fmt);
          if (r2.status === 'fail' || !o2.ok) continue;
          out = o2;
          const formula = `${face}: As = ${fmt(t.tension * 1e4)} cm²/m${t.compression > sec0.AsPrime + 1e-9 ? `; ${back}: A's = ${fmt(t.compression * 1e4)} cm²/m` : ''}`;
          chosen = { ...r2, isAdopted: false, proposed: cand, byDeflection: true, steps: proposalNote(r2, { label: 'rcSheets.s.defl.proposal', formula, value: '', ok: true }) };
          break search;
        }
      }
    }
    return withOutcome(chosen, out);
  };
}

/** A T beam's inertia about its centroid, m⁴: web `bw` by `hb` overall, flanges `p` wide each side on `sides` sides, `hf` thick at the top. */
function tInertia(bw: number, hb: number, hf: number, p: number, sides: number): number {
  const parts = [{ b: bw, h: hb, y: hb / 2 }, ...(sides > 0 && p > 0 ? [{ b: sides * p, h: hf, y: hb - hf / 2 }] : [])];
  const A = parts.reduce((s, q) => s + q.b * q.h, 0);
  const yc = parts.reduce((s, q) => s + q.b * q.h * q.y, 0) / A;
  return parts.reduce((s, q) => s + (q.b * q.h ** 3) / 12 + q.b * q.h * (q.y - yc) ** 2, 0);
}

/** αf of a wall edge: far stiffer than any slab, so it counts above every threshold of Table 8.3.1.2. */
const WALL_ALPHA = 10;

/**
 * A slab panel's four edges in plan: shared with a panel of its level over half its length or
 * more, and what holds it there (a beam or wall over half its length, columns on it, or nothing),
 * with the beam's αf = Ecb·Ib/(Ecs·Is) of §8.10.2.7: the beam with the slab beside it up to
 * min(hb − hf, 4hf) a side, against the slab half-way to the next panel's centre line.
 */
export function slabEdges(
  rect: { x0: number; x1: number; y0: number; y1: number }, h: number,
  others: ReadonlyArray<{ x0: number; x1: number; y0: number; y1: number }>,
  geom: { beams: ReadonlyArray<{ x1: number; y1: number; x2: number; y2: number; b: number; h?: number; kind: 'beam' | 'wall' } & OffLine>; columns: ReadonlyArray<{ x: number; y: number; b: number; h: number } & OffLine> },
): SlabEdges {
  const TOL = 0.05;
  type Support = (typeof geom.beams)[number];
  type Interval = { from: number; to: number };
  function intervals<T extends Interval>(items: readonly T[]) {
    const ends = [...new Set(items.flatMap(i => [i.from, i.to]))].sort((a, b) => a - b);
    return ends.slice(1).map((end, i) => {
      const start = ends[i]!;
      return { length: end - start, active: items.filter(item => item.from <= start && item.to >= end) };
    }).filter(part => part.active.length);
  }
  const beamOn = (dir: 'x' | 'y', at: number, a0: number, a1: number) => {
    const members: Array<Interval & { support: Support }> = [];
    for (const b of geom.beams) {
      const [p, q, s0, s1] = dir === 'x' ? [b.x1, b.x2, b.y1, b.y2] : [b.y1, b.y2, b.x1, b.x2];
      if (Math.abs(p - q) > TOL || Math.abs((p + q) / 2 - at) > Math.max(TOL, b.b / 2)) continue;
      const from = Math.max(a0, Math.min(s0, s1)), to = Math.min(a1, Math.max(s0, s1));
      if (to > from) members.push({ from, to, support: b });
    }
    const parts = intervals(members);
    return { parts, covered: parts.reduce((sum, part) => sum + part.length, 0) };
  };
  const heldAcross = (dir: 'x' | 'y', end: 'lo' | 'hi') => {
    const [d2, at2, b0, b1] = dir === 'x' ? ['y' as const, end === 'lo' ? rect.y0 : rect.y1, rect.x0, rect.x1] : ['x' as const, end === 'lo' ? rect.x0 : rect.x1, rect.y0, rect.y1];
    return beamOn(d2, at2, b0, b1).covered >= 0.5 * (b1 - b0) - 1e-9;
  };
  const edge = (dir: 'x' | 'y', at: number, a0: number, a1: number, side: 'lo' | 'hi'): SlabEdge => {
    const len = a1 - a0, inward = side === 'lo' ? 1 : -1;
    const perp = dir === 'x' ? rect.x1 - rect.x0 : rect.y1 - rect.y0;
    const neighbours = others.flatMap(q => {
      const [qlo, qhi, q0, q1] = dir === 'x' ? [q.x0, q.x1, q.y0, q.y1] : [q.y0, q.y1, q.x0, q.x1];
      const touches = side === 'lo' ? Math.abs(qhi - at) <= TOL : Math.abs(qlo - at) <= TOL;
      const from = Math.max(a0, q0), to = Math.min(a1, q1);
      return touches && to > from ? [{ from, to }] : [];
    });
    const shared = intervals(neighbours).reduce((sum, part) => sum + part.length, 0);
    const continuous = shared >= 0.5 * len - 1e-9;
    const { covered, parts } = beamOn(dir, at, a0, a1);
    if (parts.length && covered >= 0.5 * len - 1e-9) {
      const Is = ((continuous ? perp : perp / 2) * h ** 3) / 12;
      const stiffness = (b: Support) => {
        if (b.kind === 'wall') return WALL_ALPHA;
        const hb = Math.max(b.h ?? h, h);
        const Ib = tInertia(b.b, hb, h, Math.min(hb - h, 4 * h), continuous ? 2 : 1);
        return Is > 0 ? Ib / Is : 0;
      };
      const alpha = parts.reduce((sum, part) => sum + part.length * Math.max(...part.active.map(i => stiffness(i.support))), 0) / len;
      const wall = parts.every(part => part.active.some(i => i.support.kind === 'wall'));
      const half = covered < len - 1e-9 ? 0 : Math.min(...parts.map(part => Math.max(...part.active.map(i => i.support.b / 2 + inward * offAlong(i.support, dir)))));
      return { continuous, kind: wall ? 'wall' : 'beam', alpha, half };
    }
    const cols = geom.columns.filter((k) => {
      const [p, s, ext] = dir === 'x' ? [k.x, k.y, k.b] : [k.y, k.x, k.h];
      if (Math.abs(p - at) > Math.max(TOL, ext / 2) || s < a0 - TOL || s > a1 + TOL) return false;
      const end = Math.abs(s - a0) <= Math.max(TOL, ext / 2) ? 'lo' : Math.abs(s - a1) <= Math.max(TOL, ext / 2) ? 'hi' : null;
      return !end || !heldAcross(dir, end);
    });
    if (cols.length) return { continuous, kind: 'columns', alpha: 0, half: Math.max(...cols.map((k) => (dir === 'x' ? k.b : k.h) / 2 + inward * offAlong(k, dir))) };
    return { continuous, kind: 'free', alpha: 0, half: 0 };
  };
  return {
    x0: edge('x', rect.x0, rect.y0, rect.y1, 'lo'), x1: edge('x', rect.x1, rect.y0, rect.y1, 'hi'),
    y0: edge('y', rect.y0, rect.x0, rect.x1, 'lo'), y1: edge('y', rect.y1, rect.x0, rect.x1, 'hi'),
  };
}

/** A panel held along one edge, free at the opposite one and with nothing but neighbouring panels on the other two: a cantilever off that edge, as the level plan reads it. */
export function cantileverRoot(e: SlabEdges): keyof SlabEdges | null {
  const OPP = { x0: 'x1', x1: 'x0', y0: 'y1', y1: 'y0' } as const;
  const SIDES = { x0: ['y0', 'y1'], x1: ['y0', 'y1'], y0: ['x0', 'x1'], y1: ['x0', 'x1'] } as const;
  const held = (k: keyof SlabEdges) => e[k].continuous || e[k].kind !== 'free';
  const roots = (Object.keys(OPP) as Array<keyof SlabEdges>).filter((k) =>
    held(k) && !held(OPP[k]) && SIDES[k].every((s) => e[s].kind === 'free'));
  return roots.length === 1 ? roots[0]! : null;
}
