/**
 * Lattice column geometry: two chords, battens and lacing.
 *
 * ── The shape ──────────────────────────────────────────────────────
 *
 * Two vertical chords separated by `widthM`, divided into `divisions` panels, with a
 * horizontal batten at every panel point and one diagonal per panel. That gives
 *
 *   chords    2 · divisions
 *   posts     divisions + 1
 *   diagonals divisions
 *
 * which is `4·divisions + 1` members in total — 25 for six divisions.
 *
 * ── Why the lacing alternates ──────────────────────────────────────
 *
 * A laced column with every diagonal leaning the same way is a real thing, but it is not
 * the usual one: under axial load the parallel arrangement puts a net shear into the
 * battens and racks the panel, while alternating lacing balances it panel to panel. So
 * zig-zag is the default and the parallel arrangement is offered rather than assumed,
 * because someone detailing a specific column may genuinely want it.
 *
 * ── The plane ──────────────────────────────────────────────────────
 *
 * XZ at y = 0, Z up, the chord separation along X — the same convention as the truss
 * generator, so the shed generator can place either without re-deriving anything.
 *
 * Pure: no store, no runes, no i18n.
 */

import { tallyRoles } from './member-roles';
import type { GenMember, GenNode, GenSupport, ParamProblem, Topology } from './truss-topology';

export const LACING_PATTERNS = ['zigzag', 'parallel'] as const;
export type LacingPattern = (typeof LACING_PATTERNS)[number];

export interface LatticeColumnParams {
  /** Overall height, base to top, m. */
  heightM: number;
  /** Centre-to-centre distance between the two chords, m. */
  widthM: number;
  /** Panels up the height. Battens sit at every panel point, ends included. */
  divisions: number;
  lacing: LacingPattern;
  chordContinuity: 'frame' | 'truss';
  webContinuity: 'frame' | 'truss';
  fixedBase: boolean;
  /**
   * Add a node on the column's centreline at the top, tied to both chord heads.
   *
   * A latticed column has no material on its own axis, so a truss bearing on it has
   * nowhere to land: the two chord heads are `widthM` apart and the centreline between
   * them is empty. The cap is the node that makes the joint expressible — the truss
   * reaction arrives on the axis and is shared to the two chords through a pair of short
   * members, which is what a real cap plate does.
   *
   * Off by default: a column generated on its own has nothing to carry, and an unused
   * cap would be two members and a node that exist for no reason.
   */
  capTop: boolean;
  /**
   * One chord ends below the head and the other goes on alone: under a truss the inner chord
   * stops a panel short and is braced to the outer chord's head, so the truss bears on the outer
   * chord at its own end node; under a crane the inner chord is the crane leg, ending at the
   * runway seat, and the outer chord above it is the column shaft (`shaft: 'column'`). An
   * interior column of a multi-span shed stops both chords (`'both'`) and rises on its axis, where
   * the trusses of the two spans bear.
   */
  step?: { chord: 'left' | 'right' | 'both'; atM: number; shaft: 'chord' | 'column' };
}

export const DEFAULT_LATTICE_COLUMN_PARAMS: LatticeColumnParams = Object.freeze({
  heightM: 8,
  widthM: 0.6,
  divisions: 6,
  lacing: 'zigzag',
  chordContinuity: 'frame',
  webContinuity: 'truss',
  fixedBase: true,
  capTop: false,
});

export function validateLatticeColumnParams(p: LatticeColumnParams): ParamProblem[] {
  const out: ParamProblem[] = [];
  if (!(p.heightM > 0)) out.push({ field: 'spanM', key: 'generator.problem.heightPositive' });
  if (!(p.widthM > 0)) out.push({ field: 'depthM', key: 'generator.problem.widthPositive' });
  if (!Number.isInteger(p.divisions) || p.divisions < 1) {
    out.push({ field: 'panelsPerHalf', key: 'generator.problem.divisionsAtLeastOne' });
  }
  return out;
}

/**
 * Build the column.
 *
 * Node order is chord-by-chord — the whole left chord bottom to top, then the whole right
 * one — so that the shed generator can splice a column into a frame by index arithmetic
 * instead of by searching for coordinates.
 */
