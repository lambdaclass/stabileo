import { AiActionError } from '../../capabilities/limits';
import { tp } from '../../../i18n';
import type { SeismicZoneNumber } from '../../../pro/ai-building/spec';

export const FLOOR_OBJECTIVES = ['concrete', 'depth', 'weight'] as const;
export type FloorObjective = (typeof FLOOR_OBJECTIVES)[number];

/** A regular concrete building by its spans: what the floor systems are proposed and sized for. */
export interface FloorBrief {
  spansX: number[];
  spansY: number[];
  storeys: number;
  storeyM: number;
  /** Superimposed on the floor's own weight, kN/m². */
  deadKnM2: number;
  liveKnM2: number;
  /** The deepest floor allowed, beams included, m. */
  maxDepthM?: number;
  seismicZone?: SeismicZoneNumber;
  seismicDesign?: boolean;
  objective: FloorObjective;
  /** What the request left out and the app took. */
  assumed: Array<'storeyM' | 'deadKnM2' | 'liveKnM2'>;
}

const DEFAULTS = { storeyM: 3, deadKnM2: 1.5, liveKnM2: 2 } as const;
const bad = (detail: string): never => { throw new AiActionError(tp('ai.bld.bad', { detail })); };

function num(v: unknown, name: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) bad(`${name} must be a number between ${min} and ${max}`);
  return v as number;
}

function spans(v: unknown, name: string): number[] {
  if (!Array.isArray(v) || !v.length || v.length > 12) bad(`${name} must list 1 to 12 spans, m`);
  return (v as unknown[]).map((x, i) => num(x, `${name}[${i}]`, 2, 30));
}

export function parseFloorBrief(o: Record<string, unknown>): FloorBrief {
  const assumed: FloorBrief['assumed'] = [];
  const given = (key: 'storeyM' | 'deadKnM2' | 'liveKnM2', name: string, min: number, max: number) => {
    if (o[name] !== undefined) return num(o[name], name, min, max);
    assumed.push(key);
    return DEFAULTS[key];
  };
  const storeys = num(o.storeys, 'storeys', 1, 60);
  if (!Number.isInteger(storeys)) bad('storeys must be a whole number');
  const zone = o.seismic_zone;
  if (zone !== undefined && ![0, 1, 2, 3, 4].includes(zone as number)) bad('seismic_zone must be 0 to 4');
  return {
    spansX: spans(o.spans_x, 'spans_x'), spansY: spans(o.spans_y, 'spans_y'), storeys,
    storeyM: given('storeyM', 'storey_height_m', 2.2, 8),
    deadKnM2: given('deadKnM2', 'dead_load', 0, 15), liveKnM2: given('liveKnM2', 'live_load', 0, 20),
    ...(o.max_depth_m !== undefined ? { maxDepthM: num(o.max_depth_m, 'max_depth_m', 0.1, 3) } : {}),
    ...(zone !== undefined ? { seismicZone: zone as SeismicZoneNumber } : {}), ...(o.seismic_design === true ? { seismicDesign: true } : {}),
    objective: FLOOR_OBJECTIVES.includes(o.objective as FloorObjective) ? o.objective as FloorObjective : 'concrete',
    assumed,
  };
}
