import { requireMaterialCoefficients } from '../engine/model-input-numbers';
/**
 * Load a JSON fixture into the model store via the ExampleAPI.
 *
 * This is the single source of truth for example model loading.
 * Both the app (via ExampleAPI) and tests (via buildSolverInput3D) can
 * consume the same JSON files, eliminating mock divergence.
 */

import { canonicalizeModelAliases } from '../model/canonical-aliases';
import { generateCombinations } from '../codes/cirsoc101/combinations';
import { withOrigin } from '../codes/families';
import { CIRSOC101_BASIS } from '../codes/families/cirsoc';
import { expandCombinations, modelCombinationCases, presentSymbols, type CombinationCase } from '../engine/loads/combination-cases';
import { tp } from '../i18n';
import { ModelInputError, requireLoadCollection, requireLoadInput } from '../engine/model-input-numbers';
import { fixtureRows, migrateModelConstraints, requireCombinationInput, requireStructureInput } from '../engine/model-input-numbers';
import { LOAD_TARGET, STEEL_CHECK_FIELDS, type Load } from '../store/model.svelte';
import { remapSupportElement } from '../model/support-types';
import { selfWeightScope } from '../engine/self-weight';

export interface JSONModel {
  name: string;
  materials: Array<{ id: number; [k: string]: unknown }>;
  sections: Array<{ id: number; [k: string]: unknown }>;
  nodes: Array<{ id: number; x: number; y: number; z: number; name?: string }>;
  elements: Array<{
    id: number;
    /** The user's name for the member, beside its number. */
    name?: string;
    type: 'frame' | 'truss';
    nodeI: number;
    nodeJ: number;
    materialId: number;
    sectionId: number;
    hingeStart?: boolean;
    hingeEnd?: boolean;
    behaviour?: import('../engine/member-behaviour').MemberBehaviour;
    /** Where each flange is held against lateral-torsional buckling (a purlin's top flange by the sheeting). */
    bracing?: import('../engine/steel/flange-bracing').SteelBracing;
    /**
     * Per-axis end releases, for a space model: `hingeStart`/`hingeEnd` are a
     * plane frame's hinge (the in-plane moment) and cannot say which axis a 3D
     * hinge frees — an arch hinge turns about the axis normal to its plane, My
     * for an arch in XZ.
     */
    releaseI?: { my?: boolean; mz?: boolean; t?: boolean };
    releaseJ?: { my?: boolean; mz?: boolean; t?: boolean };
    /** Analytical member offset (PR [7] eccentric framing). */
    offset?: Record<string, unknown>;
    seat?: { toward: [number, number, number] };
    place?: import('../model/element-3d-metadata').MemberPlace;
    /**
     * Roll of the profile about the member axis, degrees.
     *
     * Per ELEMENT rather than per section, because members that share a section do not
     * share an orientation — every purlin on a pitched roof uses one profile and each is
     * rolled by its own slope. Carried the same way `offset` is: set on the created
     * element, since the `FixtureLoader` surface has no setter for it.
     */
    rollAngle?: number;
    /** A member of variable section: the section at end J, by the same ids as `sectionId`. */
    variableSection?: { sectionJ: number; segments?: number };
  }>;
  supports: Array<{ id: number; nodeId: number; type: string; dofFrame?: unknown; dofLocalElementId?: unknown; [k: string]: unknown }>;
  loads: Array<{ type: string; data: Record<string, unknown> }>;
  plates: Array<{ id: number; nodes: number[]; materialId: number; thickness: number }>;
  quads: Array<{ id: number; nodes: number[]; materialId: number; thickness: number }>;
  constraints: Array<Record<string, unknown>>;
  loadCases: Array<{ id: number; type: string; name: string; axisNamed?: boolean }>;
  combinations: Array<{ id: number; name: string; factors: Array<{ caseId: number; factor: number }>; origin?: unknown; axisNamed?: boolean }>;
  /** Optional model provenance (CAD-derived draft examples carry their source
   *  DXF, assumptions, and review status). Passed through to the model. */
  provenance?: Record<string, unknown>;
  /** Point masses at nodes (t), for the dynamic analyses (`MassSource.points`). */
  pointMasses?: Array<{ nodeId: number; m: number; horizontalOnly?: boolean; izz?: number }>;
  /** How the mass comes from the load cases, and the weights that are mass; the points come from `pointMasses`. */
  massSource?: import('../engine/dynamics/mass-source').MassSource;
  /** The project's analysis rules (self-weight as case loads, combination method). */
  analysis?: import('../engine/analysis-settings').AnalysisSettings;
}

