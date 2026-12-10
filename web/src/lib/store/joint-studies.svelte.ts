/**
 * The joint studies of the project and their analyses. A study is taken from a node of the model
 * (its members, their sections and axes, and their end forces in each combination are read from
 * the stores, and read again when asked) or made from scratch. The studies are kept on the
 * project; an analysis runs one combination at a time on the solver's workers, tells how far each
 * has got, and is not stored.
 */
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { jointDesignStore } from './joint-design.svelte';
import { steelJoints, typologyContext } from './joint-typology';
import { activePerCombo3D, activeResultSet3D } from './active-results';
import { computeLocalAxes3D, memberRoll } from '../engine/local-axes-3d';
import { PoolUnavailableError, jointCasesInWorkers } from '../engine/solver-pool';
import type { AnalysisResults3D } from '../engine/types-3d';
import { defaultParams } from '../connection/typology';
import { materialFamilyOf } from '../engine/steel/material-family';
import { catalogueGradeFamily } from '../engine/steel/grade-family';
import { analyzeJointFe, jointFeJson } from '../connection/fe/kernel';
import type { Axes, FeJointInput, FeJointResult } from '../connection/fe/types';
import { buildJoint, type JointBuild } from '../joint-study/build';
import { connectionsOfTypology } from '../joint-study/from-typology';
import { proposeConnections } from '../joint-study/propose';
import { settle } from '../joint-study/settle';
import { feSectionOf } from '../joint-study/sections';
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
      id: m.id, name: `E${m.id}`, kind: m.kind, profile: section?.name ?? m.section?.name ?? null, section: feSectionOf(section),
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
  const rates = modelStore.model.jointStudies?.rates;
  modelStore.model.jointStudies = studies.length ? { version: JOINT_STUDIES_SCHEMA_VERSION, studies, ...(rates ? { rates } : {}) } : undefined;
}


let runs = $state.raw(new Map<number, JointRun>());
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
    const study = this.get(id);
    return study ? buildJoint(study) : null;
  },

  runOf(id: number): JointRun | null { return runs.get(id) ?? null; },

  /** Whether the last analysis of the study is of the study as it stands. */
  current(id: number): boolean {
    const run = runs.get(id), build = this.build(id);
    return !!run && !!build && 'input' in build && run.key === jointFeJson(build.input);
  },

  /** Analyse every combination of the study; the run is published as each one advances and finishes. */
  async analyze(id: number): Promise<void> {
    const build = this.build(id);
    if (!build || !('input' in build)) return;
    await this.analyzeInput(id, build.input);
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
    inHand = null;
  },
};

provideMemoriaElements(jointStudyElements);
