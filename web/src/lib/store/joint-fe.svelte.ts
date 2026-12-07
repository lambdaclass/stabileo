/**
 * The finite element analysis of a joint of the model: its typology laid out for the engine
 * (`connection/fe/layout.ts`) with the members' axes and end forces read from the stores, and the
 * last analysis of each joint, one combination at a time on the solver's workers. Results are not
 * stored in the project: they are recomputed.
 */
import { modelStore } from './model.svelte';
import { jointDesignStore } from './joint-design.svelte';
import { steelJoints, typologyContext } from './joint-typology';
import { activePerCombo3D, activeResultSet3D } from './active-results';
import { computeLocalAxes3D, memberRoll } from '../engine/local-axes-3d';
import { PoolUnavailableError, jointCasesInWorkers } from '../engine/solver-pool';
import type { AnalysisResults3D } from '../engine/types-3d';
import { defaultParams, proposeAndSize } from '../connection/typology';
import { materialFamilyOf } from '../engine/steel/material-family';
import { catalogueGradeFamily } from '../engine/steel/grade-family';
import { jointFeLayout, type FeJointMember, type FeJointSpec } from '../connection/fe/layout';
import { analyzeJointFe, jointFeJson, previewJointFe } from '../connection/fe/kernel';
import { assemblyProblem } from '../connection/fe/assembly-check';
import type { Axes, FeCaseResult, FeJointGeometry, FeJointInput, FeJointResult, FeSection } from '../connection/fe/types';

type SectionLike = { shape?: string; h?: number; b?: number; tf?: number; tw?: number; t?: number };

export function feSectionOf(s: SectionLike | undefined): FeSection | null {
  if (!s?.h || !s.b) return null;
  const tf = s.tf ?? s.t, tw = s.tw ?? s.t;
  switch (s.shape) {
    case 'I': case 'H': return tf && tw ? { shape: 'i', h: s.h, b: s.b, tf, tw } : null;
    case 'U': return tf && tw ? { shape: 'channel', h: s.h, b: s.b, tf, tw } : null;
    case 'T': return tf && tw ? { shape: 'tee', h: s.h, b: s.b, tf, tw } : null;
    case 'L': return tf ? { shape: 'angle', h: s.h, b: s.b, t: tf } : null;
    case 'RHS': return s.t ? { shape: 'box', h: s.h, b: s.b, t: s.t } : null;
    default: return null;
  }
}

const text = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const JOINT_FE_QUALITIES = { fast: 1.6, normal: 1, fine: 0.7 } as const;
export type JointFeQuality = keyof typeof JOINT_FE_QUALITIES;

/** The id of the one case analysed when no combination is solved: every load at factor one. */
export const ALL_LOADS_CASE = 'all';

export type JointFeSetup = { input: FeJointInput; geometry: FeJointGeometry } | { blockedKey: string; message?: string };

/** The joint laid out for the engine, or why it cannot be. */
/** How far beyond a combination's forces the joint's limit is looked for. */
export const LIMIT_UP_TO = 2.5;