/**
 * Minimal API surface needed to load a fixture into any target
 * (model store, test mock, or solver input builder).
 */
export interface FixtureLoader {
  replay?(load: () => void): void;
  addNode(x: number, y: number, z?: number): number;
  addElement(nI: number, nJ: number, type?: 'frame' | 'truss'): number;
  addSupport(nodeId: number, type: string, springK?: Record<string, number>, opts?: Record<string, unknown>): number;
  updateSupport?(id: number, data: Record<string, unknown>): void;
  addMaterial(data: Omit<Record<string, unknown>, 'id'>): number;
  addSection(data: Omit<Record<string, unknown>, 'id'>): number;
  updateElementMaterial(elemId: number, matId: number): void;
  updateElementSection(elemId: number, secId: number): void;
  // 2D loads
  addDistributedLoad?(elemId: number, qI: number, qJ?: number, angle?: number, isGlobal?: boolean, caseId?: number, a?: number, b?: number): number;
  addNodalLoad?(nodeId: number, fx: number, fy: number, mz?: number, caseId?: number): number;
  addPointLoadOnElement?(elementId: number, a: number, p: number, opts?: Record<string, unknown>): number;
  addThermalLoad?(elemId: number, dtUniform: number, dtGradient: number, caseId?: number, extra?: { dtGradientY?: number }): number;
  toggleHinge?(elemId: number, end: 'start' | 'end'): void;
  toggleRelease?(elemId: number, end: 'i' | 'j', axis: 'my' | 'mz' | 't'): void;
  // 3D loads
  addDistributedLoad3D?(elemId: number, qYI: number, qYJ: number, qZI: number, qZJ: number, a?: number, b?: number, caseId?: number,
    opts?: { frame?: import('../engine/member-loads').MemberFrame; qXI?: number; qXJ?: number }): number;
  addNodalLoad3D?(nodeId: number, fx: number, fy: number, fz: number, mx: number, my: number, mz: number, caseId?: number): number;
  addSurfaceLoad3D?(quadId: number, q: number, caseId?: number, extra?: Record<string, unknown>): number;
  addPointLoadOnElement3D?(elemId: number, a: number, py: number, pz: number, caseId?: number,
    extra?: { px?: number; mx?: number; my?: number; mz?: number; frame?: import('../engine/member-point-loads').PointFrame }): number;
  // Shell elements
  addPlate?(nodes: number[], materialId: number, thickness: number): number;
  addQuad?(nodes: number[], materialId: number, thickness: number): number;
  // Constraints
  addConstraint?(c: Record<string, unknown>): void;
  // Model metadata
  model: { supports: ReadonlyMap<number, object>; name: string; loadCases: Array<{ id: number; type: string; name: string }>; combinations: Array<{ factors?: ReadonlyArray<{ caseId: number }>; [k: string]: unknown }> };
  nextId: { loadCase: number; combination: number };
}

interface FixtureLoadOptions {
  firstMaterialInstalled?: boolean;
  keepCombinations?: boolean;
}

/**
 * Load a JSON fixture into the given API target.
 * Replays all the creation calls in the correct order:
 * materials → sections → nodes → elements → supports → loads → shells → constraints
 */
export function loadFixture(json: JSONModel, api: FixtureLoader, opts: FixtureLoadOptions = {}): void {
  prepareFixture(json, opts)(api);
}

