/** What the chat holds of a building's floors: under which code they are proposed, and what the person took. */
import { te } from '../../../i18n/engine-text';
import { planBuildingSummary, type PlanBuildingSpec } from '../../../pro/ai-building/plan-spec';
import { concreteRules } from '../project-basis';
import type { KnowledgeCode } from '../rules';
import type { FloorBrief, FloorObjective } from './brief';
import { floorOptions } from './options';

export interface FloorTurn { brief: FloorBrief; code: KnowledgeCode; objective: FloorObjective; taken: string | null }

export function floorTurn(brief: FloorBrief): { floors: FloorTurn; note: string | null } {
  const { code, note } = concreteRules();
  return { floors: { brief, code, objective: brief.objective, taken: null }, note: note && te(note) };
}

/** The building of the floors taken, and what the history says of it. */
export function floorTaken(f: Pick<FloorTurn, 'brief' | 'code'>, id: string): { spec: PlanBuildingSpec; summary: string; note: string } | null {
  const o = floorOptions(f.brief, f.code).options.find((x) => x.id === id);
  if (!o) return null;
  const beams = o.beams ? `, beams ${o.beams.x.b} x ${o.beams.x.h} m along X and ${o.beams.y.b} x ${o.beams.y.h} m along Y` : ', no beams';
  return { spec: o.spec, summary: planBuildingSummary(o.spec), note: `The person took ${id}: slab ${o.slabM} m${beams}. The app drafted it at starting sizes, not verified` };
}
