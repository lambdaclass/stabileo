/**
 * Connection design & verification — Pure JS (no WASM dependency)
 * CIRSOC 301 Chapter J: Bolts (J3), Fillet welds (J2), Bearing (J3)
 */

// ─── Data tables (CIRSOC 301 Tabla J.3.2) ─────────────────

// Tabla J.3.2 lists A307 (read here as 4.6), A325 (8.8) and A490 (10.9); it has no 5.6 row, and
// the 5.6 this offered carried strengths the table does not publish.
import { nominalShearMPa, nominalTensionMPa, type BoltGrade as ConnBoltGrade } from '../connection/bolted-joint';
import { effectiveLengthMm, effectiveThroatMm, minimumLegMm } from '../connection/fillet-weld';
import { jointProvisions, type JointCodeId } from '../connection/provisions';

export type BoltGrade = '4.6' | '8.8' | '10.9';

interface BoltProps {
  Ft: number;        // MPa — nominal tensile strength
  FvIncl: number;    // MPa — shear, threads in shear plane
  FvExcl: number;    // MPa — shear, threads excluded (0 if N/A)
}

/**
 * Read from the clause modules of `lib/connection/` (Tabla J.3.2 in `bolted-joint.ts`, Tabla J.2.4
 * in `fillet-weld.ts`), so this calculator and the joint design cannot drift apart. The ISO grades
 * are read as the table's rows: 4.6 as A307, 8.8 as A325, 10.9 as A490.
 */
const ASTM: Record<BoltGrade, ConnBoltGrade> = { '4.6': 'A307', '8.8': 'A325', '10.9': 'A490' };
export const BOLT_TABLE: Record<BoltGrade, BoltProps> = Object.fromEntries((['4.6', '8.8', '10.9'] as const).map((g) => [g, {
  Ft: nominalTensionMPa(ASTM[g]), FvIncl: nominalShearMPa(ASTM[g], 'included') ?? 0, FvExcl: nominalShearMPa(ASTM[g], 'excluded') ?? 0,
}])) as Record<BoltGrade, BoltProps>;

/** Minimum fillet weld size by thickest plate (CIRSOC 301 Tabla J.2.4), from `fillet-weld.ts`. */
export const MIN_FILLET_SIZE: Array<{ maxThickness: number; minWeld: number }> = [6, 13, 19, Infinity].map((t) => ({ maxThickness: t, minWeld: minimumLegMm(Number.isFinite(t) ? t : 25) }));

/** NBR 8800 Tabela A.3, the ISO 898-1 classes, MPa. */
const ISO_FUB: Record<BoltGrade, number> = { '4.6': 400, '8.8': 800, '10.9': 1000 };

// ─── Bolt verification ────────────────────────────────────

export interface BoltInput {
  diameter: number;       // mm
  grade: BoltGrade;
  count: number;          // number of bolts
  shearPlanes: number;    // planes of shear (1 or 2)
  threadsInShear: boolean;
  plateThickness: number; // mm — thinnest connected plate
  plateFu: number;        // MPa — plate ultimate strength
  edgeDistance: number;    // mm — distance from bolt center to nearest edge
  /**
   * Centre-to-centre spacing along the force, mm. Optional: when absent and there is more than
   * one bolt, the interior bolts are taken at the CIRSOC J.3.3 minimum, 3d — the worst spacing
   * the code admits, so the result cannot overstate bearing.
   */
  spacing?: number;
  Vu: number;             // kN — factored shear demand
  Tu: number;             // kN — factored tension demand
  code?: JointCodeId;
}

export interface BoltResult {
  phiRnShear: number;   // kN — design shear capacity (group)
  phiRnTension: number; // kN — design tension capacity (group)
  phiRnBearing: number; // kN — design bearing capacity (group)
  ratioShear: number;
  ratioTension: number;
  ratioBearing: number;
  ratioInteraction: number;
  governingRatio: number;
  status: 'ok' | 'warn' | 'fail';
}