export function prepareFixture(json: JSONModel, opts: FixtureLoadOptions = {}): (api: FixtureLoader) => void {
  requireLoadCollection(json.loads);
  requireFixtureStructure(json);
  const constraints = migrateModelConstraints(json.constraints);
  json = { ...json, constraints: constraints.map(constraint => ({ ...constraint })) };
  const canonical = canonicalizeModelAliases(json);
  validateFixtureReferences(canonical);
  return (api) => {
    const load = () => replayFixture(canonical, api, opts);
    if (api.replay) api.replay(load);
    else load();
  };
}

function fixtureSupportElement(support: JSONModel['supports'][number], elementId: (id: number) => number | undefined): number | undefined {
  const reference = remapSupportElement(support, elementId);
  if (reference === null) {
    throw new Error(`Fixture support ${support.id} has an unresolved local element reference (${String(support.dofLocalElementId)}).`);
  }
  return reference;
}

function requireFixtureStructure(json: JSONModel): void {
  requireStructureInput({
    nodes: fixtureRows('nodes', json.nodes), elements: fixtureRows('elements', json.elements),
    supports: fixtureRows('supports', json.supports), materials: fixtureRows('materials', json.materials),
    sections: fixtureRows('sections', json.sections), analysis: json.analysis,
  });
  requireMaterialCoefficients(fixtureRows('materials', json.materials));
}

export function validateFixtureReferences(json: JSONModel): void {
  requireLoadCollection(json.loads);
  requireFixtureStructure(json);
  json = canonicalizeModelAliases(json);
  requireLoadInput(json.loads);
  requireCombinationInput(json.combinations);
  migrateModelConstraints(json.constraints);
  const ids = new Set(json.elements.map(e => e.id));
  const targets = {
    node: { field: 'nodeId', ids: new Set(json.nodes.map(node => node.id)) },
    member: { field: 'elementId', ids },
    shell: { field: 'quadId', ids: new Set(json.quads.map(quad => quad.id)) },
    plate: { field: 'quadId', ids: new Set(json.plates.map(plate => plate.id)) },
  };
  for (const [index, { type, data }] of json.loads.entries()) {
    const target = LOAD_TARGET[type as Load['type']];
    const { field, ids } = targets[target === 'shell' && data.on === 'plate' ? 'plate' : target];
    if (!ids.has(data[field] as number)) {
      throw new ModelInputError(tp('svc.engine.invalidInputField', { path: `loads[${index}].data.${field}` }));
    }
  }
  for (const support of json.supports) fixtureSupportElement(support, id => ids.has(id) ? id : undefined);
  for (const rule of json.analysis?.selfWeight ?? []) selfWeightScope({ elements: ids }, rule);
}

