/**
 * The vehicular live load and the load factors of each code.
 *
 * CIRSOC 801-2019 adopts AASHTO LRFD 2012 with the design vehicles raised 60 % (HL-13_AR,
 * commentary C3.6.1.2): truck 56 + 232 + 232 kN (3.6.1.2.2, rear spacing 4.30 to 9.00 m), tandem
 * 2 × 176 kN at 1.20 m (3.6.1.2.3), lane 15 kN/m over 3.00 m (3.6.1.2.4). Multiple presence
 * (Tabla 3.6.1.1.2-1), dynamic allowance (Tabla 3.6.2.1-1) and the load factors (Tablas 3.4.1-1 and
 * 3.4.1-2) are AASHTO's.
 */
import type { BridgeCode, BridgeSpec } from './spec';
import { ecm } from './ec2';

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

/**
 * EN 1990 Annex A2 Table A2.4(B), set B, recommended: permanent actions 1.35 unfavourable and 1.00
 * favourable, road traffic (gr1a) 1.35. The truck, tandem and lane fields stand for LM1's lane 1
 * where code written for the AASHTO model reads them; LM1 itself is `lm1.ts`.
 */
const EUROCODE: LiveLoadCode = {
  ...common,
  designation: 'LM1',
  truck: [{ offset: 0, weight: 300 }, { offset: 1.2, weight: 300 }],
  truckGap: { axle: 1, min: 1.2, max: 1.2 },
  tandem: [{ offset: 0, weight: 300 }, { offset: 1.2, weight: 300 }],
  lane: 27, loadedWidth: 3, gauge: 2, edge: 0.5, im: 0, imFatigue: 0,
  presence: [1, 1, 1, 1], twoTrucks: { gap: 15, share: 0 },
  factors: { strengthI: { dcMax: 1.35, dcMin: 1, dwMax: 1.35, dwMin: 1, ll: 1.35 }, serviceI: 1, serviceIII: 1, fatigueI: 1 },
};

