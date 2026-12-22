/**
 * Beam reinforcement generation — physical bars from a moment envelope.
 *
 * This is the layer the capability matrix has been honestly declaring `generate: false`
 * for. The verifier could rate a curtailment the user supplied; nothing could produce
 * one. This produces one.
 *
 * ── The curtailment rules, verbatim (CIRSOC 201-2025 §9.7.3) ───
 *
 * §9.7.3.2  critical sections for development are the points of maximum stress AND the
 *           points within the span where bent or terminated reinforcement is no longer
 *           required to resist flexure.
 * §9.7.3.3  reinforcement must extend beyond the point where it is no longer required
 *           by **max(d, 12·d_b)**, except at simple supports and free ends of cantilevers.
 * §9.7.3.4  continuing flexural tension reinforcement must have an embedded length not
 *           less than **d** beyond the point where terminated reinforcement is no longer
 *           required.
 * §9.7.3.5  reinforcement must NOT terminate in a tension zone unless (a) V_u ≤ (2/3)V_n
 *           at the cut-off, or (b) for Ø32 and smaller, the continuing bars provide
 *           twice the area required for flexure and V_u ≤ (3/4)V_n, or (c) extra stirrups
 *           are placed over (3/4)d with A_v ≥ 0,41·b_w·s/f_yt and s ≤ d/(8·β_b).
 * §9.7.3.7  tension reinforcement may be anchored by bending it into the web to anchor it
 *           or make it continuous with the reinforcement on the opposite face — the
 *           bent-up bar permission.
 * §9.7.3.8.1 at simple supports, at least ONE THIRD of the maximum positive moment
 *           reinforcement continues into the support at least 150 mm.
 * §9.7.3.8.2 at other supports, at least ONE QUARTER continues at least 150 mm, and if
 *           the beam is part of the lateral-force-resisting system it must be anchored to
 *           develop f_y at the support face.
 *
 * ── Design stance ──────────────────────────────────────────────
 *
 * Cut-offs are generated where the envelope says the steel is no longer needed, then
 * pushed out by the §9.7.3.3 extension, then tested against §9.7.3.5. A cut-off that
 * fails all three of (a), (b), (c) is NOT moved silently to somewhere convenient — the
 * bar is run through instead, which is the conservative and constructible answer, and
 * the decision is recorded in the trace.
 *
 * Pure: no store, no runes. Lengths m, forces kN, moments kN·m.
 */

import {
  buildStraightBarWithHooks, standardHook,
  type BarEndAnchorage, type BarPath, type BarSegment, type HookAngle, type Point3,
} from '../../codes/cirsoc201/bar-geometry';
import { topRowInboard as rowInboard, bottomHookInboard as nestBottom, type SupportEndPlan } from './support-anchorage';
import { minClearBetweenLayers, minClearSpacingInLayer, stackedLayerDepth } from '../../codes/cirsoc201/spacing';
import { transverseSpacingForDemand } from '../../codes/cirsoc201/transverse-spacing';
import {
  bendsWithoutLongitudinalBar, buildStirrupSet, seatedLongitudinalHalfExtents,
  stirrupCentrelineHalfExtents, stirrupStations, StirrupClosureCache,
  type LongitudinalBarRef, type TransversePiece,
} from '../../codes/cirsoc201/transverse-cage';
import { cutoffActionReader, type CutoffAction } from './beam-cutoff-actions';
import type { TopSteelPurpose } from './beam-top-steel';
import type { LineBarPiece, LineStirrupPiece } from './line-bars';
import type { DrawnBarPlacement } from '../../design-contract/reinforcement';
import { DEFAULT_TOLERANCES } from './collision';
import { clause, formatClause, type ClauseRef, type RegulationEdition } from '../../codes/regulation';
import { cutoffPosition, evaluateCutoff, type Cutoff } from '../../rc-sheets/cutoff';

import { evaluateBeamSection } from '../codes/argentina/cirsoc201-beam-kernel';
import { rebarSpec } from '../codes/argentina/cirsoc201-rebar';
import { shearFy } from '../codes/argentina/cirsoc201-basis';
import { torsionActivation } from '../../codes/cirsoc201/torsion';

// ─── Inputs ──────────────────────────────────────────────────────

type CutoffLap = { fromBarId: string; toBarId: string; from: Point3; to: Point3; offset: number };

export interface MomentStation {
  actions?: CutoffAction[];
  axialCompression?: number;
  /** Position along the member, m from the i end. */
  x: number;
  /** Envelope sagging (positive) moment, kN·m. */
  mPos: number;
  /** Envelope hogging (negative) moment magnitude, kN·m, positive number. */
  mNeg: number;
  /** Envelope shear magnitude, kN. */
  v: number;
}

export type SupportKind = 'simple' | 'continuous' | 'free';

export interface BeamGenerationInput {
  closureCache?: StirrupClosureCache;
  elementId: number;
  /** Clear span, m. */
  L: number;
  b: number;
  h: number;
  d: number;
  cover: number;
  stirrupDia: number;
  fc: number;
  fy: number;
  maxAggregateSizeMm: number;
  edition: RegulationEdition;
  /** Envelope, ordered by x, at least 3 stations. */
  stations: MomentStation[];
  /**
   * Vertical offset of this member's longitudinal steel, m, from the joint-layer
   * allocation. Bottom bars rise by it and top bars drop by it; both REDUCE the effective
   * depth, which is why a non-zero value obliges re-verification.
   */
  layerRaise?: number;
  /**
   * Vertical drop of this member's TOP steel, m. Sized independently of `layerRaise`.
   *
   * The two faces are separate problems: top steel crosses the other line's top steel and
   * bottom crosses bottom. One scalar for both over-raises whichever face did not need it,
   * and on the flagship that spent lever arm on clashes that could not happen.
   */
  layerDrop?: number;
  supportI: SupportKind;
  supportJ: SupportKind;
  /** Chosen bottom reinforcement (from the coordinator). */
  bottom: { count: number; diameterMm: number };
  /** Chosen top reinforcement at each support. */
  topStart: { count: number; diameterMm: number };
  topEnd: { count: number; diameterMm: number };
  /**
   * What each support's top group IS — resistant hogging steel, or the constructive pair
   * §25.7.1.2 asks for on a face the analysis requires no tension steel on.
   *
   * The generator cannot work this out for itself: `topStart = 2Ø10` looks identical whether a
   * moment sized it or a stirrup bend did, and the two produce different bars. A hanger pair runs
   * support to support and stops there — there is no hogging envelope to curtail against, so
   * generating a curtailed support group for it would emit a cut-off computed from a zero moment
   * and a trace line about a decision nobody made.
   *
   * Absent means `flexural` on both faces, which is the state of every caller that predates the
   * field and of every beam the design produced hogging steel for.
   */
  topPurpose?: { start: TopSteelPurpose; end: TopSteelPurpose };
  /** True when the beam's positive steel develops fy at the face (§9.7.3.8.2): declared part of the lateral-force-resisting system, or not declared. */
  lateralSystem: boolean;
  /** `lateralSystem` is the reading of a member whose role was not declared (`model/lateral-system.ts`): the trace says so. */
  lateralAssumed?: boolean;
  /** Development length for a straight bar of diameter d (mm), in m. */
  ld: (diameterMm: number) => number;
  /** Origin of the member in model coordinates, and its unit axis. */
  origin: Point3;
  axis: Point3;
  /** Unit vector pointing "up" in the section (toward the top face). */
  up: Point3;
  /**
   * Transverse positions this beam's bars must occupy, m from the section centreline.
   *
   * Supplied by the caller when the beam has to thread between the column bars at its
   * ends. It has to be decided ONCE, for the whole bar, because a beam spans two joints:
   * moving a straight bar sideways to clear one column moves it at the other end too, so
   * a post-hoc nudge at each joint simply undoes itself. Absent, bars are centred on the
   * section at the code spacing.
   */
  transverseSlots?: readonly number[];
  /**
   * Layer index of each entry in `transverseSlots`, parallel array.
   *
   * Without it the override is unsound. A coordinated candidate may itself be arranged in
   * two layers, so its `across` values REPEAT — bar 0 and bar 4 legitimately share a
   * transverse position because they sit at different depths. Flattening that to a bare
   * list and applying it to a generator layout with a different layer split put two Ø32
   * bars on the same point, which is where 1,090 of the flagship's "same-member overlaps"
   * came from: not a clash between two bars, but one bar drawn twice.
   */
  transverseLayers?: readonly number[];
  /**
   * Distance from the i / j NODE to the support face, m.
   *
   * A node is the column centreline, so the member's clear span is `L − supportFaceI −
   * supportFaceJ`. Stirrups are generated over the clear span only: a beam's shear
   * reinforcement belongs to the beam, and the joint volume is reinforced by the joint's own
   * transverse steel, which this generator does not produce.
   *
   * Absent, both default to zero and the cage runs node to node — the previous behaviour,
   * kept so a caller with no column geometry gets a full cage rather than none.
   */
  supportFaceI?: number;
  supportFaceJ?: number;
  /**
   * How far inside each support face the first stirrup stands, m: its legs stand beside the
   * column's face bars, parallel, and keep the column's clear distance from them (§25.2.3).
   * Laid at the face, a Ø6 stirrup came 29,7 mm from a 40 cm column's Ø16 face bars of 40 (the
   * span fixture), and through the joint's crosstie hooked on them. Absent, at the face.
   */
  stirrupInsetI?: number;
  stirrupInsetJ?: number;
  /** Bent-up bar policy — see `BentUpPolicy`. */
  bentUp: BentUpPolicy;
  /**
   * Where a person cut the bars in the frame editor, m from the i node: the bottom bars that stop
   * short of the supports (how many, from where to where) and how far the top bars at each
   * support reach. The generator places them there and says so where a cut is shorter than
   * §9.7.3 allows. Absent, it cuts them itself.
   */
  cuts?: { bottomFrom?: number; bottomTo?: number; bottomShort?: number; topI?: number; topJ?: number };
  /** The design hooked the continuing bottom bars into a support (§25.4.3): hook them there. */
  bottomHooks?: { start: boolean; end: boolean };
  /** Skin bars on both side faces of a deep beam (§9.7.2.3): diameter, mm, and spacing, m. */
  skin?: { diameter: number; spacing: number };
  /**
   * The line continues past the support at i / j: a collinear member frames in there, and the
   * bars ending in that support are the line's laps to build (`lap-materialize.ts`), not an
   * anchorage into the column's far face.
   */
  /**
   * How a bar ends in the support at i / j (`support-anchorage.ts` `planSupportEnd`): the one
   * plan the design verified the member against. Null where the node has no column geometry.
   * Absent, every end runs 150 mm past the node, as before.
   */
  supportEnd?: (side: 'I' | 'J', bar: { position: 'top' | 'bottom'; diameterMm: number; need: 'develop' | 'embed' | 'none'; hook: 'allowed' | 'requested'; inboard: number; rowStep?: number; endsHere?: boolean }) => SupportEndPlan | null;
  /**
   * The member's longitudinal bars exactly as a saved beam line draws them (`line-bars.ts`).
   * Given, they are laid as drawn and the generator lays none of its own: no continuity rule, no
   * curtailment, no run-through pair is added or moved. What the drawing leaves short of a rule
   * is reported (`unsupported`), never corrected.
   */
  lineBars?: readonly LineBarPiece[];
  /** The member's stirrup zones as the saved line draws them, between the support faces. */
  lineStirrups?: readonly LineStirrupPiece[];
  /**
   * Openings through the web (`OpeningEntry`), along the member from its i node, m: no stirrup
   * crosses one, and what the opening's own design asks there is said, not drawn.
   */
  webOpenings?: ReadonlyArray<{ from: number; to: number }>;
  /** Rows of top bars planned at each support, and the largest top bar: where bottom hooks nest. */
  topRowsAt?: { I: number; J: number };
  /** A simple support at either end (§9.7.3.8.1): no column and no continuation. */
  simpleSupport?: boolean;
  /**
   * The stirrups the design verified: diameter, legs and spacing in the support regions and in
   * the span, and where each support region ends, m from its node — the verifier's regions
   * (`verifyProvidedReinforcement`: from the node to the critical section at d past the face).
   * Absent, the generator sizes the cage itself from Table 9.7.6.2.2, as it did before.
   */
  designedStirrups?: {
    support: { diameter: number; legs: number; spacing: number };
    span: { diameter: number; legs: number; spacing: number };
    regionI: number;
    regionJ: number;
  };
}

/**
 * D13c — when bent-up bars may be generated.
 *
 * The rule that matters: absence of seismic load cases is NOT sufficient. A model whose
 * author simply has not added the seismic case yet looks identical to one in a
 * non-seismic jurisdiction, and generating bent-up bars on the strength of that
 * ambiguity would be silently making a seismic decision on the user's behalf.
 *
 * So the project must state it. `seismicDesign` is an explicit tri-state, and
 * `notRequired` carries the recorded assumption text that goes on the drawing.
 */
export interface BentUpPolicy {
  /**
   * 'required'    — seismic design applies; only the 103 Part II adapter may permit bends
   * 'notRequired' — the project states seismic design does not apply in its jurisdiction
   * 'unstated'    — the project has not said. Bent-up bars are NOT generated.
   */
  seismicDesign: 'required' | 'notRequired' | 'unstated';
  /** Project-level opt-out; wins over everything. */
  optOut: boolean;
  /**
   * Supplied only when `seismicDesign === 'required'`: the 103 Part II adapter's verdict
   * on whether a bent-up path is permitted in this member. Absent means not permitted.
   */
  seismicAdapterPermits?: boolean;
  /** Recorded when `notRequired` — printed on the drawing. */
  assumption?: string;
}

export interface BentUpDecision {
  permitted: boolean;
  /** Why, in words the user sees. */
  reason: string;
  refs: ClauseRef[];
}