function replayFixture(json: JSONModel, api: FixtureLoader, opts: FixtureLoadOptions): void {
  const { loadCases, combinations, rebuilt } = opts.keepCombinations ? keptLoadCases(json, api.model) : fixtureLoadCases(json, api.model);
  api.model.name = json.name;

  // ID remapping: fixture IDs may not match the auto-increment IDs from the API
  const nodeMap = new Map<number, number>();
  const elemMap = new Map<number, number>();
  const matMap = new Map<number, number>();
  const secMap = new Map<number, number>();
  const quadMap = new Map<number, number>();

  for (const mat of json.materials) {
    const installed = mat.id === 1 && opts.firstMaterialInstalled;
    matMap.set(mat.id, installed ? mat.id : api.addMaterial(withoutId(mat)));
  }

  // Sections (skip id=1 default — update if fixture overrides)
  for (const sec of json.sections) {
    if (sec.id === 1) {
      secMap.set(1, 1);
      const defaultName = 'IPN 300';
      if (sec.name !== defaultName) {
        const newId = api.addSection(withoutId(sec));
        secMap.set(1, newId);
      }
    } else {
      const newId = api.addSection(withoutId(sec));
      secMap.set(sec.id, newId);
    }
  }

  // Nodes
  for (const n of json.nodes) {
    const newId = api.addNode(n.x, n.y, n.z);
    nodeMap.set(n.id, newId);
    // A node's name, set on the created node: the `FixtureLoader` surface has no setter for it.
    if (n.name) {
      const created = (api.model as unknown as { nodes?: Map<number, { name?: string }> }).nodes?.get?.(newId);
      if (created) created.name = n.name;
    }
  }

  // Elements
  for (const e of json.elements) {
    const nI = nodeMap.get(e.nodeI)!;
    const nJ = nodeMap.get(e.nodeJ)!;
    const newId = api.addElement(nI, nJ, e.type);
    elemMap.set(e.id, newId);

    // Remap material and section
    const matId = matMap.get(e.materialId) ?? e.materialId;
    const secId = secMap.get(e.sectionId) ?? e.sectionId;
    if (matId !== 1) api.updateElementMaterial(newId, matId);
    if (secId !== 1) api.updateElementSection(newId, secId);

    // Analytical member offset (PR [7]) and profile roll — both set directly on the
    // created element, because `FixtureLoader` exposes no setter for either.
    const steelCheck = STEEL_CHECK_FIELDS.filter((k) => (e as Record<string, unknown>)[k] !== undefined);
    if (e.offset || e.seat || e.place || e.rollAngle !== undefined || e.variableSection || e.name || e.behaviour || steelCheck.length) {
      type Carried = { offset?: unknown; seat?: unknown; place?: unknown; rollAngle?: number; variableSection?: { sectionJ: number; segments?: number }; name?: string; behaviour?: string } & Record<string, unknown>;
      const created = (api.model as unknown as { elements?: Map<number, Carried> }).elements?.get?.(newId)
        ?? (api as unknown as { elements?: Map<number, Carried> }).elements?.get?.(newId);
      if (created) {
        if (e.offset) created.offset = JSON.parse(JSON.stringify(e.offset));
        if (e.seat) created.seat = JSON.parse(JSON.stringify(e.seat));
        if (e.place) created.place = JSON.parse(JSON.stringify(e.place));
        if (e.rollAngle !== undefined) created.rollAngle = e.rollAngle;
        if (e.variableSection) created.variableSection = { ...e.variableSection, sectionJ: secMap.get(e.variableSection.sectionJ) ?? e.variableSection.sectionJ };
        if (e.name) created.name = e.name;
        if (e.behaviour) created.behaviour = e.behaviour;
        for (const k of steelCheck) created[k] = JSON.parse(JSON.stringify((e as Record<string, unknown>)[k]));
      }
    }

    for (const [end, rel] of [['i', e.releaseI], ['j', e.releaseJ]] as const) {
      if (!rel) continue;
      if (api.toggleRelease) {
        for (const axis of ['my', 'mz', 't'] as const) if (rel[axis]) api.toggleRelease(newId, end, axis);
      } else if (rel.mz) {
        api.toggleHinge?.(newId, end === 'i' ? 'start' : 'end');
      }
    }
  }

  for (const s of json.supports) replaySupport(s, api, nodeMap.get(s.nodeId)!, (id) => elemMap.get(id));

  const plateMap = new Map<number, number>();
  for (const p of json.plates) {
    const mappedNodes = p.nodes.map(n => nodeMap.get(n)!);
    const matId = matMap.get(p.materialId) ?? p.materialId;
    const newId = api.addPlate?.(mappedNodes, matId, p.thickness);
    if (newId != null) plateMap.set(p.id, newId);
  }

  for (const q of json.quads) {
    const mappedNodes = q.nodes.map(n => nodeMap.get(n)!);
    const matId = matMap.get(q.materialId) ?? q.materialId;
    const newId = api.addQuad?.(mappedNodes, matId, q.thickness);
    if (newId != null) quadMap.set(q.id, newId);
  }

  for (const load of json.loads) replayLoad(load, api, { nodes: nodeMap, elements: elemMap, plates: plateMap, quads: quadMap });

  // Constraints
  for (const c of json.constraints) {
    // Remap node IDs in constraints
    const mapped = { ...c };
    if (typeof mapped.masterNode === 'number') mapped.masterNode = nodeMap.get(mapped.masterNode as number) ?? mapped.masterNode;
    if (Array.isArray(mapped.slaveNodes)) mapped.slaveNodes = (mapped.slaveNodes as number[]).map(n => nodeMap.get(n) ?? n);
    if (typeof mapped.nodeI === 'number') mapped.nodeI = nodeMap.get(mapped.nodeI as number) ?? mapped.nodeI;
    if (typeof mapped.nodeJ === 'number') mapped.nodeJ = nodeMap.get(mapped.nodeJ as number) ?? mapped.nodeJ;
    if (Array.isArray(mapped.nodes)) mapped.nodes = (mapped.nodes as number[]).map(n => nodeMap.get(n) ?? n);
    api.addConstraint?.(mapped);
  }

  api.model.loadCases = loadCases as any;
  api.model.combinations = combinations as any;
  if (json.loadCases.length > 0) api.nextId.loadCase = Math.max(...json.loadCases.map(lc => lc.id)) + 1;
  if (json.combinations.length > 0 || rebuilt) api.nextId.combination = Math.max(0, ...combinations.map(c => (c as { id: number }).id)) + 1;

  // Analysis rules, with any member list re-pointed at the ids this load gave the members.
  if (json.analysis) {
    const analysis = JSON.parse(JSON.stringify(json.analysis)) as NonNullable<JSONModel['analysis']>;
    for (const sw of analysis.selfWeight ?? []) {
      if (sw.elements) sw.elements = sw.elements.map((id) => elemMap.get(id) ?? id);
    }
    (api.model as { analysis?: unknown }).analysis = analysis;
  }

  // The mass source, with its point masses on the nodes this load created.
  if (json.pointMasses?.length || json.massSource) {
    const points = (json.pointMasses ?? []).map((pm) => ({ ...pm, nodeId: nodeMap.get(pm.nodeId) ?? pm.nodeId }));
    const { points: _points, ...stated } = json.massSource ? JSON.parse(JSON.stringify(json.massSource)) : { kind: 'custom', factors: [] };
    (api.model as { massSource?: unknown }).massSource = { ...stated, ...(points.length ? { points } : {}) };
  }


  // Provenance passthrough (CAD-derived draft examples).
  if (json.provenance) {
    (api.model as { provenance?: unknown }).provenance = JSON.parse(JSON.stringify(json.provenance));
  }
}

