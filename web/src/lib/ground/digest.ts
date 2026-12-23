/** What a ground analysis says, read by meaning: the numbers a study is run for. */
import { LIMIT_UP_TO, type FootingCasePlan, type GroundPlan } from './build';
import type { SoilResult, SoilStageResult } from './engine-types';
import type { ExcavationStudy, FootingStudy } from './study';

export const stageOf = (result: SoilResult, id: string | null): SoilStageResult | null => (id ? result.stages.find((s) => s.id === id) ?? null : null);

const watched = (stage: SoilStageResult | null, id: string) => stage?.watch.find((w) => w.id === id) ?? null;

export interface SafetyDigest { factor: number; bounded: boolean }
const safetyOf = (stage: SoilStageResult | null): SafetyDigest | null => (stage?.ran && stage.safety ? { factor: stage.safety.factor, bounded: stage.safety.bounded } : null);

export interface FootingCaseDigest {
  name: string;
  /** The combination was carried in full. */
  held: boolean;
  /** Fraction of its forces reached when it was not. */
  reached: number;
  message: string | null;
  /** Mean pressure the forces bring on the founding level. */
  pressure: number;
  /** Downwards, at the centre, as the load is applied and long after. */
  settlement: number | null;
  settlementLong: number | null;
  /** Tilt across the width, radians. */
  tilt: number | null;
  /** Pressure over settlement, kN/m³. */
  subgradeModulus: number | null;
  safety: SafetyDigest | null;
  safetyLong: SafetyDigest | null;
  /** Multiple of the forces at which the ground fails; `limitFound` false when it held up to the most looked for. */
  limitFactor: number | null;
  limitFound: boolean;
}

function footingCase(study: FootingStudy, plan: Extract<GroundPlan, { kind: 'footing' }>, one: FootingCasePlan, index: number, result: SoilResult): FootingCaseDigest {
  const load = stageOf(result, one.load);
  const long = stageOf(result, one.long);
  const limit = stageOf(result, one.limit);
  const held = !!load?.completed;
  const forces = study.loads[index]!;
  const area = study.shape === 'circular' ? (Math.PI * study.width ** 2) / 4 : study.width * study.length;
  const settlement = held ? -(watched(load, plan.centre)?.displacement[1] ?? NaN) : null;
  const settlementLong = long?.completed ? -(watched(long, plan.centre)?.displacement[1] ?? NaN) : null;
  const [left, right] = plan.edges ? [watched(load, plan.edges[0]), watched(load, plan.edges[1])] : [null, null];
  const final = settlementLong ?? settlement;
  return {
    name: one.name,
    held,
    reached: load?.reached ?? 0,
    message: load?.message ?? null,
    pressure: forces.n / area,
    settlement,
    settlementLong,
    tilt: held && left && right ? (right.displacement[1] - left.displacement[1]) / (2 * plan.halfWidth) : null,
    subgradeModulus: final !== null && final > 0 ? forces.n / area / final : null,
    safety: safetyOf(stageOf(result, one.safety)),
    safetyLong: safetyOf(stageOf(result, one.safetyLong)),
    limitFactor: limit?.ran ? limit.reached * LIMIT_UP_TO : null,
    limitFound: !!limit?.ran && !limit.completed && !limit.exhausted,
  };
}

export function digestFooting(study: FootingStudy, plan: Extract<GroundPlan, { kind: 'footing' }>, result: SoilResult): FootingCaseDigest[] {
  return plan.cases.map((one, k) => footingCase(study, plan, one, k, result));
}

export interface WallDigest {
  stage: string;
  held: boolean;
  message: string | null;
  /** Largest movement of the wall towards the pit, and the depth it is at. */
  move: number;
  moveDepth: number;
  moment: number;
  shear: number;
  /** Largest settlement of the ground behind the wall. */
  settlement: number;
  /** Force in each prop or anchor there, per unit: a push is negative. */
  props: Array<{ id: string; force: number; yielding: boolean }>;
}

export function digestExcavation(_study: ExcavationStudy, plan: Extract<GroundPlan, { kind: 'excavation' }>, result: SoilResult): { stages: WallDigest[]; safety: SafetyDigest | null } {
  const wallNodes = [...new Set(result.mesh.plates.find((p) => p.id === plan.wall)?.beams.flat() ?? [])];
  const surface = result.mesh.nodes.map((n, k) => ({ n, k })).filter(({ n }) => Math.abs(n[1]) < 1e-9 && n[0] < -1e-9).map(({ k }) => k);
  const stages = result.stages.filter((s) => s.kind === 'plastic' && s.ran && s.id !== plan.wall).map((s): WallDigest => {
    let [move, moveDepth] = [0, 0];
    for (const k of wallNodes) {
      const u = s.displacements[k]![0];
      if (u > move) [move, moveDepth] = [u, -result.mesh.nodes[k]![1]];
    }
    const beams = s.plates.find((p) => p.id === plan.wall)?.beams ?? [];
    const peak = (pick: (f: { moment: number; shear: number }) => number) => beams.reduce((m, b) => Math.max(m, Math.abs(pick(b.start)), Math.abs(pick(b.end))), 0);
    return {
      stage: s.id, held: s.completed, message: s.message, move, moveDepth,
      moment: peak((f) => f.moment), shear: peak((f) => f.shear),
      settlement: surface.reduce((m, k) => Math.max(m, -s.displacements[k]![1]), 0),
      props: s.anchors.filter((a) => a.active).map((a) => ({ id: a.id, force: a.force, yielding: a.yielding })),
    };
  });
  return { stages, safety: safetyOf(stageOf(result, plan.safety)) };
}

export interface SlopeDigest {
  held: boolean;
  message: string | null;
  safety: SafetyDigest | null;
  /** Movement of the crest's edge under what is on it, before the strength is touched. */
  crest: [number, number] | null;
}

export function digestSlope(plan: Extract<GroundPlan, { kind: 'slope' }>, result: SoilResult): SlopeDigest {
  const last = stageOf(result, plan.last);
  const first = result.stages.find((s) => !s.completed) ?? null;
  return { held: !!last?.completed, message: first?.message ?? null, safety: safetyOf(stageOf(result, plan.safety)), crest: last?.completed && plan.last !== plan.weight ? watched(last, plan.crest)?.displacement ?? null : null };
}