export function checkBoltGroup(input: BoltInput): BoltResult {
  const { diameter: d, grade, count: n, shearPlanes: m, threadsInShear,
          plateThickness: t, plateFu: Fu, edgeDistance: Le, Vu, Tu } = input;
  const props = BOLT_TABLE[grade], cp = jointProvisions(input.code), nbr = cp.id === 'nbr8800';
  const Ab = Math.PI * (d * d) / 4; // mm²

  const Fv = nbr ? (threadsInShear || grade === '4.6' ? 0.45 : 0.56) * ISO_FUB[grade] : threadsInShear ? props.FvIncl : (props.FvExcl || props.FvIncl);
  const Ft = nbr ? 0.75 * ISO_FUB[grade] : props.Ft;
  const phiRnShear = cp.rupture * Fv * Ab * m * n / 1000;
  const phiRnTension = cp.rupture * Ft * Ab * n / 1000;

  // Bearing capacity: Rn = min(1.2×Lc×t×Fu, 2.4×d×t×Fu) per bolt
  // Tabla J.3.3: the standard hole is d + 2 mm up to M22 and d + 3 mm from M24.
  const holeD = d + (d >= 24 ? 3 : 2);
  const Lc = Math.max(Le - holeD / 2, 0); // clear distance to edge
  /*
   * §J.3.10: an interior bolt's Lc is `s − dh`, not the edge's. Without the layout this does not
   * know which bolts are interior, so every bolt takes the smaller of the two — conservative.
   * Using the end bolt's Lc for all of them overstated bearing whenever the edge distance was
   * generous: at s = 3d an interior bolt never reaches the 2,4 d t Fu cap.
   */
  const LcInterior = Math.max((input.spacing ?? 3 * d) - holeD, 0);
  const LcBolt = n > 1 ? Math.min(Lc, LcInterior) : Lc;
  const RnBearingPerBolt = Math.min(1.2 * LcBolt * t * Fu, 2.4 * d * t * Fu);
  const phiRnBearing = cp.rupture * RnBearingPerBolt * n / 1000; // kN

  const ratioShear = Math.abs(Vu) > 0.001 ? Math.abs(Vu) / phiRnShear : 0;
  const ratioTension = Math.abs(Tu) > 0.001 ? Math.abs(Tu) / phiRnTension : 0;
  const ratioBearing = Math.abs(Vu) > 0.001 ? Math.abs(Vu) / phiRnBearing : 0;

  const frv = Math.abs(Vu) * 1000 / (Ab * m * n);
  const FtLeft = nbr
    ? Ft * Math.sqrt(Math.max(0, 1 - (frv / (cp.rupture * Fv)) ** 2))
    : Math.max(0, Math.min(Ft, 1.3 * Ft - (Ft / (cp.rupture * Fv)) * frv));
  const ratioInteraction = Math.abs(Tu) > 0.001 && Math.abs(Vu) > 0.001
    ? (FtLeft > 0 ? Math.abs(Tu) / (cp.rupture * FtLeft * Ab * n / 1000) : Infinity)
    : 0;

  const governingRatio = Math.max(ratioShear, ratioTension, ratioBearing, ratioInteraction);
  const status: BoltResult['status'] = governingRatio > 1.0 ? 'fail' : governingRatio > 0.9 ? 'warn' : 'ok';

  return {
    phiRnShear, phiRnTension, phiRnBearing,
    ratioShear, ratioTension, ratioBearing, ratioInteraction,
    governingRatio, status,
  };
}

// ─── Fillet weld verification ─────────────────────────────

export interface WeldInput {
  legSize: number;      // mm — fillet leg
  length: number;       // mm — total weld length
  Fexx: number;         // MPa — electrode strength (E70xx = 490 MPa)
  Vu: number;           // kN — factored shear demand on weld
  plateThickness: number; // mm — thickest connected plate (for min size check)
  /**
   * Whether the run is an end-loaded fillet (§J.2.1 / AISC J2.2b(d)). Unset is end-loaded —
   * β ≤ 1 is the conservative side, and the same default as `designFilletWeld` and the engine's
   * weld groups. Pass `false` only for a weld the code does not discount.
   */
  endLoaded?: boolean;
  code?: JointCodeId;
}

export interface WeldResult {
  throatEff: number;    // mm — effective throat
  phiRn: number;        // kN — design capacity
  ratio: number;
  minSize: number;      // mm — minimum fillet size per code
  maxSize: number;      // mm — maximum fillet size per code
  sizeOk: boolean;
  lengthOk: boolean;    // L ≥ 4w
  status: 'ok' | 'warn' | 'fail';
}