/** D13c gate. Returns a reason in every branch — an unexplained refusal is not useful. */
export function bentUpPermitted(policy: BentUpPolicy, edition: RegulationEdition): BentUpDecision {
  const ref = edition === '2025'
    ? clause('cirsoc-201', '2025', '9.7.3.7', 'anclaje doblando la armadura dentro del alma')
    : clause('cirsoc-201', '2005', '12.12', 'barras dobladas');

  if (policy.optOut) {
    return { permitted: false, reason: 'El proyecto tiene desactivadas las barras dobladas.', refs: [ref] };
  }
  if (policy.seismicDesign === 'unstated') {
    return {
      permitted: false,
      reason:
        'El proyecto no indica si corresponde diseño sismorresistente. La ausencia de ' +
        'estados de carga sísmicos no alcanza para suponer que no corresponde: un modelo ' +
        'al que todavía no se le cargó el sismo es indistinguible de uno en jurisdicción ' +
        'no sísmica. Se usan barras rectas con armadura de apoyo separada.',
      refs: [ref],
    };
  }
  if (policy.seismicDesign === 'required') {
    if (policy.seismicAdapterPermits === true) {
      return {
        permitted: true,
        reason: 'Proyecto sismorresistente: el adaptador INPRES-CIRSOC 103 Parte II admite ' +
                'el doblado en este elemento.',
        refs: [ref, clause('inpres-cirsoc-103-ii', '2005', '2.1')],
      };
    }
    return {
      permitted: false,
      reason:
        'Proyecto sismorresistente: el detallado de INPRES-CIRSOC 103 Parte II no admite ' +
        '(o no evalúa todavía) barras dobladas en este elemento. Se usan barras rectas ' +
        'con armadura de apoyo separada.',
      refs: [ref, clause('inpres-cirsoc-103-ii', '2005', '2.1')],
    };
  }
  return {
    permitted: true,
    reason:
      'El proyecto declara que no corresponde diseño sismorresistente' +
      (policy.assumption ? ` (${policy.assumption})` : '') + '. Se admiten barras dobladas.',
    refs: [ref],
  };
}

// ─── Cut-off computation ─────────────────────────────────────────

/** Linear interpolation of the envelope at an arbitrary x. */
function momentAt(stations: readonly MomentStation[], x: number, which: 'mPos' | 'mNeg'): number {
  if (stations.length === 0) return 0;
  if (x <= stations[0].x) return stations[0][which];
  const last = stations[stations.length - 1];
  if (x >= last.x) return last[which];
  for (let i = 1; i < stations.length; i++) {
    if (x <= stations[i].x) {
      const a = stations[i - 1];
      const b = stations[i];
      const t = (x - a.x) / (b.x - a.x || 1);
      return a[which] + (b[which] - a[which]) * t;
    }
  }
  return last[which];
}

/**
 * Where a group of bars is no longer needed to resist flexure.
 *
 * `retainedFraction` is the share of the group that continues past this point, so the
 * remaining capacity is that fraction of the peak. The theoretical cut-off is where the
 * envelope drops to that level.
 */
export function theoreticalCutoff(
  stations: readonly MomentStation[], which: 'mPos' | 'mNeg',
  peak: number, retainedFraction: number, searchFrom: number, searchTo: number,
): number | null {
  const target = peak * retainedFraction;
  const step = Math.max(0.01, Math.abs(searchTo - searchFrom) / 200);
  const dir = searchTo >= searchFrom ? 1 : -1;
  for (let x = searchFrom; dir > 0 ? x <= searchTo : x >= searchTo; x += dir * step) {
    if (momentAt(stations, x, which) <= target) return x;
  }
  return null;
}

// ─── Stirrup zones ───────────────────────────────────────────────

export interface StirrupZone {
  from: number;
  to: number;
  diameterMm: number;
  spacing: number;
  legs: number;
  /** Reason this zone exists — 'shear', 'cutoff' (§9.7.3.5(c)) or 'minimum'. */
  reason: 'shear' | 'cutoff' | 'minimum';
  refs: ClauseRef[];
  /**
   * Table 9.7.6.2.2 across-width limit for this zone, m.
   *
   * Carried on the zone, not recomputed downstream: the cage generator, the collision
   * checker, the schedule and the drawing all have to place the legs at the same
   * coordinates, and `legs` alone does not say what limit produced it.
   */
  acrossMax: number;
  /** Which row of Table 9.7.6.2.2 this zone's demand selected. */
  row: 'row1' | 'row2';
}

/**
 * Merge overlapping stirrup requirements into contiguous zones.
 *
 * Where a §9.7.3.5(c) cut-off zone overlaps a shear zone, the TIGHTER spacing wins over
 * the whole overlap. Emitting two overlapping zones with different spacings would be an
 * undrawable, unbuildable instruction.
 */
export function mergeStirrupZones(zones: readonly StirrupZone[], L: number): StirrupZone[] {
  if (zones.length === 0) return [];
  const cuts = new Set<number>([0, L]);
  for (const z of zones) {
    cuts.add(Math.max(0, Math.min(L, z.from)));
    cuts.add(Math.max(0, Math.min(L, z.to)));
  }
  const xs = [...cuts].sort((a, b) => a - b);

  const out: StirrupZone[] = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const from = xs[i];
    const to = xs[i + 1];
    if (to - from < 1e-9) continue;
    const mid = (from + to) / 2;
    const active = zones.filter((z) => mid >= z.from - 1e-9 && mid <= z.to + 1e-9);
    if (active.length === 0) continue;
    // Tightest spacing wins; ties broken by the largest bar, then by reason for stability.
    const governing = active.reduce((best, z) =>
      z.spacing < best.spacing - 1e-12 ? z
        : z.spacing > best.spacing + 1e-12 ? best
          : z.diameterMm > best.diameterMm ? z : best);
    const prev = out[out.length - 1];
    if (prev && Math.abs(prev.to - from) < 1e-9
      && prev.spacing === governing.spacing && prev.diameterMm === governing.diameterMm
      && prev.legs === governing.legs && prev.reason === governing.reason) {
      prev.to = to;
    } else {
      out.push({ ...governing, from, to });
    }
  }
  return out;
}


// ─── Transverse bar layout ───────────────────────────────────────

/** One bar's position within a face's reinforcement, relative to the member axis. */
export interface BarSlot {
  /** Offset across the section width, m. Positive toward `transverse`. */
  across: number;
  /** Offset from the face, m, positive INTO the section (layer 0 is closest to the face). */
  intoSection: number;
  layer: number;
}

/**
 * Lay a group of bars out across the section, in layers when one row will not hold them.
 *
 * ── Why this exists ────────────────────────────────────────────────
 *
 * Every bar in a group used to be emitted at the SAME point: `for (i = 0; i < count; i++)`
 * with an identical start and end, differing only in the id. Four bottom bars were four
 * coincident bars. On the 408-member flagship that produced 393 same-member overlap
 * conflicts in a single floor assembly — the collision detector correctly reporting that a
 * cage cannot contain four bars in one place, against a generator that had never been asked
 * where the second bar goes.
 *
 * ── Co-designed with the stirrup cage ──────────────────────────────
 *
 * The first version packed each layer at the MINIMUM clear spacing and centred it. That is
 * legal under §25.2.1 but it leaves the outermost bar inboard of the stirrup bend — measured:
 * ±93,3 mm against a corner at ±122 mm for 6Ø12 in a 300 mm web — and §25.7.1.2 requires every
 * bend of a closed stirrup to CONTAIN a longitudinal bar. A centred mat satisfies the spacing
 * clause and violates the restraint clause.
 *
 * So layer 0 is SPREAD to the full available width instead, and the outermost bar centre lands
 * at `(clearWidth − d_b)/2`. The bend contains it by construction rather than by luck, and
 * spreading only ever INCREASES clear spacing, so §25.2.1 stays satisfied and more comfortably.
 *
 * ── How far out "full width" is, corrected ─────────────────────────
 *
 * The caller used to pass `clearWidth = b − 2·(cover + d_s)`, which puts the outer bar exactly
 * `(d_s + d_b)/2` from the leg centreline: bar surface against leg surface. That is right for a
 * bar against a STRAIGHT leg and wrong at a CORNER, where the bend cuts the corner off and the
 * bar cannot be pushed that far. Measured on the qa-8 fixture, it drove every corner bar 4,56 mm
 * INTO the stirrup — 78 prohibited conflicts, one per corner bar per stirrup.
 *
 * The caller now passes a width derived from `seatedCornerInset`, so the outer bar seats in the
 * bend that holds it. This function is unchanged: it still spreads to whatever width it is
 * given. The authority on where the cage is belongs with the cage.
 *
 * Upper layers are NOT spread independently. §25.2.2 requires "las barras de las capas
 * superiores directamente sobre las de las capas inferiores", so an upper layer takes a centred
 * subset of layer 0's positions and every upper bar sits directly above a lower one. Spreading
 * a 2-bar second layer to the full width would put it at the extremes with nothing beneath.
 */
export function layoutBarRow(opts: {
  count: number;
  diameterMm: number;
  /** Section width available between the stirrup legs, m. */
  clearWidth: number;
  /** Minimum clear spacing between bars in a layer, m. */
  minClear: number;
  /** Minimum clear distance between layers, m. */
  layerClear: number;
  /**
   * Additional bar-spacing margin above the regulatory minimum, m.
   *
   * A PROJECT property, zero by default: CIRSOC prescribes no margin between parallel bars
   * beyond §25.2.1/§25.2.3, and adding one silently would present a number with no clause
   * as a requirement. An engineer may raise it to get a more conservative cage.
   */
  placementTolerance?: number;
}): { slots: BarSlot[]; layers: number; perLayer: number; fits: boolean } {
  const { count, clearWidth, layerClear } = opts;
  const tol = opts.placementTolerance ?? 0;
  const minClear = opts.minClear + tol;
  const d = opts.diameterMm / 1000;
  if (count <= 0) return { slots: [], layers: 0, perLayer: 0, fits: true };

  // How many fit in one layer, at least one so a narrow section still produces geometry
  // rather than nothing — the shortfall is reported by `fits`.
  const perLayer = Math.max(1, Math.min(count,
    Math.floor((clearWidth + minClear) / (d + minClear))));
  const layers = Math.ceil(count / perLayer);
  const fits = perLayer * layers >= count && perLayer >= Math.min(count, 2);

  const slots: BarSlot[] = [];
  // Layer 0 spread to the full available width, so its outer bars seat against the stirrup
  // legs and §25.7.1.2's bends contain a bar by construction.
  const inFirst = Math.min(perLayer, count);
  const basePitch = inFirst > 1 ? (clearWidth - d) / (inFirst - 1) : 0;
  const baseAcross = (k: number) => (inFirst > 1 ? -(clearWidth - d) / 2 + k * basePitch : 0);

  let placed = 0;
  for (let layer = 0; layer < layers; layer++) {
    const inThis = Math.min(perLayer, count - placed);
    // §25.2.2: an upper layer sits DIRECTLY ABOVE layer 0's bars, so it takes a centred subset
    // of layer 0's positions rather than a spread of its own.
    const offset = Math.floor((inFirst - inThis) / 2);
    for (let k = 0; k < inThis; k++) {
      slots.push({
        across: layer === 0 ? baseAcross(k) : baseAcross(offset + k),
        // A row of one diameter alone; the generator re-steps every layer by what the layers above
        // hold (`intoLayer`, `stackedLayerDepth`).
        intoSection: layer * (d + layerClear),
        layer,
      });
    }
    placed += inThis;
  }
  return { slots, layers, perLayer, fits };
}

export function beamBarSeatDiameter(
  fallback: number, support?: { diameter: number }, span?: { diameter: number }, common?: { diameter: number },
): number {
  const regionalSupport = support ?? common;
  const regionalSpan = span ?? common;
  const diameter = regionalSupport && regionalSpan ? Math.max(regionalSupport.diameter, regionalSpan.diameter)
    : Math.max(support?.diameter ?? 0, span?.diameter ?? 0, common?.diameter ?? 0);
  return diameter > 0 ? diameter : fallback;
}

export function beamBarRowLayout(
  section: Pick<BeamGenerationInput, 'b' | 'h' | 'cover' | 'stirrupDia'>,
  count: number, diameterMm: number, minClear: number, layerClear: number, outerHalf?: number,
) {
  const { b, h, cover, stirrupDia } = section;
  const half = seatedLongitudinalHalfExtents(b, h, cover, stirrupDia, diameterMm).corner.halfAcross;
  const clearWidth = outerHalf === undefined ? Math.max(0.02, 2 * half + diameterMm / 1000) : 2 * outerHalf + diameterMm / 1000;
  return { clearWidth, ...layoutBarRow({ count, diameterMm, clearWidth, minClear, layerClear, placementTolerance: DEFAULT_TOLERANCES.placement }) };
}

export function orderBeamRowSeats<T extends Pick<BarSlot, 'layer' | 'across'>>(slots: readonly T[]): T[] {
  return [...slots].sort((p, q) => p.layer - q.layer || Math.abs(q.across) - Math.abs(p.across) || p.across - q.across);
}

function lapOffsetAcross(across: number, besideMm: number): number {
  return (across === 0 ? 1 : -Math.sign(across)) * besideMm / 1000;
}

export function drawnBeamBarSlot<T extends Pick<BarSlot, 'layer' | 'across'>>(
  seats: readonly T[], index: number, place: DrawnBarPlacement,
) {
  const nominal = seats[index];
  if (!nominal) return undefined;
  const base = place.mirrored
    ? seats.reduce((m, o) => Math.abs(o.across + nominal.across) < Math.abs(m.across + nominal.across) ? o : m, nominal)
    : nominal;
  const offset = lapOffsetAcross(base.across, place.besideMm ?? 0);
  return { base, offset, across: base.across + offset };
}

/** Unit vector across the section: the member axis rotated into the plane of `up`. */
export function transverseAxis(axis: Point3, up: Point3): Point3 {
  // axis × up, normalised. For a horizontal beam with up = +z this is the in-plan normal,
  // which is exactly the direction bars spread along.
  const c = {
    x: axis.y * up.z - axis.z * up.y,
    y: axis.z * up.x - axis.x * up.z,
    z: axis.x * up.y - axis.y * up.x,
  };
  const L = Math.hypot(c.x, c.y, c.z);
  return L < 1e-9 ? { x: 0, y: 1, z: 0 } : { x: c.x / L, y: c.y / L, z: c.z / L };
}

