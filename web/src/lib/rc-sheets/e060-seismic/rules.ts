/** E.060 chapter 21: which of its rules a building's concrete follows is set by its lateral system (21.1, 21.2.4, 21.2.5). */
export type E060System = 'frames' | 'dual2' | 'dual1' | 'walls';
export const E060_SYSTEMS: readonly E060System[] = ['frames', 'dual2', 'dual1', 'walls'];
export const DEFAULT_E060_SYSTEM: E060System = 'frames';

/** R₀ of 21.2.4 and 21.2.5: the most a wall's shear is raised by its flexural strength (21.9.5.3). */
export const REDUCTION: Record<E060System, number> = { frames: 8, dual2: 7, dual1: 7, walls: 6 };

/** 21.5 to 21.7 for frames and type II duals; 21.4 for walls and type I duals. */
export type E060Frame = 'special' | 'limited';
export const frameOf = (system: E060System): E060Frame => (system === 'frames' || system === 'dual2' ? 'special' : 'limited');

export interface FrameRules {
  /** The moments at the ends over the nominal ones: 1.25 in 21.5.4.1 and 21.6.5.1, 1 in 21.4.3 (a). */
  probable: number;
  /** The share of a face's hogging strength its sagging strength reaches. */
  faceShare: number;
  shareText: string;
  beam: { shear: string; hoops: string; faces: string; least: string; firstHoop: number };
  column: { shear: string; hoops: string; rho: string; outside: string; joint: string; lap: string };
}

export const FRAME_RULES: Record<E060Frame, FrameRules> = {
  special: {
    probable: 1.25, faceShare: 1 / 2, shareText: '1/2',
    beam: { shear: '21.5.4.1', hoops: '21.5.3.2', faces: '21.5.2.2', least: '21.5.2.1', firstHoop: 0.05 },
    column: { shear: '21.6.5.1', hoops: '21.6.4.2', rho: '21.6.3.1', outside: '21.6.4.5', joint: '21.7.3.1', lap: '21.6.3.2' },
  },
  limited: {
    probable: 1, faceShare: 1 / 3, shareText: '1/3',
    beam: { shear: '21.4.3', hoops: '21.4.4.4', faces: '21.4.4.3', least: '21.4.4.1', firstHoop: 0.1 },
    column: { shear: '21.4.3', hoops: '21.4.5.3', rho: '21.4.5.1', outside: '21.4.5.4', joint: '21.4.5.5', lap: '12.17' },
  },
};

/** 21.3.2: the concrete of what resists the earthquake, MPa. */
export const FC_RANGE = { min: 21, max: 55 } as const;
export const concreteAllowed = (fc: number): boolean => fc >= FC_RANGE.min - 1e-9 && fc <= FC_RANGE.max + 1e-9;

/** 21.4.4.4, 21.4.5.3, 21.9.7.6 (d): 8 mm up to 5/8", 3/8" up to 1", 1/2" past it; 21.5.3.2 starts at 3/8". */
export function leastHoop(longDia: number, frame: E060Frame, member: 'beam' | 'column' | 'wall'): number {
  if (longDia > 25.4) return 12.7;
  return longDia > 16 || (frame === 'special' && member === 'beam') ? 9.5 : 8;
}

export interface SpacingTerm { name: string; value: number }
const least = (terms: SpacingTerm[]) => ({ terms, value: Math.min(...terms.map((x) => x.value)), text: terms.map((x) => x.name).join('; ') });

/** The hoops of a beam's 2h from each face, m: 21.5.3.2, and 21.4.4.4, whose d/4 need not go under 150 mm. */
export function beamHoopSpacing(frame: E060Frame, d: number, thinnest: number, hoop: number) {
  return least([
    frame === 'special' ? { name: 'd/4', value: d / 4 } : { name: 'max(d/4; 150 mm)', value: Math.max(d / 4, 0.15) },
    frame === 'special' ? { name: '8·db', value: 8 * thinnest / 1000 } : { name: '10·db', value: 10 * thinnest / 1000 },
    { name: '24·de', value: 24 * hoop / 1000 }, { name: '300 mm', value: 0.3 },
  ]);
}

/** The hoops along a beam's lap, m: 21.5.2.3, and 21.4.4.5, which asks no more there than elsewhere. */
export const lapHoopSpacing = (frame: E060Frame, d: number): number => (frame === 'special' ? Math.min(d / 4, 0.15) : d / 2);

/** The hoops of a column over Lo, m: 21.6.4.2 and 21.4.5.3. */
export function columnHoopSpacing(frame: E060Frame, minDim: number, thinnest: number) {
  return least([
    frame === 'special' ? { name: 'b/3', value: minDim / 3 } : { name: 'b/2', value: minDim / 2 },
    frame === 'special' ? { name: '6·db', value: 6 * thinnest / 1000 } : { name: '8·db', value: 8 * thinnest / 1000 },
    { name: '100 mm', value: 0.1 },
  ]);
}

/** Lo of 21.6.4.4 and 21.4.5.3, m. */
export const confinedLength = (b: number, h: number, lu: number): number => Math.max(b, h, lu / 6, 0.5);

/** Past Lo, m: 21.6.4.5 and 21.4.5.4 with 7.10.5.2, both with the d/2 of 11.5.5.1. */
export function columnOutsideSpacing(frame: E060Frame, o: { minDim: number; d: number; thinnest: number; hoop: number }) {
  return frame === 'special'
    ? least([{ name: '10·db', value: o.thinnest / 100 }, { name: '250 mm', value: 0.25 }, { name: 'd/2', value: o.d / 2 }])
    : least([{ name: '16·db', value: 16 * o.thinnest / 1000 }, { name: '48·de', value: 48 * o.hoop / 1000 }, { name: 'b', value: o.minDim }, { name: 'd/2', value: o.d / 2 }, { name: '300 mm', value: 0.3 }]);
}

/** Ash/s of (21-3) and (21-4) across one direction, cm²/m: `core` is bc, centre to centre of the hoop. */
export function ashPerMetre(o: { core: number; ag: number; ach: number; fc: number; fy: number }): number {
  return Math.max(0.3 * (o.ag / o.ach - 1), 0.09) * o.core * o.fc / o.fy * 1e4;
}

/** The column's hoops held apart at most, m (21.6.4.3), and a beam's legs in its confined ends (21.5.3.3). */
export const LEGS_APART = { column: 0.35, beam: 0.3 } as const;

/** What the earthquake's shear at a beam's ends is added to: 1.25·(CM + CV) of 9.2.3. */
export const E060_GRAVITY = { D: 1.25, L: 1.25, S: 1.25 } as const;
/** 21.7.2.1 and 21.6.2.2. */
export const E060_JOINT = { overstrength: 1.25, strongColumn: 1.2 } as const;
export const E060_JOINT_CLAUSES = { strongColumn: '21.6.2.2', shear: '21.7.4' } as const;