export function checkFilletWeld(input: WeldInput): WeldResult {
  const { legSize: w, length: L, Fexx, Vu, plateThickness: tp, endLoaded = true } = input;

  // Throat and effective length by §J.2.2 and §J.2.1 (`fillet-weld.ts`): end-loaded unless the
  // caller says otherwise (β = 1,2 − 0,002 L/w ≤ 1, and 180 w beyond 300 w), on the total length
  // given, which can only make β smaller than per run (the conservative side).
  const cp = jointProvisions(input.code);
  const throatEff = effectiveThroatMm(w, 'manual', input.code);
  const Le = effectiveLengthMm(L, w, endLoaded ? 'endLoaded' : 'other');

  const Aw = throatEff * Le; // mm²
  const phiRn = cp.weld * 0.6 * Fexx * Aw / 1000; // kN

  const ratio = Math.abs(Vu) > 0.001 ? Math.abs(Vu) / phiRn : 0;

  // Min size check (Tabla J.2.4)
  const minSize = cp.minimumLeg(tp, tp);
  const maxSize = cp.maximumLeg(tp);
  const sizeOk = w >= minSize && w <= Math.max(maxSize, minSize);
  const lengthOk = L >= cp.minimumWeldLength(w);

  const hasIssue = !sizeOk || !lengthOk;
  const status: WeldResult['status'] = ratio > 1.0 || hasIssue ? 'fail' : ratio > 0.9 ? 'warn' : 'ok';

  return { throatEff, phiRn, ratio, minSize, maxSize, sizeOk, lengthOk, status };
}

// ─── Joint detection ──────────────────────────────────────

export interface JointInfo {
  nodeId: number;
  x: number;
  y: number;
  z: number;
  elementIds: number[];
  /** Of `elementIds`, the ones the caller classified as metallic. All of them when unfiltered. */
  metallicElementIds: number[];
  /**
   * The rest. Reported rather than dropped: a steel beam framing into a concrete column is a
   * joint worth detailing, and the panel has to be able to say which half it is talking about.
   */
  nonMetallicElementIds: number[];
  hasSupport: boolean;
  elementCount: number;
}

interface NodeData { id: number; x: number; y: number; z?: number }
interface ElemData { id: number; nodeI: number; nodeJ: number }
interface SupData { nodeId: number }

export interface DetectJointsOptions {
  /**
   * Whether an element is metallic. Supplied by the caller, which owns the classification.
   *
   * This module computes bolt groups and fillet welds and nothing else — there is no
   * concrete, timber or masonry path anywhere in it. Without this predicate it still returned
   * every joint in the model, so a reinforced-concrete beam-column joint was offered a bolt
   * group and an Fexx. The numbers it produced were not wrong for a steel joint; they were
   * being offered for a joint that has none.
   *
   * The classification is NOT done here on purpose. `materialFamilyOf` needs the material, the
   * grade catalogue and the inference rules, and pulling that chain into a geometry helper
   * would tie a pure function to three stores. The caller already knows.
   */
  isMetallic?: (elementId: number) => boolean;
  /** Whether a member alone at a supported node makes a joint there: a column standing on its base. */
  stands?: (elementId: number, nodeId: number) => boolean;
}

/**
 * Detect structural joints — nodes where ≥2 elements connect, or where one stands on its support (`stands`).
 * Sorted by element count descending (busiest joints first).
 *
 * With `isMetallic`, a joint is returned only if at least ONE of its members is metallic, and
 * each joint reports which of its members are and are not. One metallic member is enough
 * because a steel beam framing into a concrete column is a real connection an engineer
 * detail; a joint with no metallic member at all is not something this panel can say anything
 * about, and offering it would be an invitation to a wrong answer.
 */
