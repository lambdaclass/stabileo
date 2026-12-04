/**
 * The vehicular live load and the load factors of each code.
 *
 * CIRSOC 801-2019 adopts AASHTO LRFD 2012 with the design vehicles raised 60 % (HL-13_AR,
 * commentary C3.6.1.2): truck 56 + 232 + 232 kN (3.6.1.2.2, rear spacing 4.30 to 9.00 m), tandem
 * 2 × 176 kN at 1.20 m (3.6.1.2.3), lane 15 kN/m over 3.00 m (3.6.1.2.4). Multiple presence
 * (Tabla 3.6.1.1.2-1), dynamic allowance (Tabla 3.6.2.1-1) and the load factors (Tablas 3.4.1-1 and
 * 3.4.1-2) are AASHTO's.
 */
import type { BridgeCode } from './spec';

export interface Axle { offset: number; weight: number }

export interface LiveLoadCode {
  designation: string;
  truck: Axle[];
  /** The truck's rear spacing, varied over [min, max] (the gap before `axle`). */
  truckGap: { axle: number; min: number; max: number };
  tandem: Axle[];
  /** Lane load, kN/m, spread over `loadedWidth`. */
  lane: number;
  loadedWidth: number;
  gauge: number;
  /** Wheel centres stay this far inside the design lane. */
  edge: number;
  im: number;
  imFatigue: number;
  fatigueGap: number;
  /** Multiple presence for 1, 2, 3 and more loaded lanes. */
  presence: [number, number, number, number];
  /** Negative moment and interior reactions: two trucks this far apart, front to rear axle, at this share. */
  twoTrucks: { gap: number; share: number };
  factors: {
    strengthI: { dcMax: number; dcMin: number; dwMax: number; dwMin: number; ll: number };
    serviceI: number;
    serviceIII: number;
    fatigueI: number;
  };
}

const AASHTO_FACTORS: LiveLoadCode['factors'] = {
  strengthI: { dcMax: 1.25, dcMin: 0.9, dwMax: 1.5, dwMin: 0.65, ll: 1.75 },
  serviceI: 1.0,
  serviceIII: 0.8,
  fatigueI: 1.5,
};

const common = { truckGap: { axle: 2, min: 4.3, max: 9 }, loadedWidth: 3, gauge: 1.8, edge: 0.6, im: 0.33, imFatigue: 0.15, fatigueGap: 9, presence: [1.2, 1, 0.85, 0.65] as [number, number, number, number], twoTrucks: { gap: 15, share: 0.9 }, factors: AASHTO_FACTORS };

export const LIVE_LOAD: Readonly<Record<BridgeCode, LiveLoadCode>> = Object.freeze({
  cirsoc801: {
    ...common,
    designation: 'HL-13_AR',
    truck: [{ offset: 0, weight: 56 }, { offset: 4.3, weight: 232 }, { offset: 8.6, weight: 232 }],
    tandem: [{ offset: 0, weight: 176 }, { offset: 1.2, weight: 176 }],
    lane: 15,
  },
  aashto: {
    ...common,
    designation: 'HL-93',
    truck: [{ offset: 0, weight: 35 }, { offset: 4.3, weight: 145 }, { offset: 8.6, weight: 145 }],
    tandem: [{ offset: 0, weight: 110 }, { offset: 1.2, weight: 110 }],
    lane: 9.3,
  },
});

/** The truck with its variable gap set to `gap`. */
export function truckWithGap(code: LiveLoadCode, gap: number): Axle[] {
  const k = code.truckGap.axle;
  const shift = gap - (code.truck[k]!.offset - code.truck[k - 1]!.offset);
  return code.truck.map((a, i) => (i >= k ? { ...a, offset: a.offset + shift } : a));
}

/** CIRSOC 801 C3.6.1.1.2: 95 % of the effect for 100 ≤ ADTT ≤ 1000, 90 % below 100. */
export function adttFactor(adtt: number): number {
  if (adtt < 100) return 0.9;
  if (adtt <= 1000) return 0.95;
  return 1;
}

/** Unit weight of normal concrete, kN/m³ (CIRSOC 801 Tabla 3.5.1-1), without the reinforcement's 0.8. */
export function concreteUnitWeight(fc: number): number {
  return fc <= 35 ? 22.79 : 21.99 + 0.0229 * fc;
}

/** Ec, MPa (CIRSOC 802 5.4.2.4-1 with K1 = 1, wc in kN/m³). */
export function concreteModulus(fc: number): number {
  return 44 * concreteUnitWeight(fc) ** 1.5 * Math.sqrt(fc);
}

/** Weight of reinforced or prestressed concrete for dead load, kN/m³ (Tabla 3.5.1-1, note 1). */
export const reinforcedWeight = (fc: number) => concreteUnitWeight(fc) + 0.8;

export const WEARING_WEIGHT = 22;
