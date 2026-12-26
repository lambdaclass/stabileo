/**
 * Pre-solve model diagnostics — analyzes model data for quality issues
 * without running the solver. Returns SolverDiagnostic[] with source 'model'.
 */
import { dofRestraintsOfType3D } from '../model/support-3d';
import { imposedUnsupported } from './case-displacements';
import { localSupportsReadGlobal } from './local-supports';
import type { SolverDiagnostic } from './types';
import type { Node, Element, Section, Material, Support, Plate, Quad } from '../store/model.svelte';
import type { Constraint3D, ConnectorElement } from './types-3d';
import { addConstraintConnectivity } from './constraint-connectivity';
import { weldTolerance } from '../model/weld-tolerance';
import { endTransfers, transferHolds, type AsLoadsRecord } from '../model/building/stair-transfer';
import { concreteStrengthConflict } from './steel/material-family';
import { catalogueGradeFamily } from './steel/grade-family';
import { semiRigidNotAligned } from './expand-semi-rigid-3d';
import { variableRefusal } from '../section/variable';
import { anchorEndsUnplaced } from './variable-members';
import { caseOrder } from './case-effects';

interface LoadEntry {
  type: string;
  data: { id: number; caseId?: number; elementId?: number; nodeId?: number; [k: string]: unknown };
}

interface LoadCase {
  id: number;
  name: string;
  type: string;
  includes?: ReadonlyArray<{ caseId: number; factor: number }>;
  notional?: { sourceCaseId: number };
}

interface ModelData {
  nodes: Map<number, Node>;
  elements: Map<number, Element>;
  materials: Map<number, Material>;
  sections: Map<number, Section>;
  supports: Map<number, Support>;
  loads: LoadEntry[];
  loadCases: LoadCase[];
  plates?: Map<number, Plate>;
  quads?: Map<number, Quad>;
  connectors?: Map<number, ConnectorElement>;
  constraints?: readonly Constraint3D[];
  /** Load combinations, for the checks on what they add up. Absent: not checked. */
  combinations?: ReadonlyArray<{ id: number; name: string; factors: ReadonlyArray<{ caseId: number; factor: number }> }>;
  /** Whether the project's self-weight enters some case (it counts as permanent load). */
  selfWeightCaseIds?: ReadonlyArray<number>;
  /** The model's groups: a plate not yet meshed is one, its outline's nodes its members. */
  groups?: ReadonlyMap<number, { kind?: string; members: { nodes?: readonly number[] }; data?: unknown }>;
}

function diag(
  severity: SolverDiagnostic['severity'],
  code: string,
  message: string,
  opts?: { elementIds?: number[]; nodeIds?: number[]; details?: Record<string, unknown> },
): SolverDiagnostic {
  return { severity, code, message, source: 'model' as any, ...opts };
}

/**
 * Perpendicular-to-member magnitude (kN or kN/m) of a member load.
 * Mirrors the load decomposition in solver-service so the "transverse on a
 * truss" warning matches what the solver would actually do with the load.
 * 3D member loads (distributed3d / pointOnElement3d) store their components in
 * local Y/Z, which are perpendicular to the member axis by definition.
 * 2D loads (distributed / pointOnElement) depend on the load angle + local/global flag.
 */
export function memberLoadPerpComponent(
  load: LoadEntry,
  elem: Element,
  nodes: Map<number, Node>,
): number {
  const d = load.data as Record<string, number | boolean | undefined>;
  const num = (v: unknown): number => (typeof v === 'number' ? v : 0);

  if (load.type === 'distributed3d') {
    return Math.max(Math.abs(num(d.qXI)), Math.abs(num(d.qXJ)), Math.abs(num(d.qYI)), Math.abs(num(d.qYJ)), Math.abs(num(d.qZI)), Math.abs(num(d.qZJ)));
  }
  if (load.type === 'pointOnElement3d') {
    // A global load, or a moment, is bending a member that takes none just the same.
    return Math.max(Math.abs(num(d.py)), Math.abs(num(d.pz)), Math.abs(num(d.mx)), Math.abs(num(d.my)), Math.abs(num(d.mz)),
      (load.data as { frame?: string }).frame === 'global' ? Math.abs(num(d.px)) : 0);
  }
  if (load.type !== 'distributed' && load.type !== 'pointOnElement') return 0;

  const ni = nodes.get(elem.nodeI), nj = nodes.get(elem.nodeJ);
  if (!ni || !nj) return 0;
  const edx = nj.x - ni.x, edy = nj.y - ni.y, edz = (nj.z ?? 0) - (ni.z ?? 0);
  // Use the full 3D length for the degenerate guard so a member running along
  // global Z (edx=edy=0) is not mistaken for zero-length — otherwise a local
  // transverse load on a vertical 3D truss would be silently missed.
  const L = Math.hypot(edx, edy, edz);
  if (L < 1e-10) return 0;
  // In-plane (X-Y) direction used only to project a GLOBAL-frame 2D load onto the
  // member normal. A member with no X-Y extent has no defined in-plane normal, so
  // a global 2D load there can't be projected (returns 0); a LOCAL 2D load's
  // perpendicular magnitude is orientation-independent and handled below.
  const Lxy = Math.hypot(edx, edy);
  const cosT = Lxy > 1e-10 ? edx / Lxy : 1, sinT = Lxy > 1e-10 ? edy / Lxy : 0;
  const angleRad = num(d.angle) * Math.PI / 180;
  const isGlobal = d.isGlobal === true;
  // Local: angle=0 ⇒ fully perpendicular. Global: project onto the member normal.
  const perpOf = (q: number): number => isGlobal
    ? (q * Math.sin(angleRad)) * (-sinT) + (q * Math.cos(angleRad)) * cosT
    : q * Math.cos(angleRad);

  if (load.type === 'distributed') {
    return Math.max(Math.abs(perpOf(num(d.qI))), Math.abs(perpOf(num(d.qJ))));
  }
  // pointOnElement: d.p is the perpendicular magnitude; d.px is purely axial.
  return Math.abs(perpOf(num(d.p)));
}

