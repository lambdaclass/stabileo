import type { AnyLoadCode, CombinationCode, ImposedLoadCode, SeismicCode, WindCode } from '../families/load-codes';
import { CIRSOC_CATEGORY } from '../families/cirsoc';
import { msg, round } from '../message';
import { isService, isStrength } from './is-combinations';
import { findIsOccupancy, isOccupancies, isPartition, isRoofLive, PARTITION_MIN_KNM2, reduceIs } from './is-loads';
import { IN_ADAPTER, SEISMIC_DEFAULTS, WIND_DEFAULTS } from './inputs';
import { planIsWind } from './is-wind';
import { isLiveInMass, planIsSeismic } from './is-seismic';
import { IS_875_2 } from './refs';
import { isLowRise } from './low-rise';

export const IS_BASIS: CombinationCode = {
  family: 'india', edition: '2000', adapterId: IN_ADAPTER.basis, role: 'basis', title: 'IS 456 / IS 800', sections: { combinations: 'Table 18 · Table 4' },
  strength: (ci, input) => isStrength(ci, input),
  service: (ci, input) => isService(ci, input),
  categoryOf: (symbol) => CIRSOC_CATEGORY[symbol] ?? 'other',
};

export const IS_LOADS: ImposedLoadCode = {
  family: 'india', edition: '1987', adapterId: IN_ADAPTER.loads, role: 'loads', title: 'IS 875 (Part 2)',
  sections: { live: 'Table 1', reduction: '3.2', roof: 'Table 2', partition: '3.1.2' },
  occupancy: (key) => findIsOccupancy(key),
  occupancies: isOccupancies,
  defaultOccupancy: 'is_resRooms',
  generationBlockers({ occupancies }) {
    const notes = [...new Map(occupancies.map((o) => [o.key, o])).values()]
      .flatMap((o) => (o.concentratedKN !== null && o.concentratedKN > 0
        ? [msg('loads.is.live.concentrated', { occupancy: msg(o.labelKey), force: round(o.concentratedKN, 2) })] : []));
    return { messages: [], refs: notes.length ? [IS_875_2('3.1', 'concentrated load')] : [], notes };
  },
  roofOccupancies: () => isOccupancies().filter((o) => o.category === 'roof'),
  reduce: (o) => reduceIs(o),
  partition: isPartition,
  partitionInput: { kind: 'minimum', min: PARTITION_MIN_KNM2 },
  roofLive: (i) => isRoofLive(i),
};

export const IS_WIND: WindCode = {
  family: 'india', edition: '2015', adapterId: IN_ADAPTER.wind, role: 'wind', title: 'IS 875 (Part 3)', sections: { wind: '7.2 · Table 5' },
  plan: (input, levels, sink) => planIsWind(input, levels, sink),
  lowRise: isLowRise,
  defaults: { basicSpeed: 39, exposure: String(WIND_DEFAULTS.terrain), enclosure: 'enclosed' },
};

export const IS_SEISMIC: SeismicCode = {
  family: 'india', edition: '2016', adapterId: IN_ADAPTER.seismic, role: 'seismic', title: 'IS 1893 (Part 1)', sections: { spectrum: '6.4.2', static: '7.6' },
  planFromLevels: (input, levels, sink) => planIsSeismic(input, levels, sink),
  liveInMass: isLiveInMass,
  defaults: { zone: 3, site: SEISMIC_DEFAULTS.soil, group: SEISMIC_DEFAULTS.importance },
};

export const INDIA_FAMILY: readonly AnyLoadCode[] = [IS_BASIS, IS_LOADS, IS_WIND, IS_SEISMIC];
