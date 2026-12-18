import { modelStore } from '../../store/model.svelte';
import { generatedData, insertGenerated, regenerate, type GeneratedMeta } from '../../store/generated-structures';
import { compose, rotation, translation, type Affine } from '../../model/edit/affine';
import { buildGenerated, parseShed, parseStructure, parseTruss, type GeneratedSpec } from '../capabilities/parametric';
import type { GeneratedModel } from '../../engine/generators/emit';
import type { Topology } from '../../engine/generators/truss-topology';
import { findProfile } from '../../engine/generators/profile-resolve';
import { candidateSection } from '../../engine/steel/candidate-section';
import { AiActionError } from '../capabilities/limits';
import { resolvePoint, type LooseMember, type Modification, type Selector, type SystemEntry, type SystemSpec } from './system-spec';
import { frameSpacing } from './predimension';

export const SYSTEM_SPEC_KIND = 'aiSystemSpec';

/** What a spec placed, kept in its group so applying it again replaces only that. */
interface SpecRecord {
  spec: SystemSpec;
  systems: Record<string, { group: number; loads: number[]; transform: Affine }>;
  members: number[];
}

export interface SystemApplyReport { placed: string[]; regenerated: string[]; removed: string[]; members: number; modifications: string[]; skipped: string[] }

const TOL = 1e-6;
type Built = { spec: GeneratedSpec; topology: Topology; g: GeneratedModel; T: Affine };

function bounds(t: Topology) {
  const xs = t.nodes.map((n) => n.x), ys = t.nodes.map((n) => n.y), zs = t.nodes.map((n) => n.z);
  return { x: Math.min(...xs), y: Math.min(...ys), z: Math.min(...zs) };
}

/**
 * Moves a piece generated in its own frame to `at`, turned `deg` about the vertical: by the
 * generator's origin (a shed's first column line, a truss's first bearing), or by its lowest corner
 * for the structures whose origin is not a point of the grid.
 */
function placeAt(t: Topology, at: { x: number; y: number; z: number }, deg: number, byCorner = false): Affine {
  const b = byCorner ? bounds(t) : { x: 0, y: 0, z: 0 };
  return compose(translation([at.x, at.y, at.z]), compose(rotation([0, 0, 0], [0, 0, 1], deg), translation([-b.x, -b.y, -b.z])));
}

function build(s: SystemEntry, spec: SystemSpec): Built {
  const p = (r: Parameters<typeof resolvePoint>[0]) => resolvePoint(r, spec);
  if (s.kind === 'truss' || s.kind === 'portal') {
    const a = p(s.from), b = p(s.to);
    const span = Math.hypot(b.x - a.x, b.y - a.y);
    if (span < 1) throw new AiActionError(`system spec: ${s.id} spans less than 1 m`);
    const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    const parsed = s.kind === 'truss'
      ? parseTruss({ ...s.params, span_m: Math.round(span * 1000) / 1000 })
      : parseStructure({ kind: 'planeFrame', params: { baysX: Array.from({ length: s.bays }, () => Math.round((span / s.bays) * 1000) / 1000), storeys: s.storeys, fixedBase: s.fixedBase } });
    return { ...parsed, g: buildGenerated(parsed.spec, parsed.topology, s.id), T: placeAt(parsed.topology, a, deg) };
  }
  if (s.kind === 'shed') {
    const xa = spec.grid.x.find((l) => l.name === s.x[0])!.at, xb = spec.grid.x.find((l) => l.name === s.x[1])!.at;
    const ya = spec.grid.y.find((l) => l.name === s.y[0])!.at, yb = spec.grid.y.find((l) => l.name === s.y[1])!.at;
    const span = Math.abs(xb - xa), length = Math.abs(yb - ya);
    const bayAsked = typeof s.params.bay_m === 'number' ? s.params.bay_m : frameSpacing(span).value;
    const frames = Math.max(2, Math.round(length / bayAsked) + 1);
    const z = s.level ? spec.levels.find((l) => l.name === s.level)!.z : (spec.levels[0]?.z ?? 0);
    const parsed = parseShed({ clear_height_m: 6, ...s.params, span_m: span, bay_m: Math.round((length / (frames - 1)) * 1000) / 1000, frames });
    return { ...parsed, g: buildGenerated(parsed.spec, parsed.topology, s.id), T: placeAt(parsed.topology, { x: Math.min(xa, xb), y: Math.min(ya, yb), z }, 0) };
  }
  const parsed = parseStructure({ kind: s.structure, params: s.params });
  return { ...parsed, g: buildGenerated(parsed.spec, parsed.topology, s.id), T: placeAt(parsed.topology, p(s.at), s.rotationDeg, true) };
}

