/**
 * The joint studies of the project and their analyses. A study is taken from a node of the model
 * (its members, their sections and axes, and their end forces in each combination are read from
 * the stores, and read again when asked) or made from scratch. The studies are kept on the
 * project; an analysis runs one combination at a time on the solver's workers, tells how far each
 * has got, and is not stored.
 */
import { modelStore } from './model.svelte';
import { engineStatus } from './engine-status.svelte';
import { resultsStore } from './results.svelte';
import { jointDesignStore } from './joint-design.svelte';
import { steelJoints, typologyContext } from './joint-typology';
import { activePerCombo3D, activeResultSet3D } from './active-results';
import { computeLocalAxes3D, memberRoll } from '../engine/local-axes-3d';
import { PoolUnavailableError, jointBucklingInWorker, jointCasesInWorkers } from '../engine/solver-pool';
import { sectionBending, stiffnessCandidates, stiffnessInput, stiffnessOf, type StiffnessResult } from '../joint-study/stiffness';
import { meshStudyInputs, meshSize, studyQuantities, type QuantityStudy } from '../joint-study/verification';
import { fromTemplate, saveTemplate, type SavedJoint } from '../joint-study/library';
import { semiRigidNotAligned } from '../engine/expand-semi-rigid-3d';
import type { AnalysisResults3D } from '../engine/types-3d';
import { defaultParams } from '../connection/typology';
import { materialFamilyOf } from '../engine/steel/material-family';
import { catalogueGradeFamily } from '../engine/steel/grade-family';
import { analyzeJointFe, buckleJointFe, jointFeJson } from '../connection/fe/kernel';
import type { Axes, FeBuckling, FeCaseResult, FeJointInput, FeJointResult } from '../connection/fe/types';
import { buildJoint, type JointBuild } from '../joint-study/build';
import { connectionsOfTypology } from '../joint-study/from-typology';
import { proposeConnections } from '../joint-study/propose';
import { settle } from '../joint-study/settle';
import { feSectionOf, madeSection } from '../joint-study/sections';
import { partForces, partsOf } from '../joint-study/parts';
import { templateStudy, type JointTemplate } from '../joint-study/scratch';
import { JOINT_STUDIES_SCHEMA_VERSION, type Forces6, type JointCase, type JointRates, type JointShot, type JointStudy, type StudyMember } from '../joint-study/study';
import { DEFAULT_RATES } from '../joint-study/report/bom';
import type { JointRun } from '../joint-study/run';
import { heldBy } from '../joint-study/connections';
import { provideMemoriaElements } from '../report/memoria/extra';
import { jointStudyElements } from '../joint-study/report/memoria-rows';

const text = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The id of the one case read when no combination is solved: every load at factor one. */
export const ALL_LOADS_CASE = 'all';

export interface ModelJoint { nodeId: number; elementIds: readonly number[] }

/**
 * The joints of the model a study can be taken from: its steel joints and, besides them, the
 * supports a single steel member stands on. The base of a column is a joint with its foundation,
 * though only one member meets there.
 */
export function modelJoints(): ModelJoint[] {
  const joints: ModelJoint[] = steelJoints().map((j) => ({ nodeId: j.nodeId, elementIds: j.elementIds }));
  const listed = new Set(joints.map((j) => j.nodeId));
  for (const support of modelStore.supports.values()) {
    if (listed.has(support.nodeId)) continue;
    const members = [...modelStore.elements.values()].filter((e) => e.nodeI === support.nodeId || e.nodeJ === support.nodeId);
    const material = members.length === 1 ? modelStore.materials.get(members[0]!.materialId) : undefined;
    if (material && materialFamilyOf(material as never, catalogueGradeFamily).family === 'steel') {
      joints.push({ nodeId: support.nodeId, elementIds: [members[0]!.id] });
      listed.add(support.nodeId);
    }
  }
  return joints.sort((a, b) => a.nodeId - b.nodeId);
}

interface Read { origin: [number, number, number]; members: StudyMember[]; supported: boolean; concreteFc?: number }