export function detectJoints(
  nodes: Map<number, NodeData>,
  elements: Map<number, ElemData>,
  supports: Map<number, SupData>,
  opts: DetectJointsOptions = {},
): JointInfo[] {
  const nodeElems = new Map<number, number[]>();
  for (const [, el] of elements) {
    if (!nodeElems.has(el.nodeI)) nodeElems.set(el.nodeI, []);
    if (!nodeElems.has(el.nodeJ)) nodeElems.set(el.nodeJ, []);
    nodeElems.get(el.nodeI)!.push(el.id);
    nodeElems.get(el.nodeJ)!.push(el.id);
  }

  const supportNodeIds = new Set<number>();
  for (const [, s] of supports) supportNodeIds.add(s.nodeId);

  const joints: JointInfo[] = [];
  for (const [nodeId, elemIds] of nodeElems) {
    if (elemIds.length < 2 && !(supportNodeIds.has(nodeId) && opts.stands?.(elemIds[0]!, nodeId))) continue;
    const node = nodes.get(nodeId);
    if (!node) continue;
    const metallicElementIds = opts.isMetallic ? elemIds.filter(opts.isMetallic) : elemIds;
    // No predicate ⇒ no filtering, so every existing caller and test keeps its behaviour.
    if (opts.isMetallic && metallicElementIds.length === 0) continue;
    joints.push({
      nodeId,
      x: node.x,
      y: node.y,
      z: node.z ?? 0,
      elementIds: elemIds,
      metallicElementIds,
      nonMetallicElementIds: elemIds.filter((id) => !metallicElementIds.includes(id)),
      hasSupport: supportNodeIds.has(nodeId),
      elementCount: elemIds.length,
    });
  }

  joints.sort((a, b) => b.elementCount - a.elementCount);
  return joints;
}

// ─── Joint force extraction ───────────────────────────────

export interface JointForces {
  /** Forces per element at this joint. Positive convention: element-end forces in local coords. */
  elements: Array<{
    elementId: number;
    end: 'I' | 'J';
    N: number;   // kN — axial
    Vy: number;  // kN — shear Y
    Vz: number;  // kN — shear Z
    Mx: number;  // kN·m — torsion
    My: number;  // kN·m — moment Y
    Mz: number;  // kN·m — moment Z
  }>;
  /** Envelope: max absolute values across all connected elements */
  maxV: number;  // kN
  maxN: number;  // kN
  maxM: number;  // kN·m
}

/**
 * Extract element-end forces at a joint from 3D results.
 *
 * `ElementForces3D` names its fields `nStart`/`nEnd`, `vyStart`/`vyEnd`, `mxStart`/`mxEnd` and
 * so on. This comment used to claim the format was `{ NI, VyI, … }` and the code read those
 * keys — so every lookup returned `undefined`, every force came back zero, and the connections
 * panel showed a table of zeros for every joint in every model.
 *
 * Nothing caught it: no unit test covered this function, and a zero force reads as an unloaded
 * member rather than as a missing field. Found while wiring `joint-demands.ts`, which had
 * copied the same wrong key form from this header.
 */
export function getJointForces(
  nodeId: number,
  jointElementIds: number[],
  elements: Map<number, ElemData>,
  elementForces: Array<Record<string, any>>,
): JointForces | null {
  if (!elementForces || elementForces.length === 0) return null;

  const forceMap = new Map<number, Record<string, any>>();
  for (const ef of elementForces) {
    forceMap.set(ef.elementId, ef);
  }

  const elems: JointForces['elements'] = [];
  let maxV = 0, maxN = 0, maxM = 0;

  for (const elemId of jointElementIds) {
    const el = elements.get(elemId);
    const ef = forceMap.get(elemId);
    if (!el || !ef) continue;

    const end: 'I' | 'J' = el.nodeI === nodeId ? 'I' : 'J';
    const suffix = end === 'I' ? 'Start' : 'End';
    const N = ef[`n${suffix}`] ?? 0;
    const Vy = ef[`vy${suffix}`] ?? 0;
    const Vz = ef[`vz${suffix}`] ?? 0;
    const Mx = ef[`mx${suffix}`] ?? 0;
    const My = ef[`my${suffix}`] ?? 0;
    const Mz = ef[`mz${suffix}`] ?? 0;

    elems.push({ elementId: elemId, end, N, Vy, Vz, Mx, My, Mz });

    const V = Math.sqrt(Vy * Vy + Vz * Vz);
    if (V > maxV) maxV = V;
    if (Math.abs(N) > maxN) maxN = Math.abs(N);
    const M = Math.sqrt(My * My + Mz * Mz);
    if (M > maxM) maxM = M;
  }

  if (elems.length === 0) return null;
  return { elements: elems, maxV, maxN, maxM };
}