function record(id: string): { group: number; data: SpecRecord } | null {
  for (const g of modelStore.model.groups.values()) {
    const d = g.data as unknown as SpecRecord | undefined;
    if (g.kind === SYSTEM_SPEC_KIND && d?.spec?.id === id) return { group: g.id, data: d };
  }
  return null;
}

/** The spec placed in the model under `id`, if any. */
export function placedSpec(id: string): SystemSpec | null { return record(id)?.data.spec ?? null; }

const sameT = (a: Affine, b: Affine) => a.A.every((v, k) => Math.abs(v - b.A[k]!) < TOL) && a.t.every((v, k) => Math.abs(v - b.t[k]!) < TOL);

/** Takes out what a system placed: its members and the nodes it owns, never what was drawn by hand. */
function removeSystem(groupId: number, loads: readonly number[]): void {
  const d = generatedData(groupId);
  modelStore.removeLoads(loads.filter((id) => modelStore.loads.some((l) => (l.data as { id: number }).id === id)));
  for (const e of d?.elements ?? []) if (e && modelStore.elements.has(e.id)) modelStore.removeElement(e.id);
  for (const n of d?.nodes ?? []) if (n.owned && modelStore.nodes.has(n.id) && !inUse(n.id)) modelStore.removeNode(n.id);
  if (modelStore.model.groups.has(groupId)) modelStore.removeGroup(groupId);
}

function inUse(nodeId: number): boolean {
  for (const e of modelStore.elements.values()) if (e.nodeI === nodeId || e.nodeJ === nodeId) return true;
  return false;
}

function caseOf(type: 'D' | 'L'): number {
  const have = modelStore.model.loadCases.find((c) => c.type === type);
  return have ? have.id : modelStore.addLoadCase(type === 'D' ? 'Dead' : 'Live', type);
}

/** The generator's loads on the members and nodes they became in the model. */
function addLoads(b: Built, groupId: number): number[] {
  const d = generatedData(groupId);
  if (!d) return [];
  const elementAt = new Map(b.g.json.elements.map((e, k) => [e.id, d.elements[k]?.id]));
  const nodeAt = new Map(b.g.json.nodes.map((n, k) => [n.id, d.nodes[k]?.id]));
  const cases = new Map([[1, caseOf('D')], [2, caseOf('L')]]);
  const ids: number[] = [];
  for (const l of b.g.json.loads ?? []) {
    const data = l.data as Record<string, number>;
    const caseId = cases.get(data.caseId ?? 1) ?? data.caseId;
    if (l.type === 'distributed3d') {
      const el = elementAt.get(data.elementId!);
      if (el !== undefined) ids.push(modelStore.addDistributedLoad3D(el, data.qYI ?? 0, data.qYJ ?? 0, data.qZI ?? 0, data.qZJ ?? 0, undefined, undefined, caseId, { frame: 'global' }));
    } else if (l.type === 'nodal3d') {
      const n = nodeAt.get(data.nodeId!);
      if (n !== undefined) ids.push(modelStore.addNodalLoad3D(n, data.fx ?? 0, data.fy ?? 0, data.fz ?? 0, data.mx ?? 0, data.my ?? 0, data.mz ?? 0, caseId));
    }
  }
  return ids;
}

function nodeNear(at: { x: number; y: number; z: number }, tol = 0.01): number | null {
  let best: number | null = null, bestD = tol;
  for (const n of modelStore.nodes.values()) {
    const d = Math.hypot(n.x - at.x, n.y - at.y, (n.z ?? 0) - at.z);
    if (d <= bestD) { bestD = d; best = n.id; }
  }
  return best;
}

function nodeAt(at: { x: number; y: number; z: number }): number {
  return nodeNear(at) ?? modelStore.addNode(at.x, at.y, at.z);
}

function sectionFor(profile: string): number {
  const have = [...modelStore.sections.values()].find((s) => s.name === profile);
  if (have) return have.id;
  const p = findProfile(profile);
  if (!p) throw new AiActionError(`system spec: no profile ${profile} in the catalogue`);
  const { id: _, ...data } = candidateSection(p);
  return modelStore.addSection(data);
}

function steelId(): number {
  const have = [...modelStore.materials.values()].find((m) => (m.fy ?? 0) > 100 && (m.e ?? 0) > 150000);
  return have ? have.id : modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 235, fu: 370 } as never);
}

function addMember(m: LooseMember, spec: SystemSpec): number {
  const a = nodeAt(resolvePoint(m.from, spec)), b = nodeAt(resolvePoint(m.to, spec));
  const id = modelStore.addElement(a, b, m.type);
  modelStore.updateElement(id, { sectionId: sectionFor(m.profile), materialId: steelId() });
  return id;
}