/** The members of a node of the model as a study takes them, or null while the model has no results to read them with. */
function readMembers(joint: ModelJoint): Read | null {
  const ctx = typologyContext(joint.nodeId, joint.elementIds, true);
  if (!ctx) return null;
  const members: StudyMember[] = [];
  for (const m of ctx.members) {
    const e = modelStore.elements.get(m.id);
    const nI = e ? modelStore.nodes.get(e.nodeI) : undefined, nJ = e ? modelStore.nodes.get(e.nodeJ) : undefined;
    if (!e || !nI || !nJ) continue;
    const o = e as { localYx?: number; localYy?: number; localYz?: number };
    const localY = o.localYx !== undefined && o.localYy !== undefined && o.localYz !== undefined ? { x: o.localYx, y: o.localYy, z: o.localYz } : undefined;
    const a = computeLocalAxes3D({ id: nI.id, x: nI.x, y: nI.y, z: nI.z ?? 0 }, { id: nJ.id, x: nJ.x, y: nJ.y, z: nJ.z ?? 0 }, localY, memberRoll(e, modelStore.sections) || undefined, false);
    const section = modelStore.sections.get(e.sectionId);
    const whole: StudyMember = {
      id: m.id, name: `E${m.id}`, kind: m.kind, profile: section?.name ?? m.section?.name ?? null, section: madeSection(feSectionOf(section), section?.name ?? m.section?.name, { ...(section?.fabrication ? { fabrication: section.fabrication } : {}), ...(section?.declared ? { declared: true } : {}) }),
      fy: m.section?.Fy ?? 240, fu: m.section?.Fu ?? 370, axes: [a.ex, a.ey, a.ez] as Axes, end: e.nodeI === joint.nodeId ? 'start' : 'end',
      ...(e.type === 'truss' || m.released ? { pinned: true } : {}),
      ...(m.kind === 'column' && (e.type === 'truss' || m.released || ['angle', 'tee', 'flat'].includes(feSectionOf(section)?.shape ?? '')) ? { alone: true } : {}),
    };
    members.push(...(partsOf(whole, (section as { composition?: Parameters<typeof partsOf>[1] } | undefined)?.composition) ?? [whole]));
  }
  return { origin: [ctx.origin.x, ctx.origin.y, ctx.origin.z], members, supported: ctx.support !== null, ...(ctx.concreteFc ? { concreteFc: ctx.concreteFc } : {}) };
}

/** The end forces of the members at the node in each combination solved, or under every load when none is. */
function readCases(members: readonly StudyMember[]): JointCase[] {
  const perCombo = activePerCombo3D();
  const single = perCombo.size === 0 ? activeResultSet3D() ?? resultsStore.results3D : null;
  const sets: [string, string, AnalysisResults3D][] = perCombo.size
    ? [...perCombo].map(([id, r]) => [String(id), modelStore.model.combinations.find((c) => c.id === id)?.name ?? String(id), r])
    : single ? [[ALL_LOADS_CASE, '', single]] : [];
  return sets.map(([id, name, r]) => {
    const forces: Record<number, Forces6> = {};
    for (const m of members) {
      const f = r.elementForces?.find((x) => x.elementId === (m.part?.element ?? m.id));
      if (f) forces[m.id] = partForces(m, m.end === 'start' ? [f.nStart, f.vyStart, f.vzStart, f.mxStart, f.myStart, f.mzStart] : [f.nEnd, f.vyEnd, f.vzEnd, f.mxEnd, f.myEnd, f.mzEnd]);
    }
    return { id, name, forces, fromModel: true };
  });
}

/** A study of a node of the model: joined as its typology says when the design has one, as its members suggest when not. */
export function studyOfNode(joint: ModelJoint, id: number, name: string): JointStudy | null {
  const read = readMembers(joint);
  if (!read || read.members.length === 0) return null;
  const choice = jointDesignStore.choicesFor(joint.nodeId).typology;
  let connections = proposeConnections(read.members, read.supported);
  if (choice) {
    const designed = jointDesignStore.designFor(joint.nodeId, joint.elementIds).typology;
    const params = designed?.params ?? { ...defaultParams(choice.kind), ...choice.params };
    const stated = connectionsOfTypology(choice.kind, params, read.members, choice.mainId, read.concreteFc);
    if ('connections' in stated) connections = stated.connections;
  }
  const study: JointStudy = {
    id, name, source: { nodeId: joint.nodeId, elementIds: [...joint.elementIds] }, origin: read.origin, members: read.members, connections,
    cases: readCases(read.members), plate: { fy: 240, fu: 370 }, weldFexx: 480, quality: 'normal', findLimit: true,
  };
  return settle(study, (s) => 'input' in buildJoint(s)).study;
}