// ─── Generation ──────────────────────────────────────────────────

export interface GeneratedBeam {
  bars: BarPath[];
  cutoffs: Cutoff[];
  cutoffTrace: string[];
  checkPlacedCuts: (bars: readonly BarPath[], sourcesByBar?: ReadonlyMap<string, ReadonlySet<string>>, laps?: readonly CutoffLap[], assembly?: ReadonlyMap<string, BarPath>) => { cuts: Cutoff[]; trace: string[] };
  stirrupZones: StirrupZone[];
  /**
   * PHYSICAL transverse reinforcement — every closed stirrup and crosstie as a real bar.
   *
   * `stirrupZones` above is the INSTRUCTION ("Ø8, 3 legs, every 50 mm, 0 → 0,6"); this is the
   * steel. Until it existed nothing transverse had coordinates, so nothing could be
   * collision-checked, marked, scheduled, weighed, cut or drawn — the leg count was verified
   * against Table 9.7.6.2.2 while the bars themselves did not exist.
   */
  transverse: TransversePiece[];
  /**
   * §25.7.1.2 bends that contain no longitudinal bar — a REAL, currently-open defect.
   *
   * Structured rather than folded into `unsupported` on purpose, and the reasoning is worth
   * recording. The clause IS violated: `layoutBarRow` centres each mat at the §25.2.1 clear
   * spacing plus the placement tolerance, so on some members the outermost bottom bar lands
   * ~29 mm inboard of the stirrup corner (measured: bar ±93,3 mm vs corner ±122 mm, 6Ø12 in a
   * 300 mm web) and those bends grip nothing.
   *
   * ALSO routed into `unsupported`, so it BLOCKS constructibility. It was non-blocking for one
   * commit and that was the wrong trade — a known code violation may not stay non-blocking to
   * preserve an old fixture result. The count is kept here as well because "how many bends"
   * is what a reviewer needs to size the fix, and a boolean in `unsupported` does not say.
   */
  transverseFindings: { bendsWithoutBar: number };
  bentUp: BentUpDecision;
  /** Every decision, in order, for the explainability trail. */
  trace: string[];
  refs: ClauseRef[];
  /** Conditions the generator could not satisfy; the caller surfaces these. */
  unsupported: string[];
  /**
   * Layer index per bar id.
   *
   * Emitted rather than inferred: the collision classifier needs it to apply §25.2.2
   * between layers instead of the in-layer rule, and reconstructing it from geometry
   * downstream would be guessing at a decision this function already made.
   */
  barLayers: Record<string, number>;
  /**
   * The pairs of bars lapping inside this member as a saved line draws them: bar ids, where the
   * shared stretch runs, and the pair's centre-to-centre offset. The collision check takes them
   * as intended laps; their length is checked on the whole line (`lineLaps`).
   */
  drawnLaps: Array<{ fromBarId: string; toBarId: string; from: Point3; to: Point3; offset: number }>;
}

function add(p: Point3, v: Point3, k: number): Point3 {
  return { x: p.x + v.x * k, y: p.y + v.y * k, z: p.z + v.z * k };
}

/** Translate a point by a slot offset vector. */
function shift(p: Point3, o: Point3): Point3 {
  return { x: p.x + o.x, y: p.y + o.y, z: p.z + o.z };
}

/**
 * Generate the physical bar set for one beam.
 *
 * Produces: continuous bottom bars into both supports per §9.7.3.8, curtailed bottom
 * bars where the envelope allows, top bars at each support curtailed into the span, and
 * merged stirrup zones including any §9.7.3.5(c) cut-off zones.
 */