export const LIVE_LOAD: Readonly<Record<BridgeCode, LiveLoadCode>> = Object.freeze({
  eurocode: EUROCODE,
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

/**
 * The concrete the model is built of under each code: its modulus and unit weight, its coefficient
 * of thermal expansion and the surfacing's unit weight. CIRSOC: Ec of 5.4.2.4-1 and the weights of
 * Tabla 3.5.1-1. Eurocode: Ecm of EN 1992-1-1 Table 3.1 with fck read from f'c; EN 1991-1-1 Table
 * A.1, 24 + 1 kN/m³ for reinforced or prestressed concrete; Table A.6, asphalt 24 to 25 kN/m³
 * (the upper value); EN 1991-1-5 Table C.1, 10·10⁻⁶ /°C.
 */
export interface ConcreteRules { modulus: (fc: number) => number; weight: (fc: number) => number; alpha: number; wearing: number }

const CIRSOC_CONCRETE: ConcreteRules = { modulus: concreteModulus, weight: reinforcedWeight, alpha: CONCRETE_ALPHA, wearing: WEARING_WEIGHT };
const EC_CONCRETE: ConcreteRules = { modulus: ecm, weight: () => 25, alpha: 10e-6, wearing: 25 };

export const concreteOf = (code: BridgeCode): ConcreteRules => (code === 'eurocode' ? EC_CONCRETE : CIRSOC_CONCRETE);

/** Shade air temperatures the Eurocode starts from when the bridge gives none, °C. */
export const DEFAULT_SHADE = Object.freeze({ min: -15, max: 35 });

/**
 * The uniform temperature's rise and fall from the temperature the deck is set at, and those the
 * bearings and joints are designed for, °C. CIRSOC 801 / AASHTO: Procedure A (Tabla 3.12.2.1-1), the
 * same for both. EN 1991-1-5 for a concrete deck (type 3): Te,max = Tmax + 2 and Te,min = Tmin + 8
 * (Figure 6.1), ΔTN,exp = Te,max − T0 and ΔTN,con = T0 − Te,min (6.1.3.3(3)), each 10 °C more for
 * bearings and joints since T0 is given (6.1.3.3 Note 2).
 */
export function bridgeTemperature(spec: Pick<BridgeSpec, 'code' | 'loads'>): { rise: number; fall: number; bearingRise: number; bearingFall: number } {
  const l = spec.loads;
  if (spec.code !== 'eurocode') {
    const r = temperatureRange(l.climate, l.setTemp);
    return { rise: r.rise, fall: r.fall, bearingRise: r.rise, bearingFall: r.fall };
  }
  const shade = l.shade ?? DEFAULT_SHADE;
  const rise = Math.max(0, shade.max + 2 - l.setTemp), fall = Math.max(0, l.setTemp - (shade.min + 8));
  return { rise, fall, bearingRise: rise + 10, bearingFall: fall + 10 };
}

/** EN 1991-2 4.4.1(2): Q1k = 0.6·αQ1·(2Q1k) + 0.10·αq1·q1k·w1·L, within 180·αQ1 and 900 kN, for the whole carriageway. */
export function brakingEurocode(length: number, laneWidth: number): number {
  return Math.min(900, Math.max(180, 0.6 * 2 * 300 + 0.1 * 9 * laneWidth * length));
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

const EC_CHECK_ARTICLE: Readonly<Record<string, string>> = {
  strandJack: 'EN 1992-1-1 5.10.2.1', strandTransfer: 'EN 1992-1-1 5.10.3(2)', strandService: 'EN 1992-1-1 7.2(5)',
  transferComp: 'EN 1992-1-1 5.10.2.2(5)', transferTension: 'EN 1992-1-1 7.1(2)', servicePerm: 'EN 1992-1-1 7.2(3)',
  serviceTotal: 'EN 1992-2 7.2(102)', deckTotal: 'EN 1992-2 7.2(102)', decompression: 'EN 1992-2 7.3.1 Table 7.101N',
  crackFrequent: 'EN 1992-2 7.3.1 Table 7.101N', flexure: 'EN 1992-1-1 6.1, 8.10.2.3', robustness: 'EN 1992-2 6.1(109), 6.1(110)',
  flexureNeg: 'EN 1992-1-1 6.1', shear: 'EN 1992-1-1 6.2.2, 6.2.3', interfaceShear: 'EN 1992-1-1 6.2.5',
  longSteel: 'EN 1992-1-1 6.2.3(7), 9.2.1.4', minStirrups: 'EN 1992-1-1 9.2.2(5)', stirrupSpacing: 'EN 1992-1-1 9.2.2(6)',
};

/** The code a check is cited by, as chosen: CIRSOC 802-2019 adopts AASHTO LRFD 2012 article by article, so the numbers are the same. */
export function checkCitation(code: BridgeCode, key: string, kind: 'girder' | 'strip' | 'spine'): string {
  if (code === 'eurocode') return key === 'shear' && kind !== 'girder' ? 'EN 1992-1-1 6.2.2, 6.2.3' : EC_CHECK_ARTICLE[key] ?? 'EN 1992-1-1';
  if (key === 'liveDeflection') return `${code === 'aashto' ? 'AASHTO LRFD 2012' : 'CIRSOC 801'} 2.5.2.6.2`;
  const article = key === 'shear' && kind !== 'girder' ? '5.8.3.4.1' : CHECK_ARTICLE[key] ?? '';
  return `${code === 'aashto' ? 'AASHTO LRFD 2012' : 'CIRSOC 802'} ${article}`;
}

/** A dictionary key in the code's wording: under the Eurocode its `.ec` variant (ULS, characteristic, frequent, fck) where AASHTO's says Strength I, Service I or III, f'c. */
export const ecKey = (key: string, code?: BridgeCode) => (code === 'eurocode' ? `${key}.ec` : key);

/** The symbols the charts label demand and resistance with. */
export const symbolsOf = (code?: BridgeCode) => (code === 'eurocode' ? { mu: 'MEd', mr: 'MRd', vu: 'VEd', vr: 'VRd' } : { mu: 'Mu', mr: 'φMn', vu: 'Vu', vr: 'φVn' });

/** The concrete design code a bridge is checked by, as named. */
export const designCodeName = (code: BridgeCode) => (code === 'aashto' ? 'AASHTO LRFD 2012' : code === 'eurocode' ? 'EN 1992-1-1 / EN 1992-2' : 'CIRSOC 802');

/** The loads code as cited, its table of temperature ranges and its braking article. */
export function loadsCitation(code: BridgeCode): { code: string; temperature: string; braking: string } {
  if (code === 'eurocode') return { code: 'EN 1991-2', temperature: 'EN 1991-1-5 6.1.3', braking: 'EN 1991-2 4.4.1' };
  return code === 'aashto'
    ? { code: 'AASHTO LRFD 2012', temperature: 'AASHTO LRFD 2012 Table 3.12.2.1-1', braking: 'AASHTO LRFD 2012 3.6.4' }
    : { code: 'CIRSOC 801', temperature: 'CIRSOC 801 Tabla 3.12.2.1-1', braking: 'CIRSOC 801 3.6.4' };
}