function stored(): JointStudy[] {
  return modelStore.model.jointStudies?.studies ?? [];
}

function write(studies: JointStudy[]): void {
  const { rates, preferences } = modelStore.model.jointStudies ?? {};
  modelStore.model.jointStudies = studies.length ? { version: JOINT_STUDIES_SCHEMA_VERSION, studies, ...(rates ? { rates } : {}), ...(preferences ? { preferences } : {}) } : undefined;
}


/** The analyses of a study besides its strength, as they run and once done. */
export interface StabilityRun {
  key: string;
  status: 'running' | 'done' | 'failed';
  buckling: FeBuckling | null;
  stiffness: StiffnessResult | null;
  message?: string;
}

/** A rotational stiffness taken as rigid for a member end: this many times E·I/L of the member, far past any rigid limit of EN 1993-1-8 and still well conditioned. */
const RIGID_MULTIPLE = 1e4;

/** A joint's mesh study: one combination on the mesh analysed and three coarser ones. */
export interface MeshRun {
  key: string;
  caseId: string;
  status: 'running' | 'done' | 'failed';
  /** Each mesh's size and elements, finest first. */
  meshes: { size: number; elements: number }[];
  quantities: QuantityStudy[];
  message?: string;
}

let runs = $state.raw(new Map<number, JointRun>());
let stability = $state.raw(new Map<number, StabilityRun>());
let meshRuns = $state.raw(new Map<number, MeshRun>());
const stabilityKey = (input: FeJointInput, study: JointStudy) => `${jointFeJson(input)}|${JSON.stringify(study.analyses ?? {})}`;
let inHand = $state<number | null>(null);
const live = new Map<number, number>();
let issued = 0;

function publish(id: number, run: JointRun): void {
  const next = new Map(runs);
  next.set(id, run);
  runs = next;
}

const nextId = () => Math.max(0, ...stored().map((s) => s.id)) + 1;