export function generateBeamBars(input: BeamGenerationInput): GeneratedBeam {
  const closureCache = input.closureCache ?? new StirrupClosureCache();
  const trace: string[] = [];
  const unsupported: string[] = [];
  const cutoffs: Cutoff[] = [];
  const terminations: Array<{ theoretical: number; actual: number; diameterMm: number; towardEnd: boolean; face: 'top' | 'bottom'; label: string }> = [];
  const termination = (theoretical: number, diameterMm: number, towardEnd: boolean, face: 'top' | 'bottom', label: string, placedAt?: number) => {
    const actual = placedAt ?? cutoffPosition(theoretical, input.d, diameterMm, towardEnd);
    terminations.push({ theoretical, actual, diameterMm, towardEnd, face, label });
    return actual;
  };
  const bars: BarPath[] = [];
  const refs: ClauseRef[] = [];
  const c = (id: string, label?: string) => clause('cirsoc-201', input.edition, id, label);

  const bentUp = bentUpPermitted(input.bentUp, input.edition);
  trace.push(`Barras dobladas: ${bentUp.permitted ? 'admitidas' : 'no admitidas'}. ${bentUp.reason}`);

  const peakPos = Math.max(...input.stations.map((s) => s.mPos), 0);
  const peakNegI = Math.max(input.stations[0]?.mNeg ?? 0, 0);
  const peakNegJ = Math.max(input.stations[input.stations.length - 1]?.mNeg ?? 0, 0);

  // Bar centroid offsets from the member axis.
  /**
   * The stirrup CENTRELINE rectangle — where the cage actually is.
   *
   * Everything longitudinal is now positioned against this rather than against a
   * `cover + d_s` offset, because the bars are placed relative to the legs and bends they sit
   * in, and the cage is the authority on where those are. `stirrupCentrelineHalfExtents` is
   * the same function the cage builder uses, so the two cannot disagree.
   */
  const cage = stirrupCentrelineHalfExtents(input.b, input.h, input.cover, input.stirrupDia);
  /**
   * Where a bar of this diameter seats, from `seatedLongitudinalHalfExtents` — the one
   * derivation the column generator and the joint ties read too.
   *
   * Not `(d_s + d_b)/2`. That is the straight-leg contact distance and it puts the bar
   * INSIDE the corner bend — measured at −4,56 mm surface clearance on the qa-8 fixture, 78
   * prohibited conflicts, one per corner bar.
   */
  const seatFor = (dbMm: number) =>
    seatedLongitudinalHalfExtents(input.b, input.h, input.cover, input.stirrupDia, dbMm);
  const inset = (dbMm: number) => seatFor(dbMm).cornerInset;
  // Joint-layer rank. A line that crosses another must sit above or below it, or their
  // bars occupy the same points in space. The raise belongs to the whole line, so it is
  // applied here once and not nudged at individual joints — see `joint-layers.ts`.
  const raise = Math.max(0, input.layerRaise ?? 0);
  const drop = Math.max(0, input.layerDrop ?? input.layerRaise ?? 0);
  const zBot = -(cage.halfUp - inset(input.bottom.diameterMm)) + raise;

  const spacing = minClearSpacingInLayer(input.edition, {
    barDiameterMm: input.bottom.diameterMm, maxAggregateSizeMm: input.maxAggregateSizeMm,
  });
  refs.push(...spacing.refs);
  const layerSpacing = minClearBetweenLayers(input.edition, input.maxAggregateSizeMm);
  refs.push(...layerSpacing.refs);

  // Bars spread across the section between the stirrup legs, and stack inward in layers
  // when the row is full. Without this every bar in a group lands on the same point.
  const across = transverseAxis(input.axis, input.up);

  /** Place `count` bars of `dia` on a face, returning one offset vector per bar. */
  const barLayers: Record<string, number> = {};

  /**
   * Stable layer identity for a bar. `e184:bottom:0`, `e184:topI:1`.
   *
   * The generator knows which layer it placed each bar in, so it says so instead of leaving
   * every consumer to re-derive it from elevations.
   *
   * Three parts, and each earns its place:
   *
   *   element  a layer belongs to one member.
   *   face     top and bottom are referenced from opposite surfaces and cross different
   *            steel; they are independent problems.
   *   REGION   `topI` and `topJ` are the hogging steel at the two ENDS. They share a face
   *            and a layer index and are different bars in different places, metres apart.
   *            Without the region they shared an id, and the repair ladder — which moves a
   *            layer as a rigid body — moved the far support's bars when it nudged the near
   *            one. Bottom bars have no such split: continuous and curtailed bottom steel
   *            sit in one row at one elevation and genuinely are one layer.
   */
  const layerId = (face: string, layer: number) =>
    `e${input.elementId}:${face}:${layer}`;
  /**
   * How far inside its face's first layer a bar of `dia` in `layer` lies, m: the layers stepped by
   * the clear distance owed to the larger bar of each two (`stackedLayerDepth`, the stepping the
   * design's effective depth reads), from the seats the bars take in the stirrup's bends. `rows`
   * lists what each layer holds besides the bar itself; the continuous top pair is in layer 0.
   */
  const intoLayer = (rows: ReadonlyArray<ReadonlyArray<number>>, layer: number, dia: number) =>
    stackedLayerDepth(rows, layer, dia, inset, input.edition) - inset(dia);
  const placeGroup = (count: number, dia: number, faceUpward: boolean, own = false, outerHalf?: number, rows: ReadonlyArray<ReadonlyArray<number>> = []) => {
    // `outerHalf`: the row's outer bars at ±outerHalf instead of in the stirrup's bends.
    const layout = beamBarRowLayout(input, count, dia, spacing.minClear, layerSpacing.minClear, outerHalf);
    const { clearWidth } = layout;
    if (!layout.fits && count > 1) {
      unsupported.push(
        `No entran ${count}Ø${dia} en un ancho libre de ${(clearWidth * 1000).toFixed(0)} mm ` +
        `respetando la separación mínima; se disponen en ${layout.layers} capa(s).`);
    }
    if (layout.layers > 1) {
      trace.push(
        `${count}Ø${dia} dispuestas en ${layout.layers} capa(s) de hasta ` +
        `${layout.perLayer} barra(s) (25.2.2).`);
    }
    // Layer 0 sits at the face; deeper layers move toward the section centre.
    const inward = faceUpward ? -1 : 1;
    // Threading positions win: they were chosen against the real column cage. But they
    // only win as complete slots — position AND layer — because a position without its
    // layer is ambiguous the moment the candidate has more than one.
    const override = !own && input.transverseSlots && input.transverseSlots.length >= count
      ? layout.slots.map((slot, i) => ({
        ...slot,
        // The row is laid at its widest group's bar; a larger bar on its outer slot stands at its
        // own seat, the few mm inside that its bend puts it, not past its cover (the 408-member
        // frame: Ø20 pairs on a Ø12 row's seats, 0,3 mm past the 2 mm allowance, 45 bars).
        across: Math.sign(input.transverseSlots![i]!) * Math.min(Math.abs(input.transverseSlots![i]!), seatFor(dia).corner.halfAcross),
        layer: input.transverseLayers?.[i] ?? slot.layer,
        intoSection: intoLayer(rows, input.transverseLayers?.[i] ?? slot.layer, dia),
      }))
      : null;

    // Belt and braces. Two bars of one group may never occupy one point, whatever the
    // candidate said — a coincident pair is not a tight detail, it is a missing bar.
    const distinct = (xs: typeof layout.slots) =>
      new Set(xs.map((x) => `${x.layer}:${Math.round(x.across * 1e5)}`)).size === xs.length;
    const slots = override && distinct(override) ? override
      : layout.slots.map((slot) => ({ ...slot, intoSection: intoLayer(rows, slot.layer, dia) }));
    if (override && !distinct(override)) {
      unsupported.push(
        `La disposición coordinada de ${count}Ø${dia} repite posiciones; ` +
        `se usa la disposición generada.`);
    }
    return slots.map((slot) => ({
      layer: slot.layer,
      across: slot.across,
      x: across.x * slot.across + input.up.x * slot.intoSection * inward,
      y: across.y * slot.across + input.up.y * slot.intoSection * inward,
      z: across.z * slot.across + input.up.z * slot.intoSection * inward,
    }));
  };

  // ── Bottom bars: continuity into the supports (§9.7.3.8) ──
  const simpleEnd = input.simpleSupport ?? (input.supportI === 'simple' || input.supportJ === 'simple');
  const continueFraction = simpleEnd ? 1 / 3 : 1 / 4;
  const edited = input.cuts?.bottomShort !== undefined && input.cuts.bottomFrom !== undefined && input.cuts.bottomTo !== undefined;
  const continuing = edited
    ? Math.max(Math.min(input.bottom.count, 2), input.bottom.count - input.cuts!.bottomShort!)
    : Math.max(2, Math.ceil(input.bottom.count * continueFraction));
  const curtailable = input.bottom.count - continuing;
  refs.push(c(simpleEnd ? '9.7.3.8.1' : '9.7.3.8.2',
    'prolongación de la armadura de momento positivo en el apoyo'));
  trace.push(
    `Momento positivo: ${input.bottom.count}Ø${input.bottom.diameterMm}; ` +
    `${continuing} continúan al apoyo (${simpleEnd ? '1/3' : '1/4'} mínimo, ` +
    `9.7.3.8), ${curtailable} pueden interrumpirse.`);

  const EMBED = 0.15;  // 150 mm into the support, per §9.7.3.8
  const anchorHook: HookAngle | undefined =
    input.lateralSystem && input.supportI !== 'free' ? 90 : undefined;
  if (anchorHook) {
    trace.push(input.lateralAssumed
      ? 'No se declaró si el elemento integra el sistema resistente a fuerzas laterales: se lo ' +
        'diseña como parte de él y la armadura inferior se ancla para desarrollar fy en la cara del ' +
        'apoyo, lo que cumple también los 150 mm (9.7.3.8.2).'
      : 'El elemento integra el sistema resistente a fuerzas laterales: la armadura ' +
        'inferior se ancla para desarrollar fy en la cara del apoyo (9.7.3.8.2).');
    refs.push(...standardHook(input.bottom.diameterMm, 90, 'longitudinal').refs);
  }

  // ── Where a bar ends in a support, and how it is anchored there ──
  //
  // A node is the column centreline and `EMBED` used to put every support end 150 mm past it:
  // on a 30 cm column, flush with the column's outer face, with no cover, and straight whatever
  // the bar had to develop. A top bar resists the hogging moment AT the face and has to develop
  // fy past it (§25.4.2 straight, §25.4.3 hooked); a bottom bar continuing into a support of a
  // member outside the lateral system needs 150 mm past the face (§9.7.3.8.2). Inside a column
  // the most a bar can have is the column's depth less the end cover, so:
  //
  //   straight to the far face less the cover, when ld fits there (or nothing is to develop);
  //   else a standard 90° hook whose outer surface stops at the far face less the cover, when
  //   ldh fits — the bend is placed INSIDE the support, never beyond the run's end;
  //   else the bar is laid hooked inside the concrete and recorded `unresolved`, with what was
  //   available and what was required. Nothing is stretched out of the support.
  //
  // At a support where the line continues the bar runs to the far face as before and is left
  // `pending`: the line's laps decide it (`run-detailing.ts`).
  interface EndPlan { along: number; hook?: HookAngle; anchorage?: BarEndAnchorage }
  /**
   * The end of a bar in support `side`, by the plan the design verified (`planSupportEnd`). `need`
   * is what the end must develop: `develop` (ld, or ldh hooked), `embed` (§9.7.3.8's 150 mm) or
   * `none` (a hanger with no tension at that face). No column geometry: 150 mm past the node.
   */
  const endPlan = (
    side: 'I' | 'J', position: 'top' | 'bottom', dbMm: number, need: 'develop' | 'embed' | 'none', wantHook: boolean, inboard = 0, endsHere = false,
  ): EndPlan => {
    const plan = input.supportEnd?.(side, {
      position, diameterMm: dbMm, need, hook: wantHook ? 'requested' : 'allowed', inboard,
      ...(position === 'top' ? { rowStep: dbMm / 1000 + nestClear(dbMm) } : {}),
      ...(endsHere ? { endsHere } : {}),
    }) ?? null;
    if (!plan) return { along: EMBED, ...(wantHook ? { hook: 90 as HookAngle } : {}) };
    return { along: plan.along, ...(plan.hook ? { hook: plan.hook } : {}), anchorage: plan.record };
  };
  // Nested hook tails stand side by side, parallel: §25.2.1's clear of the larger bar.
  const nestClear = (d: number) => minClearSpacingInLayer(input.edition, { barDiameterMm: d, maxAggregateSizeMm: input.maxAggregateSizeMm }).minClear;
  /** Bottom hooks turn inside every planned top row's hooks at the same support. */
  const bottomHookInboardAt = (side: 'I' | 'J') => nestBottom(input.topRowsAt?.[side] ?? 1,
    Math.max(input.topStart.diameterMm, input.topEnd.diameterMm),
    nestClear(Math.max(input.topStart.diameterMm, input.topEnd.diameterMm, input.bottom.diameterMm)));
  /** A bar running into the supports at both ends, laid from its two end plans. */
  const supportedBar = (o: {
    id: string; layerId: string; dbMm: number; z: number; offset: Point3; hookNormal: Point3;
    i: EndPlan; j: EndPlan; purpose?: BarPath['purpose'];
  }): BarPath => {
    const bar = buildStraightBarWithHooks({
      id: o.id, layerId: o.layerId, diameterMm: o.dbMm, role: 'longitudinal',
      start: shift(add(add(input.origin, input.axis, -o.i.along), input.up, o.z), o.offset),
      end: shift(add(add(input.origin, input.axis, input.L + o.j.along), input.up, o.z), o.offset),
      axis: input.axis, hookNormal: o.hookNormal,
      startHook: o.i.hook, endHook: o.j.hook,
      ownerElementIds: [input.elementId], edition: input.edition,
      purpose: o.purpose,
    });
    const anchorage = { ...(o.i.anchorage ? { start: o.i.anchorage } : {}), ...(o.j.anchorage ? { end: o.j.anchorage } : {}) };
    return Object.keys(anchorage).length ? { ...bar, anchorage } : bar;
  };
  const bottomNeed = anchorHook ? 'develop' as const : 'embed' as const;
  /**
   * A bottom bar's end in support `side`, from the layer it lies in: hooked where the design asks
   * (`bottomHooks`) or the member is of the lateral system, an upper layer's hook turning inside
   * the one below it, as the design checked every bottom row (`supportRows`). Every bottom bar
   * that reaches the support ends so, the ones §9.7.3.8 continues and the ones run on for want of
   * a cut-off point alike: the design's region rows count the group they belong to.
   */
  const bottomEnd = (side: 'I' | 'J', layer = 0) => {
    const hook = !!anchorHook || !!(side === 'I' ? input.bottomHooks?.start : input.bottomHooks?.end);
    return endPlan(side, 'bottom', input.bottom.diameterMm, bottomNeed, hook,
      hook ? bottomHookInboardAt(side) + rowInboard(layer, input.bottom.diameterMm, nestClear(input.bottom.diameterMm)) : 0);
  };

  /**
   * `count` of `slots` for bars of `dia`, each clear of the others and of `occupied` in its layer
   * by §25.2.1 (`minClearSpacingInLayer` of the larger bar): outermost first in each layer, one
   * side then the other, layer by layer. Null when the slots cannot take that many so.
   *
   * The member's coordinated slots are laid at its widest group's bar (`run-detailing`
   * `rowDia`). A group with fewer or larger bars took the FIRST slots in order: two Ø16 bottom
   * bars of a beam whose widest group is 4Ø10 sat in the two leftmost Ø10 slots, 37 mm apart
   * centre to centre, 21 mm clear against 26,7.
   */
  const pickLegal = (
    slots: ReadonlyArray<{ across: number; layer: number }>, count: number, dia: number,
    occupied: ReadonlyArray<{ across: number; layer: number; dia: number }> = [],
  ): number[] | null => {
    // A hundredth of a millimetre short is the two seats' arithmetic, not a bar out of place: the
    // coordinated slots are laid from the row's seat and the continuous pair from its own bend,
    // a few microns apart (3Ø16 in a 20 cm beam: 26,661 mm clear against 26,667), and the
    // middle bar fell back to the group's own row, onto a column's face bar.
    const clearOf = (a: number, b: number) => (a + b) / 2000 + minClearSpacingInLayer(input.edition, {
      barDiameterMm: Math.max(a, b), maxAggregateSizeMm: input.maxAggregateSizeMm,
    }).minClear + DEFAULT_TOLERANCES.placement - 1e-5;
    const placed = occupied.map((o) => ({ ...o }));
    const out: number[] = [];
    const order = slots.map((sl, i) => ({ sl, i }))
      .sort((p, q) => p.sl.layer - q.sl.layer || Math.abs(q.sl.across) - Math.abs(p.sl.across) || p.sl.across - q.sl.across);
    for (const { sl, i } of order) {
      if (out.length >= count) break;
      if (placed.some((o) => o.layer === sl.layer && Math.abs(o.across - sl.across) < clearOf(o.dia, dia))) continue;
      placed.push({ across: sl.across, layer: sl.layer, dia });
      out.push(i);
    }
    return out.length === count ? out.sort((a, b) => a - b) : null;
  };

  // ── Bars as a saved line draws them ──
  const fromLine = (input.lineBars?.length ?? 0) > 0;
  const drawnLaps: GeneratedBeam['drawnLaps'] = [];
  if (fromLine) {
    trace.push('Armadura longitudinal tal como la dibuja la línea de vigas guardada: cada barra donde empieza y termina, ' +
      'con sus ganchos y solapes; el generador no agrega ni corre barras. Lo que no cumpla una regla se informa.');
    const byId = new Map<string, Array<{ barId: string; across: number; layer: number }>>();
    for (const face of ['bottom', 'top'] as const) {
      const pieces = input.lineBars!.filter((q) => q.face === face);
      const rows = [...new Set(pieces.map((q) => q.row))].sort((a, b) => a - b);
      const stacked: number[][] = [];
      for (const r of rows) {
        const inRow = pieces.filter((q) => q.row === r).sort((p, q) => p.from - q.from || p.lineBarId.localeCompare(q.lineBarId));
        const dia = Math.max(...inRow.map((q) => q.diameterMm));
        // As many positions as bars stand side by side at once anywhere along the member, or as the
        // line seats its row with (`place`): the same count in every member it crosses.
        // A lap's two bars stand side by side in contact (§25.5.1.2): the pair takes one bar's
        // positions, the second bar beside the first.
        const xs = [...new Set(inRow.flatMap((q) => [q.from, q.to]))].sort((a, b) => a - b);
        let most = Math.max(0, ...inRow.map((q) => q.place?.seats ?? 0));
        for (let k = 0; !most && k + 1 < xs.length; k++) {
          const mid = (xs[k]! + xs[k + 1]!) / 2;
          const here = inRow.filter((q) => q.from <= mid && q.to >= mid);
          const paired = here.filter((q) => here.some((o) => o !== q && q.lapsWith.includes(o.lineBarId) && o.lineBarId < q.lineBarId));
          most = Math.max(most, here.filter((q) => !paired.includes(q)).reduce((n, q) => n + q.count, 0));
        }
        // Positions reserved by index on the row's largest bar; each bar stands at its own
        // diameter's seat of the same index, so a bar running through a support stands at the same
        // place either side of it and the two pieces are one bar (`lap-materialize` fuses them).
        // The row's own layout (`own`), not the coordinated slots the search chose for the
        // generator's arrangement: a drawn bar stands where its row puts it in every member it
        // crosses, the outer bars in the stirrup's bends. A clash with a crossing cage that this
        // leaves is the collision check's to report.
        const slots = orderBeamRowSeats(placeGroup(Math.max(1, most), dia, face === 'top', true, undefined, stacked));
        const seatsOf = new Map<number, typeof slots>([[dia, slots]]);
        const seats = (d: number) => { let v = seatsOf.get(d); if (!v) { v = orderBeamRowSeats(placeGroup(Math.max(1, most), d, face === 'top', true, undefined, stacked)); seatsOf.set(d, v); } return v; };
        // A row past the face's first stands that many layers in, by the clear owed between layers.
        const inward = face === 'top' ? -1 : 1;
        const deeper = r === 0 ? 0 : intoLayer(stacked, r, dia) - intoLayer(stacked, 0, dia);
        type Spot = { layer: number; across: number; x: number; y: number; z: number };
        /** What each laid bar holds: slot indices it reserves, its base positions, and whether it stands beside them. */
        const taken: Array<{ id: string; from: number; to: number; slots: number[]; base: Spot[]; beside: boolean; dia: number }> = [];
        const offsetSpot = (sp: Spot, offset: number): Spot => ({
          ...sp, across: sp.across + offset, x: sp.x + across.x * offset, y: sp.y + across.y * offset, z: sp.z + across.z * offset,
        });
        for (const q of inRow) {
          if (q.place) {
            // Seated on the line: the same positions in every member, mirrored across where the
            // member runs against the line (its across axis is the line's reversed).
            const own = seats(q.diameterMm);
            const slots = q.place.slots.flatMap(i => {
              const slot = drawnBeamBarSlot(own, i, q.place!);
              return slot ? [slot] : [];
            });
            const base = slots.map(({ base }) => base);
            const spots = slots.map(({ base, offset }) => offsetSpot(base, offset));
            taken.push({ id: q.lineBarId, from: q.from, to: q.to, slots: q.place.besideMm ? [] : [...q.place.slots], base, beside: !!q.place.besideMm, dia: q.diameterMm });
            layAt(q, spots, r, deeper, inward);
            continue;
          }
          // Lapped with a bar already laid: in contact beside it, toward the section's middle; a bar
          // lapping one that stands beside its own partner goes back to the base positions.
          const partner = taken.find((t) => q.lapsWith.includes(t.id) && t.to > q.from + 1e-6 && t.from < q.to - 1e-6);
          if (partner) {
            const base = partner.base.slice(0, q.count);
            const spots = partner.beside ? base : base.map((sp) => offsetSpot(sp, lapOffsetAcross(sp.across, (partner.dia + q.diameterMm) / 2)));
            layAt(q, spots, r, deeper, inward);
            taken.push({ id: q.lineBarId, from: q.from, to: q.to, slots: [], base, beside: !partner.beside, dia: q.diameterMm });
            continue;
          }
          const busy = new Set(taken.filter((t) => t.to > q.from + 1e-6 && t.from < q.to - 1e-6).flatMap((t) => t.slots));
          const free = slots.map((_, i) => i).filter((i) => !busy.has(i));
          if (free.length < q.count) {
            unsupported.push(`La fila ${r + 1} de la cara ${face === 'top' ? 'superior' : 'inferior'} no tiene lugar para ${q.count}Ø${q.diameterMm} ` +
              `en x = ${q.from.toFixed(2)}–${q.to.toFixed(2)} m junto a las barras que la comparten.`);
          }
          const mine = (free.length >= q.count ? free : slots.map((_, i) => i)).slice(0, q.count);
          const own = seats(q.diameterMm);
          const base = mine.map((i) => own[i] ?? slots[i]!);
          taken.push({ id: q.lineBarId, from: q.from, to: q.to, slots: mine, base, beside: false, dia: q.diameterMm });
          layAt(q, base, r, deeper, inward);
        }
        stacked.push([...new Set(inRow.map((q) => q.diameterMm))]);
      }
    }
    /** Lay a piece's bars at the given positions, each end as the piece says (`LineBarEnd`). */
    function layAt(q: LineBarPiece, spots: ReadonlyArray<{ layer: number; across: number; x: number; y: number; z: number }>, r: number, deeper: number, inward: number) {
      const face = q.face;
      const zFace = face === 'bottom'
        ? -(cage.halfUp - inset(q.diameterMm)) + raise
        : cage.halfUp - inset(q.diameterMm) - drop;
      const need = face === 'bottom' ? bottomNeed : 'develop' as const;
      const endOf = (kind: 'support' | 'continue' | 'cut', side: 'I' | 'J', x: number, hook: boolean | undefined, layer: number): EndPlan =>
        kind === 'cut'
          ? { along: side === 'I' ? -x : x - input.L, ...(hook ? { hook: 90 as HookAngle } : {}) }
          : endPlan(side, face, q.diameterMm, need, !!hook,
            face === 'top' ? rowInboard(layer, q.diameterMm, nestClear(q.diameterMm)) : hook ? bottomHookInboardAt(side) + rowInboard(layer, q.diameterMm, nestClear(q.diameterMm)) : 0,
            kind === 'support');
      for (let k = 0; k < spots.length; k++) {
        const sl = spots[k]!;
        const layer = r + sl.layer;
        const offset = { x: sl.x + input.up.x * deeper * inward, y: sl.y + input.up.y * deeper * inward, z: sl.z + input.up.z * deeper * inward };
        const id = `e${input.elementId}-line-${q.lineBarId}-${k}`;
        barLayers[id] = layer;
        const bar = supportedBar({
          id, layerId: layerId(face, layer), dbMm: q.diameterMm, z: zFace, offset,
          hookNormal: face === 'bottom' ? input.up : { x: -input.up.x, y: -input.up.y, z: -input.up.z },
          i: endOf(q.start, 'I', q.from, q.hookStart, layer), j: endOf(q.end, 'J', q.to, q.hookEnd, layer),
        });
        bars.push({ ...bar, source: 'manual' });
        byId.set(q.lineBarId, [...(byId.get(q.lineBarId) ?? []), { barId: id, across: sl.across, layer }]);
      }
    }
    // The laps drawn inside this member: each bar of one paired with the nearest of the other.
    for (const q of input.lineBars!) {
      for (const other of q.lapsWith) {
        if (q.lineBarId > other) continue;
        const o = input.lineBars!.find((x) => x.lineBarId === other);
        const mine = byId.get(q.lineBarId) ?? [], theirs = [...(byId.get(other) ?? [])];
        if (!o) continue;
        const from = Math.max(q.from, o.from), to = Math.min(q.to, o.to);
        if (!(to > from)) continue;
        for (const m of mine) {
          theirs.sort((a, b) => Math.abs(a.across - m.across) - Math.abs(b.across - m.across));
          const t = theirs.shift();
          if (!t) break;
          const zA = 0;
          drawnLaps.push({
            fromBarId: m.barId, toBarId: t.barId,
            from: add(add(input.origin, input.axis, from), input.up, zA), to: add(add(input.origin, input.axis, to), input.up, zA),
            offset: Math.abs(t.across - m.across),
          });
        }
      }
    }
  }

  const botWide = fromLine ? [] : placeGroup(Math.max(input.bottom.count, input.transverseSlots?.length ?? 0), input.bottom.diameterMm, false);
  const botPick = fromLine ? [] : pickLegal(botWide, input.bottom.count, input.bottom.diameterMm);
  const botSlotsRaw = fromLine ? [] : botPick ? botPick.map((i) => botWide[i]!) : placeGroup(input.bottom.count, input.bottom.diameterMm, false, true);
  /**
   * Which bottom bars continue, and which are curtailed — ordered OUTERMOST FIRST.
   *
   * §9.7.3.8 fixes how MANY continue into the support; it does not say which, and the choice
   * was previously "the first `continuing` slots", which is the leftmost ones. That leaves the
   * right-hand bottom bend of every mid-span stirrup gripping nothing once the curtailed bars
   * stop — a §25.7.1.2 defect produced by an arbitrary tie-break.
   *
   * Ordering by distance from the section centreline costs nothing, satisfies the same
   * fraction of §9.7.3.8, and puts a bar in both bottom bends along the whole member. Layer
   * order is preserved ahead of it: a layer-1 bar cannot stand in for a layer-0 corner.
   */
  const botSlots = [...botSlotsRaw].sort((p, q) =>
    p.layer - q.layer || Math.abs(q.across) - Math.abs(p.across) || p.across - q.across);
  for (let i = 0; !fromLine && i < continuing; i++) {
    const o = botSlots[i] ?? { layer: 0, x: 0, y: 0, z: 0 };
    barLayers[`e${input.elementId}-bot-cont-${i}`] = o.layer;
    bars.push(supportedBar({
      id: `e${input.elementId}-bot-cont-${i}`, layerId: layerId('bottom', o.layer),
      dbMm: input.bottom.diameterMm, z: zBot, offset: o, hookNormal: input.up,
      i: bottomEnd('I', o.layer), j: bottomEnd('J', o.layer),
    }));
  }
  if (!anchorHook && (input.bottomHooks?.start || input.bottomHooks?.end)) {
    trace.push(`La armadura inferior no desarrolla ld recta en ${input.bottomHooks.start && input.bottomHooks.end ? 'ambos apoyos' : 'un apoyo'}: ` +
      'se ancla con gancho normal de 90° (25.4.3).');
    refs.push(...standardHook(input.bottom.diameterMm, 90, 'longitudinal').refs);
  }

  // ── Curtailed bottom bars ──
  if (!fromLine && curtailable > 0 && peakPos > 0) {
    const retained = continuing / input.bottom.count;
    const midpoint = input.L / 2;
    const xLeft = theoreticalCutoff(input.stations, 'mPos', peakPos, retained, midpoint, 0);
    const xRight = theoreticalCutoff(input.stations, 'mPos', peakPos, retained, midpoint, input.L);

    const calculated = xLeft === null || xRight === null ? null : {
      theoreticalLeft: xLeft, theoreticalRight: xRight,
      left: cutoffPosition(xLeft, input.d, input.bottom.diameterMm, false),
      right: cutoffPosition(xRight, input.d, input.bottom.diameterMm, true),
    };

    if (edited) {
      // The person's cut points. Checked against where §9.7.3.3 would let the bars stop.
      const from = Math.max(0, input.cuts!.bottomFrom!), to = Math.min(input.L, input.cuts!.bottomTo!);
      if (calculated) {
        const { left: l, right: r } = calculated;
        if (from > l + 1e-3 || to < r - 1e-3) {
          unsupported.push(`Corte editado de ${curtailable}Ø${input.bottom.diameterMm} inferiores en x = ${from.toFixed(2)}–${to.toFixed(2)} m, ` +
            `más corto que el que admite 9.7.3.3 (${Math.max(0, l).toFixed(2)}–${Math.min(input.L, r).toFixed(2)} m).`);
        }
      }
      termination(xLeft ?? from, input.bottom.diameterMm, false, 'bottom', 'Corte izquierdo', from);
      termination(xRight ?? to, input.bottom.diameterMm, true, 'bottom', 'Corte derecho', to);
      trace.push(`Corte editado de la armadura inferior en x = ${from.toFixed(3)} y ${to.toFixed(3)} m.`);
      for (let i = 0; i < curtailable; i++) {
        const o = botSlots[continuing + i] ?? { layer: 0, x: 0, y: 0, z: 0 };
        barLayers[`e${input.elementId}-bot-cut-${i}`] = o.layer;
        bars.push(buildStraightBarWithHooks({
          id: `e${input.elementId}-bot-cut-${i}`,
          layerId: layerId('bottom', o.layer),
          diameterMm: input.bottom.diameterMm, role: 'longitudinal',
          start: shift(add(add(input.origin, input.axis, from), input.up, zBot), o),
          end: shift(add(add(input.origin, input.axis, to), input.up, zBot), o),
          axis: input.axis, hookNormal: input.up,
          ownerElementIds: [input.elementId], edition: input.edition,
        }));
      }
    } else if (!calculated || calculated.left <= (input.supportFaceI ?? 0)
      || input.L - calculated.right <= (input.supportFaceJ ?? 0)) {
      // NOT an unsupported condition. Running the bottom bars continuous is the correct
      // and conservative outcome when the envelope never drops far enough to curtail —
      // §9.7.3.8 requires continuity into the supports regardless. Reporting it as
      // unsupported held every ordinary beam at COORDINATED and made CONSTRUCTIBLE, and
      // therefore the whole review-and-issue workflow, unreachable in practice.
      trace.push('Sin dos cortes dentro de la luz libre: la armadura inferior se corre completa.');
      for (let i = 0; i < curtailable; i++) {
        const o = botSlots[continuing + i] ?? { layer: 0, x: 0, y: 0, z: 0 };
        barLayers[`e${input.elementId}-bot-run-${i}`] = o.layer;
        bars.push(supportedBar({
          id: `e${input.elementId}-bot-run-${i}`, layerId: layerId('bottom', o.layer),
          dbMm: input.bottom.diameterMm, z: zBot, offset: o, hookNormal: input.up,
          i: bottomEnd('I', o.layer), j: bottomEnd('J', o.layer),
        }));
      }
    } else {
      const from = termination(calculated.theoreticalLeft, input.bottom.diameterMm, false, 'bottom', 'Corte izquierdo', calculated.left);
      const to = termination(calculated.theoreticalRight, input.bottom.diameterMm, true, 'bottom', 'Corte derecho', calculated.right);
      for (let i = 0; i < curtailable; i++) {
        const o = botSlots[continuing + i] ?? { layer: 0, x: 0, y: 0, z: 0 };
        barLayers[`e${input.elementId}-bot-cut-${i}`] = o.layer;
        bars.push(buildStraightBarWithHooks({
          id: `e${input.elementId}-bot-cut-${i}`,
          layerId: layerId('bottom', o.layer),
          diameterMm: input.bottom.diameterMm, role: 'longitudinal',
          start: shift(add(add(input.origin, input.axis, from), input.up, zBot), o),
          end: shift(add(add(input.origin, input.axis, to), input.up, zBot), o),
          axis: input.axis, hookNormal: input.up,
          ownerElementIds: [input.elementId], edition: input.edition,
        }));
      }
    }
  }

  // ── Top bars at each support, curtailed into the span ──
  const tops: Array<{ side: 'I' | 'J'; group: { count: number; diameterMm: number }; peak: number }> = [
    { side: 'I', group: input.topStart, peak: peakNegI },
    { side: 'J', group: input.topEnd, peak: peakNegJ },
  ];

  // ── §25.7.1.2 forces two top bars to run the whole member ──
  //
  // A closed stirrup has two top bends and each of them "debe contener una barra longitudinal".
  // Curtailing ALL the hogging steel into the supports leaves the span's stirrups with nothing
  // to grip up there — measured on every fixture with closed stirrups, and reported as a
  // §25.7.1.2 defect rather than drawn, because the check reads the bars that exist at each
  // station.
  //
  // The answer is not a new bar. It is a CURTAILMENT decision, and the same one §9.7.3.8 makes
  // on the bottom face for the same kind of reason: two bars run through. The generator already
  // reaches for it when no theoretical cut-off exists ("the bar is run through, which is the
  // conservative and constructible answer"); §25.7.1.2 makes it obligatory rather than a
  // fallback. No diameter is invented — the pair takes the larger of the two supports' bar
  // sizes, so neither support loses area to it — and no count is invented: two bends, two bars.
  //
  // ── And when the analysis asks for no top steel at all ──
  //
  // The same two bars, for the same clause, arrived at from the other end: `beam-top-steel.ts`
  // synthesises `topStart`/`topEnd` as a 2-bar `stirrupHanger` group and the pair below IS that
  // group. The only difference here is what the bars are called downstream — `purpose` is set,
  // so no schedule row, no drawing note and no report line can present them as steel that
  // resists a moment nobody evaluated.
  const CONTINUOUS_TOP = 2;
  const topPurpose = input.topPurpose ?? { start: 'flexural' as const, end: 'flexural' as const };
  /** True when NEITHER support's top steel came from a hogging moment. */
  const hangerOnly = topPurpose.start === 'stirrupHanger' && topPurpose.end === 'stirrupHanger';
  const hangerOffsets: Array<{ layer: number; across: number; x: number; y: number; z: number }> = [];
  const hangerDia = Math.max(input.topStart.diameterMm, input.topEnd.diameterMm);
  const hangerCount = Math.min(
    CONTINUOUS_TOP, Math.max(input.topStart.count, input.topEnd.count, CONTINUOUS_TOP));
  if (!fromLine && hangerCount > 0) {
    const zHanger = cage.halfUp - inset(hangerDia) - drop;
    // The two OUTER positions of the top row — which is where the stirrup's two top bends are.
    //
    // Selected by position from the support group's own layout, not by index and not from a
    // separate two-bar row. Two earlier attempts each failed for the same underlying reason:
    // taking slots 0 and 1 takes the two LEFTMOST, and laying out a two-bar row of its own
    // picks up the coordination search's `transverseSlots` override — which is sized for the
    // full group — and again returns its first two entries. Both left one top bend gripping
    // nothing, which §25.7.1.2 reports just as loudly as gripping nothing on both.
    // The whole coordinated row when there is one: its first two slots are both on one side.
    const topCount = Math.max(input.topStart.count, input.topEnd.count, hangerCount, input.transverseSlots?.length ?? 0);
    const ref = placeGroup(topCount, hangerDia, true);
    const outerFirst = ref
      .filter((o) => o.layer === 0)
      .sort((p, q) => Math.abs(q.across) - Math.abs(p.across) || p.across - q.across);
    // One from each side where the row has two sides, so both bends are covered rather than
    // the two widest happening to sit together.
    const slots = [
      outerFirst.find((o) => o.across <= 0),
      outerFirst.find((o) => o.across > 0),
    ].filter((o): o is NonNullable<typeof o> => o !== undefined);
    for (let i = 0; i < Math.min(hangerCount, slots.length); i++) {
      const o = slots[i] ?? { layer: 0, across: 0, x: 0, y: 0, z: 0 };
      hangerOffsets.push(o);
      barLayers[`e${input.elementId}-topRun-${i}`] = o.layer;
      bars.push(supportedBar({
        id: `e${input.elementId}-topRun-${i}`, layerId: layerId('topRun', o.layer),
        dbMm: hangerDia, z: zHanger, offset: o,
        hookNormal: { x: -input.up.x, y: -input.up.y, z: -input.up.z },
        // A face with no hogging has nothing for this pair to develop there.
        i: endPlan('I', 'top', hangerDia, topPurpose.start === 'stirrupHanger' ? 'none' : 'develop', false, rowInboard(o.layer, hangerDia, nestClear(hangerDia))),
        j: endPlan('J', 'top', hangerDia, topPurpose.end === 'stirrupHanger' ? 'none' : 'develop', false, rowInboard(o.layer, hangerDia, nestClear(hangerDia))),
        // Marked only when NEITHER end resists a hogging moment. On a beam that hogs, this pair
        // is part of that support's hogging steel — the comment above says so and the area
        // accounting depends on it — and calling it a hanger there would understate the design.
        purpose: hangerOnly ? 'stirrupHanger' : undefined,
      }));
    }
    refs.push(c('25.7.1.2', 'cada doblez del estribo debe contener una barra longitudinal'));
    trace.push(
      `${hangerCount}Ø${hangerDia} superiores corridas de apoyo a apoyo: cada doblez superior ` +
      'del estribo cerrado debe contener una barra longitudinal (25.7.1.2).');
    if (hangerOnly) {
      refs.push(c('9.6.1.1',
        'la armadura mínima a flexión rige donde el análisis requiere armadura a tracción'));
      trace.push(
        'Ninguno de los dos apoyos tiene momento negativo de envolvente, de modo que esas ' +
        'barras son de ARMADO: cumplen 25.7.1.2 y no se les atribuye capacidad a momento ' +
        'negativo. 9.6.1.2 no rige en esta cara porque 9.6.1.1 la circunscribe a las secciones ' +
        'donde el análisis requiere armadura a tracción, y acá no la requiere.');
    }
  }

  for (const t of fromLine ? [] : tops) {
    if (t.group.count <= 0) continue;
    /**
     * A hanger face has no hogging envelope, so it has nothing to curtail against.
     *
     * Running the loop anyway is not harmless: `theoreticalCutoff` against a zero peak returns
     * the support itself, `evaluateCutoff` then records a §9.7.3.5 legality for a termination
     * that does not exist, and the trace gains a line about a curtailment decision no engineer
     * made. The two continuous bars above already ARE this face's entire top steel.
     */
    if (topPurpose[t.side === 'I' ? 'start' : 'end'] === 'stirrupHanger') continue;
    const atStart = t.side === 'I';
    // §9.7.3.4: continuing tension steel embeds at least d beyond the cut-off point.
    const ldTop = input.ld(t.group.diameterMm);
    const nominal = Math.max(input.L / 4, ldTop + input.d);
    const xCut = theoreticalCutoff(
      input.stations, 'mNeg', Math.max(t.peak, 1e-9), 0.0,
      atStart ? 0 : input.L, atStart ? input.L / 2 : input.L / 2);
    const theoretical = xCut ?? (atStart ? nominal : input.L - nominal);
    const calculated = cutoffPosition(theoretical, input.d, t.group.diameterMm, atStart);
    const editedCut = atStart ? input.cuts?.topI : input.cuts?.topJ;
    const actual = termination(theoretical, t.group.diameterMm, atStart, 'top', `Armadura superior ${t.side}: corte`, editedCut);
    refs.push(c('9.7.3.4', 'longitud embebida de la armadura continua'));
    if (editedCut !== undefined) {
      trace.push(`Armadura superior ${t.side}: corte editado en x = ${editedCut.toFixed(3)} m (el cálculo lo ponía en ${calculated.toFixed(3)} m).`);
      if (atStart ? editedCut < calculated - 1e-3 : editedCut > calculated + 1e-3) {
        unsupported.push(`Corte editado de la armadura superior ${t.side} en x = ${editedCut.toFixed(2)} m, ` +
          `más corto que el que admite 9.7.3 (${calculated.toFixed(2)} m).`);
      }
    }

    const zTopBar = cage.halfUp - inset(t.group.diameterMm) - drop;
    // Each bar's hook nests by the row it holds; the design checked every row it can hold
    // (`supportRows`, `topLayout`, `groupTopRow`).
    const planFor = (layer: number) => endPlan(t.side, 'top', t.group.diameterMm, 'develop', false,
      rowInboard(layer, t.group.diameterMm, nestClear(t.group.diameterMm)));
    // The continuous pair already occupies two of this group's positions and counts toward
    // this support's hogging steel: the two outer bends of the top row, one each side.
    //
    // It used to be matched by exact POSITION, which only holds when the pair and the group have
    // the same diameter and the same layout. A coordinated layout wider than the group (the
    // member's widest group sets it) handed the group its FIRST `count` slots, which hold one
    // outer bend and not the other; a pair of larger diameter seats a few millimetres apart.
    // Either way the pair was not recognised and the group was laid in full beside it — 3Ø12
    // designed, four laid, and the fourth had no partner to lap with across the next joint. So
    // the pair takes the group's outermost layer-0 slot on each side it covers, by side, and the
    // group lays only the rest of its count.
    // The rest of the group in slots clear of each other and of the pair (`pickLegal`): the
    // coordinated ones where they take it, the group's own row otherwise.
    // The group's own row, where the coordinated one cannot take it, spans the pair as laid: its
    // outer bars on the pair's positions, the rest between them.
    const pairHalf = Math.max(0, ...hangerOffsets.filter((hg) => hg.layer === 0).map((hg) => Math.abs(hg.across)));
    // The group's layers below the first step from the pair where the pair is the larger bar: a
    // Ø10 second layer under a Ø12 pair stepped from the Ø10 bars beside it stood 1,7 mm inside
    // the pair's clear distance (the blog's 20×40 beam, 6Ø10 at one support and 8Ø12 at the other).
    const topRows = [[t.group.diameterMm, ...hangerOffsets.filter((hg) => hg.layer === 0).map(() => hangerDia)]];
    const layTop = (own: boolean) => {
      const wide = own ? t.group.count : Math.max(t.group.count, input.transverseSlots?.length ?? 0);
      const topSlots = placeGroup(wide, t.group.diameterMm, true, own, own && pairHalf > 0 ? pairHalf : undefined, topRows);
      const row0 = topSlots.map((o, i) => ({ o, i })).filter(({ o }) => o.layer === 0);
      const outerOn = (side: number) => row0
        .filter(({ o }) => Math.sign(o.across) === side || (side < 0 && o.across === 0))
        .sort((p, q) => Math.abs(q.o.across) - Math.abs(p.o.across))[0];
      const taken = new Set<number>();
      for (const side of [-1, 1]) {
        if (!hangerOffsets.some((hg) => hg.layer === 0 && (side < 0 ? hg.across <= 0 : hg.across > 0))) continue;
        const slot = outerOn(side);
        if (slot) taken.add(slot.i);
      }
      const emit = Math.max(0, t.group.count - taken.size);
      const free = topSlots.map((o, i) => ({ o, i })).filter(({ i }) => !taken.has(i));
      const pairs = hangerOffsets.map((hg) => ({ across: hg.across, layer: hg.layer, dia: hangerDia }));
      const pick = pickLegal(free.map(({ o }) => o), emit, t.group.diameterMm, pairs);
      return pick ? pick.map((k) => free[k]!) : own ? free.slice(0, emit) : null;
    };
    const laidHere = layTop(false) ?? layTop(true)!;
    for (const { o, i } of laidHere) {
      barLayers[`e${input.elementId}-top${t.side}-${i}`] = o.layer;
      const plan = planFor(o.layer);
      const from = atStart ? -plan.along : Math.min(input.L, actual);
      const to = atStart ? Math.max(0, actual) : input.L + plan.along;
      const bar = buildStraightBarWithHooks({
        id: `e${input.elementId}-top${t.side}-${i}`,
        layerId: layerId(`top${t.side}`, o.layer),
        diameterMm: t.group.diameterMm, role: 'longitudinal',
        start: shift(add(add(input.origin, input.axis, from), input.up, zTopBar), o),
        end: shift(add(add(input.origin, input.axis, to), input.up, zTopBar), o),
        axis: input.axis, hookNormal: { x: -input.up.x, y: -input.up.y, z: -input.up.z },
        startHook: atStart ? plan.hook : undefined,
        endHook: atStart ? undefined : plan.hook,
        ownerElementIds: [input.elementId], edition: input.edition,
      });
      bars.push(plan.anchorage ? { ...bar, anchorage: atStart ? { start: plan.anchorage } : { end: plan.anchorage } } : bar);
    }
  }

  // ── Skin bars on the side faces of a deep beam (§9.7.2.3) ──
  //
  // Over the half of the depth nearest the tension face: the bottom half in the span, and the top
  // half too when a support hogs, which is then the whole side. Each bar runs support to support
  // inside the side legs, seated against them, straight and without hooks, between the support
  // faces: the joint's own steel crosses there.
  if (input.skin && input.skin.spacing > 0) {
    const db = input.skin.diameter;
    const off = cage.halfAcross - (input.stirrupDia + db) / 2000;
    const zTopRef = cage.halfUp - inset(input.topStart.diameterMm) - drop;
    const hogs = peakNegI > 0 || peakNegJ > 0;
    const zHigh = hogs ? zTopRef : Math.min(zTopRef, 0);
    const H = zHigh - zBot;
    const rows = Math.max(0, Math.ceil(H / input.skin.spacing - 1e-9) - 1 + (hogs ? 0 : 1));
    const step = hogs ? H / (rows + 1) : (rows > 0 ? H / rows : 0);
    refs.push(c('9.7.2.3', 'armadura de piel'));
    trace.push(`h = ${(input.h * 100).toFixed(0)} cm > 90 cm: ${rows} barra(s) Ø${db} por cara lateral, ` +
      `c/${(step * 100).toFixed(1)} cm (máx. ${(input.skin.spacing * 100).toFixed(1)} cm), ` +
      `${hogs ? 'en toda la altura' : 'en la mitad traccionada'} (9.7.2.3).`);
    for (const sideSign of [-1, 1]) {
      for (let i = 1; i <= rows; i++) {
        const z = zBot + step * i;
        const o = { x: across.x * off * sideSign, y: across.y * off * sideSign, z: across.z * off * sideSign };
        const id = `e${input.elementId}-skin-${sideSign < 0 ? 'l' : 'r'}-${i}`;
        barLayers[id] = 0;
        bars.push(buildStraightBarWithHooks({
          id, layerId: layerId(`skin${sideSign < 0 ? 'L' : 'R'}`, i),
          diameterMm: db, role: 'longitudinal',
          start: shift(add(add(input.origin, input.axis, input.supportFaceI ?? 0), input.up, z), o),
          end: shift(add(add(input.origin, input.axis, input.L - (input.supportFaceJ ?? 0)), input.up, z), o),
          axis: input.axis, hookNormal: input.up,
          ownerElementIds: [input.elementId], edition: input.edition,
        }));
      }
    }
  }

  // ── Stirrup zones ──
  //
  // Every zone's spacing AND leg count now comes from Table 9.7.6.2.2 evaluated at that
  // zone's OWN peak shear, through the one shared evaluator. Previously the span zone was a
  // literal `min(300 mm, d/2)` and the support zones a literal `min(200 mm, d/4)`: the
  // regulation's row-1 and row-2 values pasted in, with no demand deciding which row a zone
  // is actually in, the wrong row-1 cap, and a hardcoded 2 legs that ignored the
  // across-width column entirely. A 300 mm web in row 2 needs three legs.
  //
  // The effective depth used is reduced by any coordination raise or drop, because a limit
  // computed on the nominal depth would be looser than the member the drawing shows.
  const dTable = Math.max(0.05, input.d - Math.max(raise, drop));
  const peakShearIn = (from: number, to: number): number => {
    let peak = 0;
    for (const st of input.stations) {
      if (st.x < from - 1e-9 || st.x > to + 1e-9) continue;
      peak = Math.max(peak, Math.abs(st.v));
    }
    return peak;
  };
  const designed = input.designedStirrups;
  const zoneFor = (
    from: number, to: number, reason: StirrupZone['reason'], refs: ClauseRef[],
    set?: { diameter: number; legs: number; spacing: number },
  ): StirrupZone => {
    const dia = set?.diameter ?? designed?.span.diameter ?? input.stirrupDia;
    const table = transverseSpacingForDemand(input.edition, {
      Vu: peakShearIn(from, to), bw: input.b, d: dTable, fc: input.fc,
      cover: input.cover, stirrupDiaMm: dia,
    });
    // The table's only gap is prestressing, and a member the table could not be applied to
    // is reported rather than detailed as if it had been checked.
    if (table.unsupported.length > 0) {
      unsupported.push(...table.clauses.map((r) => formatClause(r)));
    }
    // A designed set is laid as verified. Table 9.7.6.2.2 is the same limit the verifier
    // enforced on it (`verifyProvidedReinforcement`, «stirrup spacing … exceeds s,max»), so the
    // `min`/`max` below change nothing on a verified design; they keep the cage legal if a set
    // ever arrives that was not checked, and only ever add steel.
    return {
      from, to, diameterMm: dia,
      spacing: set ? Math.min(set.spacing, table.alongMax) : table.alongMax,
      legs: set ? Math.max(set.legs, table.requiredLegs) : table.requiredLegs, reason, refs,
      acrossMax: table.acrossMax, row: table.row,
    };
  };

  // ── Stirrups run between the SUPPORT FACES, not between the nodes ──
  //
  // `input.L` is node to node, and a node is the column CENTRELINE. Generating stirrups from
  // 0 to L therefore puts a full set of them inside the joint volume, where they meet the
  // orthogonal beam's cage: measured on `rc-design-qa-8`, two beams framing into one column
  // each placed a stirrup at the joint centre, and the four joints carried 18 prohibited
  // conflicts between them — ten stirrup-to-stirrup and eight against the other beam's steel.
  //
  // §25.7.1.1 makes stirrups the MEMBER's shear reinforcement, and the member is the clear
  // span. What reinforces the joint is the joint's own transverse steel, which is a separate
  // provision and one this branch does not generate — declared below rather than approximated
  // by letting the beam's cage run through.
  const faceI = Math.max(0, Math.min((input.supportFaceI ?? 0) + (input.stirrupInsetI ?? 0), input.L / 2));
  const faceJ = Math.min(input.L, input.L - Math.max(0, (input.supportFaceJ ?? 0) + (input.stirrupInsetJ ?? 0)));
  const clear = Math.max(0, faceJ - faceI);

  const raw: StirrupZone[] = [];
  if (input.lineStirrups?.length) {
    // ── The zones a saved line draws, each as drawn, clipped to the faces ──
    // The same table rules them (`zoneFor`): a drawn zone is laid at its spacing and legs, never
    // wider or with fewer legs than Table 9.7.6.2.2 allows there.
    const shearRefs = [c('9.7.6.2.2', 'separación máxima de ramas')];
    for (const z of input.lineStirrups) {
      const from = Math.max(z.from, faceI), to = Math.min(z.to, faceJ);
      if (to > from + 1e-9) raw.push(zoneFor(from, to, 'shear', shearRefs, { diameter: z.diameter, legs: z.legs, spacing: z.spacing }));
    }
    trace.push(`${input.lineStirrups.length} zona(s) de estribos tal como las dibuja la línea guardada.`);
  } else if (designed) {
    // ── The cage the design verified ──
    //
    // The design sized and checked a stirrup set per region — the support regions from the
    // node to d past the face, and the span between them — and the detailing lays exactly
    // that: its diameter, legs and spacing, over those regions, clipped to the faces. Sizing a
    // second cage here from the material's default diameter and the table's widest spacing laid
    // Ø8 c/21 where Ø6 c/12,5 had been verified, a cage nobody checked.
    const rI = Math.min(Math.max(designed.regionI, faceI), faceJ);
    const rJ = Math.max(Math.min(input.L - designed.regionJ, faceJ), rI);
    const shearRefs = [c('9.7.6.2.2', 'separación máxima de ramas')];
    if (rI > faceI + 1e-9) raw.push(zoneFor(faceI, rI, 'shear', shearRefs, designed.support));
    if (rJ > rI + 1e-9) raw.push(zoneFor(rI, rJ, 'minimum', [c('9.6.3', 'armadura mínima de corte'), ...shearRefs], designed.span));
    if (faceJ > rJ + 1e-9) raw.push(zoneFor(rJ, faceJ, 'shear', shearRefs, designed.support));
  } else {
    const supportZone = Math.min(2 * input.h, clear / 2);
    // §9.6.3 minimum shear reinforcement over the whole clear span, at the span's own demand.
    raw.push(zoneFor(faceI, faceJ, 'minimum',
      [c('9.6.3', 'armadura mínima de corte'), c('9.7.6.2.2', 'separación máxima de ramas')]));
    // Support zones over 2h inboard of each face, where shear peaks and the row often changes.
    for (const [from, to] of [
      [faceI, faceI + supportZone], [faceJ - supportZone, faceJ],
    ] as const) {
      raw.push(zoneFor(from, to, 'shear', [c('9.7.6.2.2', 'separación máxima de ramas')]));
    }
  }
  if (faceI > 0 || faceJ < input.L) {
    // NOT declared unsupported here. Where the beam's stirrups stop is the beam's business;
    // whether the joint beyond that face is reinforced is the JOINT's, and this generator
    // cannot see it. It was declared here for one commit, before the joint ties existed, and
    // the effect was that every framed beam reported the same gap whether or not the joint
    // had since been filled — an unsupported condition that no longer described anything.
    // `run-detailing` owns the joint and declares §15.4.2 when the joint genuinely has no
    // room for its ties.
    trace.push(
      `Estribos entre caras de apoyo: x = ${faceI.toFixed(3)} a ${faceJ.toFixed(3)} m ` +
      `(luz libre ${clear.toFixed(3)} m de ${input.L.toFixed(3)} m entre ejes). ` +
      'El nudo no lleva armadura transversal generada.');
  }
  // ── Materialise the transverse cage ──
  //
  // The zones above are instructions. These are bars. Stations come from the zone geometry and
  // the spacing the table allows; leg positions come from the SAME authoritative evaluator the
  // zone's leg count came from, so the cage cannot sit where the spacing rule does not believe
  // it does.
  const transverse: TransversePiece[] = [];
  const acrossAxis = transverseAxis(input.axis, input.up);
  // Longitudinal bars in SECTION coordinates, for the §25.7.1.2 containment check.
  //
  // ── Read off the finished bars, not recomputed ─────────────────────
  //
  // Two earlier versions got this wrong in the same way, one worse than the other. The first
  // modelled only the two corner bars, so a crosstie on the section centreline appeared to grip
  // nothing and reported a §25.7.1.2 violation on a cage that satisfies the clause. The second
  // re-ran `layoutBarRow` to recover the positions — better, but still a SECOND computation of
  // something the function had already decided, and it silently disagreed with the truth in two
  // cases that matter: a coordinated member whose slots came from `transverseSlots` (the
  // threading positions win over the generated layout, and the recomputation never saw them),
  // and the top face, where `topI` and `topJ` are different bars metres apart and the
  // recomputation modelled one set spanning the whole member.
  //
  // So the cage reads the bars that exist. `bars` is complete by this point, every position is
  // the one the drawing will show, and the ids are the REAL BarPath ids — which is what makes
  // the containment result usable as a declared relationship rather than a private note.
  //
  // The AXIAL EXTENT comes with it. A curtailed bottom bar does not exist at the support, and
  // a topJ bar does not exist at the i end; a station-blind check credits a bend with gripping
  // a bar that is not there.
  const dot = (a: Point3, b: Point3): number => a.x * b.x + a.y * b.y + a.z * b.z;
  interface StationedBarRef extends LongitudinalBarRef { from: number; to: number; face?: string }
  // The stirrups close on the bars as the line's rank lays them: a mat lowered under a crossing
  // line's (`layerDrop`) or a bottom raised over one (`layerRaise`) takes the stirrup's bends with
  // it, the cage shorter by both and its centre moved by half their difference. Full height, the
  // lowered top bars sat a few mm into the stirrup's top bends and closing hooks (qa-8: 94 overlaps).
  const cageShift = (raise - drop) / 2;
  const cageH = input.h - raise - drop;
  const cageOrigin = { x: input.origin.x + input.up.x * cageShift, y: input.origin.y + input.up.y * cageShift, z: input.origin.z + input.up.z * cageShift };
  function projectCage(paths: readonly BarPath[]): StationedBarRef[] {
    const cageBars: StationedBarRef[] = [];
    for (const bar of paths) {
      if (bar.role !== 'longitudinal') continue;
      // The MAIN RUN, not segment 0: a bar with a leading hook starts at the hook tip, which is
      // offset from the bar's own line by the hook extension and would place it in the wrong
      // section position entirely.
      let run: BarSegment | null = null;
      for (const sg of bar.segments) {
        if (sg.kind !== 'straight') continue;
        if (run === null || sg.length > run.length) run = sg;
      }
      if (run === null) continue;
      const mid = {
        x: (run.start.x + run.end.x) / 2,
        y: (run.start.y + run.end.y) / 2,
        z: (run.start.z + run.end.z) / 2,
      };
      const rel = {
        x: mid.x - input.origin.x, y: mid.y - input.origin.y, z: mid.z - input.origin.z,
      };
      const relStart = {
        x: run.start.x - input.origin.x, y: run.start.y - input.origin.y,
        z: run.start.z - input.origin.z,
      };
      const relEnd = {
        x: run.end.x - input.origin.x, y: run.end.y - input.origin.y,
        z: run.end.z - input.origin.z,
      };
      const tA = dot(relStart, input.axis);
      const tB = dot(relEnd, input.axis);
      const region = bar.layerId?.split(':')[1];
      cageBars.push({
        id: bar.id,
        face: region?.startsWith('top') ? 'top' : region,
        across: dot(rel, acrossAxis),
        up: dot(rel, input.up) - cageShift,
        diameterMm: bar.diameterMm,
        from: Math.min(tA, tB),
        to: Math.max(tA, tB),
      });
    }
    return cageBars;
  }
  const cageBars = projectCage(bars);
  const actionsAt = cutoffActionReader(input.stations);
  const faceSection = (longitudinal: StationedBarRef[], face: 'bottom' | 'top', x: number, axial: number) => {
    const steel = longitudinal.filter(bar => bar.face === face && bar.from < x && bar.to > x);
    const As = steel.reduce((sum, bar) => sum + rebarSpec(bar.diameterMm).area * 1e-4, 0);
    const d = Math.min(...steel.map(bar => input.h / 2 + (face === 'top' ? 1 : -1) * (bar.up + cageShift)));
    if (!(As > 0 && d > 0 && d <= input.h && Number.isFinite(axial))) return undefined;
    return { edition: input.edition, b: input.b, h: input.h, d, As, Ag: input.b * input.h,
      fc: input.fc * 1e6, fy: input.fy * 1e6, NuCompression: axial * 1000 };
  };
  const resistanceAt = (x: number, layout: StirrupZone[], axial: number, longitudinal: StationedBarRef[], reservedAreaPerMetre = 0): number => {
    const zones = layout.filter(z => z.from <= x && x <= z.to);
    if (!zones.length) return NaN;
    let resistance = Infinity;
    for (const face of ['bottom', 'top'] as const) {
      const q = faceSection(longitudinal, face, x, axial);
      if (!q) return NaN;
      for (const zone of zones) {
        const av = zone.legs * rebarSpec(zone.diameterMm).area * 1e-4 - reservedAreaPerMetre * zone.spacing;
        if (!(av >= 0)) return NaN;
        const section = evaluateBeamSection({ ...q, Av: av, s: zone.spacing });
        if (!section?.shearValid || (reservedAreaPerMetre > 0 && section.avBelowMin)) return NaN;
        resistance = Math.min(resistance, section.phiVn / 1000);
      }
    }
    return resistance;
  };
  const torsionNeglected = (a: CutoffAction) =>
    torsionActivation(input, input.edition, { Nu: a.axialCompression, Tu: Math.abs(a.torsion) }).neglect;
  const invalidCut = (end: typeof terminations[number]): Cutoff => ({
    actual: end.actual, theoretical: end.theoretical, legality: 'illegal', refs: [c('9.7.3.3'), c('9.7.3.5')], note: { key: 'rcSheets.cut.unavailable' },
  });
  const assessCut = (end: typeof terminations[number], layout: StirrupZone[], longitudinal: StationedBarRef[], tiesPresent = true): Cutoff => {
    let worst: { cut: Cutoff; rank: number; ratio: number } | undefined;
    const groups = actionsAt(end.actual);
    for (const actions of groups) {
      if (!actions.length || actions.some(a => ![a.mNeg, a.mPos, a.v, a.minorMoment, a.torsion, a.axialCompression].every(Number.isFinite))) return invalidCut(end);
      const mu = (a: CutoffAction) => end.face === 'bottom' ? a.mPos : a.mNeg;
      const inTensionZone = actions.some(a => mu(a) > 0 || a.axialCompression < 0 || a.minorMoment !== 0);
      for (const a of actions) {
        const vn = tiesPresent && torsionNeglected(a) ? resistanceAt(end.actual, layout, a.axialCompression, longitudinal) : NaN;
        let continuingDoubleArea = false;
        if (inTensionZone && a.minorMoment === 0 && a.axialCompression >= 0 && end.diameterMm <= 32 && a.v > (2 / 3) * vn && a.v <= 0.75 * vn) {
          const developed = longitudinal.filter(bar => end.towardEnd
            ? bar.to >= end.theoretical + input.ld(bar.diameterMm) : bar.from <= end.theoretical - input.ld(bar.diameterMm));
          const q = faceSection(developed, end.face, end.actual, a.axialCompression);
          const half = q && evaluateBeamSection({ ...q, As: q.As / 2 });
          continuingDoubleArea = !!half?.flexureValid && half.phiMn >= mu(a) * 1000;
        }
        const cut = evaluateCutoff({ theoretical: end.theoretical, placedAt: end.actual, d: input.d, diameterMm: end.diameterMm,
          stations: [{ x: end.actual, v: a.v }], vn, b: input.b, fy: shearFy(input.fy), continuingDoubleArea,
          inTensionZone, edition: input.edition, towardEnd: end.towardEnd });
        if (cut.legality === 'illegal') return cut;
        const rank = { notInTension: 0, lowShear: 1, doubleArea: 2, extraStirrups: 3 }[cut.legality];
        const ratio = a.v / vn;
        if (!worst || rank > worst.rank || (rank === worst.rank && ratio > worst.ratio)) worst = { cut, rank, ratio };
      }
    }
    return worst?.cut ?? invalidCut(end);
  };
  const designZones = mergeStirrupZones(raw, input.L);
  for (const end of terminations) {
    const cut = assessCut(end, designZones, cageBars);
    cutoffs.push(cut);
    refs.push(...cut.refs);
  }
  // §9.7.3.5(c) zones from any cut-off that needed them. §9.7.3.5(c)'s own `d/(8·βb)` limit
  // is ADDITIONAL to Table 9.7.6.2.2, not a replacement for it: whichever is tighter governs
  // the spacing, and the table still decides the leg count.
  for (const cut of cutoffs) {
    if (!cut.extraStirrups) continue;
    const from = Math.max(faceI, cut.actual - cut.extraStirrups.length);
    const to = Math.min(faceJ, cut.actual + cut.extraStirrups.length);
    if (!(to > from)) continue;
    const zone = zoneFor(from, to, 'cutoff', cut.refs, designed?.span);
    raw.push({ ...zone, spacing: Math.min(zone.spacing, cut.extraStirrups.maxSpacing) });
  }
  const stirrupZones = mergeStirrupZones(raw, input.L);
  trace.push(`${stirrupZones.length} zona(s) de estribos tras fusionar solapes ` +
    '(en cada solape gobierna la separación menor).');

  const cageId = `e${input.elementId}:cage`;

  const requiredSets: { station: number; zone: StirrupZone; count: number; paths: BarPath[] }[] = [];
  for (let zi = 0; zi < stirrupZones.length; zi++) {
    const z = stirrupZones[zi];
    const next = stirrupZones[zi + 1];
    const sharesBoundary = next !== undefined && Math.abs(next.from - z.to) < 1e-9;
    const stations = stirrupStations({
      from: z.from, to: z.to, spacing: z.spacing, nextZoneStartsAtEnd: sharesBoundary,
    });
    const zoneId = `e${input.elementId}:${z.reason}:${zi}`;
    for (let si = 0; si < stations.length; si++) {
      const station = stations[si];
      const required = { station, zone: z, count: 1 + Math.max(0, z.legs - 2), paths: [] as BarPath[] };
      requiredSets.push(required);
      if (input.webOpenings?.some((o) => station > o.from - 0.01 && station < o.to + 0.01)) continue;
      // Only the bars that EXIST at this station. A bend cannot grip a curtailed bar past its
      // cut-off, and the tolerance is the same fabrication tolerance the containment check
      // uses — a bar ending exactly at the station is still there to be gripped.
      const barsHere = cageBars.filter(
        (cb) => cb.from <= station + 0.002 && cb.to >= station - 0.002);
      const set = buildStirrupSet({
        closureCache,
        elementId: input.elementId, cageId, zoneId, station,
        b: input.b, h: cageH, cover: input.cover, stirrupDiaMm: z.diameterMm,
        legs: z.legs, longitudinalBars: barsHere,
        origin: cageOrigin, axis: input.axis, up: input.up, across: acrossAxis,
        // C 25.7.2.3.1 — hooks staggered "cuando sea posible". Commentary, a should, so this
        // is practice: alternate every station rather than claim a requirement.
        hookOrientation: si % 2 === 0 ? 'a' : 'b',
        maxAggregateSizeMm: input.maxAggregateSizeMm,
        // Table 9.7.6.2.2's across-width limit for this zone, so the cage can decide whether an
        // interior leg may be snapped to a bar position without breaking the spacing limit.
        acrossMax: z.acrossMax,
      });
      if (set.unsupported.length > 0) {
        unsupported.push(...set.unsupported.map((r) => formatClause(r)));
        continue;
      }
      required.paths = set.pieces.map(piece => piece.path);
      transverse.push(...set.pieces);
    }
    // NOT checked here: §25.7.2.3(b)'s "no unbraced bar beyond 15·d_be or 150 mm" rule.
    //
    // §25.7.2.3 sits under §25.7.2 "Estribos cerrados de COLUMNAS". Applying it to a beam
    // would be applying a column clause to a member it does not govern — the same
    // cross-scope error as citing one edition's clause for another's rule. Beams are governed
    // by Table 9.7.6.2.2 across the width (already enforced, and it is what sets `z.legs`) and
    // by §25.7.1.2 at the bends. `unbracedBarReport` stays available for the column generator,
    // which is where that clause belongs.
  }
  for (const o of input.webOpenings ?? []) {
    unsupported.push(`Hueco en el alma en x = ${o.from.toFixed(2)}–${o.to.toFixed(2)} m: ningún estribo lo cruza. ` +
      'Los estribos de los cordones y los laterales que pide el cálculo del hueco (22.5) no se dibujan; se leen en Elementos especiales.');
  }
  // §25.7.1.2 — "cada doblez en un estribo cerrado debe contener una barra longitudinal".
  //
  // MEASURED FINDING, surfaced rather than hidden: on the qa-8 and row-2 fixtures the BOTTOM
  // stirrup corners contain no bar. `layoutBarRow` centres each mat and spreads it at the
  // §25.2.1 clear spacing plus the project placement tolerance, which leaves the outermost
  // bottom bar ~29 mm inboard of the stirrup corner (measured: bar at ±93,3 mm, corner at
  // ±122 mm, Ø12 in a 300 mm web). The cage is built correctly and the clause is not
  // satisfied — seating corner bars in the corners is a change to the longitudinal placement
  // policy, which moves every existing bar position, so it is reported here rather than
  // silently patched.
  const looseBends = bendsWithoutLongitudinalBar(transverse);
  if (looseBends.length > 0) {
    // ── A HARD blocker, and what would be needed to lift it ──
    //
    // §25.7.1.2 is a "debe": between the anchored ends, every bend of a closed stirrup must
    // contain a longitudinal bar; §25.7.1.3(a) says the same of the anchored ends themselves,
    // and §25.3.5(d) of a crosstie's two hooks. A cage whose bends grip nothing does not
    // satisfy the clause, so the member may not be reported constructible.
    //
    // When it fires, it is almost never the CAGE that is wrong. The bends are where the code
    // puts them; what is missing is a longitudinal bar on the line they close on. Two causes,
    // and the report distinguishes them because the remedies are different:
    //
    //   · a closed stirrup's corner has no bar — the arrangement does not reach the seat;
    //   · a crosstie's end has no bar — Table 9.7.6.2.2 demands more legs across the width
    //     than the strength-certified arrangement supplies bar LINES for, and §25.3.5(d)
    //     confines the leg to a line carrying steel at both faces.
    //
    // The second cannot be closed by this generator. Supplying the missing bar means adding
    // longitudinal steel purely to restrain the cage, and while §25.7.1.2 and §25.3.5(d) make
    // such a bar REQUIRED once the cage is, the regulation states no general size for it —
    // §9.7.5.2's `max(0,042·s, 10 mm)` is written for TORSION longitudinal steel. Adding area
    // also moves ρ, which the minimum and maximum reinforcement provisions bound. So the bar
    // is not invented here: it is a DESIGN decision, it belongs to the candidate enumeration
    // where it can be re-verified, and until then the member is reported honestly.
    const looseCrossties = looseBends.filter((b) => b.pieceId.includes('crosstie')).length;
    unsupported.push(formatClause(clause('cirsoc-201', '2025',
      looseCrossties > 0 ? '25.3.5(d)' : '25.7.1.2',
      looseCrossties > 0
        ? 'los ganchos del gancho suplementario deben abrazar barras longitudinales '
          + 'periféricas: la disposición certificada no ofrece una línea de barras en la '
          + 'posición que exige la Tabla 9.7.6.2.2; se requiere una barra longitudinal '
          + 'adicional de armado, que es una decisión de diseño y no se genera aquí'
        : 'cada doblez del estribo debe contener una barra longitudinal')));
    trace.push(
      `${looseBends.length} doblez(es) sin barra longitudinal ` +
      `(${looseCrossties} de ganchos suplementarios, ` +
      `${looseBends.length - looseCrossties} de estribos cerrados).`);
  }
  trace.push(`${transverse.length} pieza(s) transversales fabricadas ` +
    `(${transverse.filter((p) => p.shape === 'crosstie').length} ganchos suplementarios).`);

  const stationOf = (p: Point3) => dot({ x: p.x - input.origin.x, y: p.y - input.origin.y, z: p.z - input.origin.z }, input.axis);
  const sameStation = (x: number, y: number) => Math.abs(x - y) < 1e-9;
  const plannedEnds = new Map<string, typeof terminations>();
  for (const bar of cageBars) {
    plannedEnds.set(bar.id, terminations.filter(end => end.diameterMm === bar.diameterMm && end.face === bar.face
      && sameStation(end.actual, end.towardEnd ? bar.to : bar.from)));
  }

  function checkPlacedCuts(paths: readonly BarPath[], sourcesByBar?: ReadonlyMap<string, ReadonlySet<string>>, laps: readonly CutoffLap[] = drawnLaps, assembly?: ReadonlyMap<string, BarPath>) {
    const byId = new Map(paths.map(path => [path.id, path]));
    const longitudinal = projectCage(paths);
    const cuts = cutoffs.map((plan, i): Cutoff => {
      const end = terminations[i]!;
      const x = plan.actual;
      const setsIn = (lo: number, hi: number) => requiredSets.filter((_, k) =>
        (requiredSets[k + 1]?.station ?? Infinity) > lo && (requiredSets[k - 1]?.station ?? -Infinity) < hi);
      const complete = (sets: typeof requiredSets, lo: number, hi: number) =>
        sets.length > 0 && sets[0]!.station <= lo && sets.at(-1)!.station >= hi
        && sets.every(set => set.paths.length === set.count && set.paths.every(piece => {
          const placed = byId.get(piece.id);
          return placed?.role === 'transverse' && placed.diameterMm === piece.diameterMm
            && (placed.segments === piece.segments || JSON.stringify(placed.segments) === JSON.stringify(piece.segments));
        }));
      const endsInPlace = cageBars.filter(bar => Math.abs(bar.from - x) < 1e-9 || Math.abs(bar.to - x) < 1e-9)
        .every(bar => longitudinal.some(actual => (actual.id === bar.id || sourcesByBar?.get(actual.id)?.has(bar.id))
          && actual.diameterMm === bar.diameterMm
          && (bar.from === actual.from || Math.abs(bar.from - x) >= 1e-9)
          && (bar.to === actual.to || Math.abs(bar.to - x) >= 1e-9)));
      if (!endsInPlace) return invalidCut(end);
      const checked = assessCut(end, stirrupZones, longitudinal, complete(setsIn(x, x), x, x));
      const extra = checked.extraStirrups;
      if (!extra) return checked;
      const lo = end.towardEnd ? x - extra.length : x, hi = end.towardEnd ? x : x + extra.length;
      const sets = setsIn(lo, hi);
      if (!complete(sets, lo, hi)) return invalidCut(end);
      const changes = [...input.stations.map(s => s.x), ...longitudinal.flatMap(bar => [bar.from, bar.to])];
      const tieArea = (z: StirrupZone) => z.legs * rebarSpec(z.diameterMm).area;
      const covered = sets.slice(1).every((right, i) => {
        const left = sets[i]!, spacing = right.station - left.station;
        if (!(spacing > 0 && spacing <= extra.maxSpacing + 1e-9)) return false;
        const from = Math.max(lo, left.station), to = Math.min(hi, right.station);
        const weaker = tieArea(left.zone) <= tieArea(right.zone) ? left.zone : right.zone;
        const bay = [{ ...weaker, from, to, spacing }];
        const breaks = [...new Set([from, to, ...changes.filter(at => at > from && at < to)])].sort((a, b) => a - b);
        const samples = breaks.flatMap((at, k) => k ? [(breaks[k - 1]! + at) / 2, at] : [at]);
        return samples.every(at => {
          const groups = actionsAt(at);
          return groups.length > 0 && groups.every(actions => actions.length > 0 && actions.every(a =>
            torsionNeglected(a) && Math.abs(a.v) <= resistanceAt(at, bay, a.axialCompression, longitudinal, extra.minAvOverS)));
        });
      });
      return covered ? checked : invalidCut(end);
    });
    const trace = cuts.map((cut, i) => {
      const provision = { lowShear: '§9.7.3.5(a)', doubleArea: '§9.7.3.5(b)', extraStirrups: '§9.7.3.5(c)', illegal: `§${cut.refs.at(-1)!.clause}`, notInTension: '§9.7.3.5 · M = 0' }[cut.legality];
      const units: Record<string, string> = { vu: 'kN', limit: 'kN', mm: 'mm', dia: 'mm', length: 'mm', spacing: 'mm', area: 'm²/m' };
      const values = Object.entries(cut.note.params ?? {}).map(([name, value]) => `${name} = ${value} ${units[name] ?? ''}`.trim());
      return [terminations[i]!.label, `x = ${cut.actual} m`, provision, ...values].join(' · ');
    });
    const lapBodies = (bar: BarPath, lo: number, hi: number) => bar.segments.filter(segment => {
      const a = stationOf(segment.start), b = stationOf(segment.end);
      return segment.kind === 'straight' && sameStation(Math.abs(a - b), segment.length)
        && Math.min(a, b) <= lo + 1e-9 && Math.max(a, b) >= hi - 1e-9;
    });
    const isSplice = (bar: BarPath, x: number) => laps.some(lap => {
      const otherId = lap.fromBarId === bar.id ? lap.toBarId : lap.toBarId === bar.id ? lap.fromBarId : undefined;
      const other = otherId && (byId.get(otherId) ?? assembly?.get(otherId));
      if (!other || other.role !== 'longitudinal') return false;
      const a = stationOf(lap.from), b = stationOf(lap.to);
      if (!(sameStation(a, x) || sameStation(b, x))) return false;
      const lo = Math.min(a, b), hi = Math.max(a, b);
      if (!(hi > lo)) return false;
      return lapBodies(bar, lo, hi).some(first => lapBodies(other, lo, hi).some(second => {
        const rel = { x: first.start.x - second.start.x, y: first.start.y - second.start.y, z: first.start.z - second.start.z };
        const normal = dot(rel, input.axis);
        const offset = Math.hypot(rel.x - input.axis.x * normal, rel.y - input.axis.y * normal, rel.z - input.axis.z * normal);
        return offset <= lap.offset + 1e-9;
      }));
    });
    for (const bar of paths) {
      if (bar.role !== 'longitudinal' || !bar.segments.length) continue;
      const ids = [bar.id, ...(sourcesByBar?.get(bar.id) ?? [])];
      const ends = [stationOf(bar.segments[0]!.start), stationOf(bar.segments.at(-1)!.end)];
      for (const [i, x] of ends.entries()) {
        if (x <= (input.supportFaceI ?? 0) || x >= input.L - (input.supportFaceJ ?? 0)) continue;
        const towardEnd = x > ends[1 - i]!;
        if (ids.some(id => plannedEnds.get(id)?.some(end => end.towardEnd === towardEnd
          && end.diameterMm === bar.diameterMm && sameStation(x, end.actual))) || isSplice(bar, x)) continue;
        const note = `${bar.id} · §9.7.3.3 / §9.7.3.5 · x = ${x.toFixed(3)} m`;
        cuts.push({ actual: x, legality: 'illegal', refs: [c('9.7.3.3'), c('9.7.3.5')], note: { key: 'rcSheets.cut.unplanned', params: { bar: bar.id, x } } });
        trace.push(note);
      }
    }
    return { cuts, trace };
  }
  const placed = checkPlacedCuts([...bars, ...transverse.map(piece => piece.path)]);
  trace.push(...placed.trace);

  return {
    bars, cutoffs: placed.cuts, cutoffTrace: placed.trace, checkPlacedCuts, stirrupZones, transverse,
    transverseFindings: { bendsWithoutBar: looseBends.length },
    bentUp, trace, refs, unsupported, barLayers, drawnLaps,
  };
}