export function jointFeSetup(nodeId: number, elementIds: readonly number[], quality: JointFeQuality = 'normal', findLimit = false): JointFeSetup {
  const choice = jointDesignStore.choicesFor(nodeId).typology;
  if (!choice) return { blockedKey: 'jointFe.blocked.noTypology' };
  const ctx = typologyContext(nodeId, elementIds);
  if (!ctx) return { blockedKey: 'jointFe.blocked.noResults' };
  const designed = jointDesignStore.designFor(nodeId, elementIds).typology;
  const params = designed?.params ?? { ...defaultParams(choice.kind), ...choice.params };
  const members: FeJointMember[] = [];
  for (const m of ctx.members) {
    const e = modelStore.elements.get(m.id);
    const nI = e ? modelStore.nodes.get(e.nodeI) : undefined, nJ = e ? modelStore.nodes.get(e.nodeJ) : undefined;
    if (!e || !nI || !nJ) continue;
    const o = e as { localYx?: number; localYy?: number; localYz?: number };
    const localY = o.localYx !== undefined && o.localYy !== undefined && o.localYz !== undefined ? { x: o.localYx, y: o.localYy, z: o.localYz } : undefined;
    const a = computeLocalAxes3D({ id: nI.id, x: nI.x, y: nI.y, z: nI.z ?? 0 }, { id: nJ.id, x: nJ.x, y: nJ.y, z: nJ.z ?? 0 }, localY, memberRoll(e, modelStore.sections) || undefined, false);
    members.push({ id: m.id, kind: m.kind, section: feSectionOf(modelStore.sections.get(e.sectionId)), fy: m.section?.Fy ?? 240, fu: m.section?.Fu ?? 370, axes: [a.ex, a.ey, a.ez] as Axes, end: e.nodeI === nodeId ? 'start' : 'end', ...(e.type === 'truss' || m.released ? { pinned: true } : {}) });
  }
  const perCombo = activePerCombo3D();
  const single = perCombo.size === 0 ? activeResultSet3D() : null;
  const sets: [string, AnalysisResults3D][] = perCombo.size ? [...perCombo].map(([id, r]) => [String(id), r]) : single ? [[ALL_LOADS_CASE, single]] : [];
  if (sets.length === 0) return { blockedKey: 'jointFe.blocked.noResults' };
  const cases: FeJointSpec['cases'] = sets.map(([id, r]) => {
    const forces = new Map<number, [number, number, number, number, number, number]>();
    for (const m of members) {
      const f = r.elementForces?.find((x) => x.elementId === m.id);
      if (!f) continue;
      forces.set(m.id, m.end === 'start' ? [f.nStart, f.vyStart, f.vzStart, f.mxStart, f.myStart, f.mzStart] : [f.nEnd, f.vyEnd, f.vzEnd, f.mxEnd, f.myEnd, f.mzEnd]);
    }
    return { id, forces };
  });
  const layout = jointFeLayout({
    origin: [ctx.origin.x, ctx.origin.y, ctx.origin.z], members, typology: choice.kind, params, cases, meshFactor: JOINT_FE_QUALITIES[quality], ...(findLimit ? { limitUpTo: LIMIT_UP_TO } : {}),
    ...(choice.mainId !== undefined ? { mainId: choice.mainId } : {}), ...(ctx.concreteFc ? { concreteFc: ctx.concreteFc } : {}),
  });
  if (!('input' in layout)) return { blockedKey: layout.unsupportedKey };
  let geometry: FeJointGeometry;
  try { geometry = previewJointFe(layout.input); }
  catch (e) { return { blockedKey: 'jointFe.failed', message: text(e) }; }
  const problem = assemblyProblem(layout.input, geometry);
  return problem ? { blockedKey: problem } : { input: layout.input, geometry };
}

export interface JointFeRun {
  /** The input analysed, as the engine read it: what a later input is compared against. */
  key: string;
  status: 'running' | 'done' | 'failed' | 'stopped';
  geometry: FeJointGeometry | null;
  /** One per combination of the input, in its order; null until it is analysed. */
  cases: (FeCaseResult | null)[];
  seconds: number;
  /** `performance.now()` when it began. */
  startedAt: number;
  /** The multiple of its forces each combination under way has carried, of the one it goes up to. */
  under: ({ multiple: number; upTo: number } | null)[];
  message?: string;
}

/** How much of a run is behind it, each combination counting the same. */
export function jointRunShare(run: JointFeRun): number {
  if (run.cases.length === 0) return 1;
  const part = (i: number) => (run.cases[i] ? 1 : run.under[i] ? Math.min(1, run.under[i]!.multiple / Math.max(1, run.under[i]!.upTo)) : 0);
  return run.cases.reduce((sum, _, i) => sum + part(i), 0) / run.cases.length;
}