function selected(sel: Selector, spec: SystemSpec, systems: SpecRecord['systems']): number[] {
  const d = systems[sel.system] ? generatedData(systems[sel.system]!.group) : null;
  if (!d) return [];
  const ids = d.elements.flatMap((e) => (e && modelStore.elements.has(e.id) && (!sel.role || e.role === sel.role) ? [e.id] : []));
  if (sel.all || !sel.near) return ids;
  const at = resolvePoint(sel.near, spec);
  const mid = (id: number) => {
    const e = modelStore.elements.get(id)!, a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
    return Math.hypot((a.x + b.x) / 2 - at.x, (a.y + b.y) / 2 - at.y, ((a.z ?? 0) + (b.z ?? 0)) / 2 - at.z);
  };
  const best = ids.reduce<number | null>((m, id) => (m === null || mid(id) < mid(m) ? id : m), null);
  return best === null ? [] : [best];
}

const ROLLER = (alongX: boolean) => ({ dofRestraints: { tx: !alongX, ty: alongX, tz: true, rx: false, ry: false, rz: false }, dofFrame: 'global' as const });

function modify(m: Modification, spec: SystemSpec, systems: SpecRecord['systems'], members: number[]): boolean {
  if (m.op === 'add') { members.push(addMember(m.member, spec)); return true; }
  if (m.op === 'support') {
    const at = resolvePoint(m.at, spec);
    const node = nodeNear(at);
    if (node === null) return false;
    const old = [...modelStore.supports.values()].find((s) => s.nodeId === node);
    if (m.type === 'free') { if (old) modelStore.removeSupport(old.id); return true; }
    if (m.type === 'fixed' || m.type === 'pinned') modelStore.addSupport(node, m.type === 'fixed' ? 'fixed3d' : 'pinned3d');
    else modelStore.addSupport(node, 'custom3d', undefined, ROLLER(m.type === 'rollerX'));
    return true;
  }
  const ids = selected(m.target, spec, systems);
  if (!ids.length) return false;
  if (m.op === 'remove') for (const id of ids) modelStore.removeElement(id);
  else { const sid = sectionFor(m.profile); for (const id of ids) modelStore.updateElement(id, { sectionId: sid }); }
  return true;
}

/**
 * Places a spec into the model as one undo step, beside whatever is drawn by hand. Applying a spec
 * with the same id again rebuilds each system where it stands (keeping the edits made on its
 * members), takes out the systems it no longer has, and applies its changes again.
 */
export function applySystemSpec(spec: SystemSpec): SystemApplyReport {
  const report: SystemApplyReport = { placed: [], regenerated: [], removed: [], members: 0, modifications: [], skipped: [] };
  modelStore.batch(() => {
    const before = record(spec.id);
    const prev = before?.data ?? { spec, systems: {}, members: [] };
    for (const id of prev.members) if (modelStore.elements.has(id)) modelStore.removeElement(id);
    const systems: SpecRecord['systems'] = {};
    for (const [id, was] of Object.entries(prev.systems)) {
      if (spec.systems.some((s) => s.id === id)) continue;
      removeSystem(was.group, was.loads);
      report.removed.push(id);
    }
    for (const s of spec.systems) {
      const b = build(s, spec);
      const meta: GeneratedMeta = { generator: b.spec.generator, params: b.spec.params as unknown as Record<string, unknown>, profiles: b.spec.profiles, gradeId: b.spec.gradeId, name: s.id };
      const roles = b.topology.members.map((m) => m.role);
      const was = prev.systems[s.id];
      const kept = was && generatedData(was.group) && sameT(was.transform, b.T);
      if (was) modelStore.removeLoads(was.loads.filter((id) => modelStore.loads.some((l) => (l.data as { id: number }).id === id)));
      let group: number;
      if (kept) {
        regenerate(was!.group, b.g, meta, roles);
        group = was!.group;
        report.regenerated.push(s.id);
      } else {
        if (was) removeSystem(was.group, []);
        group = insertGenerated(b.g, b.T, meta, roles).groupId;
        report.placed.push(s.id);
      }
      systems[s.id] = { group, loads: addLoads(b, group), transform: b.T };
    }
    const members = spec.members.map((m) => addMember(m, spec));
    for (const m of spec.modifications) (modify(m, spec, systems, members) ? report.modifications : report.skipped).push(m.id);
    report.members = members.length;
    const data = { spec, systems, members } as unknown as Record<string, unknown>;
    if (before) modelStore.setGroupData(before.group, data);
    else modelStore.addGroup(spec.id, SYSTEM_SPEC_KIND, {}, { origin: 'derived', data });
  });
  return report;
}