/**
 * Every pair `[i, j]`, `i < j`, of points closer than `within`, in the order two nested loops over
 * the indices find them. Cells are two `within` wide, so a rounded quotient cannot put such a pair
 * further than one cell apart.
 */
export function pairsCloserThan(points: ReadonlyArray<{ x: number; y: number; z?: number }>, within: number): Array<[number, number]> {
  const n = points.length;
  const x = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n);
  for (let i = 0; i < n; i++) { const p = points[i]; x[i] = p.x; y[i] = p.y; z[i] = p.z ?? 0; }
  const limit = within * within;
  const closer = (i: number, j: number) => { const dx = x[i] - x[j], dy = y[i] - y[j], dz = z[i] - z[j]; return dx * dx + dy * dy + dz * dz < limit; };
  const pairs: Array<[number, number]> = [];
  const cell = 2 * within;
  let gridded = cell > 0 && Number.isFinite(cell);
  const numbered = (v: number) => { const c = Math.floor(v / cell); return Number.isSafeInteger(c - 1) && Number.isSafeInteger(c + 1); };
  for (let i = 0; gridded && i < n; i++) gridded = numbered(x[i]) && numbered(y[i]) && numbered(z[i]);
  if (!gridded) {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (closer(i, j)) pairs.push([i, j]);
    return pairs;
  }
  const cells = new Map<string, number[]>();
  const at = new Array<[number, number, number]>(n);
  for (let i = 0; i < n; i++) {
    const c: [number, number, number] = [Math.floor(x[i] / cell), Math.floor(y[i] / cell), Math.floor(z[i] / cell)];
    at[i] = c;
    const key = `${c[0]},${c[1]},${c[2]}`;
    const held = cells.get(key);
    if (held) held.push(i); else cells.set(key, [i]);
  }
  for (let i = 0; i < n; i++) {
    const [cx, cy, cz] = at[i];
    const found: number[] = [];
    let ordered = true;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const held = cells.get(`${cx + a},${cy + b},${cz + c}`);
      if (held) for (const j of held) if (j > i && closer(i, j)) {
        if (found.length && j < found[found.length - 1]) ordered = false;
        found.push(j);
      }
    }
    if (!ordered) found.sort((p, q) => p - q);
    for (const j of found) pairs.push([i, j]);
  }
  return pairs;
}

