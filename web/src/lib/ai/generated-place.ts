import { isSolidCircle } from '../section/solid-circle';
import { modelStore } from '../store/model.svelte';
import { familyOfMaterial } from '../model/building/typology-defaults';
import { applyGeneratedModel } from '../store/generator-apply';
import { GRAVITY_SELF_WEIGHT } from '../engine/analysis-settings';
import { buildGenerated, generatedName, roofPoints, topologyOf, type GeneratedSpec } from './capabilities/parametric';
import type { GeneratedModel } from '../engine/generators/emit';
import type { ProvenanceSource } from '../model/provenance';
import { resolveProfile } from '../engine/generators/profile-resolve';
import type { EndConnection } from '../engine/steel/tension-connection';
import type { ShedParams } from '../engine/generators/shed';
import { carriesRoof, type Topology } from '../engine/generators/truss-topology';
import { shedGeometry, shedLoadPlan } from './shed-loads';
import { footbridgeLoadPlan } from './footbridge-loads';
import { trussLoadPlan } from './truss-loads';
import { SITE_ROLES, type Site } from './site';
import { loadCodesAt } from './site/project-codes';
import type { ProjectRegulations } from '../codes/roles';
import { msg, type EngineMessage } from '../codes/message';
import { applyLoadPlan } from '../store/apply-load-plan';
import { regulationsStore } from '../store/regulations.svelte';
import { patchOwnDesignData } from '../store/design-data';
import { loadCodeFor } from '../codes/families';
import type { CombinationCode } from '../codes/families/load-codes';
import { DEFAULT_WIND_DYNAMICS } from '../engine/loads/wind-dynamics';
import { t, tp } from '../i18n';
import { craneCode, craneLoadsOf } from './capabilities/crane-input';
import { showGravityCases } from '../store/gravity-cases-view';
import { uiStore } from '../store/ui.svelte';
import { AiActionError } from './capabilities/limits';
import { PLANE_PROTOCOL } from './capabilities/protocol';
import { spaceSupportInPlane, type SpaceSupport } from '../geometry/plane-support';

/**
 * The connections a light welded truss has, declared so the CIRSOC 301 checks can run on a draft:
 * a rolled section joined by all its elements (D.3(1), Ae = Ag), a single angle by one leg with
 * longitudinal welds twice the leg long (D.3(2)(b)), and loaded through that leg as a web member of
 * a planar truss (E.5(a)). Stated on the draft as assumptions, and each member's to change.
 */