/** One support of a fixture through the loader, on `nodeId`; returns the support's id. */
export function replaySupport(s: JSONModel['supports'][number], api: FixtureLoader, nodeId: number, elementFor: (id: number) => number | undefined): number {
  const springKeys = new Set(['kx', 'ky', 'kz', 'krx', 'kry', 'krz']);
  const { id: _id, nodeId: _nid, type, dofLocalElementId: _reference, ...rest } = s;
  const reference = fixtureSupportElement(s, elementFor);
  if (reference !== undefined) rest.dofLocalElementId = reference;
  const springs: Record<string, number> = {};
  const opts: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rest)) {
    if (springKeys.has(k)) springs[k] = v as number;
    else opts[k] = v;
  }
  const hasSpring = Object.keys(springs).length > 0 ? springs : undefined;
  const hasOpts = Object.keys(opts).length > 0 ? opts : undefined;
  const supportId = api.addSupport(nodeId, type, hasSpring, hasOpts);
  const created = api.model.supports.get(supportId);
  if (!created) throw new Error(`Fixture support ${supportId} was not stored.`);
  for (const field of ['dofRestraints', 'dofFrame', 'dofLocalElementId']) {
    if (!(field in rest)) delete (created as Record<string, unknown>)[field];
  }
  Object.assign(created, structuredClone(rest), { type });
  return supportId;
}

export interface FixtureIdMaps {
  nodes: ReadonlyMap<number, number>;
  elements: ReadonlyMap<number, number>;
  plates: ReadonlyMap<number, number>;
  quads: ReadonlyMap<number, number>;
}

