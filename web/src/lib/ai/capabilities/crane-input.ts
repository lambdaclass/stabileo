import type { CombinationCode } from '../../codes/families/load-codes';
import type { ShedParams } from '../../engine/generators/shed';
import { tp } from '../../i18n';
import { craneCaseCount, DEFAULT_WHEEL_BASE_M, estimatedWheelLoadKn, stationPositions, WHEEL_PATCH, type CraneInput } from '../crane-loads';
import { AiActionError } from './limits';
import { fail, num, obj, oneOf } from './read-input';

/** The manufacturer's least wheel load, which cannot exceed the largest one given with it. */
function leastOf(c: Record<string, unknown>): number {
  const least = num(c.least_wheel_load_kn, 'crane.least_wheel_load_kn');
  if (least < 0) fail('crane.least_wheel_load_kn must not be negative');
  if (c.wheel_load_kn !== undefined && least > num(c.wheel_load_kn, 'crane.wheel_load_kn')) fail('crane.least_wheel_load_kn must not exceed crane.wheel_load_kn');
  // With no largest wheel load given, the app estimates it from the capacity: the least cannot exceed that either.
  if (c.wheel_load_kn === undefined && c.capacity_t !== undefined && least > estimatedWheelLoadKn(num(c.capacity_t, 'crane.capacity_t'))) {
    fail(`crane.least_wheel_load_kn must not exceed the largest wheel load estimated from the capacity, ${estimatedWheelLoadKn(num(c.capacity_t, 'crane.capacity_t'))} kN; give wheel_load_kn`);
  }
  return least;
}

/** A crane figure that must be a positive number when given (zero or negative is refused, not ignored). */
function positive(c: Record<string, unknown>, key: string): number | undefined {
  if (c[key] === undefined || c[key] === null) return undefined;
  const v = num(c[key], `crane.${key}`);
  if (!(v > 0)) fail(`crane.${key} must be greater than zero`);
  return v;
}

/** Most cranes the loads enumerate in every combination of their states: with three, the cases run into the thousands. */
export const MAX_ENUMERATED_CRANES = 2;

/** Refuses, with its count, an enumeration of crane positions past what the browser solves, before anything is drawn. */
function craneCost(cranes: number, frames: number): void {
  if (cranes <= MAX_ENUMERATED_CRANES) return;
  const positions = stationPositions(frames);
  const { column, runway } = craneCaseCount(cranes, positions);
  fail(`${cranes} cranes give ${column + runway} crane cases (every group of cranes in every state at ${positions} wheel positions over the frames), each in every combination with wind: too many to solve here. Tell the person this count, and ask which spans have a crane that may stand at the same frame as another (crane.in_spans, at most ${MAX_ENUMERATED_CRANES}), or to design the crane frames apart`);
}

/** Refuses a wheel base the runway cannot carry, before the runway is drawn (no loads would follow). */
function craneFits(c: NonNullable<ShedParams['crane']>, runwayM: number): void {
  const base = c.wheelBaseM ?? DEFAULT_WHEEL_BASE_M;
  if (!(base > WHEEL_PATCH)) fail(`crane.wheel_base_m must be more than ${WHEEL_PATCH} m`);
  if (base > runwayM + 1e-9) fail(`crane.wheel_base_m of ${base} m does not fit on the ${runwayM} m runway (frames − 1 bays of bay_m): ask for the end-truck wheel base, or more frames`);
}

/**
 * Refuses a crane's figures that no crane can have together: the four static wheel loads with the
 * trolley at one rail carry the bridge, the trolley and the lifted load (§4.9.1), so the bridge they
 * leave must weigh something, and the wheels' difference across the bridge cannot exceed half the
 * moving load (the trolley at a rail).
 */
function craneConsistent(c: NonNullable<ShedParams['crane']>): void {
  const G = 9.81, cap = c.capacityT!, trolley = c.trolleyT ?? 0;
  const largest = c.wheelLoadKn ?? estimatedWheelLoadKn(cap);
  const moving = ((cap + trolley) * G) / 2;
  const least = c.leastWheelLoadKn ?? largest - moving;
  if (!(least > 0)) fail(`crane: a largest wheel load of ${largest} kN cannot carry ${cap} t lifted${c.trolleyT !== undefined ? ` and a ${trolley} t trolley` : ''} on two wheels (it leaves the far rail's wheels ${least.toFixed(1)} kN): check the data sheet's wheel load and capacity`);
  if (largest - least > moving + 1e-6) fail(`crane: the wheel loads differ by ${(largest - least).toFixed(1)} kN, more than half the lifted load and trolley (${moving.toFixed(1)} kN) can make them differ: check the data sheet's least wheel load${c.trolleyT === undefined ? ' and give the trolley weight' : ''}`);
  const bridge = (2 * (largest + least)) / G - cap - trolley;
  if (!(bridge > 0)) fail(`crane: the wheel loads (${largest} and ${least} kN) carry less than the ${cap} t lifted and the ${trolley} t trolley, leaving no bridge weight: check the data sheet`);
}