/** Run all pre-solve model checks */
export function checkModel(m: ModelData): SolverDiagnostic[] {
  const out: SolverDiagnostic[] = [];

  // ─── Minimum structure ─────────────────────────
  if (m.nodes.size < 2) {
    out.push(diag('error', 'MODEL_FEW_NODES', 'diag.model.fewNodes'));
  }
  const hasShells = (m.plates?.size ?? 0) + (m.quads?.size ?? 0) > 0;
  if (m.elements.size === 0 && !hasShells) {
    out.push(diag('error', 'MODEL_NO_ELEMENTS', 'diag.model.noElements'));
  }
  if (m.supports.size === 0) {
    out.push(diag('error', 'MODEL_NO_SUPPORTS', 'diag.model.noSupports'));
  }

  // ─── Semi-rigid ends the solve cannot honour ───
  // Their connector acts in global axes; a member whose bending axes are not global ones has its
  // semi-rigid ends refused by the solve, so it is named here first.
  const refused = semiRigidNotAligned(m.elements.values(), m.nodes, m.sections);
  if (refused.length) out.push(diag('warning', 'MODEL_SEMIRIGID_NOT_ALIGNED', 'diag.model.semiRigidNotAligned', { elementIds: refused }));

  // ─── A section at end J the solve does not use ───
  // A truss or one-way member, or two sections that do not blend: solved prismatic, with end I's
  // section, and designed so (`section/variable.ts`, `variableRefusal`). Said here, not silently.
  const prismatic = [...m.elements.values()].filter((e) => variableRefusal(m.sections, e) !== null).map((e) => e.id);
  if (prismatic.length) out.push(diag('warning', 'MODEL_VARIABLE_REFUSED', 'diag.model.variableRefused', { elementIds: prismatic }));

  // ─── A tendon anchored at a joined end the solve cannot give a node of its own ───
  // A hinge, joint or semi-rigid end on a member with offsets, or released about an axis that is
  // no global one: the anchors act on the node, as on a rigid end (`variable-members.ts`).
  const unplaced = anchorEndsUnplaced(m as never);
  if (unplaced.length) out.push(diag('warning', 'MODEL_TENDON_END_UNPLACED', 'diag.model.tendonEndUnplaced', { elementIds: unplaced }));

  // ─── A temperature gradient over no stated depth ───
  // The solve scales a gradient to the section's real depth (or width, side to side); a section
  // stated by its properties only has none, and the engine's equivalent rectangle, √(12·I/A),
  // stands: exact for a rectangle, a quarter too deep for an I section.
  const depthless = new Set<number>();
  for (const l of m.loads) {
    if (l.type !== 'thermal') continue;
    const d = l.data as { elementId?: number; dtGradient?: number; dtGradientY?: number };
    const e = d.elementId !== undefined ? m.elements.get(d.elementId) : undefined;
    const s = e && e.type !== 'truss' ? m.sections.get(e.sectionId) : undefined;
    if (!s) continue;
    if ((d.dtGradient && !(s.h && s.h > 0)) || (d.dtGradientY && !(s.b && s.b > 0))) depthless.add(e!.id);
  }
  if (depthless.size) out.push(diag('info', 'MODEL_THERMAL_DEPTH_UNKNOWN', 'diag.model.thermalDepthUnknown', { elementIds: [...depthless].sort((a, b) => a - b) }));

  // The solve reads a support's restraints in global axes whatever frame they were given in (#2949).
  const local = localSupportsReadGlobal(m);
  if (local.length) out.push(diag('error', 'MODEL_LOCAL_SUPPORT_UNSUPPORTED', 'diag.model.localSupportUnsupported', { nodeIds: local }));

  // ─── Imposed displacements with nothing to impose them ───
  const unheld = imposedUnsupported(m.supports as never, m.loads as never);
  if (unheld.length) out.push(diag('error', 'MODEL_IMPOSED_UNSUPPORTED', 'diag.model.imposedUnsupported', { nodeIds: [...new Set(unheld.map((u) => u.nodeId))] }));

  // ─── Coincident nodes ──────────────────────────
  // Flag at the weld tolerance the clean-up merges at — `weldTolerance()`, the one every weld
  // reads — so a finding can be cleared, and legitimate close nodes (a fine mesh, an
  // intentional gap) do not read as defects. Never narrower than the engine's own
  // near-duplicate gate (1e-6 of the longest member): the panel folds that finding into this
  // one (`sameFinding`), which it can only do if this one is raised too. On a 200 m bridge the
  // gate is 0,2 mm, and a pair 0,15 mm apart showed up as the engine's alone.
  const nodeArr = [...m.nodes.values()];
  let longest = 0;
  for (const e of m.elements.values()) {
    const a = m.nodes.get(e.nodeI), b = m.nodes.get(e.nodeJ);
    if (a && b) longest = Math.max(longest, Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)));
  }
  const coincident = Math.max(weldTolerance(), 1e-6 * Math.max(longest, 1e-3));
  for (const [i, j] of pairsCloserThan(nodeArr, coincident)) {
    const a = nodeArr[i], b = nodeArr[j];
    out.push(diag('warning', 'MODEL_COINCIDENT_NODES', 'diag.model.coincidentNodes', {
      nodeIds: [a.id, b.id],
      details: { x: a.x, y: a.y, z: a.z ?? 0 },
    }));
  }

  // ─── Disconnected nodes ────────────────────────
  // Elements + shell elements + connectors all count as connectivity. A node
  // coupled by a ConnectorElement is NOT a disconnected/orphan node.
  const connectedNodes = new Set<number>();
  for (const [, el] of m.elements) {
    connectedNodes.add(el.nodeI);
    connectedNodes.add(el.nodeJ);
  }
  if (m.plates) {
    for (const [, p] of m.plates) {
      for (const nid of p.nodes) connectedNodes.add(nid);
    }
  }
  if (m.quads) {
    for (const [, q] of m.quads) {
      for (const nid of q.nodes) connectedNodes.add(nid);
    }
  }
  if (m.connectors) {
    for (const [, c] of m.connectors) {
      connectedNodes.add(c.nodeI);
      connectedNodes.add(c.nodeJ);
    }
  }
  addConstraintConnectivity(connectedNodes, m.constraints);
  // A plate drawn but not yet meshed holds its outline's nodes as group members only.
  for (const [, g] of m.groups ?? []) if ((g.data as { surface?: unknown } | undefined)?.surface) for (const n of g.members.nodes ?? []) connectedNodes.add(n);
  // A load zone's outline (a strip of slab a wall or a stair's end is carried on) is where a load acts, no loose node.
  for (const [, g] of m.groups ?? []) if (g.kind === 'loadZone') for (const n of g.members.nodes ?? []) connectedNodes.add(n);
  for (const [id] of m.nodes) {
    if (!connectedNodes.has(id)) {
      // Skip if it has a support (reaction point)
      const hasSupport = [...m.supports.values()].some(s => s.nodeId === id);
      if (!hasSupport) {
        out.push(diag('warning', 'MODEL_DISCONNECTED_NODE', 'diag.model.disconnectedNode', {
          nodeIds: [id],
        }));
      }
    }
  }

  // ─── Element checks ───────────────────────────
  const edgeSet = new Set<string>();
  // An end is held by a support, a shell, or the active frame members continuous there when they are
  // held in turn: a column down to its base, a girder on two hinged ends. Members hinged there, bars,
  // cables, one-way members and a member dangling from the node hold nothing, so a chain of pinned
  // bars stays a mechanism.
  // A support holds a pinned member's end only across the member: it must restrain every global
  // translation that is not along the member's axis (a beam along X needs Y and Z held at its ends).
  const supportAt = new Map([...m.supports.values()].map((x) => [x.nodeId, x] as const));
  const planar = [...m.nodes.values()].every((n) => (n as { z?: number }).z === undefined);
  const holdsAcross = (node: number, el: { nodeI: number; nodeJ: number }) => {
    const sup = supportAt.get(node);
    if (!sup) return false;
    const a = m.nodes.get(el.nodeI), b = m.nodes.get(el.nodeJ);
    if (!a || !b) return false;
    const d = [b.x - a.x, b.y - a.y, ((b as { z?: number }).z ?? 0) - ((a as { z?: number }).z ?? 0)];
    const len = Math.hypot(d[0]!, d[1]!, d[2]!) || 1;
    const u = d.map((x) => x / len);
    // The held directions, as the solve reads them, must span the plane across the member; a plane model holds Z by its formulation.
    const across = (v: number[]) => { const dot = v[0]! * u[0]! + v[1]! * u[1]! + v[2]! * u[2]!; return v.map((x, j) => x - dot * u[j]!); };
    const dirs = [...heldDirections(sup), ...(planar ? [[0, 0, 1]] : [])].map(across);
    const cross = (p: number[], q: number[]) => Math.hypot(p[1]! * q[2]! - p[2]! * q[1]!, p[2]! * q[0]! - p[0]! * q[2]!, p[0]! * q[1]! - p[1]! * q[0]!);
    return dirs.some((p, i) => dirs.slice(i + 1).some((q) => cross(p, q) > 1e-3));
  };
  const shellNodes = new Set([...(m.quads?.values() ?? []), ...(m.plates?.values() ?? [])].flatMap((sh) => [...sh.nodes]));
  const continuous = new Map<number, Array<{ id: number; far: number; farHinged: boolean }>>();
  for (const [, e] of m.elements) {
    if (e.type !== 'frame' || e.behaviour) continue;
    const atI = !e.releaseI?.my && !e.releaseI?.mz, atJ = !e.releaseJ?.my && !e.releaseJ?.mz;
    if (atI) continuous.set(e.nodeI, [...(continuous.get(e.nodeI) ?? []), { id: e.id, far: e.nodeJ, farHinged: !atJ }]);
    if (atJ) continuous.set(e.nodeJ, [...(continuous.get(e.nodeJ) ?? []), { id: e.id, far: e.nodeI, farHinged: !atI }]);
  }
  /** Whether what is continuous with the node is held: at one of its own nodes, or by two hinged ends that are held. */
  const heldBody = (start: number, by: number, above: ReadonlySet<number> = new Set()): boolean => {
    const body = new Set([start]);
    const hinged = new Map<number, number>();
    for (const node of body) {
      if (shellNodes.has(node)) return true;
      if (node !== start && supportAt.has(node) && holdsAll(supportAt.get(node)!, planar)) return true;
      for (const r of continuous.get(node) ?? []) {
        if (r.id === by) continue;
        if (r.farHinged) hinged.set(r.far, r.id);
        else body.add(r.far);
      }
    }
    const seen = new Set([...above, ...body]);
    let ends = 0;
    for (const [node, id] of hinged) {
      if (seen.has(node)) continue;
      if (holdsAcross(node, m.elements.get(id)!) || heldBody(node, id, seen)) ends++;
      if (ends === 2) return true;
    }
    return false;
  };
  const heldEnd = (node: number, by: number): boolean => holdsAcross(node, m.elements.get(by)!) || heldBody(node, by);
  for (const [, el] of m.elements) {
    const nI = m.nodes.get(el.nodeI);
    const nJ = m.nodes.get(el.nodeJ);

    // Missing nodes
    if (!nI || !nJ) {
      out.push(diag('error', 'MODEL_MISSING_NODE', 'diag.model.missingNode', {
        elementIds: [el.id],
        details: { nodeI: el.nodeI, nodeJ: el.nodeJ },
      }));
      continue;
    }

    // Zero-length
    const dx = nJ.x - nI.x, dy = nJ.y - nI.y, dz = (nJ.z ?? 0) - (nI.z ?? 0);
    const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (L < 1e-4) {
      out.push(diag('error', 'MODEL_ZERO_LENGTH', 'diag.model.zeroLength', {
        elementIds: [el.id],
      }));
    } else if (L < 0.05) {
      out.push(diag('warning', 'MODEL_SHORT_ELEMENT', 'diag.model.shortElement', {
        elementIds: [el.id],
        details: { L: L },
      }));
    }

    // Duplicate elements (same node pair)
    const edgeKey = el.nodeI < el.nodeJ
      ? `${el.nodeI}-${el.nodeJ}`
      : `${el.nodeJ}-${el.nodeI}`;
    if (edgeSet.has(edgeKey)) {
      out.push(diag('warning', 'MODEL_DUPLICATE_ELEMENT', 'diag.model.duplicateElement', {
        elementIds: [el.id],
        nodeIds: [el.nodeI, el.nodeJ],
      }));
    }
    edgeSet.add(edgeKey);

    // Missing / invalid section
    const sec = m.sections.get(el.sectionId);
    if (!sec) {
      out.push(diag('error', 'MODEL_MISSING_SECTION', 'diag.model.missingSection', {
        elementIds: [el.id],
        details: { sectionId: el.sectionId },
      }));
    } else {
      if (sec.a <= 0) {
        out.push(diag('error', 'MODEL_ZERO_AREA', 'diag.model.zeroArea', {
          elementIds: [el.id],
          details: { section: sec.name, A: sec.a },
        }));
      }
      if (el.type === 'frame' && sec.iz <= 0) {
        out.push(diag('error', 'MODEL_ZERO_INERTIA', 'diag.model.zeroInertia', {
          elementIds: [el.id],
          details: { section: sec.name, Iz: sec.iz },
        }));
      }
    }

    // Missing / invalid material
    const mat = m.materials.get(el.materialId);
    if (!mat) {
      out.push(diag('error', 'MODEL_MISSING_MATERIAL', 'diag.model.missingMaterial', {
        elementIds: [el.id],
        details: { materialId: el.materialId },
      }));
    } else {
      if (mat.e <= 0) {
        out.push(diag('error', 'MODEL_ZERO_MODULUS', 'diag.model.zeroModulus', {
          elementIds: [el.id],
          details: { material: mat.name, E: mat.e },
        }));
      }
    }

    // A member hinged at both ends is a mechanism only where an end hangs on nothing else.
    if (el.type === 'frame' && el.behaviour !== 'inactive' && el.releaseI?.mz === true && el.releaseJ?.mz === true && !(heldEnd(el.nodeI, el.id) && heldEnd(el.nodeJ, el.id))) {
      out.push(diag('warning', 'MODEL_DOUBLE_HINGE', 'diag.model.doubleHinge', {
        elementIds: [el.id],
      }));
    }
  }

  // ─── Support on non-existent node ──────────────
  for (const [, sup] of m.supports) {
    if (!m.nodes.has(sup.nodeId)) {
      out.push(diag('error', 'MODEL_SUPPORT_ORPHAN', 'diag.model.supportOrphan', {
        nodeIds: [sup.nodeId],
      }));
    }
  }

  // ─── Load checks ──────────────────────────────
  if (m.loads.length === 0 && m.elements.size > 0) {
    out.push(diag('info', 'MODEL_NO_LOADS', 'diag.model.noLoads'));
  }

  // Empty load cases (have cases but no loads in them)
  const casesWithLoads = new Set(m.loads.map(l => l.data.caseId ?? 1));
  for (const lc of m.loadCases) {
    if (!casesWithLoads.has(lc.id)) {
      out.push(diag('info', 'MODEL_EMPTY_CASE', 'diag.model.emptyCase', {
        details: { caseName: lc.name, caseId: lc.id },
      }));
    }
  }

  // Cases that read themselves, through the cases they take in or a notional source: solved, a
  // loop takes nothing in (`case-effects.ts`), so they came out empty and nothing said so.
  const looped = caseOrder(m.loadCases as never).looped;
  if (looped.size) {
    out.push(diag('warning', 'MODEL_CASE_LOOP', 'diag.model.caseLoop', {
      details: { cases: m.loadCases.filter((c) => looped.has(c.id)).map((c) => c.name).join(', ') },
    }));
  }

  // ─── Combinations ─────────────────────────────
  /*
   * A combination with no factor, or none on a case that exists, adds up nothing: its results
   * are zero and a design that reads it checks nothing. And when no combination takes any
   * permanent load (a dead case, or the case self-weight enters), every result leaves the
   * structure's own weight out. A scaffold sent in by a first user had both: "1.4D" empty and
   * "1.2D + 1.6L" with only the live case.
   */
  if (m.combinations && m.combinations.length > 0) {
    const caseIds = new Set(m.loadCases.map((c) => c.id));
    const empty = m.combinations.filter((c) => !c.factors.some((f) => f.factor !== 0 && caseIds.has(f.caseId)));
    for (const c of empty) {
      out.push(diag('warning', 'MODEL_COMBO_EMPTY', 'diag.model.comboEmpty', { details: { combination: c.name } }));
    }
    const permanent = new Set([
      ...m.loadCases.filter((c) => (c.type || '').toUpperCase() === 'D').map((c) => c.id),
      ...(m.selfWeightCaseIds ?? []),
    ]);
    const anyPermanent = m.combinations.some((c) => c.factors.some((f) => f.factor !== 0 && permanent.has(f.caseId)));
    if (!anyPermanent && m.elements.size > 0) {
      out.push(diag('warning', 'MODEL_COMBO_NO_PERMANENT', 'diag.model.comboNoPermanent'));
    }
  }

  // Loads referencing non-existent elements/nodes
  for (const load of m.loads) {
    if ('elementId' in load.data && load.data.elementId != null) {
      if (!m.elements.has(load.data.elementId as number)) {
        out.push(diag('error', 'MODEL_LOAD_ORPHAN_ELEM', 'diag.model.loadOrphanElem', {
          details: { loadId: load.data.id, elementId: load.data.elementId },
        }));
      }
    }
    if ('nodeId' in load.data && load.data.nodeId != null) {
      if (!m.nodes.has(load.data.nodeId as number)) {
        out.push(diag('error', 'MODEL_LOAD_ORPHAN_NODE', 'diag.model.loadOrphanNode', {
          details: { loadId: load.data.id, nodeId: load.data.nodeId },
        }));
      }
    }
  }

  // ─── Members that lie on top of each other ─────────────────────
  out.push(...overlappingCollinearWarnings(m.elements, m.nodes));

  // ─── Surfaces: repeated, and out of plane ──────────────────────
  out.push(...surfaceWarnings(m.plates, m.quads, m.nodes));

  // ─── Transverse load on an axial-only (truss) member ───────────
  out.push(...transverseOnTrussWarnings(m.loads, m.elements, m.nodes));

  // ─── A concrete whose strength field holds a steel number ──────
  out.push(...concreteStrengthWarnings(m.materials, m.elements));

  // ─── A T section under a slab modelled too ──────
  out.push(...flangeTwiceWarnings(m));

  // A stair put on its supports as loads whose ends do not put on the structure what they should: an
  // end on nothing, loads taken off or doubled, or, in an older project, none ever placed at its head.
  const stairModel = { loads: m.loads as never, elements: m.elements, nodes: m.nodes, groups: (m.groups ?? new Map()) as never };
  for (const [, g] of m.groups ?? []) {
    const d = g.data as { kind?: string; circulation?: { asLoads?: AsLoadsRecord } } | undefined;
    const a = d?.circulation?.asLoads;
    if ((d?.kind !== 'stair' && d?.kind !== 'ramp') || !a) continue;
    const stair = (g as { name?: string }).name ?? '';
    const say = (end: number, carried: number) => out.push(diag('warning', 'MODEL_STAIR_LOAD_LOST', 'diag.model.stairLoadLost', {
      details: { stair, end: end ? 'head' : 'foot', carried: `${Math.round(100 * carried)} %` },
    }));
    const transfers = endTransfers(a, stairModel);
    if (transfers) {
      for (const t of transfers) {
        const e = a.ends?.[t.end];
        if (e?.on === 'nothing') say(t.end, e.covered ?? 0);
        else if (!transferHolds(t)) say(t.end, t.share);
      }
      continue;
    }
    a.ends?.forEach((e, k) => { if (e.on === 'nothing') say(k, e.covered ?? 0); });
    const present = a.loads.filter((id) => m.loads.some((l) => (l.data as { id?: number }).id === id)).length;
    if ((a.loads.length && present < a.loads.length) || (!a.loads.length && !(a.zones?.length) && a.ends?.[1]?.on !== 'nothing')) say(1, a.loads.length ? present / a.loads.length : 0);
  }
  return out;
}

