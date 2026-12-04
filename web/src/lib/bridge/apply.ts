/**
 * The bridge in the project: the generated model written into the model store as ordinary
 * nodes, members, sections, supports, load cases and loads, in one undo step, and a `bridge`
 * group that holds them, the spec and the map from the plan's keys to the model's ids. Applying
 * again replaces what the last application wrote; members drawn by hand stay.
 */
import { modelStore } from '../store/model.svelte';
import type { GroupMembers } from '../store/model.svelte';
import { generateBridge, type BridgePlan, type CaseKey, type DesignLine, type Station } from './generate';
import type { BridgeSpec } from './spec';
import type { SelfWeightLoad } from '../engine/analysis-settings';
import { t } from '../i18n';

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
  modelStore.batch(() => {
    const old = bridgeGroup();
    const previous = (old?.data as unknown as BridgeData | undefined)?.map;
    const kept = previous ? removePrevious(previous) : new Map<string, number>();
    map = write(plan, names, kept);
    const members: GroupMembers = { elements: map.elements, nodes: map.nodes };
    const data = { spec, map } as unknown as Record<string, unknown>;
    let groupId = old?.id;
    if (old) { modelStore.setGroupMembers(old.id, members); modelStore.setGroupData(old.id, data); }
    else groupId = modelStore.addGroup(groupName, BRIDGE_GROUP_KIND, members, { origin: 'derived', data });
    modelStore.setAnalysis({ selfWeight: selfWeightWithout(new Set(map.elements), groupId) });
  });
  return map;
}

const at = (x: number, y: number, z: number) => `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;

/**
 * The project's self-weight rules with the bridge left out, since its dead load cases carry its
 * weight: a rule over every member names the others instead, and the shells through a group.
 */
function selfWeightWithout(bridge: Set<number>, groupId: number | undefined): SelfWeightLoad[] {
  const rules = modelStore.analysis?.selfWeight ?? [];
  const others = [...modelStore.elements.keys()].filter((id) => !bridge.has(id));
  const plates = [...modelStore.plates.keys()], quads = [...modelStore.quads.keys()];
  let shells: number | undefined;
  const shellGroup = () => (shells ??= modelStore.addGroup(t('selfWeight.caseName'), 'selection', { plates, quads }, { origin: 'derived' }));
  return rules.flatMap((r): SelfWeightLoad[] => {
    if (r.groupId !== undefined) return r.groupId === groupId ? [] : [r];
    if (r.elements !== undefined) {
      const elements = r.elements.filter((id) => !bridge.has(id));
      return elements.length > 0 ? [{ ...r, elements }] : [];
    }
    const { elements: _e, groupId: _g, ...rest } = r;
    return [
      ...(others.length > 0 ? [{ ...rest, elements: others }] : []),
      ...(plates.length + quads.length > 0 ? [{ ...rest, groupId: shellGroup() }] : []),
    ];
  });
}

/** Delete what the last application wrote, keeping the nodes members drawn by hand still use; those are returned by position. */
function removePrevious(map: BridgeMap): Map<string, number> {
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
  for (const s of [...modelStore.supports.values()]) if ([...kept.values()].includes(s.nodeId)) modelStore.removeSupport(s.id);
  modelStore.deleteEntities({ elements: map.elements.filter((id) => modelStore.elements.has(id)), nodes: map.nodes.filter((id) => modelStore.nodes.has(id) && !shared.has(id)) });
  for (const id of Object.values(map.cases)) if (id !== undefined && modelStore.model.loadCases.some((c) => c.id === id)) modelStore.removeLoadCase(id);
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
  };
}