export function generateLatticeColumn(params: Partial<LatticeColumnParams> = {}): Topology {
  const p: LatticeColumnParams = { ...DEFAULT_LATTICE_COLUMN_PARAMS, ...params };
  const problems = validateLatticeColumnParams(p);
  if (problems.length > 0) {
    throw new Error(`generateLatticeColumn: invalid parameters — ${problems.map((x) => x.key).join(', ')}`);
  }

  if (p.step) return steppedColumn(p, p.step);
  const n = p.divisions;
  const dz = p.heightM / n;
  const halfW = p.widthM / 2;

  const nodes: GenNode[] = [];
  const left: number[] = [];
  const right: number[] = [];
  for (let i = 0; i <= n; i++) {
    left.push(nodes.length);
    nodes.push({ i: nodes.length, x: -halfW, y: 0, z: i * dz });
  }
  for (let i = 0; i <= n; i++) {
    right.push(nodes.length);
    nodes.push({ i: nodes.length, x: halfW, y: 0, z: i * dz });
  }

  const members: GenMember[] = [];
  for (let i = 0; i < n; i++) {
    members.push({ a: left[i], b: left[i + 1], role: 'chord', type: p.chordContinuity });
    members.push({ a: right[i], b: right[i + 1], role: 'chord', type: p.chordContinuity });
  }
  for (let i = 0; i <= n; i++) {
    members.push({ a: left[i], b: right[i], role: 'post', type: p.webContinuity });
  }
  for (let i = 0; i < n; i++) {
    const leansRight = p.lacing === 'parallel' ? true : i % 2 === 0;
    members.push(leansRight
      ? { a: left[i], b: right[i + 1], role: 'diagonal', type: p.webContinuity }
      : { a: right[i], b: left[i + 1], role: 'diagonal', type: p.webContinuity });
  }

  // The cap: one node on the axis at the head, tied to both chord tops.
  //
  // ── Why these two are `frame` and not `webContinuity` ──────────────
  //
  // They were `truss`, like the rest of the web, and that made the cap node a mechanism.
  // The two cap members are COLLINEAR — chord top, axis, chord top, all at z = heightM —
  // so a pair of pin-ended bars gives the node stiffness along that one line and nothing
  // else: no transverse stiffness, no rotational stiffness. The node was free to move in
  // the two directions perpendicular to the cap and to spin about it.
  //
  // Measured on the default shed, which is where it showed: singular stiffness matrix, at
  // every frame count from 2 to 7. With longitudinal beams switched on the matrix stopped
  // being singular and started returning 2·10^11 m of displacement — a mechanism wearing a
  // number. Rigid here, the same shed deflects 4.0 mm, against 3.2 mm for the same shed on
  // solid columns. Two independent column types agreeing to within a millimetre is the
  // check that this is a stiffness, not a coincidence.
  //
  // It is also what the doc comment on `capTop` already claimed the cap was: a cap PLATE.
  // A plate is a rigid connection. Two pin-ended bars were never a model of one.
  //
  // The rest of the web keeps `webContinuity`. Posts and diagonals are triangulated, so
  // pinning them is both conventional and stable; the cap is not triangulated, and that is
  // the whole difference.
  if (p.capTop) {
    const cap = nodes.length;
    nodes.push({ i: cap, x: 0, y: 0, z: p.heightM });
    members.push({ a: left[n], b: cap, role: 'post', type: 'frame' });
    members.push({ a: right[n], b: cap, role: 'post', type: 'frame' });
  }

  const baseType = p.fixedBase ? 'fixed' as const : 'pinned' as const;
  const supports: GenSupport[] = [
    { node: left[0], type: baseType },
    { node: right[0], type: baseType },
  ];

  const assumptions = [
    p.fixedBase ? 'generator.assume.baseFixed' : 'generator.assume.baseChordsPinned',
    p.webContinuity === 'truss' ? 'generator.assume.webPinned' : 'generator.assume.webContinuous',
    p.lacing === 'zigzag' ? 'generator.assume.lacingZigzag' : 'generator.assume.lacingParallel',
  ];
  if (p.capTop) assumptions.push('generator.assume.columnCapSharesReaction');

  let totalLengthM = 0;
  for (const m of members) {
    const a = nodes[m.a];
    const b = nodes[m.b];
    totalLengthM += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }

  return {
    nodes,
    members,
    supports,
    counts: tallyRoles(members),
    totalLengthM,
    slopePercent: null,
    assumptions,
  };
}