/** Tolerances. Relative to member length, so they mean the same on a bolt and on a bridge. */
const COLLINEAR_TOL = 1e-6;   // sine of the angle between two directions
const OVERLAP_TOL = 1e-4;     // fraction of the shorter member that must actually overlap

/**
 * Two members sharing the same line and the same stretch of it.
 *
 * Not the same as a duplicate element, which `checkModel` already catches by node pair.
 * These have DIFFERENT end nodes, so nothing upstream notices them: a 6 m beam and a 3 m
 * beam laid over its first half are two load paths where the drawing shows one, and the
 * structure comes out stiffer than anything that will be built.
 *
 * Grouped by the line each member lies on before anything is compared, so this costs
 * O(n log n) and not the O(n²) that a model of a few thousand members would feel.
 */
export function overlappingCollinearWarnings(
  elements: ModelData['elements'],
  nodes: ModelData['nodes'],
): SolverDiagnostic[] {
  const out: SolverDiagnostic[] = [];
  type Seg = { id: number; t0: number; t1: number; ends: string };
  const lines = new Map<string, Seg[]>();

  for (const el of elements.values()) {
    const a = nodes.get(el.nodeI);
    const b = nodes.get(el.nodeJ);
    if (!a || !b) continue;
    const az = a.z ?? 0, bz = b.z ?? 0;
    let d: [number, number, number] = [b.x - a.x, b.y - a.y, bz - az];
    const L = Math.hypot(d[0], d[1], d[2]);
    if (L < 1e-9) continue;
    d = [d[0] / L, d[1] / L, d[2] / L];
    // One direction per line, not two: a member drawn J→I is on the same line as I→J.
    const flip = d[0] < -COLLINEAR_TOL
      || (Math.abs(d[0]) <= COLLINEAR_TOL && d[1] < -COLLINEAR_TOL)
      || (Math.abs(d[0]) <= COLLINEAR_TOL && Math.abs(d[1]) <= COLLINEAR_TOL && d[2] < 0);
    if (flip) d = [-d[0], -d[1], -d[2]];

    // The line's own identity: its direction, plus the foot of the perpendicular from
    // the origin. Two members are on the same line exactly when both agree.
    const dot = a.x * d[0] + a.y * d[1] + az * d[2];
    const foot: [number, number, number] = [a.x - dot * d[0], a.y - dot * d[1], az - dot * d[2]];
    const q = (v: number): string => (Math.round(v / 1e-6) * 1e-6).toFixed(6);
    const key = `${q(d[0])},${q(d[1])},${q(d[2])}|${q(foot[0])},${q(foot[1])},${q(foot[2])}`;

    const tA = a.x * d[0] + a.y * d[1] + az * d[2];
    const tB = b.x * d[0] + b.y * d[1] + bz * d[2];
    const ends = el.nodeI < el.nodeJ ? `${el.nodeI}-${el.nodeJ}` : `${el.nodeJ}-${el.nodeI}`;
    const seg: Seg = { id: el.id, t0: Math.min(tA, tB), t1: Math.max(tA, tB), ends };
    const bucket = lines.get(key);
    if (bucket) bucket.push(seg); else lines.set(key, [seg]);
  }

  for (const segs of lines.values()) {
    if (segs.length < 2) continue;
    segs.sort((x, y) => x.t0 - y.t0);
    for (let i = 0; i < segs.length - 1; i++) {
      for (let j = i + 1; j < segs.length; j++) {
        // Sorted by start, so once a segment starts after this one ends, so do the rest.
        if (segs[j]!.t0 >= segs[i]!.t1) break;
        // Two members on the SAME node pair are a duplicate, and `checkModel` already
        // says so. They also overlap completely, so without this they would be reported
        // twice under two names — one defect, two warnings, and the reader deciding
        // whether they are the same thing.
        if (segs[i]!.ends === segs[j]!.ends) continue;
        const over = Math.min(segs[i]!.t1, segs[j]!.t1) - segs[j]!.t0;
        const shorter = Math.min(segs[i]!.t1 - segs[i]!.t0, segs[j]!.t1 - segs[j]!.t0);
        // Members meeting end to end share a point, not a stretch. That is a connection.
        if (over > OVERLAP_TOL * shorter) {
          out.push(diag('warning', 'MODEL_OVERLAPPING_MEMBERS', 'diag.model.overlappingMembers', {
            elementIds: [segs[i]!.id, segs[j]!.id],
            details: { overlapLength: +over.toFixed(4) },
          }));
        }
      }
    }
  }
  return out;
}

