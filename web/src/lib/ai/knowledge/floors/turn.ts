/** What the chat holds of a building's floors: under which code they are proposed, and the draft of the one the person takes. */
import { te } from '../../../i18n/engine-text';
import { planBuildingSummary, type PlanBuildingSpec } from '../../../pro/ai-building/plan-spec';
import type { CREATE_BUILDING_ON_PLAN_TOOL } from '../../capabilities/registry';
import type { ToolCall } from '../../conversation';
import { concreteRules } from '../project-basis';
import type { KnowledgeCode } from '../rules';
import type { FloorBrief, FloorObjective } from './brief';
import { floorOptions } from './options';

const PLAN_TOOL: typeof CREATE_BUILDING_ON_PLAN_TOOL = 'create_building_on_plan';

export interface FloorTurn { brief: FloorBrief; code: KnowledgeCode; objective: FloorObjective }
/** The option a draft was made from, by the turn it was proposed in. */
export interface FloorTaken { turn: number; id: string }

export function floorTurn(brief: FloorBrief): { floors: FloorTurn; note: string | null } {
  const { code, note } = concreteRules();
  return { floors: { brief, code, objective: brief.objective }, note: note && te(note) };
}

/** What is the same on several levels, once, with the list of them. */
function onLevels<T extends { level: string }>(items: readonly T[]): Array<Omit<T, 'level'> & { levels: string[] }> {
  const seen = new Map<string, Omit<T, 'level'> & { levels: string[] }>();
  for (const { level, ...rest } of items) {
    const key = JSON.stringify(rest), at = seen.get(key);
    if (at) at.levels.push(level); else seen.set(key, { levels: [level], ...rest });
  }
  return [...seen.values()];
}

/** The building tool's call that gives the same building, for the AI to correct it from. */
function callOf(s: PlanBuildingSpec): ToolCall {
  return {
    name: PLAN_TOOL,
    input: {
      levels: s.levels.map((l) => ({ name: l.name, elevation: l.z })),
      columns: s.columns.map(({ at, b, h, from, to }) => ({ at, b, h, from, to })),
      beams: onLevels(s.beams).map(({ flat: _, ...b }) => b), slabs: onLevels(s.slabs),
      dead_load: s.deadLoad, live_load: s.liveLoad,
      ...(s.seismicZone !== undefined ? { seismic_zone: s.seismicZone } : {}), ...(s.seismicDesign ? { seismic_design: true } : {}),
    },
  };
}

/** The building of the floors taken, the call that gives it and what the history says of it. */
export function floorTaken(f: Pick<FloorTurn, 'brief' | 'code'>, id: string): { spec: PlanBuildingSpec; call: ToolCall; summary: string; note: string } | null {
  const o = floorOptions(f.brief, f.code).options.find((x) => x.id === id);
  if (!o) return null;
  const beams = o.beams ? `, beams ${o.beams.x.b} x ${o.beams.x.h} m along X and ${o.beams.y.b} x ${o.beams.y.h} m along Y` : ', no beams';
  return { spec: o.spec, call: callOf(o.spec), summary: planBuildingSummary(o.spec), note: `The person took ${id}: slab ${o.slabM} m${beams}. The app drafted it at starting sizes, not verified` };
}