function steppedColumn(p: LatticeColumnParams, step: NonNullable<LatticeColumnParams['step']>): Topology {
  if (step.chord === 'both') return twinStepped(p, step);
  const nLow = Math.max(1, Math.round((p.divisions * step.atM) / p.heightM));
  const dz = step.atM / nLow;
  const nUp = Math.max(1, Math.round((p.heightM - step.atM) / dz));
  const halfW = p.widthM / 2;
  const nodes: GenNode[] = [];
  const at = (x: number, z: number) => { nodes.push({ i: nodes.length, x, y: 0, z }); return nodes.length - 1; };
  const goesOn = step.chord === 'left' ? 1 : -1;
  const short: number[] = [], long: number[] = [];
  for (let i = 0; i <= nLow; i++) short.push(at(-goesOn * halfW, i * dz));
  for (let i = 0; i <= nLow; i++) long.push(at(goesOn * halfW, i * dz));
  for (let i = 1; i <= nUp; i++) long.push(at(goesOn * halfW, step.atM + ((p.heightM - step.atM) * i) / nUp));

  const members: GenMember[] = [];
  for (let i = 0; i < nLow; i++) {
    members.push({ a: short[i]!, b: short[i + 1]!, role: 'chord', type: p.chordContinuity });
    members.push({ a: long[i]!, b: long[i + 1]!, role: 'chord', type: p.chordContinuity });
  }
  for (let i = nLow; i < nLow + nUp; i++) {
    members.push({ a: long[i]!, b: long[i + 1]!, role: step.shaft, type: 'frame' });
  }
  // The post where the short chord ends is a plate: its end node, otherwise met only by pin-ended
  // web and its own chord, has nothing else to hold it out of the column's plane.
  for (let i = 0; i <= nLow; i++) members.push({ a: short[i]!, b: long[i]!, role: 'post', type: i === nLow ? 'frame' : p.webContinuity });
  for (let i = 0; i < nLow; i++) {
    const up = p.lacing === 'parallel' ? true : i % 2 === 0;
    members.push(up
      ? { a: short[i]!, b: long[i + 1]!, role: 'diagonal', type: p.webContinuity }
      : { a: long[i]!, b: short[i + 1]!, role: 'diagonal', type: p.webContinuity });
  }
  if (step.shaft === 'chord') members.push({ a: short[nLow]!, b: long[nLow + 1]!, role: 'diagonal', type: p.webContinuity });

  const baseType = p.fixedBase ? 'fixed' as const : 'pinned' as const;
  const assumptions = [
    p.fixedBase ? 'generator.assume.baseFixed' : 'generator.assume.baseChordsPinned',
    p.webContinuity === 'truss' ? 'generator.assume.webPinned' : 'generator.assume.webContinuous',
    p.lacing === 'zigzag' ? 'generator.assume.lacingZigzag' : 'generator.assume.lacingParallel',
    ...(step.shaft === 'column' ? ['generator.assume.craneLegStepped'] : []),
  ];
  let totalLengthM = 0;
  for (const m of members) {
    const a = nodes[m.a]!, b = nodes[m.b]!;
    totalLengthM += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  return {
    nodes,
    members,
    supports: [{ node: short[0]!, type: baseType }, { node: long[0]!, type: baseType }],
    counts: tallyRoles(members),
    totalLengthM,
    slopePercent: null,
    assumptions,
  };
}

/** Both chords end at the step; a shaft on the axis rises from the step's post to the head. */
function twinStepped(p: LatticeColumnParams, step: NonNullable<LatticeColumnParams['step']>): Topology {
  const nLow = Math.max(1, Math.round((p.divisions * step.atM) / p.heightM));
  const dz = step.atM / nLow;
  const nUp = Math.max(1, Math.round((p.heightM - step.atM) / dz));
  const halfW = p.widthM / 2;
  const nodes: GenNode[] = [];
  const at = (x: number, z: number) => { nodes.push({ i: nodes.length, x, y: 0, z }); return nodes.length - 1; };
  const left: number[] = [], right: number[] = [], shaft: number[] = [];
  for (let i = 0; i <= nLow; i++) left.push(at(-halfW, i * dz));
  for (let i = 0; i <= nLow; i++) right.push(at(halfW, i * dz));
  for (let i = 0; i <= nUp; i++) shaft.push(at(0, step.atM + ((p.heightM - step.atM) * i) / nUp));

  const members: GenMember[] = [];
  for (let i = 0; i < nLow; i++) {
    members.push({ a: left[i]!, b: left[i + 1]!, role: 'chord', type: p.chordContinuity });
    members.push({ a: right[i]!, b: right[i + 1]!, role: 'chord', type: p.chordContinuity });
  }
  for (let i = 0; i < nLow; i++) members.push({ a: left[i]!, b: right[i]!, role: 'post', type: p.webContinuity });
  members.push({ a: left[nLow]!, b: shaft[0]!, role: 'post', type: 'frame' }, { a: shaft[0]!, b: right[nLow]!, role: 'post', type: 'frame' });
  // The shaft's load reaches the two legs along an inverted V: on the post alone it is a point load on a 0.7 m beam.
  const vee = step.shaft === 'column' && nLow > 0;
  if (vee) members.push({ a: shaft[0]!, b: left[nLow - 1]!, role: 'diagonal', type: p.webContinuity }, { a: shaft[0]!, b: right[nLow - 1]!, role: 'diagonal', type: p.webContinuity });
  for (let i = 0; i < nLow - (vee ? 1 : 0); i++) {
    const up = p.lacing === 'parallel' ? true : i % 2 === 0;
    members.push(up
      ? { a: left[i]!, b: right[i + 1]!, role: 'diagonal', type: p.webContinuity }
      : { a: right[i]!, b: left[i + 1]!, role: 'diagonal', type: p.webContinuity });
  }
  for (let i = 0; i < nUp; i++) members.push({ a: shaft[i]!, b: shaft[i + 1]!, role: step.shaft, type: 'frame' });
  if (step.shaft === 'chord') {
    members.push({ a: left[nLow]!, b: shaft[1]!, role: 'diagonal', type: p.webContinuity }, { a: right[nLow]!, b: shaft[1]!, role: 'diagonal', type: p.webContinuity });
  }

  const baseType = p.fixedBase ? 'fixed' as const : 'pinned' as const;
  let totalLengthM = 0;
  for (const m of members) {
    const a = nodes[m.a]!, b = nodes[m.b]!;
    totalLengthM += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  return {
    nodes,
    members,
    supports: [{ node: left[0]!, type: baseType }, { node: right[0]!, type: baseType }],
    counts: tallyRoles(members),
    totalLengthM,
    slopePercent: null,
    assumptions: [
      p.fixedBase ? 'generator.assume.baseFixed' : 'generator.assume.baseChordsPinned',
      p.webContinuity === 'truss' ? 'generator.assume.webPinned' : 'generator.assume.webContinuous',
      p.lacing === 'zigzag' ? 'generator.assume.lacingZigzag' : 'generator.assume.lacingParallel',
      ...(step.shaft === 'column' ? ['generator.assume.craneLegStepped'] : []),
    ],
  };
}

/*
 * No index helpers for the chord heads or the cap.
 *
 * An earlier version exported `latticeTopNodes` and `latticeCapNode`, computing positions
 * from `divisions`. Nothing used them: `generateShed` joins pieces by COORDINATE, which the
 * geometry decides rather than the node ordering. Keeping them would have been worse than
 * useless — they encode an ordering assumption a change to the layout would silently
 * invalidate, handing a caller the wrong nodes instead of an error.
 *
 * The ordering is still a documented property, and `lattice-column.test.ts` asserts it by
 * position.
 */