/** Two members on the same stretch of line: one repeats or overlaps the other. */
export interface OverlapPair {
  /** The older member (lower id). */
  a: number;
  /** The newer member, the one a cleanup would remove. */
  b: number;
  /** True when both join the same two nodes. */
  duplicate: boolean;
  /** Length they share, in metres. */
  length: number;
}

/**
 * Every pair of members that lie over each other: the same node pair (what
 * `checkModel` calls a duplicate) or the same stretch of one line with
 * different ends (`overlappingCollinearWarnings`). One list for the editor's
 * questions, from the same two tests the diagnostics use.
 */
export function overlappingMemberPairs(
  elements: ModelData['elements'],
  nodes: ModelData['nodes'],
): OverlapPair[] {
  const out: OverlapPair[] = [];
  const firstOnEdge = new Map<string, number>();
  const sorted = [...elements.values()].sort((x, y) => x.id - y.id);
  for (const el of sorted) {
    if (el.nodeI === el.nodeJ) continue;
    const key = el.nodeI < el.nodeJ ? `${el.nodeI}-${el.nodeJ}` : `${el.nodeJ}-${el.nodeI}`;
    const first = firstOnEdge.get(key);
    if (first === undefined) { firstOnEdge.set(key, el.id); continue; }
    const a = nodes.get(el.nodeI), b = nodes.get(el.nodeJ);
    const length = a && b ? Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)) : 0;
    out.push({ a: first, b: el.id, duplicate: true, length });
  }
  for (const d of overlappingCollinearWarnings(elements, nodes)) {
    const [i, j] = d.elementIds ?? [];
    if (i === undefined || j === undefined) continue;
    const length = Number((d.details as { overlapLength?: number } | undefined)?.overlapLength ?? 0);
    out.push({ a: Math.min(i, j), b: Math.max(i, j), duplicate: false, length });
  }
  return out;
}

