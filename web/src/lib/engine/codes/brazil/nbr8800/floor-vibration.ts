/** Floor vibration from walking by NBR 8800:2024 Annex I, the simplified method of I.2 for regular floors. */
const E = 2e11, G = 9.81, PERSON = 750;

/** Table I.3: the peak acceleration, m/s², and the response factor; the hospital rows at their stricter end. */
export const COMFORT = {
  office: [0.05, 8], school: [0.05, 8], concourse: [0.15, 24], shop: [0.05, 8], parking: [0.15, 24], outdoor: [0.2, 32], housing: [0.05, 8], ward: [0.025, 4], laboratory: [0.006, 1],
} as const satisfies Record<string, readonly [number, number]>;
export type FloorUse = keyof typeof COMFORT;

/** Table I.2, the components of the critical damping ratio; the partitions at the lower end of their range. */
export const DAMPING = { structure: 0.01, ceiling: 0.01, partitions: 0.02 } as const;
export const USE_DAMPING: Readonly<Record<FloorUse, number>> = { office: 0.01, school: 0.01, concourse: 0, shop: 0.01, parking: 0.005, outdoor: 0.005, housing: 0.01, ward: 0.01, laboratory: 0 };

/** Lengths in m, inertias in m⁴ of steel (the slab's per metre), mass in kg/m². */
export interface FloorBay {
  mass: number; Lb: number; b: number; Ib: number; Is: number;
  /** Spacings of the secondary beams along a main beam; 1 leaves the floor without main beams between columns. */
  spacings: number; Ip: number;
  /** Bays of the main and of the secondary beams. */
  np: number; nb: number;
  edge?: 'secondary' | 'main' | undefined;
  use: FloorUse; ceiling: boolean; partitions: boolean; openPlan: boolean;
}

export interface FloorMode { mode: 'A' | 'B'; delta: number; f0: number; mass: number; ap: number; R: number }

export function dampingOf(f: Pick<FloorBay, 'use' | 'ceiling' | 'partitions' | 'openPlan'>): number {
  return DAMPING.structure + (f.use === 'office' && f.openPlan ? 0.005 : USE_DAMPING[f.use]) + (f.ceiling ? DAMPING.ceiling : 0) + (f.partitions ? DAMPING.partitions : 0);
}

/** I.2.4: the peak acceleration and the response factor of a mode. */
export function walkingResponse(f0: number, mass: number, damping: number): { ap: number; R: number } {
  const zeta = f0 <= 5 ? 0.15 : 0.1, weight = f0 < 4 ? 0.5 * Math.sqrt(f0) : f0 > 8 ? 8 / f0 : 1;
  return { ap: 0.55 * PERSON * Math.exp(-0.35 * f0) / (2 * mass * damping), R: zeta * PERSON * weight / (2 * Math.SQRT2 * mass * damping) / 0.005 };
}

/** The deflection of a main beam of span ne·b under the secondary beams, times I_p·384·E/(m·g·b); Table I.1. */
const mainTerm = (ne: number, b: number, Lb: number): number => (ne === 2 ? 8 * 8 : ne === 3 ? 368 : 5 * ne ** 4) * b ** 3 * Lb;

export function floorModes(f: FloorBay): FloorMode[] {
  const unit = f.mass * G * f.b / (384 * E), slab = f.b ** 3 / f.Is, Lp = f.spacings * f.b, damping = dampingOf(f);
  const Bb = Math.min((f.edge === 'secondary' ? 1 : 2) * f.Lb * (f.Is * f.b / f.Ib) ** 0.25, 2 / 3 * f.np * Lp), Mb = 0.5 * f.mass * f.Lb * Bb;
  const read = (mode: 'A' | 'B', delta: number, mass: number): FloorMode => { const f0 = 18 / Math.sqrt(delta * 1e3); return { mode, delta, f0, mass, ...walkingResponse(f0, mass, damping) }; };
  const modes = [read('A', unit * (5 * f.Lb ** 4 / f.Ib + slab), Mb)];
  if (f.spacings < 2) return modes;
  const beams = unit * f.Lb ** 4 / f.Ib, main = unit * mainTerm(f.spacings, f.b, f.Lb) / f.Ip;
  const Bp = f.edge === 'main' ? 2 / 3 * f.Lb : Math.min(1.8 * Lp * (f.Ib * f.Lb / (f.Ip * f.b)) ** 0.25, 2 / 3 * f.nb * f.Lb), Mp = 0.5 * f.mass * Lp * Bp;
  const reduced = main * Math.min(1, Math.max(0.5, Lp / Bb));
  modes.push(read('B', main + beams + unit * slab, (beams * Mb + reduced * Mp) / (beams + reduced)));
  return modes;
}

export type VibrationVerdict = 'ok' | 'fail' | 'outside';
export interface AssessedMode extends FloorMode { ratio: number; verdict: VibrationVerdict }

/** I.2.4 and I.2.5: the designer picks the peak acceleration or the response factor. The simplified method does not reach a floor whose lowest frequency is above 9 Hz (I.2.1). */
export function assessFloor(f: FloorBay, criterion: 'peak' | 'response'): AssessedMode[] {
  const [apLimit, rLimit] = COMFORT[f.use], modes = floorModes(f), outside = Math.min(...modes.map((m) => m.f0)) > 9;
  return modes.map((m) => {
    if (m.f0 < 3) return { ...m, ratio: 3 / m.f0, verdict: 'fail' };
    const ratio = criterion === 'peak' ? m.ap / apLimit : m.R / rLimit;
    return { ...m, ratio, verdict: outside ? 'outside' : ratio <= 1 ? 'ok' : 'fail' };
  });
}

/** I.1.7: E over the dynamic modulus of normal or light concrete. */
export const dynamicRatio = (light: boolean): number => 200 / (light ? 22 : 38);

/** The uncracked composite inertia of Table I.1's note, m⁴ of steel, with the slab the width of L.2.2.1: half of it for a beam with slab on one side only. */
export function uncrackedInertia(s: { a: number; iy: number; h: number }, slab: { tc: number; hF: number; light: boolean }, L: number, spacing: number, oneSided = false): number {
  const area = Math.min(L / 4, spacing) * (oneSided ? 0.5 : 1) / dynamicRatio(slab.light) * slab.tc, arm = s.h / 2 + slab.hF + slab.tc / 2;
  return s.iy + area * slab.tc ** 2 / 12 + s.a * area / (s.a + area) * arm ** 2;
}

export const slabInertia = (slab: { tc: number; light: boolean }): number => slab.tc ** 3 / 12 / dynamicRatio(slab.light);

/** I.1.5: the share of the live load that stays on the floor. */
export const liveShare = (use: FloorUse): number => (use === 'parking' || use === 'concourse' || use === 'outdoor' ? 0 : 0.1);
