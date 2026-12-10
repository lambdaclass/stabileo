/**
 * What the engineer asks of a joint the program sizes: what to spend least on, how much of each
 * part's strength to use at most and at least, and the stock to size it from. The stock is what a shop keeps
 * and an erector bolts up without mixing: a few bolt diameters in one grade, a series of plate
 * thicknesses and of weld legs, a few anchor sizes; and how many of each one project may use.
 */
import { BOLT_DIAMETERS } from '../connections';
import { BOLT_GRADES, type BoltGrade } from '../../connection/bolted-joint';

export type DesignObjective = 'cost' | 'weight' | 'bolts';

export interface JointPreferences {
  objective: DesignObjective;
  /** The largest share of a part's strength a design may use, below 1 to keep a reserve. */
  target: number;
  /** The least share a design should use: a part used less is made smaller while the code allows it. */
  floor: number;
  grade: BoltGrade;
  /** Bolt diameters in stock, mm. */
  diameters: number[];
  /** How many of them one project may use at most: fewer sizes are fewer mistakes on site. */
  maxDiameters: number;
  /** Plate thicknesses in stock, mm. */
  thicknesses: number[];
  maxThicknesses: number;
  /** Fillet weld legs, mm. */
  legs: number[];
  /** Anchor rod diameters, mm. */
  anchorDiameters: number[];
}

export const PLATE_SERIES = [6, 8, 10, 12, 16, 20, 25, 32, 40] as const;
export const LEG_SERIES = [5, 6, 8, 10, 12, 16] as const;
export const ANCHOR_SERIES = [16, 20, 24, 30, 36] as const;

export const DEFAULT_PREFERENCES: JointPreferences = {
  objective: 'cost',
  target: 0.9,
  floor: 0.7,
  grade: 'A325',
  diameters: [16, 20, 24],
  maxDiameters: 2,
  thicknesses: [8, 10, 12, 16, 20, 25],
  maxThicknesses: 4,
  legs: [5, 6, 8, 10, 12],
  anchorDiameters: [20, 24, 30],
};

const sizes = (raw: unknown, allowed: readonly number[]): number[] | null => {
  if (!Array.isArray(raw)) return null;
  const kept = [...new Set(raw.filter((v): v is number => typeof v === 'number' && allowed.includes(v)))].sort((a, b) => a - b);
  return kept.length ? kept : null;
};
const count = (raw: unknown, most: number): number | null => (typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= most ? raw : null);

/** Preferences read back from a saved project, each field its default where it cannot be read. */
export function readPreferences(raw: unknown): JointPreferences {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof JointPreferences, unknown>>;
  const d = DEFAULT_PREFERENCES;
  const target = typeof p.target === 'number' && p.target >= 0.5 && p.target <= 1 ? p.target : d.target;
  const floor = typeof p.floor === 'number' && p.floor >= 0 && p.floor <= target ? p.floor : Math.min(d.floor, target);
  return {
    objective: p.objective === 'weight' || p.objective === 'bolts' || p.objective === 'cost' ? p.objective : d.objective,
    target,
    floor,
    grade: BOLT_GRADES.includes(p.grade as BoltGrade) ? (p.grade as BoltGrade) : d.grade,
    diameters: sizes(p.diameters, BOLT_DIAMETERS) ?? [...d.diameters],
    maxDiameters: count(p.maxDiameters, BOLT_DIAMETERS.length) ?? d.maxDiameters,
    thicknesses: sizes(p.thicknesses, PLATE_SERIES) ?? [...d.thicknesses],
    maxThicknesses: count(p.maxThicknesses, PLATE_SERIES.length) ?? d.maxThicknesses,
    legs: sizes(p.legs, LEG_SERIES) ?? [...d.legs],
    anchorDiameters: sizes(p.anchorDiameters, ANCHOR_SERIES) ?? [...d.anchorDiameters],
  };
}

/** The smallest size of `stock` at least `need`, or the largest when none is. */
export const atLeast = (stock: readonly number[], need: number): number => stock.find((s) => s >= need - 1e-9) ?? stock[stock.length - 1]!;