/** One load of a fixture through the loader, its node, member or shell id taken from `maps`. */
export function replayLoad(load: JSONModel['loads'][number], api: FixtureLoader, maps: FixtureIdMaps): void {
  const nodeMap = maps.nodes, elemMap = maps.elements, plateMap = maps.plates, quadMap = maps.quads;
  const d = load.data;
  switch (load.type) {
    case 'distributed': {
      api.addDistributedLoad?.(
        elemMap.get(d.elementId as number)!, d.qI as number, d.qJ as number,
        d.angle as number | undefined, d.isGlobal as boolean | undefined, d.caseId as number | undefined,
        d.a as number | undefined, d.b as number | undefined,
      );
      break;
    }
    case 'nodal': {
      api.addNodalLoad?.(
        nodeMap.get(d.nodeId as number)!,
        d.fx as number,
        d.fz as number,
        d.my as number | undefined,
        d.caseId as number | undefined,
      );
      break;
    }
    case 'pointOnElement': {
      const { elementId, a, p, ...opts } = d;
      api.addPointLoadOnElement?.(elemMap.get(elementId as number)!, a as number, p as number, opts);
      break;
    }
    case 'thermal': {
      api.addThermalLoad?.(elemMap.get(d.elementId as number)!, d.dtUniform as number, d.dtGradient as number,
        d.caseId as number | undefined, d.dtGradientY !== undefined ? { dtGradientY: d.dtGradientY as number } : undefined);
      break;
    }
    case 'distributed3d': {
      api.addDistributedLoad3D?.(
        elemMap.get(d.elementId as number)!, d.qYI as number, d.qYJ as number,
        d.qZI as number, d.qZJ as number, d.a as number | undefined,
        d.b as number | undefined, d.caseId as number | undefined,
        { frame: d.frame as never, qXI: d.qXI as number | undefined, qXJ: d.qXJ as number | undefined },
      );
      break;
    }
    case 'nodal3d': {
      api.addNodalLoad3D?.(
        nodeMap.get(d.nodeId as number)!, d.fx as number, d.fy as number,
        d.fz as number, d.mx as number, d.my as number, d.mz as number,
        d.caseId as number | undefined,
      );
      break;
    }
    case 'pointOnElement3d': {
      const { elementId, a, py, pz, caseId, px, mx, my, mz, frame } = d;
      const extra = Object.fromEntries(Object.entries({ px, mx, my, mz, frame }).filter(([, v]) => v !== undefined));
      api.addPointLoadOnElement3D?.(elemMap.get(elementId as number)!, a as number, py as number, pz as number, caseId as number | undefined, extra as never);
      break;
    }
    case 'surface3d': {
      const { id: _id, quadId, q, caseId, ...extra } = d;
      const shells = extra.on === 'plate' ? plateMap : quadMap;
      api.addSurfaceLoad3D?.(shells.get(quadId as number) ?? quadId as number, q as number, caseId as number | undefined, extra);
      break;
    }
  }
}

type FixtureCombination = { factors?: ReadonlyArray<{ caseId: number }> };
type FixtureCase = CombinationCase & { spectral?: unknown; notional?: unknown };
type CodeCombination = { id: number; name: string; factors: Array<{ caseId: number; factor: number }>; origin?: unknown };

/** CIRSOC 101-2025 §2.3.2's strength combinations over `cases`, as signed. Needs the engine. */
function codeCombinations(cases: ReadonlyArray<FixtureCase>): CodeCombination[] {
  const specs = generateCombinations({ present: presentSymbols(cases) }).map((c) => withOrigin(c, CIRSOC101_BASIS));
  return expandCombinations(specs, cases).map((c, i) => ({ id: i + 1, name: c.name, factors: c.factors, ...(c.origin ? { origin: c.origin } : {}) }));
}

/**
 * The fixture's cases and combinations as releases up to v0.4.0 loaded them: its own, else the
 * ones in place, unchecked. Only for opening a fixture as such a release did (the legacy corpus).
 */