/** A quad this far out of its own plane, as a fraction of its mean edge, is a modelling error. */
const WARP_TOL = 0.01;

/**
 * Repeated surfaces, and quads whose four corners are not coplanar.
 *
 * A warped quad is the quiet one. The formulation assumes a flat element, so four corners
 * that do not share a plane are silently projected onto one — the element solves, reports
 * stresses, and describes a surface nobody drew. Nothing downstream can tell, which is
 * precisely why it has to be said here.
 *
 * Plates are triangles and three points always share a plane, so only their repetition
 * can be wrong. Quads can be both.
 */
export function surfaceWarnings(
  plates: ModelData['plates'],
  quads: ModelData['quads'],
  nodes: ModelData['nodes'],
): SolverDiagnostic[] {
  const out: SolverDiagnostic[] = [];
  const seen = new Map<string, number>();
  const keyOf = (ids: readonly number[]): string => [...ids].sort((a, b) => a - b).join('-');

  for (const p of plates?.values() ?? []) {
    const k = `P${keyOf(p.nodes)}`;
    const first = seen.get(k);
    if (first !== undefined) {
      out.push(diag('warning', 'MODEL_DUPLICATE_SURFACE', 'diag.model.duplicateSurface', {
        nodeIds: [...p.nodes], details: { surfaceId: p.id, sameAs: first },
      }));
    } else seen.set(k, p.id);
  }

  for (const q of quads?.values() ?? []) {
    const k = `Q${keyOf(q.nodes)}`;
    const first = seen.get(k);
    if (first !== undefined) {
      out.push(diag('warning', 'MODEL_DUPLICATE_SURFACE', 'diag.model.duplicateSurface', {
        nodeIds: [...q.nodes], details: { surfaceId: q.id, sameAs: first },
      }));
    } else seen.set(k, q.id);

    const pts = q.nodes.map((id) => nodes.get(id));
    if (pts.some((n) => !n)) continue;
    const P = pts.map((n) => [n!.x, n!.y, n!.z ?? 0] as [number, number, number]);
    const u: [number, number, number] = [P[1]![0] - P[0]![0], P[1]![1] - P[0]![1], P[1]![2] - P[0]![2]];
    const v: [number, number, number] = [P[2]![0] - P[0]![0], P[2]![1] - P[0]![1], P[2]![2] - P[0]![2]];
    const n: [number, number, number] = [
      u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0],
    ];
    const nLen = Math.hypot(n[0], n[1], n[2]);
    if (nLen < 1e-12) continue; // degenerate, and already someone else's warning
    const w: [number, number, number] = [P[3]![0] - P[0]![0], P[3]![1] - P[0]![1], P[3]![2] - P[0]![2]];
    const outOfPlane = Math.abs(w[0] * n[0] + w[1] * n[1] + w[2] * n[2]) / nLen;
    let per = 0;
    for (let i = 0; i < 4; i++) {
      const a = P[i]!, b = P[(i + 1) % 4]!;
      per += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    }
    const meanEdge = per / 4;
    if (meanEdge > 1e-9 && outOfPlane > WARP_TOL * meanEdge) {
      out.push(diag('warning', 'MODEL_WARPED_QUAD', 'diag.model.warpedQuad', {
        nodeIds: [...q.nodes],
        details: { surfaceId: q.id, outOfPlane: +outOfPlane.toFixed(5), meanEdge: +meanEdge.toFixed(4) },
      }));
    }
  }
  return out;
}

