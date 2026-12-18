/**
 * A steel truss footbridge: two flat parallel-chord trusses `widthM` apart along X, floor beams
 * across at the deck chord's panel points, and both chord planes braced. With the deck on the
 * bottom chord (a through truss) the top chords are tied by struts and crosses over the walkway,
 * the end posts and the end struts making the portals; with it on the top chord (a deck truss)
 * the ends are crossed in their vertical planes. Either way every chord is held laterally at its
 * panel points, the buckling length the steel checks read.
 *
 * Pure: no store, no runes, no i18n.
 */
import { tallyRoles } from './member-roles';
import { generateTruss, DEFAULT_TRUSS_PARAMS, type GenMember, type GenNode, type GenSupport, type Topology } from './truss-topology';

export const FOOTBRIDGE_WEBS = ['pratt', 'warren', 'howe'] as const;
export type FootbridgeWeb = (typeof FOOTBRIDGE_WEBS)[number];

export interface FootbridgeParams {
  spanM: number;
  /** Between the two trusses' centrelines, m. */
  widthM: number;
  /** Between chord centrelines, m. */
  depthM: number;
  /** Panels over the span, even. */
  panels: number;
  web: FootbridgeWeb;
  /** The chord the deck rests on. */
  deck: 'bottom' | 'top';
}

/** How much a footbridge may deflect under the pedestrian load: the span over this (AASHTO pedestrian guide). */
export const FOOTBRIDGE_DEFLECTION_N = 360;
/** The lowest first vertical frequency a footbridge may have before footfall can excite it, Hz (same guide). */
export const FOOTBRIDGE_MIN_FREQUENCY_HZ = 3;

/** What a person needs under the struts over a through truss's deck, chords included, m. */
export const THROUGH_MIN_DEPTH_M = 3;

export function defaultFootbridge(spanM: number): FootbridgeParams {
  const depthM = Math.max(1.2, Math.round((spanM / 10) * 10) / 10);
  const panels = Math.max(2, 2 * Math.round(spanM / depthM / 2));
  return { spanM, widthM: 2.5, depthM, panels, web: 'pratt', deck: depthM >= THROUGH_MIN_DEPTH_M ? 'bottom' : 'top' };
}

export interface FootbridgeProblem { field: keyof FootbridgeParams; key: string }

export function validateFootbridge(p: FootbridgeParams): FootbridgeProblem[] {
  const out: FootbridgeProblem[] = [];
  if (!(p.spanM >= 4 && p.spanM <= 120)) out.push({ field: 'spanM', key: 'span_m must be between 4 and 120' });
  if (!(p.widthM >= 1 && p.widthM <= 8)) out.push({ field: 'widthM', key: 'width_m must be between 1 and 8' });
  if (!(p.depthM >= 0.5 && p.depthM <= p.spanM / 3)) out.push({ field: 'depthM', key: 'depth_m must be between 0.5 and a third of the span' });
  if (!(Number.isInteger(p.panels) && p.panels >= 2 && p.panels % 2 === 0 && p.panels <= 80)) out.push({ field: 'panels', key: 'panels must be an even whole number from 2 to 80' });
  if (p.deck === 'bottom' && p.depthM < THROUGH_MIN_DEPTH_M) out.push({ field: 'deck', key: 'a deck on the bottom chord needs depth_m of 3 or more for headroom: deepen the truss or put the deck on top' });
  return out;
}

/** The topology, or null while the parameters are invalid. */
export function generateFootbridge(p: FootbridgeParams): Topology | null {
  if (validateFootbridge(p).length) return null;
  const elevation = generateTruss({
    ...DEFAULT_TRUSS_PARAMS, kind: 'pratt', spanM: p.spanM, depthM: p.depthM, panelsPerHalf: p.panels / 2,
    webPattern: p.web, chordContinuity: 'frame', webContinuity: 'truss',
  });
  const n = elevation.nodes.length;
  const nodes: GenNode[] = [
    ...elevation.nodes.map((v, i) => ({ i, x: v.x, y: 0, z: v.z })),
    ...elevation.nodes.map((v, i) => ({ i: n + i, x: v.x, y: p.widthM, z: v.z })),
  ];
  const members: GenMember[] = [];
  const endPost = (m: GenMember) => m.role === 'post' && Math.abs(elevation.nodes[m.a]!.x - elevation.nodes[m.b]!.x) < 1e-9
    && (elevation.nodes[m.a]!.x < 1e-9 || elevation.nodes[m.a]!.x > p.spanM - 1e-9);
  for (const side of [0, n]) {
    for (const m of elevation.members) {
      // A through truss's end posts are its portals' legs, joined rigidly to the end struts and floor beams.
      const type = p.deck === 'bottom' && endPost(m) ? 'frame' : m.type;
      members.push({ a: m.a + side, b: m.b + side, role: m.role, type });
    }
  }

  const deckZ = p.deck === 'bottom' ? 0 : p.depthM;
  const otherZ = p.deck === 'bottom' ? p.depthM : 0;
  const webbed = new Set(elevation.members.filter((m) => m.role !== 'chord').flatMap((m) => [m.a, m.b]));
  const along = (z: number) => elevation.nodes.map((v, i) => ({ v, i })).filter(({ v }) => Math.abs(v.z - z) < 1e-9).sort((a, b) => a.v.x - b.v.x);
  // Floor beams and struts where the web delivers its load: a chord node without a web member is only a joint of the chord.
  const held = (z: number) => along(z).filter(({ i }) => webbed.has(i));
  const across = (z: number, role: GenMember['role'], type: GenMember['type']) => {
    const row = held(z);
    for (const { i } of row) members.push({ a: i, b: i + n, role, type });
    for (let k = 0; k + 1 < row.length; k++) {
      const a = row[k]!.i, b = row[k + 1]!.i;
      members.push({ a, b: b + n, role: 'bracing', type: 'truss' }, { a: a + n, b, role: 'bracing', type: 'truss' });
    }
  };
  across(deckZ, 'beam', 'frame');
  across(otherZ, 'bracing', p.deck === 'bottom' ? 'frame' : 'truss');
  if (p.deck === 'top') {
    for (const x of [0, p.spanM]) {
      const lo = elevation.nodes.findIndex((v) => Math.abs(v.x - x) < 1e-9 && Math.abs(v.z) < 1e-9);
      const hi = elevation.nodes.findIndex((v) => Math.abs(v.x - x) < 1e-9 && Math.abs(v.z - p.depthM) < 1e-9);
      if (lo >= 0 && hi >= 0) members.push({ a: lo, b: hi + n, role: 'bracing', type: 'truss' }, { a: lo + n, b: hi, role: 'bracing', type: 'truss' });
    }
  }

  const bearing = (x: number) => elevation.nodes.findIndex((v) => Math.abs(v.x - x) < 1e-9 && Math.abs(v.z) < 1e-9);
  const fixed = bearing(0), free = bearing(p.spanM);
  // Fork bearings: a chord joined only by pin-ended members would otherwise twist about its own axis.
  const supports: GenSupport[] = [
    { node: fixed, type: 'forkPinned' }, { node: fixed + n, type: 'forkPinned' },
    { node: free, type: 'forkRollerX' }, { node: free + n, type: 'forkRollerX' },
  ];
  let totalLengthM = 0;
  for (const m of members) {
    const a = nodes[m.a]!, b = nodes[m.b]!;
    totalLengthM += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  return { nodes, members, supports, counts: tallyRoles(members), totalLengthM, slopePercent: null, assumptions: [] };
}
