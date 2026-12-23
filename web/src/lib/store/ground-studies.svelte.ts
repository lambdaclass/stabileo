/**
 * The ground studies of the open project and the analysis of each. The studies live on the model,
 * so they are saved, restored and shared with it; a run is worked out again when asked and is
 * told apart from the study it was made for by the model it analysed.
 */
import { modelStore } from './model.svelte';
import { engineStatus } from './engine-status.svelte';
import { collectNodeReactions } from './detailing-footing-inputs';
import { findProfile } from '../model/geotechnical';
import { PoolUnavailableError, groundInWorker } from '../engine/solver-pool';
import { buildGround, type GroundBuild, type GroundPlan } from '../ground/build';
import { analyzeGround, groundJson } from '../ground/kernel';
import type { SoilResult } from '../ground/engine-types';
import { GROUND_STUDIES_SCHEMA_VERSION, newLayer, newStudy, type FootingLoad, type FootingStudy, type GroundStudy, type GroundStudyKind } from '../ground/study';
import type { Rect } from '../ground/geometry';

export interface GroundRun {
  /** The engine's input the run was started with. */
  key: string;
  status: 'running' | 'done' | 'failed' | 'stopped';
  /** Where the analysis is, while it runs. */
  progress: GroundProgress | null;
  result: SoilResult | null;
  plan: GroundPlan | null;
  extent: Rect | null;
  seconds: number;
  /** `performance.now()` when it began. */
  startedAt: number;
  message?: string;
}

/** The engine's `fem::soil::Progress`. */
export interface GroundProgress {
  stage: number;
  stages: number;
  id: string;
  kind: 'k0' | 'gravity' | 'plastic' | 'safety';
  /** The part of the stage applied; null while a factor of safety is looked for. */
  fraction: number | null;
  factor: number | null;
  step: number | null;
}

/** How much of the whole analysis is behind it, each stage counting the same. */
export function groundProgressShare(at: GroundProgress): number {
  return Math.min(1, (at.stage + (at.fraction ?? 0)) / Math.max(1, at.stages));
}

const text = (e: unknown) => (e instanceof Error ? e.message : String(e));

function stored(): GroundStudy[] {
  return modelStore.model.groundStudies?.studies ?? [];
}

function write(studies: GroundStudy[]): void {
  modelStore.model.groundStudies = studies.length ? { version: GROUND_STUDIES_SCHEMA_VERSION, studies } : undefined;
}

let runs = $state.raw(new Map<number, GroundRun>());
let inHand = $state<number | null>(null);
const live = new Map<number, number>();
let issued = 0;

function publish(id: number, run: GroundRun): void {
  const next = new Map(runs);
  next.set(id, run);
  runs = next;
}

/**
 * The forces a footing of the model brings to its ground: the sum of its dead and live load cases
 * when the model was solved by cases, and besides it the combination that presses hardest.
 * Reactions push up on the structure, so the footing presses down with as much.
 */
export function footingLoads(nodeId: number, turn: number): FootingLoad[] {
  const reactions = collectNodeReactions([nodeId]).get(nodeId);
  if (!reactions) return [];
  const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const across = (r: { mx: number; my: number }) => Math.abs(r.my * cos + r.mx * sin);
  const out: FootingLoad[] = [];
  const service = (reactions.cases ?? []).filter((c) => c.caseType === 'D' || c.caseType === 'L');
  if (service.length) {
    const sum = service.reduce((s, c) => ({ fz: s.fz + c.fz, mx: s.mx + c.mx, my: s.my + c.my }), { fz: 0, mx: 0, my: 0 });
    if (sum.fz > 0) out.push({ name: 'D + L', n: sum.fz, h: 0, m: across(sum) });
  }
  const hardest = [...reactions.factored].sort((a, b) => b.fz - a.fz)[0];
  if (hardest && hardest.fz > 0) out.push({ name: hardest.combinationName, n: hardest.fz, h: 0, m: across(hardest) });
  return out;
}

/** A footing of the model as a study: its size, its depth, the forces it brings and the ground its profile states. */
/** The study already made for a footing of the model, when there is one. */
export function studyOfFootingId(footingId: number): number | null {
  return stored().find((s) => s.kind === 'footing' && s.footingId === footingId)?.id ?? null;
}

export function studyOfFooting(footingId: number, id: number, layerName: string): FootingStudy | null {
  const f = modelStore.model.footings.get(footingId);
  if (!f) return null;
  const node = modelStore.nodes.get(f.nodeId);
  const profile = findProfile(modelStore.model.geotechnical, f.soilProfileId);
  const [width, length] = [Math.min(f.B, f.L), Math.max(f.B, f.L)];
  const loads = footingLoads(f.nodeId, f.B <= f.L ? f.rotationDeg : f.rotationDeg + 90);
  const bending = loads.some((l) => l.m > 0.02 * l.n * width);
  const strip = f.kind === 'strip' || length >= 3 * width || bending;
  const base = newStudy('footing', id, f.name, profile?.name || layerName) as FootingStudy;
  const layer = { ...newLayer(1, profile?.name || layerName), ...(profile?.unitWeightKNm3 ? { unitWeight: profile.unitWeightKNm3, saturatedUnitWeight: Math.max(profile.unitWeightKNm3, 20) } : {}) };
  const depth = Math.max(f.thickness, (node?.z ?? 0) - f.foundingElevation);
  const diameter = Math.sqrt((4 * f.B * f.L) / Math.PI);
  return {
    ...base,
    shape: strip ? 'strip' : 'circular',
    width: strip ? width : diameter,
    length: strip ? length : 1,
    depth,
    thickness: f.thickness,
    columnWidth: Math.min(strip ? width : diameter, Math.max(0.2, 0.25 * width)),
    loads: loads.length ? (strip ? loads : loads.map((l) => ({ ...l, m: 0 }))) : base.loads,
    layers: [layer],
    waterDepth: profile?.groundwaterDepthM ?? null,
    footingId,
    profileId: f.soilProfileId,
  };
}

