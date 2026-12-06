/**
 * The bridge in the project: the generated model written into the model store as ordinary
 * nodes, members, sections, supports, load cases and loads, in one undo step, and a `bridge`
 * group that holds them, the spec and the map from the plan's keys to the model's ids. Applying
 * again replaces what the last application wrote; members drawn by hand stay.
 */
import { modelStore } from '../store/model.svelte';
import type { GroupMembers } from '../store/model.svelte';
import { generateBridge, type BridgePlan, type CaseKey, type DesignLine, type Station } from './generate';
import { girderEnd, type BridgeSpec, type PrestressSpec } from './spec';
import { PRESTRESSED_KIND, defaultPrestressedBeam, type CaseRole, type PrestressedBeam } from '../prestressed/beam';
import type { SelfWeightLoad } from '../engine/analysis-settings';

export const BRIDGE_GROUP_KIND = 'bridge';

export interface IdStation extends Omit<Station, 'node' | 'member' | 'deck'> { node: number; member: number; deck?: number }
export interface IdLine extends Omit<DesignLine, 'stations'> { stations: IdStation[] }

/** What the analysis needs of the generated model, by the model's ids. */
export interface BridgeMap {
  cases: Partial<Record<CaseKey, number>>;
  erected: number[];
  elements: number[];
  nodes: number[];
  sections: number[];
  materials: number[];
  deck: Array<{ t: number; nodes: number[]; s: number[] }>;
  lines: IdLine[];
  bearings: Array<{ support: number; line: number; member: number }>;
  supportS: number[];
  /** The substructure's members and the diaphragms, by what they are and where; absent in a bridge written before them. */
  parts?: Array<{ role: 'cap' | 'column' | 'diaphragm'; member: number; support?: number; span?: number; gap?: number }>;
}

export interface BridgeData { spec: BridgeSpec; map: BridgeMap }

export function bridgeGroup() {
  for (const g of modelStore.model.groups.values()) if (g.kind === BRIDGE_GROUP_KIND) return g;
  return null;
}

export function bridgeData(): BridgeData | null {
  const g = bridgeGroup();
  const data = g?.data as unknown as BridgeData | undefined;
  return data?.spec && data.map ? data : null;
}

/** The model's members and nodes the map names that are no longer in it: the bridge was edited by hand. */
export function missingFromModel(map: BridgeMap): { elements: number; nodes: number } {
  return {
    elements: map.elements.filter((id) => !modelStore.elements.has(id)).length,
    nodes: map.nodes.filter((id) => !modelStore.nodes.has(id)).length,
  };
}

export type CaseNames = Record<CaseKey, string>;

/** Write the bridge into the model, replacing the one applied before. */
export function applyBridge(spec: BridgeSpec, names: CaseNames, groupName: string): BridgeMap {
  const plan = generateBridge(spec);
  let map!: BridgeMap;
  modelStore.bulkMutate(() => {
    const old = bridgeGroup();
    const previous = (old?.data as unknown as BridgeData | undefined)?.map;
    const own = removeGirders(spec);
    const kept = previous ? removePrevious(previous, old?.id) : new Map<string, number>();
    map = write(plan, names, kept);
    writeGirders(spec, map, groupName, own);
    const members: GroupMembers = { elements: map.elements, nodes: map.nodes };
    const data = { spec, map } as unknown as Record<string, unknown>;
    let groupId = old?.id;
    if (old) { modelStore.setGroupMembers(old.id, members); modelStore.setGroupData(old.id, data); }
    else groupId = modelStore.addGroup(groupName, BRIDGE_GROUP_KIND, members, { origin: 'derived', data });
    modelStore.setAnalysis({ selfWeight: selfWeightWithout(new Set(map.elements), groupId) });
  });
  return map;
}

const ROLE: Partial<Record<CaseKey, CaseRole>> = { DC1: 'girder', DC2: 'slab', DC3: 'superimposed', DW: 'wearing', PS: 'none', PSLT: 'none', TU: 'none', BR: 'none' };

/** Take out the prestressed girders the last application wrote, returning the strands changed on any of them by `line:span`. */
function removeGirders(spec: BridgeSpec): Map<string, PrestressSpec> {
  const own = new Map<string, PrestressSpec>();
  for (const g of [...modelStore.model.groups.values()]) {
    if (g.kind !== PRESTRESSED_KIND) continue;
    const b = g.data as unknown as PrestressedBeam | undefined;
    if (!b?.bridge) continue;
    const same = (b.bridge.of === undefined || b.bridge.of === spec.deck.girderCount) && (b.bridge.spans === undefined || b.bridge.spans === spec.spans.length);
    if (b.bridge.ownStrands && same) own.set(`${b.bridge.line}:${b.bridge.span}`, structuredClone(b.prestress));
    modelStore.removeGroup(g.id);
  }
  return own;
}