/**
 * Transverse-load-on-truss warnings. A truss member carries only axial force, so a
 * perpendicular load reaches its end nodes as simply supported reactions (`member-loads.ts`)
 * and bends nothing. Educational;
 * never blocks solving. Extracted from checkModel so the Basic solve path can
 * surface it as a pre-solve diagnostic too (checkModel itself only runs in PRO).
 */
export function transverseOnTrussWarnings(
  loads: ModelData['loads'],
  elements: ModelData['elements'],
  nodes: ModelData['nodes'],
): SolverDiagnostic[] {
  const out: SolverDiagnostic[] = [];
  for (const load of loads) {
    const elemId = load.data.elementId;
    if (elemId == null) continue;
    const elem = elements.get(elemId);
    if (!elem || elem.type !== 'truss') continue;
    if (memberLoadPerpComponent(load, elem, nodes) > 1e-9) {
      out.push(diag('warning', 'MODEL_TRANSVERSE_ON_TRUSS', 'diag.model.transverseOnTruss', {
        elementIds: [elem.id],
        details: { loadId: load.data.id },
      }));
    }
  }
  return out;
}

/**
 * Materials that look like concrete while their `fy` reads as steel.
 *
 * `fy` carries f'c for a concrete, and 420 — the rebar grade — is the number an engineer
 * reaches for first. Nothing fails afterwards: the material is filed as steel, the concrete
 * design finds no member to design, and the one message it could give says the building is
 * made of steel. Said here, once per material, because this is the only place that sees the
 * cause rather than the empty table it leaves.
 *
 * Only materials a member uses: an unused one changes no result, and a library of presets
 * would otherwise warn about entries nobody picked.
 */