function keptLoadCases<C extends FixtureCombination>(
  json: Pick<JSONModel, 'loadCases' | 'combinations'>,
  current: { loadCases: ReadonlyArray<FixtureCase>; combinations: readonly C[] },
): { loadCases: ReadonlyArray<FixtureCase>; combinations: ReadonlyArray<C | JSONModel['combinations'][number]>; rebuilt: false } {
  return {
    loadCases: json.loadCases.length > 0 ? json.loadCases : current.loadCases,
    combinations: json.combinations.length > 0 ? json.combinations : current.combinations,
    rebuilt: false,
  };
}

/**
 * The cases and combinations a fixture leaves the model with. A fixture with cases of its own and
 * no combinations keeps the current ones when each of their cases is there with the type it was
 * written for and every case it loads is in one of them; otherwise it
 * gets CIRSOC 101-2025's for its cases (`rebuilt`), and is refused if those leave a loaded case
 * out. One with a load in a case it lacks, or whose own combination names such a case or a factor
 * that is not a number, is refused.
 */
export function fixtureLoadCases<C extends FixtureCombination>(
  json: Pick<JSONModel, 'name' | 'loadCases' | 'combinations' | 'loads' | 'analysis'>,
  current: { loadCases: ReadonlyArray<FixtureCase>; combinations: readonly C[] },
): { loadCases: ReadonlyArray<FixtureCase>; combinations: ReadonlyArray<C | CodeCombination>; rebuilt: boolean } {
  const loadCases: readonly FixtureCase[] = json.loadCases.length > 0 ? json.loadCases : current.loadCases;
  const typeOf = (cases: ReadonlyArray<FixtureCase>) => new Map(cases.map((c) => [c.id, c.type ?? '']));
  const now = typeOf(loadCases), before = typeOf(current.loadCases);
  const loaded = new Set<unknown>(json.loads.map((l) => (l.data?.caseId === undefined ? 1 : l.data.caseId)));
  const unlisted = [...loaded].filter((id) => typeof id !== 'number' || !now.has(id));
  if (unlisted.length > 0 && loadCases.length > 0) throw new Error(tp('fixture.err.loadCaseMissing', { model: json.name, ids: unlisted.join(', ') }));
  const factorsOf = (c: { factors?: unknown }) => (Array.isArray(c.factors) ? c.factors as Array<{ caseId: number; factor?: number } | null | undefined> : null);
  if (json.combinations.length === 0 && json.loadCases.length === 0) return { loadCases, combinations: current.combinations, rebuilt: false };
  if (json.combinations.length === 0) {
    const fits = (c: FixtureCombination) => (c.factors ?? []).every((f) => now.has(f.caseId) && now.get(f.caseId) === before.get(f.caseId));
    const combined = new Set(current.combinations.flatMap((c) => (c.factors ?? []).filter((f) => (f as { factor?: number }).factor !== 0).map((f) => f.caseId)));
    const everyLoadedCombined = [...loaded].every((id) => combined.has(id as number));
    if (current.combinations.every(fits) && everyLoadedCombined) return { loadCases, combinations: current.combinations, rebuilt: false };
    const rebuilt = codeCombinations(modelCombinationCases({ loadCases, loads: json.loads, analysis: json.analysis }));
    const taken = new Set(rebuilt.flatMap((c) => c.factors.filter((f) => f.factor !== 0).map((f) => f.caseId)));
    const left = [...loaded].filter((id) => !taken.has(id as number));
    if (left.length > 0) throw new Error(tp('fixture.err.caseUncombined', { model: json.name, ids: left.join(', ') }));
    return { loadCases, combinations: rebuilt, rebuilt: true };
  }
  const dangling = json.combinations.filter((c) => c == null || !factorsOf(c)?.every((f) => f != null && now.has(f.caseId) && Number.isFinite(f.factor)));
  if (dangling.length > 0) {
    throw new Error(tp('fixture.err.combinationMalformed', { model: json.name, names: dangling.map((c) => `"${c?.name}"`).join(', ') }));
  }
  return { loadCases, combinations: json.combinations, rebuilt: false };
}

function withoutId(obj: Record<string, unknown>): Record<string, unknown> {
  const { id: _, ...rest } = obj;
  return rest;
}