export function craneOf(raw: unknown, spans = 1): ShedParams['crane'] {
  if (raw === undefined || raw === null || raw === false) return null;
  const c = obj(raw);
  const operation = c.operation === undefined ? undefined : oneOf(c.operation, ['cab', 'pendant', 'hand'] as const, 'crane.operation', 'cab');
  const serviceClass = c.service_class === undefined || c.service_class === null ? undefined : oneOf(c.service_class, ['A', 'B', 'C', 'D', 'E', 'F'] as const, 'crane.service_class', 'C');
  for (const key of ['capacity_t', 'wheel_load_kn', 'wheel_base_m', 'bracket_m'] as const) positive(c, key);
  if (c.trolley_t !== undefined && c.trolley_t !== null && !(num(c.trolley_t, 'crane.trolley_t') >= 0)) fail('crane.trolley_t must not be negative');
  let inSpans: number[] | undefined;
  if (c.in_spans !== undefined && c.in_spans !== null) {
    if (!Array.isArray(c.in_spans) || !c.in_spans.length || !c.in_spans.every((n) => Number.isInteger(n) && n >= 1 && n <= spans)) fail(`crane.in_spans must list spans from 1 to ${spans}`);
    inSpans = [...new Set(c.in_spans as number[])].sort((a, b) => a - b);
  }
  return {
    ...(inSpans ? { inSpans } : {}),
    railHeightM: num(c.rail_height_m, 'crane.rail_height_m'),
    ...(c.bracket_m !== undefined ? { bracketM: num(c.bracket_m, 'crane.bracket_m') } : {}),
    ...(c.capacity_t !== undefined ? { capacityT: num(c.capacity_t, 'crane.capacity_t') } : {}),
    ...(c.wheel_load_kn !== undefined ? { wheelLoadKn: num(c.wheel_load_kn, 'crane.wheel_load_kn') } : {}),
    ...(c.least_wheel_load_kn !== undefined ? { leastWheelLoadKn: leastOf(c) } : {}),
    ...(c.trolley_t !== undefined ? { trolleyT: num(c.trolley_t, 'crane.trolley_t') } : {}),
    ...(c.wheel_base_m !== undefined ? { wheelBaseM: num(c.wheel_base_m, 'crane.wheel_base_m') } : {}),
    ...(operation ? { operation } : {}),
    ...(serviceClass ? { serviceClass } : {}),
  };
}

/** Refuses a crane whose loads could not be written over these frames; without a capacity no crane case is made, so there is nothing to check. */
export function checkCraneLoads(crane: NonNullable<ShedParams['crane']>, spans: number, frames: number, runwayM: number): void {
  if (!crane.capacityT) return;
  craneCost((crane.inSpans ?? Array.from({ length: spans }, (_, k) => k + 1)).length, frames);
  craneFits(crane, runwayM);
  craneConsistent(crane);
}

/**
 * The crane's loads with the estimated values filled in, checked once filled: the least wheel load
 * the manufacturer gives cannot exceed the largest, given or estimated.
 */
export function craneLoadsOf(c: ShedParams['crane']): CraneInput | null {
  if (!c?.capacityT) return null;
  const wheelLoadKn = c.wheelLoadKn || estimatedWheelLoadKn(c.capacityT);
  if (c.leastWheelLoadKn !== undefined && c.leastWheelLoadKn > wheelLoadKn) throw new AiActionError(tp('ai.crane.leastAboveLargest', { least: c.leastWheelLoadKn, largest: wheelLoadKn }));
  return {
    capacityT: c.capacityT, wheelLoadKn, ...(c.wheelLoadKn ? {} : { wheelLoadEstimated: true }),
    ...(c.leastWheelLoadKn !== undefined ? { leastWheelLoadKn: c.leastWheelLoadKn } : {}), ...(c.trolleyT !== undefined ? { trolleyT: c.trolleyT } : {}),
    ...(c.wheelBaseM ? { wheelBaseM: c.wheelBaseM } : {}), ...(c.operation ? { operation: c.operation } : {}), ...(c.serviceClass ? { serviceClass: c.serviceClass } : {}),
  };
}

/**
 * Which crane provisions write the loads: ASCE 7-22's for its family, CIRSOC 101's for its own. Under any other
 * basis, CIRSOC 101's too, which read the impact from how the crane is run, and ASCE 7's none for one run by hand.
 */
export const craneCode = (basis: CombinationCode, crane: Pick<CraneInput, 'operation'>): 'cirsoc' | 'asce7' =>
  (basis.family === 'aci-aisc' || (basis.family !== 'cirsoc' && crane.operation === 'hand') ? 'asce7' : 'cirsoc');