/**
 * Each precast girder over each span as a prestressed girder of the model, so it is listed,
 * edited and exported as one drawn by hand is, and its members stay its own when split or
 * renumbered.
 */
function writeGirders(spec: BridgeSpec, map: BridgeMap, bridgeName: string, own: Map<string, PrestressSpec>): void {
  if (spec.deck.type !== 'girders') return;
  const roles: Record<string, CaseRole> = {};
  for (const [k, id] of Object.entries(map.cases)) if (id !== undefined) roles[String(id)] = ROLE[k as CaseKey] ?? 'none';
  const d = spec.deck, end = girderEnd(spec.design);
  map.lines.forEach((line, li) => {
    if (line.kind !== 'girder') return;
    spec.spans.forEach((_, k) => {
      const members = [...new Set(line.stations.filter((s) => s.span === k).map((s) => s.member))];
      if (members.length === 0) return;
      const simple = (j: number) => j === 0 || j === spec.spans.length || !spec.supports[j]!.continuous;
      const strands = own.get(`${li}:${k}`);
      const beam: PrestressedBeam = {
        ...defaultPrestressedBeam(),
        code: spec.code, girderType: d.girderType, custom: structuredClone(d.custom),
        fc: d.fcGirder, fci: d.fciGirder, fcDeck: d.fcDeck, slabWidth: line.width, slab: d.slab, haunch: d.haunch,
        prestress: structuredClone(strands ?? spec.prestress),
        design: { ...structuredClone(spec.design), endOverhang: end.overhang, bearingLength: end.bearing, endSteel: end.steel },
        roles, simpleStart: simple(k), simpleEnd: simple(k + 1),
        bridge: { line: li, span: k, of: d.girderCount, spans: spec.spans.length, ...(strands ? { ownStrands: true } : {}) },
      };
      modelStore.addGroup(`${bridgeName} G${li + 1}-S${k + 1}`, PRESTRESSED_KIND, { elements: members }, { origin: 'derived', data: beam as unknown as Record<string, unknown> });
    });
  });
}

/** The strands of girder `line` over `span` when they were changed on it, not taken from the spec. */
export function ownStrands(line: number, span: number): PrestressSpec | undefined {
  for (const g of modelStore.model.groups.values()) {
    if (g.kind !== PRESTRESSED_KIND) continue;
    const b = g.data as unknown as PrestressedBeam | undefined;
    if (b?.bridge?.ownStrands && b.bridge.line === line && b.bridge.span === span) return b.prestress;
  }
  return undefined;
}