export function concreteStrengthWarnings(
  materials: ModelData['materials'],
  elements: ModelData['elements'],
): SolverDiagnostic[] {
  const users = new Map<number, number[]>();
  for (const el of elements.values()) {
    const list = users.get(el.materialId);
    if (list) list.push(el.id); else users.set(el.materialId, [el.id]);
  }
  const out: SolverDiagnostic[] = [];
  for (const [id, elementIds] of users) {
    const mat = materials.get(id);
    const conflict = concreteStrengthConflict(mat, catalogueGradeFamily);
    if (!mat || !conflict) continue;
    out.push(diag('warning', 'MODEL_CONCRETE_FY_SUSPECT',
      conflict === 'gradeSaysConcrete' ? 'diag.model.concreteGradeFyOutOfRange' : 'diag.model.concreteFyReadAsSteel', {
        elementIds,
        details: { material: mat.name, E: mat.e, fy: mat.fy, members: elementIds.length },
      }));
  }
  return out;
}

/**
 * Beams modelled with a T section whose flange is also a slab of the model, the shells sharing
 * the beam's nodes: the analysis counts that flange twice in the beam's stiffness. Advice, not a
 * fault: the web as a rectangle and the slab as shells give the flange once.
 */
export function flangeTwiceWarnings(m: Pick<ModelData, 'elements' | 'sections' | 'nodes' | 'quads' | 'plates'>): SolverDiagnostic[] {
  const shellsAt = new Map<number, Set<number>>();
  let k = 0;
  for (const map of [m.quads, m.plates]) for (const sh of map?.values() ?? []) {
    const zs = sh.nodes.map((n) => m.nodes.get(n)?.z ?? 0), id = k++;
    if (Math.max(...zs) - Math.min(...zs) > 1e-3) continue;
    for (const n of sh.nodes) (shellsAt.get(n) ?? shellsAt.set(n, new Set()).get(n)!).add(id);
  }
  const shared = (a: number, b: number) => { const sb = shellsAt.get(b); return [...(shellsAt.get(a) ?? [])].some((id) => sb?.has(id)); };
  const twice = [...m.elements.values()].filter((e) => {
    const s = m.sections.get(e.sectionId) as { shape?: string; tw?: number; tf?: number } | undefined;
    if (s?.shape !== 'T' || !s.tw || !s.tf) return false;
    const a = m.nodes.get(e.nodeI), b = m.nodes.get(e.nodeJ);
    return !!a && !!b && Math.abs((a.z ?? 0) - (b.z ?? 0)) < 1e-6 && shared(e.nodeI, e.nodeJ);
  }).map((e) => e.id);
  return twice.length ? [diag('info', 'MODEL_FLANGE_TWICE', 'diag.model.flangeTwice', { elementIds: twice, details: { members: twice.length } })] : [];
}

/**
 * The directions a support holds a node's translation in, as the solve builds it: an inclined support
 * only along its normal; any other, its restraint flags along the global axes, which is how the solve
 * reads them in a local frame too (`supportDofs3D`).
 */
function heldDirections(sup: { type: string; isInclined?: boolean; normalX?: number; normalY?: number; normalZ?: number; dofRestraints?: { tx: boolean; ty: boolean; tz: boolean } }): number[][] {
  if (sup.isInclined) {
    const n = [sup.normalX ?? 0, sup.normalY ?? 0, sup.normalZ ?? 0];
    const len = Math.hypot(n[0]!, n[1]!, n[2]!);
    return len > 1e-12 ? [n.map((x) => x / len)] : [];
  }
  const held = translationsHeld(sup);
  return (['tx', 'ty', 'tz'] as const).flatMap((k, i) => (held[k] ? [[0, 1, 2].map((j) => (j === i ? 1 : 0))] : []));
}

/** Whether a support holds every translation of its node (a plane model's Z by its formulation). */
function holdsAll(sup: Parameters<typeof heldDirections>[0], planar: boolean): boolean {
  if (sup.isInclined) return false;
  return Object.entries(translationsHeld(sup)).every(([k, v]) => v || (planar && k === 'tz'));
}

/** Which global translations a support restrains: by its own restraints, or its type's. */
function translationsHeld(sup: { type: string; dofRestraints?: { tx: boolean; ty: boolean; tz: boolean } }): { tx: boolean; ty: boolean; tz: boolean } {
  if (sup.dofRestraints) return { tx: sup.dofRestraints.tx, ty: sup.dofRestraints.ty, tz: sup.dofRestraints.tz };
  try { const d = dofRestraintsOfType3D(sup.type as never); return { tx: d.tx, ty: d.ty, tz: d.tz }; } catch { return { tx: true, ty: true, tz: true }; }
}