export function declareWeldedConnections(tubeJoints?: 'perimeter'): { threadedRods: number } {
  let threadedRods = 0;
  modelStore.bulkMutate(() => {
    for (const e of [...modelStore.elements.values()]) {
      const sec = modelStore.sections.get(e.sectionId), material = modelStore.materials.get(e.materialId);
      if (material && familyOfMaterial(material) === 'concrete') continue;
      // A tie («tensor») is a round bar threaded at its ends and held by a nut or a turnbuckle. Its
      // pretension is not declared: whether erection gives it one is the engineer's to say (D.1).
      if (sec && isSolidCircle(sec as never)) {
        const end: EndConnection = { kind: 'threaded' };
        modelStore.updateElement(e.id, { tensionConnection: { i: end, j: end } });
        threadedRods++;
        continue;
      }
      if (tubeJoints && (sec?.shape === 'RHS' || sec?.shape === 'CHS')) {
        const end: EndConnection = { kind: 'welded', connected: 'all', weld: 'perimeter' };
        modelStore.updateElement(e.id, { tensionConnection: { i: end, j: end } });
        continue;
      }
      const angle = !!sec && resolveProfile(sec.name)?.family === 'L';
      if (angle) {
        const legMm = Math.round((sec!.h ?? 0.05) * 1000);
        const end: EndConnection = { kind: 'welded', connected: 'legH', weld: 'longitudinal', lengthMm: Math.max(80, Math.round((2 * legMm) / 10) * 10) };
        modelStore.updateElement(e.id, { tensionConnection: { i: end, j: end }, angleCompression: { endCondition: 'e5aLong' } });
      } else {
        const end: EndConnection = { kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' };
        modelStore.updateElement(e.id, { tensionConnection: { i: end, j: end } });
      }
    }
  });
  return { threadedRods };
}

/**
 * The two diagonals of a braced panel joined where they cross, as they are detailed: the one in
 * tension is held there, so its slenderness (D.1) is read over half its length. Only in pairs that
 * do cross, at one midpoint.
 */
export function holdCrossedBraces(): void {
  const mid = (e: { nodeI: number; nodeJ: number }) => {
    const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
    return `${((a.x + b.x) / 2).toFixed(3)}:${((a.y + b.y) / 2).toFixed(3)}:${(((a.z ?? 0) + (b.z ?? 0)) / 2).toFixed(3)}`;
  };
  const byMid = new Map<string, number[]>();
  for (const e of modelStore.elements.values()) {
    if (e.behaviour !== 'tensionOnly') continue;
    const k = mid(e);
    (byMid.get(k) ?? byMid.set(k, []).get(k)!).push(e.id);
  }
  modelStore.bulkMutate(() => {
    for (const ids of byMid.values()) {
      if (ids.length !== 2) continue;
      for (const id of ids) modelStore.updateElement(id, { kStrong: 0.5, kWeak: 0.5 });
    }
  });
}

const SOURCE: Record<string, ProvenanceSource> = { shed: 'generator-shed', truss: 'generator-truss' };

/** How much a purlin may deflect, normal to the roof, under the service loads (L/200). */
export const PURLIN_DEFLECTION_N = 200;

/**
 * A purlin's deflection read normal to the roof, at L/200: across the roof its sag rod holds it,
 * which the analysis does not model, and the deflection there would govern a sag-rodded purlin it
 * does not govern. `roles` is the generator's, in the order the members were created.
 */
function purlinDeflectionRule(roles: readonly string[]): void {
  const ids = [...modelStore.elements.keys()].sort((a, b) => a - b);
  const purlins = ids.filter((_, k) => roles[k] === 'purlin');
  if (!purlins.length) return;
  const rules = modelStore.model.deflectionLimits?.rules ?? [];
  const id = Math.max(0, ...rules.map((r) => r.id)) + 1;
  modelStore.setDeflectionLimits({ rules: [...rules, { id, scope: { kind: 'members', ids: purlins }, n: PURLIN_DEFLECTION_N, direction: 'localZ' }] });
}

/** The basis code a generated structure's loads are combined by, or null when the project binds none ready to: nothing stands in for it. */
export function generatedLoadCodes(): CombinationCode | null {
  const bound = loadCodeFor(regulationsStore.roles.basis.adapterId);
  return bound?.role === 'basis' && regulationsStore.usable('basis') ? (bound as CombinationCode) : null;
}

/** What a project designs to, which replacing its model keeps: the regulations bound to it, the steel sheet's code and settings, the foreign codes, the editions. */
function projectChoices(): () => void {
  const d = modelStore.model.designData;
  const steelSheets = d?.steelSheets, foreignCodes = d?.foreignCodes;
  const { codeSettings, regulations } = modelStore.model;
  return () => {
    if (steelSheets || foreignCodes) patchOwnDesignData({ ...(steelSheets ? { steelSheets } : {}), ...(foreignCodes ? { foreignCodes } : {}) });
    if (codeSettings) modelStore.model.codeSettings = codeSettings;
    if (regulations) modelStore.model.regulations = regulations;
  };
}

/**
 * The site on the project's roles, as the load generator saves them, so it opens on the values these
 * loads came from: every code its own input, and CIRSOC 102 and INPRES-CIRSOC 103 the settings of
 * their own dialogs. A role left unbound takes the family's code when the site gives it something.
 */
function recordSite(site: Site, regulations: ProjectRegulations, codeInputs: Readonly<Record<string, unknown>>, roofSlopeDeg: number): void {
  for (const role of SITE_ROLES) {
    const id = regulations[role]?.adapterId;
    const read = id ? codeInputs[id] as Record<string, unknown> | undefined : undefined;
    if (!id || (!read && role !== 'wind')) continue;
    if (!regulationsStore.bound(role)) {
      if (role !== 'seismic' || Number(read?.zone ?? 1) === 0) continue;
      regulationsStore.requestChange(role, id);
      regulationsStore.applyPending('loadRegulation');
    }
    const own = SETTINGS[id]?.(read ?? {}, site, Math.round(roofSlopeDeg * 10) / 10);
    regulationsStore.configureRole(role, own ?? { codeInput: read }, true);
  }
}

type Read = Readonly<Record<string, unknown>>;
const SETTINGS: Readonly<Record<string, (read: Read, site: Site, roofSlopeDeg: number) => Record<string, unknown>>> = {
  'cirsoc102-2025': (read, site, roofSlopeDeg) => ({
    ...read, enclosure: site.enclosure, kzt: 1, kztSurveyed: false, roofSlopeDeg, dynamics: { ...DEFAULT_WIND_DYNAMICS, n1Source: 'declaredRigid' },
  }),
  'inpres103-2018': (read) => ({
    ...read, systemKey: 'steel_moment_ordinary', periodSystem: 'steelMomentFrame', regularity: 'regular', occupancy: 'exceptional', elastic: false,
  }),
  'cirsoc104-2005': (read) => ({ pg: read.pg }),
};

function craneOf(p: ShedParams, basis: CombinationCode): Pick<Parameters<typeof shedLoadPlan>[0], 'crane' | 'craneSpans' | 'craneLayout'> {
  const loads = craneLoadsOf(p.crane);
  if (!loads || !p.crane) return {};
  const crane = { ...loads, code: craneCode(basis, loads) };
  return { crane, ...(p.crane.inSpans ? { craneSpans: p.crane.inSpans } : {}), craneLayout: { spanM: p.spanM, railHeightM: p.crane.railHeightM } };
}

/** What a draft says of its loads beside its values: the actions no code could give, and what was taken in place of a datum nobody gave. */
export interface PlacedNotes { leftOut: EngineMessage[]; toCheck: EngineMessage[] }
const TO_CHECK = new Set(['ai.crane.classAssumed', 'ai.crane.handAssumed', 'ai.crane.loadsReference', 'ai.truss.suctionGiven']);

function placeShedLoads(spec: GeneratedSpec, topology: Topology, basis: CombinationCode): PlacedNotes {
  const ids = [...modelStore.elements.keys()].sort((a, b) => a - b);
  // The braces `designedAsBuilt` adds come after the generator's members.
  const roles = new Map(ids.map((id, k) => [id, carriesRoof(topology.members[k]) ? 'purlin' : topology.members[k]?.role ?? 'bracing']));
  const model = { nodes: modelStore.nodes, elements: modelStore.elements, sections: modelStore.sections, materials: modelStore.materials };
  const roleOf = (id: number) => roles.get(id);
  const clearHeight = (spec.params as ShedParams).clearHeightM;
  const codes = loadCodesAt(regulationsStore.roles, spec.site ?? undefined);
  const plan = shedLoadPlan({
    model: model as never, roleOf, clearHeight,
    dead: spec.deadLoad ?? 0, live: spec.liveLoad ?? 0, ...(spec.site ? { site: spec.site } : {}), codes,
    ...craneOf(spec.params as ShedParams, basis),
  });
  const recorded = { ...plan, assumptions: [...plan.assumptions, ...plan.unsupportedKeys] };
  const refused = applyLoadPlan(recorded, { clearExisting: true, bothSenses: true, nameOf: (k, p) => tp(k, p) });
  if (refused) throw new Error(`shed loads refused: ${refused.key}`);
  if (spec.site) recordSite(spec.site, codes.regulations, plan.codeInputs, shedGeometry(model as never, roleOf, clearHeight).slopeDeg);
  return { leftOut: plan.unsupportedKeys, toCheck: plan.assumptions.filter((m) => TO_CHECK.has(m.key)) };
}

/** A footbridge's deck and pedestrian loads on its floor beams, combined by the basis code. */
function placeFootbridgeLoads(spec: GeneratedSpec, topology: Topology, basis: CombinationCode): void {
  const ids = [...modelStore.elements.keys()].sort((a, b) => a - b);
  const beams = ids.filter((_, k) => topology.members[k]?.role === 'beam').map((id) => modelStore.elements.get(id)!);
  const plan = footbridgeLoadPlan({ nodes: modelStore.nodes, beams, dead: spec.deadLoad ?? 0, live: spec.liveLoad ?? 0, basis, codeInputs: loadCodesAt(regulationsStore.roles, undefined).codeInputs });
  const refused = applyLoadPlan(plan, { clearExisting: true, bothSenses: true, nameOf: (k, p) => tp(k, p) });
  if (refused) throw new Error(`footbridge loads refused: ${refused.key}`);
}

/** A lone truss's roof loads and given suction on its panel points, combined by the basis code. */
function placeTrussLoads(spec: GeneratedSpec, topology: Topology, built: GeneratedModel, basis: CombinationCode): PlacedNotes {
  const plan = trussLoadPlan({ points: roofPoints(built, topology, spec), dead: spec.deadLoad ?? 0, live: spec.liveLoad ?? 0, suction: spec.suctionKnM2 ?? 0, basis, codeInputs: loadCodesAt(regulationsStore.roles, undefined).codeInputs });
  const refused = applyLoadPlan(plan, { clearExisting: true, bothSenses: true, nameOf: (k, p) => tp(k, p) });
  if (refused) throw new Error(`truss loads refused: ${refused.key}`);
  return { leftOut: [], toCheck: plan.assumptions.filter((m) => TO_CHECK.has(m.key)) };
}

/**
 * Replace the model with the generated structure and its roof loads, self-weight in the dead case,
 * in one undo step. Answers the material it was given and the generator's assumptions (i18n keys).
 */
/** The case the drafted roof loads were written to, typed and named as the roof live load it is. */
function roofLiveCase(): void {
  const live = modelStore.model.loadCases.find((c) => c.type === 'L' && modelStore.model.loads.some((l) => (l.data as { caseId?: number }).caseId === c.id));
  if (!live) return;
  modelStore.updateLoadCaseType(live.id, 'Lr');
  modelStore.updateLoadCase(live.id, t('autoLoad.roofLiveCase'));
}

/**
 * A generated truss written as a plane model, x across and y up, for a plane workspace: its
 * nodes without the depth they do not have, the supports by what they hold in its plane, and its
 * loads as plane ones. Null when it does not lie in the X–Z plane or carries what a plane cannot.
 */
export function planeTruss<T extends { nodes: unknown[]; supports: unknown[]; loads: unknown[] }>(json: T): T | null {
  type Row = Record<string, unknown>;
  const nodes = json.nodes as Row[];
  if (nodes.some((n) => Math.abs(Number(n.y ?? 0)) > 1e-9)) return null;
  const supports: Row[] = [];
  for (const s of json.supports as Row[]) {
    const kind = spaceSupportInPlane('xz', s as unknown as SpaceSupport);
    if (!kind) return null;
    if (kind !== 'none') supports.push({ id: s.id, nodeId: s.nodeId, type: kind });
  }
  const loads: Row[] = [];
  for (const l of json.loads as Array<{ type: string; data: Row }>) {
    const d = l.data;
    if (l.type !== 'nodal3d' || [d.fy, d.mx, d.my, d.mz].some((v) => Number(v ?? 0) !== 0)) return null;
    loads.push({ type: 'nodal', data: { ...(d.id !== undefined ? { id: d.id } : {}), nodeId: d.nodeId, fx: d.fx ?? 0, fz: d.fz ?? 0, my: 0, ...(d.caseId !== undefined ? { caseId: d.caseId } : {}) } });
  }
  return { ...json, nodes: nodes.map((n) => ({ id: n.id, x: n.x, y: n.z ?? 0 })), supports, loads };
}

export function placeGenerated(spec: GeneratedSpec, atIso: string): { material: string; assumptionKeys: string[]; notes: PlacedNotes } {
  const topology = topologyOf(spec);
  const built = buildGenerated(spec, topology, generatedName(spec));
  // The code's loads, their combinations and a self-weight per case are PRO's: Basic solves the
  // drafted gravity loads with its own self-weight.
  const pro = uiStore.analysisMode === 'pro';
  const shedLoads = pro && spec.generator === 'shed' && spec.deadLoad !== null && topology.members.some(carriesRoof);
  const footbridgeLoads = pro && spec.generator === 'footbridge' && spec.deadLoad !== null;
  const trussLoads = pro && spec.generator === 'truss' && spec.deadLoad !== null && (spec.suctionKnM2 !== undefined || !!spec.secondOrder);
  const byCode = shedLoads || footbridgeLoads || trussLoads;
  const drafted = byCode ? { ...built, json: { ...built.json, loads: [] } } : built;
  const inPlane = !uiStore.is3DWorkspace && spec.generator === 'truss';
  const flat = inPlane ? planeTruss(drafted.json) : drafted.json;
  if (!flat) throw new AiActionError(t('ai.err.spaceInPlane'));
  const g = { ...drafted, json: flat };
  const basis = byCode ? generatedLoadCodes() : null;
  let notes: PlacedNotes = { leftOut: byCode && !basis ? [msg('ai.codes.noBasis')] : [], toCheck: [] };
  const keep = projectChoices();
  let assumptionKeys: string[] = [];
  modelStore.batch(() => {
    applyGeneratedModel(g, { source: SOURCE[spec.generator] ?? 'generator-structure', atIso, params: { generator: spec.generator, ...spec.params } });
    if (inPlane) uiStore.drawPlane2D = PLANE_PROTOCOL;
    keep();
    const rods = declareWeldedConnections(spec.tubeJoints).threadedRods;
    holdCrossedBraces();
    purlinDeflectionRule(topology.members.map((m) => m.role));
    if (shedLoads && basis) notes = placeShedLoads(spec, topology, basis);
    if (footbridgeLoads && basis) placeFootbridgeLoads(spec, topology, basis);
    if (trussLoads && basis) notes = placeTrussLoads(spec, topology, built, basis);
    // A roof's live load drafted straight onto the default live case is the roof's: typed Lr, as the shed's is.
    if (!byCode && spec.liveLoad !== null && (spec.generator === 'truss' || spec.generator === 'shed')) roofLiveCase();
    assumptionKeys = [...g.assumptions, ...(rods ? ['generator.assume.tieRodsThreaded'] : []), ...(spec.tubeJoints ? ['knowledge.tubeJoints'] : [])];
    if (modelStore.model.provenance) modelStore.model.provenance = { ...modelStore.model.provenance, assumptions: [...assumptionKeys] };
    showGravityCases();
    const dead = modelStore.model.loadCases.find((c) => c.type === 'D')?.id;
    if (spec.deadLoad !== null && pro && modelStore.analysis?.selfWeight === undefined && dead !== undefined) {
      modelStore.adoptAnalysis({ selfWeight: [{ caseId: dead, ...GRAVITY_SELF_WEIGHT }] });
    }
    if (pro && spec.secondOrder) modelStore.adoptAnalysis({ perCombination: 'pdelta' });
    if (spec.deadLoad !== null && !pro) {
      uiStore.includeSelfWeight = true;
      uiStore.selfWeightCaseId = null;
    }
  });
  return { material: g.json.materials[0]?.name as string ?? '', assumptionKeys, notes };
}