/** The combination that decides: the one carrying the least of its forces, then the most used. */
export function governingCase(cases: readonly (FeCaseResult | null)[]): FeCaseResult | null {
  let worst: FeCaseResult | null = null;
  for (const c of cases) {
    if (!c) continue;
    if (!worst || c.analysis.loadFactor < worst.analysis.loadFactor - 1e-9 || (Math.abs(c.analysis.loadFactor - worst.analysis.loadFactor) <= 1e-9 && c.utilization > worst.utilization)) worst = c;
  }
  return worst;
}

export interface FeJoint { nodeId: number; elementIds: readonly number[] }

/**
 * The joints the analysis can be asked for: the steel joints of the model and, besides them, the
 * supports a single steel member stands on. The base of a column is a joint with its foundation,
 * though only one member meets there.
 */
export function feJoints(): FeJoint[] {
  const joints: FeJoint[] = steelJoints().map((j) => ({ nodeId: j.nodeId, elementIds: j.elementIds }));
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

/** Propose a typology for one joint and size it, as «Propose» does; the key of why not when it cannot. */
export function proposeFeJoint(joint: FeJoint): string | null {
  const ctx = typologyContext(joint.nodeId, joint.elementIds);
  if (!ctx) return 'jointFe.blocked.noResults';
  const r = proposeAndSize(ctx);
  if (!r.kind) return r.reasonKey;
  jointDesignStore.set(joint.nodeId, { typology: { kind: r.kind, params: r.params, ...(r.mainId !== undefined ? { mainId: r.mainId } : {}) } });
  return r.unresolvedKey ?? null;
}

/** The joints of the model set apart for the finite element analysis, in node order. */
export function apartJoints(): FeJoint[] {
  void modelStore.model.jointDesigns;
  return feJoints().filter((j) => jointDesignStore.choicesFor(j.nodeId).fe?.apart);
}

export function setJointApart(nodeId: number, apart: boolean): void {
  jointDesignStore.set(nodeId, { fe: { apart } });
}

let runs = $state.raw(new Map<number, JointFeRun>());
const live = new Map<number, number>();
let issued = 0;

function publish(nodeId: number, run: JointFeRun): void {
  const next = new Map(runs);
  next.set(nodeId, run);
  runs = next;
}

export const jointFeStore = {
  runOf(nodeId: number): JointFeRun | null { return runs.get(nodeId) ?? null; },

  /** Analyse every combination of the input; the run is published as each one finishes. */
  async analyze(nodeId: number, input: FeJointInput): Promise<void> {
    const mine = ++issued;
    live.set(nodeId, mine);
    const current = () => live.get(nodeId) === mine;
    const started = performance.now();
    const run: JointFeRun = { key: '', status: 'running', geometry: null, cases: input.cases.map(() => null), seconds: 0, startedAt: started, under: input.cases.map(() => null) };
    const tell = (patch: Partial<JointFeRun> = {}) => {
      if (!current()) return;
      Object.assign(run, patch, { seconds: (performance.now() - started) / 1000 });
      publish(nodeId, { ...run, cases: [...run.cases], under: [...run.under] });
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
    if (current()) live.delete(nodeId);
  },

  /** Stop the analysis under way; the combinations already analysed stay. */
  stop(nodeId: number): void {
    const run = runs.get(nodeId);
    if (!live.delete(nodeId) || !run || run.status !== 'running') return;
    publish(nodeId, { ...run, status: 'stopped' });
  },

  /** Analyse the joints given one after another, each with its own layout; the ones that cannot be laid out are passed over. */
  async analyzeAll(joints: readonly FeJoint[], quality: JointFeQuality = 'normal', findLimit = true): Promise<void> {
    for (const j of joints) {
      const setup = jointFeSetup(j.nodeId, j.elementIds, quality, findLimit);
      if ('input' in setup) await this.analyze(j.nodeId, setup.input);
    }
  },

  clear(): void {
    live.clear();
    runs = new Map();
  },
};