const at = (x: number, y: number, z: number) => `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;

/**
 * The project's self-weight rules with the bridge left out, since its dead load cases carry its
 * weight: a rule over everything leaves out the bridge's group, so members drawn later still get
 * their weight; a rule naming members drops the bridge's.
 */
function selfWeightWithout(bridge: Set<number>, groupId: number | undefined): SelfWeightLoad[] {
  const rules = modelStore.analysis?.selfWeight ?? [];
  return rules.flatMap((r): SelfWeightLoad[] => {
    if (r.groupId !== undefined) return r.groupId === groupId ? [] : [r];
    if (r.elements !== undefined) {
      const elements = r.elements.filter((id) => !bridge.has(id));
      return elements.length > 0 ? [{ ...r, elements }] : [];
    }
    return [groupId === undefined ? r : { ...r, exceptGroupId: groupId }];
  });
}

/**
 * Delete what the last application wrote, keeping the nodes members drawn by hand still use; those are returned by position.
 * The cases go first, taking their loads in one pass, and the group is emptied before its members
 * are deleted: each deletion scans every load and every group's list, so in the other order the
 * time grows with the square of the bridge.
 */
function removePrevious(map: BridgeMap, groupId: number | undefined): Map<string, number> {
  for (const id of Object.values(map.cases)) if (id !== undefined && modelStore.model.loadCases.some((c) => c.id === id)) modelStore.removeLoadCase(id);
  if (groupId !== undefined) modelStore.setGroupMembers(groupId, { elements: [], nodes: [] });
  const own = new Set(map.elements);
  const shared = new Set<number>();
  for (const [id, e] of modelStore.elements) if (!own.has(id)) { shared.add(e.nodeI); shared.add(e.nodeJ); }
  for (const q of modelStore.quads.values()) for (const n of q.nodes) shared.add(n);
  for (const p of modelStore.plates.values()) for (const n of p.nodes) shared.add(n);
  const kept = new Map<string, number>();
  for (const id of map.nodes) {
    const n = modelStore.nodes.get(id);
    if (n && shared.has(id)) kept.set(at(n.x, n.y, n.z ?? 0), id);
  }
  const keptIds = new Set(kept.values());
  for (const s of [...modelStore.supports.values()]) if (keptIds.has(s.nodeId)) modelStore.removeSupport(s.id);
  modelStore.deleteEntities({ elements: map.elements.filter((id) => modelStore.elements.has(id)) });
  modelStore.deleteEntities({ nodes: map.nodes.filter((id) => modelStore.nodes.has(id) && !shared.has(id)) });
  const used = new Set([...modelStore.elements.values()].map((e) => e.sectionId));
  for (const id of map.sections) if (!used.has(id)) modelStore.removeSection(id);
  const usedM = new Set([...modelStore.elements.values()].map((e) => e.materialId));
  for (const id of map.materials) if (!usedM.has(id)) modelStore.removeMaterial(id);
  return kept;
}

function write(plan: BridgePlan, names: CaseNames, kept: Map<string, number>): BridgeMap {
  const mat = new Map<string, number>(), sec = new Map<string, number>(), node = new Map<string, number>(), el = new Map<string, number>();
  for (const m of plan.materials) {
    mat.set(m.key, modelStore.addMaterial({ name: m.name, e: m.e, nu: 0.2, rho: m.rho, ...(m.fc ? { fc: m.fc } : {}), ...(m.alpha ? { alpha: m.alpha } : {}) } as never));
  }
  for (const s of plan.sections) {
    const p = s.props;
    sec.set(s.key, modelStore.addSection({
      name: s.name, a: p.a, iy: p.ix, iz: p.iy, j: p.j,
      ...(s.polygon ? { polygon: s.polygon, ...(s.holes ? { holes: s.holes } : {}) } : { declared: true }),
      ...(s.b !== undefined ? { b: s.b, h: p.h, shape: 'rect' as const } : {}),
    }));
  }
  for (const n of plan.nodes) node.set(n.key, kept.get(at(n.x, n.y, n.z)) ?? modelStore.addNode(n.x, n.y, n.z));
  const id = (k: string) => node.get(k)!;
  for (const e of plan.elements) {
    const eid = modelStore.addElement(id(e.i), id(e.j), e.type);
    el.set(e.key, eid);
    modelStore.updateElement(eid, {
      materialId: mat.get(e.material)!, sectionId: sec.get(e.section)!,
      ...(e.releaseJ ? { releaseJ: { my: true, mz: true, t: true } } : {}),
      ...(e.localY ? { localYx: e.localY[0], localYy: e.localY[1], localYz: e.localY[2] } : {}),
    });
  }
  for (const s of plan.supports) {
    modelStore.addSupportEntry({ nodeId: id(s.node), type: 'fixed', dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: true, rz: true } });
  }
  const cases: Partial<Record<CaseKey, number>> = {};
  const TYPE: Record<CaseKey, string> = { DC1: 'D', DC2: 'D', DC3: 'D', DW: 'D', PS: 'D', PSLT: 'D', TU: 'T', BR: 'L' };
  for (const k of ['DC1', 'DC2', 'DC3', 'DW', 'PS', 'PSLT', 'TU', 'BR'] as CaseKey[]) {
    if (['DC1', 'DC2', 'DC3', 'DW'].includes(k) || plan.loads.some((l) => l.case === k)) cases[k] = modelStore.addLoadCase(names[k], TYPE[k]);
  }
  for (const l of plan.loads) {
    const c = cases[l.case];
    if (l.element && l.dt !== undefined) modelStore.addThermalLoad(el.get(l.element)!, l.dt, 0, c);
    else if (l.element) modelStore.addDistributedLoad3D(el.get(l.element)!, 0, 0, -l.q, -l.q, undefined, undefined, c, { frame: 'global' });
    else if (l.node && l.wrench) modelStore.addNodalLoad3D(id(l.node), l.wrench.f[0], l.wrench.f[1], l.wrench.f[2], l.wrench.m[0], l.wrench.m[1], l.wrench.m[2], c);
    else if (l.node) modelStore.addNodalLoad3D(id(l.node), 0, 0, -l.q, 0, 0, 0, c);
  }
  const lines: IdLine[] = plan.lines.map((ln) => ({
    ...ln,
    stations: ln.stations.map(({ node, member, deck, ...rest }) => ({ ...rest, node: id(node), member: el.get(member)!, ...(deck ? { deck: el.get(deck)! } : {}) })),
  }));
  return {
    cases,
    erected: plan.erected.map((k) => el.get(k)!),
    elements: [...el.values()],
    nodes: [...node.values()],
    sections: [...sec.values()],
    materials: [...mat.values()],
    deck: plan.deck.map((c) => ({ t: c.t, nodes: c.nodes.map(id), s: c.s })),
    lines,
    bearings: plan.bearings.map((b) => ({ support: b.support, line: b.line, member: el.get(b.member)! })),
    supportS: plan.supportS,
    parts: plan.elements.filter((e) => e.role === 'cap' || e.role === 'column' || e.role === 'diaphragm').map((e) => ({
      role: e.role as 'cap' | 'column' | 'diaphragm', member: el.get(e.key)!, ...(e.at ?? {}),
    })),
  };
}
