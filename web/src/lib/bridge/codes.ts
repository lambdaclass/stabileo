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

/** Concrete's coefficient of thermal expansion, 1/°C (CIRSOC 802 5.4.2.2). */
export const CONCRETE_ALPHA = 10.8e-6;

/** Rise and fall of a concrete deck from the temperature it is set at (CIRSOC 801 Tabla 3.12.2.1-1, Procedure A). */
export function temperatureRange(climate: 'moderate' | 'cold', setTemp: number): { rise: number; fall: number; min: number; max: number } {
  const min = climate === 'cold' ? -18 : -12, max = 27;
  return { rise: Math.max(0, max - setTemp), fall: Math.max(0, setTemp - min), min, max };
}

/** Braking force on one lane, kN (3.6.4): the larger of 25 % of the truck's or tandem's axles and 5 % of either with the lane load over `length`. */
export function brakingPerLane(code: LiveLoadCode, length: number): number {
  const truck = code.truck.reduce((n, a) => n + a.weight, 0), tandem = code.tandem.reduce((n, a) => n + a.weight, 0);
  const lane = code.lane * length;
  return Math.max(0.25 * truck, 0.25 * tandem, 0.05 * (truck + lane), 0.05 * (tandem + lane));
}

const CHECK_ARTICLE: Readonly<Record<string, string>> = {
  strandJack: '5.9.3', strandService: '5.9.3', transferComp: '5.9.4.1.1', transferTension: '5.9.4.1.2',
  servicePerm: '5.9.4.2.1', serviceTotal: '5.9.4.2.1', deckTotal: '5.9.4.2.1', serviceTension: '5.9.4.2.2',
  flexure: '5.7.3.2', minSteel: '5.7.3.3.2', flexureNeg: '5.7.3.2', shear: '5.8.3.4.3',
  interfaceShear: '5.8.4.1', longSteel: '5.8.3.5', minStirrups: '5.8.2.5', stirrupSpacing: '5.8.2.7',
};

/** The code a check is cited by, as chosen: CIRSOC 802-2019 adopts AASHTO LRFD 2012 article by article, so the numbers are the same. */
export function checkCitation(code: BridgeCode, key: string, kind: 'girder' | 'strip' | 'spine'): string {
  if (key === 'liveDeflection') return `${code === 'aashto' ? 'AASHTO LRFD 2012' : 'CIRSOC 801'} 2.5.2.6.2`;
  const article = key === 'shear' && kind !== 'girder' ? '5.8.3.4.1' : CHECK_ARTICLE[key] ?? '';
  return `${code === 'aashto' ? 'AASHTO LRFD 2012' : 'CIRSOC 802'} ${article}`;
}

/** The loads code as cited, its table of temperature ranges and its braking article. */
export function loadsCitation(code: BridgeCode): { code: string; temperature: string; braking: string } {
  return code === 'aashto'
    ? { code: 'AASHTO LRFD 2012', temperature: 'AASHTO LRFD 2012 Table 3.12.2.1-1', braking: 'AASHTO LRFD 2012 3.6.4' }
    : { code: 'CIRSOC 801', temperature: 'CIRSOC 801 Tabla 3.12.2.1-1', braking: 'CIRSOC 801 3.6.4' };
}