export const jointStudies = {
  list(): JointStudy[] { return stored(); },
  get(id: number): JointStudy | null { return stored().find((s) => s.id === id) ?? null; },
  inHand(): number | null { return stored().some((s) => s.id === inHand) ? inHand : stored()[0]?.id ?? null; },
  pick(id: number): void { inHand = id; },

  /** The study already taken from a node of the model, when there is one. */
  ofNode(nodeId: number): JointStudy | null { return stored().find((s) => s.source?.nodeId === nodeId) ?? null; },

  /** Take a study from each joint given that has none yet; the ids of the studies made. */
  addFromModel(joints: readonly ModelJoint[], name: (nodeId: number) => string): number[] {
    const made: JointStudy[] = [];
    for (const joint of joints) {
      if (this.ofNode(joint.nodeId) || made.some((s) => s.source?.nodeId === joint.nodeId)) continue;
      const study = studyOfNode(joint, nextId() + made.length, name(joint.nodeId));
      if (study) made.push(study);
    }
    if (made.length) { write([...stored(), ...made]); inHand = made[0]!.id; }
    return made.map((s) => s.id);
  },

  addScratch(template: JointTemplate, name: string, names: Parameters<typeof templateStudy>[3], caseName: string): number {
    const study = templateStudy(template, nextId(), name, names, caseName);
    write([...stored(), study]);
    inHand = study.id;
    return study.id;
  },

  /** A study started from a template of the engineer's library; null when the template cannot be read. */
  addFromTemplate(saved: SavedJoint, name: string): number | null {
    const study = fromTemplate(saved, nextId(), name);
    if (!study) return null;
    write([...stored(), study]);
    inHand = study.id;
    return study.id;
  },

  /** Save a study as a template of the engineer's library. */
  saveAsTemplate(id: number, name: string): SavedJoint | null {
    const study = this.get(id);
    return study ? saveTemplate(study, name) : null;
  },

  /** What making a joint costs per unit, for the reports; the defaults until the engineer sets them. */
  rates(): JointRates { return modelStore.model.jointStudies?.rates ?? DEFAULT_RATES; },
  setRates(rates: JointRates): void {
    const stored = modelStore.model.jointStudies;
    if (stored) modelStore.model.jointStudies = { ...stored, rates };
  },

  /** Keep a view of the joint for its report. */
  addShot(id: number, shot: Omit<JointShot, 'id'>): string {
    const study = this.get(id);
    if (!study) return '';
    const taken = new Set((study.gallery ?? []).map((g) => g.id));
    let k = (study.gallery?.length ?? 0) + 1;
    while (taken.has(`v${k}`)) k++;
    const made = { ...shot, id: `v${k}` };
    this.update(id, { gallery: [...(study.gallery ?? []), made] });
    return made.id;
  },
  removeShot(id: number, shotId: string): void {
    const study = this.get(id);
    if (study?.gallery) this.update(id, { gallery: study.gallery.filter((g) => g.id !== shotId) });
  },
  renameShot(id: number, shotId: string, caption: string): void {
    const study = this.get(id);
    if (study?.gallery) this.update(id, { gallery: study.gallery.map((g) => (g.id === shotId ? { ...g, caption } : g)) });
  },

  update(id: number, patch: Partial<JointStudy>): void {
    write(stored().map((s) => (s.id === id ? { ...s, ...patch, id } : s)));
  },

  remove(id: number): void {
    live.delete(id);
    write(stored().filter((s) => s.id !== id));
    if (runs.has(id)) { const next = new Map(runs); next.delete(id); runs = next; }
  },

  /**
   * Read a study's members and forces from the model again. The connections stated are kept for
   * the members still there, and the combinations typed by hand are kept beside the ones read.
   * False when the node is gone or the model has no results.
   */
  refresh(id: number): boolean {
    const study = this.get(id);
    if (!study?.source) return false;
    const joint = modelJoints().find((j) => j.nodeId === study.source!.nodeId);
    const read = joint ? readMembers(joint) : null;
    if (!joint || !read) return false;
    const kept = new Map(study.members.map((m) => [m.id, m]));
    const members = read.members.map((m) => ({ ...m, name: kept.get(m.id)?.name ?? m.name }));
    const ids = new Set(members.map((m) => m.id));
    const connections = study.connections.filter((c) => heldBy(c).every((id) => ids.has(id)) && (c.kind === 'basePlate' || ids.has(c.to)));
    this.update(id, {
      source: { nodeId: joint.nodeId, elementIds: [...joint.elementIds] }, origin: read.origin, members,
      connections: connections.length ? connections : proposeConnections(members, read.supported),
      cases: [...readCases(members), ...study.cases.filter((c) => !c.fromModel)],
    });
    return true;
  },

  build(id: number): JointBuild | null {
    void engineStatus.ready;
    const study = this.get(id);
    return study ? buildJoint(study) : null;
  },

  runOf(id: number): JointRun | null { return runs.get(id) ?? null; },

  /** Whether the last analysis of the study is of the study as it stands. */
  current(id: number): boolean {
    const run = runs.get(id), build = this.build(id);
    return !!run && !!build && 'input' in build && run.key === jointFeJson(build.input);
  },

  /** Analyse every combination of the study, then its buckling and stiffness when asked; the runs are published as they advance and finish. */
  async analyze(id: number): Promise<void> {
    const build = this.build(id);
    if (!build || !('input' in build)) return;
    await this.analyzeInput(id, build.input);
    const study = this.get(id);
    if (study?.analyses?.buckling || study?.analyses?.stiffness) await this.analyzeStability(id);
  },

  meshOf(id: number): MeshRun | null { return meshRuns.get(id) ?? null; },
  /** Whether the mesh study is of the study as it stands. */
  meshCurrent(id: number): boolean {
    const run = meshRuns.get(id), build = this.build(id);
    return !!run && !!build && 'input' in build && run.key === `${jointFeJson(build.input)}|${run.caseId}`;
  },

  /**
   * The mesh study of one combination: the analysis on the mesh in use, the current one when it
   * is of the study as it stands, and three coarser ones on the workers; then each quantity's
   * convergence.
   */
  async verifyMesh(id: number, caseId: string): Promise<void> {
    const build = this.build(id);
    if (!build || !('input' in build)) return;
    const input = build.input;
    const run: MeshRun = { key: `${jointFeJson(input)}|${caseId}`, caseId, status: 'running', meshes: [], quantities: [] };
    const tell = () => { const next = new Map(meshRuns); next.set(id, { ...run }); meshRuns = next; };
    tell();
    try {
      const index = input.cases.findIndex((c) => c.id === caseId);
      const own = this.current(id) ? runs.get(id)?.cases[index] ?? null : null;
      const jobs = [...(own ? [] : [{ ...input, cases: input.cases.filter((c) => c.id === caseId) }]), ...meshStudyInputs(input, caseId)];
      const found: (FeCaseResult | null)[] = jobs.map(() => null);
      try { await jointCasesInWorkers(jobs.map((j) => jointFeJson(j)), (k, json) => { found[k] = (JSON.parse(json) as FeJointResult).cases[0] ?? null; }, () => false, 3); }
      catch (e) {
        if (!(e instanceof PoolUnavailableError)) throw e;
        jobs.forEach((j, k) => { found[k] = analyzeJointFe(j).cases[0] ?? null; });
      }
      const results = [...(own ? [own] : []), ...found];
      if (results.some((r) => !r)) throw new Error('a mesh of the study was not analysed');
      const done = results as FeCaseResult[];
      run.meshes = done.map((r) => ({ size: meshSize(r), elements: r.analysis.plates.reduce((n, p) => n + p.quads.length, 0) }));
      run.quantities = studyQuantities(done);
      run.status = 'done';
    } catch (e) {
      run.status = 'failed';
      run.message = text(e);
    }
    tell();
  },

  stabilityOf(id: number): StabilityRun | null { return stability.get(id) ?? null; },
  /** Whether the buckling and stiffness found are of the study as it stands. */
  stabilityCurrent(id: number): boolean {
    const run = stability.get(id), build = this.build(id), study = this.get(id);
    return !!run && !!study && !!build && 'input' in build && run.key === stabilityKey(build.input, study);
  },

  /** The modes of buckling and the stiffness the study asks for. */
  async analyzeStability(id: number): Promise<void> {
    const study = this.get(id), build = this.build(id);
    if (!study || !build || !('input' in build)) return;
    const input = build.input;
    const run: StabilityRun = { key: stabilityKey(input, study), status: 'running', buckling: null, stiffness: null };
    const tell = () => { const next = new Map(stability); next.set(id, { ...run }); stability = next; };
    tell();
    try {
      if (study.analyses?.buckling) {
        const json = jointFeJson(input);
        try { run.buckling = JSON.parse(await jointBucklingInWorker(json, 6)) as FeBuckling; }
        catch (e) { if (!(e instanceof PoolUnavailableError)) throw e; run.buckling = buckleJointFe(input, 6); }
        tell();
      }
      const asked = study.analyses?.stiffness;
      const candidates = stiffnessCandidates(study, input);
      const setting = asked && (candidates.includes(asked.member) ? asked : candidates.length ? { ...asked, member: candidates[0]! } : null);
      if (asked && !setting) throw new Error('none of the members of this joint has a stiffness to find');
      const made = setting ? stiffnessInput(input, setting) : null;
      if (setting && made) {
        let result: FeCaseResult | null = null;
        try { await jointCasesInWorkers([jointFeJson(made.input)], (_, json) => { result = (JSON.parse(json) as FeJointResult).cases[0] ?? null; }, () => false, 1); }
        catch (e) {
          if (!(e instanceof PoolUnavailableError)) throw e;
          result = analyzeJointFe(made.input).cases[0] ?? null;
        }
        const base = study.connections.some((c) => c.kind === 'basePlate' && c.member === setting.member);
        run.stiffness = result ? stiffnessOf(input, setting, result, made.applied, base) : null;
      }
      run.status = 'done';
    } catch (e) {
      run.status = 'failed';
      run.message = text(e);
    }
    tell();
  },

  /**
   * Give the model's member the rotational stiffness found for its connection, as a semi-rigid
   * end, in one step of undo. Its other bending axis keeps what it had, or is made rigid: a
   * stiffness of zero there would release it. Refused when the study is not of the model, has no
   * stiffness found, or the member's bending axes do not lie along global ones, which a
   * semi-rigid end needs.
   */
  applyStiffness(id: number): 'applied' | 'none' | 'notAligned' {
    const study = this.get(id), found = stability.get(id)?.stiffness;
    if (!study?.source || !found || !Number.isFinite(found.initial) || !(found.initial > 0)) return 'none';
    const member = study.members.find((m) => m.id === found.member);
    const element = member && !member.part ? modelStore.elements.get(member.id) : undefined;
    if (!member || !element) return 'none';
    const side = member.end === 'start' ? 'i' : 'j';
    const other = found.axis === 'y' ? 'kz' : 'ky';
    const material = modelStore.materials.get(element.materialId);
    const e = (material?.e ?? 200_000) * 1000;
    const rigid = member.section ? (RIGID_MULTIPLE * e * sectionBending(member.section, other === 'ky' ? 'y' : 'z').i) / found.span : 1e9;
    const now = element.semiRigid?.[side];
    const end = { ky: now?.ky ?? rigid, kz: now?.kz ?? rigid, [found.axis === 'y' ? 'ky' : 'kz']: found.initial };
    const semiRigid = { ...(element.semiRigid ?? {}), [side]: end };
    const probe = { ...element, semiRigid };
    if (semiRigidNotAligned([probe], modelStore.nodes, modelStore.sections).length) return 'notAligned';
    modelStore.batch(() => modelStore.updateElement(element.id, { semiRigid }));
    return 'applied';
  },

  async analyzeInput(id: number, input: FeJointInput): Promise<void> {
    const mine = ++issued;
    live.set(id, mine);
    const current = () => live.get(id) === mine;
    const started = performance.now();
    const run: JointRun = { key: '', status: 'running', geometry: null, cases: input.cases.map(() => null), under: input.cases.map(() => null), seconds: 0, startedAt: started };
    const tell = (patch: Partial<JointRun> = {}) => {
      if (!current()) return;
      Object.assign(run, patch, { seconds: (performance.now() - started) / 1000 });
      publish(id, { ...run, cases: [...run.cases], under: [...run.under] });
    };
    const take = (index: number, result: FeJointResult) => {
      run.geometry ??= result.geometry;
      run.cases[index] = result.cases[0] ?? null;
      tell();
    };
    try {
      run.key = jointFeJson(input);
      const jobs = input.cases.map((one) => jointFeJson({ ...input, cases: [one] }));
      tell();
      try {
        await jointCasesInWorkers(jobs, (index, json) => take(index, JSON.parse(json) as FeJointResult), () => !current(), 3, (index, at) => {
          const { multiple, upTo } = at as { multiple: number; upTo: number };
          run.under[index] = { multiple, upTo };
          tell();
        });
      } catch (e) {
        if (!(e instanceof PoolUnavailableError)) throw e;
        for (let index = 0; index < input.cases.length && current(); index++) {
          take(index, analyzeJointFe({ ...input, cases: [input.cases[index]!] }));
          await new Promise<void>((done) => setTimeout(done, 0));
        }
      }
      tell({ status: 'done' });
    } catch (e) {
      tell({ status: 'failed', message: text(e) });
    }
    if (current()) live.delete(id);
  },

  /** Analyse the studies given one after another; the ones that cannot be built are passed over. */
  async analyzeAll(ids: readonly number[]): Promise<void> {
    for (const id of ids) await this.analyze(id);
  },

  /** Stop the analysis under way; the combinations already analysed stay. */
  stop(id: number): void {
    const run = runs.get(id);
    if (!live.delete(id) || !run || run.status !== 'running') return;
    publish(id, { ...run, status: 'stopped' });
  },

  clear(): void {
    live.clear();
    runs = new Map();
    stability = new Map();
    meshRuns = new Map();
    inHand = null;
  },
};

provideMemoriaElements(jointStudyElements);
