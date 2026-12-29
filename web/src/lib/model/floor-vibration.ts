/** What a level's floor vibration check needs besides the model: its use, what damps it, and its slab. */
const USES = ['office', 'school', 'concourse', 'shop', 'parking', 'outdoor', 'housing', 'ward', 'laboratory'] as const;
export const FLOOR_USES = USES;

export interface FloorVibrationSettings {
  use?: (typeof USES)[number];
  criterion?: 'peak' | 'response';
  ceiling?: boolean; partitions?: boolean; openPlan?: boolean; light?: boolean;
  /** Concrete above the deck and the height of the deck's ribs, m. */
  tc?: number; hF?: number;
  /** kg/m², in place of the one the solved loads give. */
  mass?: number;
}

export function floorVibrationOf(raw: unknown): Record<string, FloorVibrationSettings> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const within = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && v >= min && v <= max;
  const levels = Object.entries(raw).flatMap(([level, value]): [string, FloorVibrationSettings][] => {
    const v = (value ?? {}) as Record<string, unknown>;
    const flags = (['ceiling', 'partitions', 'openPlan', 'light'] as const).filter((k) => typeof v[k] === 'boolean').map((k) => [k, v[k]]);
    const out: FloorVibrationSettings = {
      ...Object.fromEntries(flags),
      ...(USES.includes(v.use as never) ? { use: v.use as (typeof USES)[number] } : {}),
      ...(v.criterion === 'peak' || v.criterion === 'response' ? { criterion: v.criterion } : {}),
      ...(within(v.tc, 0.03, 1) ? { tc: v.tc } : {}), ...(within(v.hF, 0, 0.5) ? { hF: v.hF } : {}), ...(within(v.mass, 20, 5000) ? { mass: v.mass } : {}),
    };
    return Object.keys(out).length ? [[level, out]] : [];
  });
  return levels.length ? Object.fromEntries(levels) : undefined;
}