export const groundStudies = {
  list(): GroundStudy[] { return stored(); },
  /** The study the ground place shows; the first one when none was picked or the one picked is gone. */
  inHand(): number | null { return stored().some((s) => s.id === inHand) ? inHand : stored()[0]?.id ?? null; },
  pick(id: number | null): void { inHand = id; },
  get(id: number): GroundStudy | null { return stored().find((s) => s.id === id) ?? null; },

  add(kind: GroundStudyKind, name: string, layerName: string): number {
    const id = Math.max(0, ...stored().map((s) => s.id)) + 1;
    write([...stored(), newStudy(kind, id, name, layerName)]);
    inHand = id;
    return id;
  },

  /** A study of a footing of the model; nothing when the model has no such footing. */
  addForFooting(footingId: number, layerName: string): number | null {
    const id = Math.max(0, ...stored().map((s) => s.id)) + 1;
    const study = studyOfFooting(footingId, id, layerName);
    if (!study) return null;
    write([...stored(), study]);
    inHand = id;
    return id;
  },

  update(id: number, patch: Partial<GroundStudy>): void {
    write(stored().map((s) => (s.id === id ? ({ ...s, ...patch, id: s.id, kind: s.kind } as GroundStudy) : s)));
  },

  remove(id: number): void {
    write(stored().filter((s) => s.id !== id));
    live.delete(id);
    const next = new Map(runs);
    if (next.delete(id)) runs = next;
  },

  /** The forces of a study made from a footing, read again from the model as it is solved now. */
  refreshLoads(id: number): boolean {
    const study = this.get(id);
    const f = study?.kind === 'footing' && study.footingId !== null ? modelStore.model.footings.get(study.footingId) : undefined;
    if (!study || study.kind !== 'footing' || !f) return false;
    const loads = footingLoads(f.nodeId, f.B <= f.L ? f.rotationDeg : f.rotationDeg + 90);
    if (!loads.length) return false;
    this.update(id, { loads: study.shape === 'circular' ? loads.map((l) => ({ ...l, m: 0 })) : loads });
    return true;
  },

  build(id: number): GroundBuild | null {
    void engineStatus.ready;
    const study = this.get(id);
    return study ? buildGround(study) : null;
  },

  runOf(id: number): GroundRun | null { return runs.get(id) ?? null; },

  /** Whether the run on screen is of the study as it now stands. */
  current(id: number): boolean {
    const [run, build] = [runs.get(id), this.build(id)];
    return !!run && !!build && 'input' in build && run.key === groundJson(build.input);
  },

  async analyze(id: number): Promise<void> {
    const build = this.build(id);
    if (!build || !('input' in build)) return;
    const mine = ++issued;
    live.set(id, mine);
    const current = () => live.get(id) === mine;
    const started = performance.now();
    const run: GroundRun = { key: '', status: 'running', progress: null, result: null, plan: build.plan, extent: build.extent, seconds: 0, startedAt: started };
    const tell = (patch: Partial<GroundRun>) => {
      if (!current()) return;
      Object.assign(run, patch, { seconds: (performance.now() - started) / 1000 });
      publish(id, { ...run });
    };
    try {
      run.key = groundJson(build.input);
      tell({});
      let result: SoilResult;
      try {
        result = JSON.parse(await groundInWorker(run.key, (at) => tell({ progress: at as GroundProgress }))) as SoilResult;
      } catch (e) {
        if (!(e instanceof PoolUnavailableError)) throw e;
        await new Promise<void>((done) => setTimeout(done, 0));
        result = analyzeGround(build.input);
      }
      tell({ status: 'done', result, progress: null });
    } catch (e) {
      tell({ status: 'failed', message: text(e), progress: null });
    }
    if (current()) live.delete(id);
  },

  /** Leave a run that is under way unheard; the worker finishes it on its own. */
  stop(id: number): void {
    const run = runs.get(id);
    if (!live.delete(id) || !run || run.status !== 'running') return;
    publish(id, { ...run, status: 'stopped', progress: null });
  },

  /** Write the subgrade modulus a footing study found to the soil profile it reads. */
  applySubgradeModulus(id: number, modulus: number): boolean {
    const study = this.get(id);
    if (!study || study.kind !== 'footing' || study.profileId === null || !(modulus > 0)) return false;
    if (!findProfile(modelStore.model.geotechnical, study.profileId)) return false;
    modelStore.updateSoilProfile(study.profileId, { subgradeModulusKNm3: Math.round(modulus) });
    return true;
  },

  clear(): void {
    live.clear();
    runs = new Map();
    inHand = null;
  },
};
