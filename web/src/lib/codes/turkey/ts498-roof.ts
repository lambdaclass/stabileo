import type { RoofLiveInputs, RoofLiveResult } from '../cirsoc101/roof-live';
import { msg } from '../message';
import { TS498 } from './refs';

/** Çizelge 7's roof column covers roofs horizontal or sloped up to 1/20, %. */
const FLAT_ROOF_SLOPE_PERCENT = 5;
/** Row 2, the occasionally used roof: the lightest load the table gives a flat roof, kN/m². */
const OCCASIONAL_ROOF_KNM2 = 2.0;

/**
 * A roof reached only for maintenance: flat (up to 1/20), the occasionally used roof of Çizelge 7; steeper, no
 * uniform imposed load, and its snow load governs.
 */
export const ts498RoofLive = (i: RoofLiveInputs): RoofLiveResult => (i.slopePercent <= FLAT_ROOF_SLOPE_PERCENT + 1e-9
  ? { lr: OCCASIONAL_ROOF_KNM2, r1: 1, r2: 1, refs: [TS498('Çizelge 7', 'zaman zaman kullanılan çatılar')], reason: msg('loads.tr.roofLiveFlat') }
  : { lr: 0, r1: 1, r2: 1, refs: [TS498('Madde 7', 'kar yükü')], reason: msg('loads.tr.roofLive') });
