import type { AnyLoadCode, CombinationCode, ImposedLoadCode, SeismicCode, SnowCode, WindCode } from '../families/load-codes';
import { CIRSOC_CATEGORY } from '../families/cirsoc';
import { msg, round } from '../message';
import { ntcService, ntcStrength } from './ntc-combinations';
import { findNtcOccupancy, ntcOccupancies, ntcPartition, ntcRoofLive, ratiosOf, reduceNtc, roofRow } from './ntc-loads';
import { planNtcWind } from './ntc-wind';
import { planNtcHail } from './ntc-hail';
import { ntcLiveInMass, planNtcSeismic } from './ntc-seismic';
import { MX_ADAPTER, WIND_DEFAULTS } from './inputs';
import { NTC_CRITERIOS } from './refs';
import { ntcLowRise } from './low-rise';

const base = { family: 'mexico', edition: '2023' } as const;

export const NTC_BASIS: CombinationCode = {
  ...base, adapterId: MX_ADAPTER.basis, role: 'basis', title: 'NTC-Criterios', sections: { combinations: '§2.3, §3.4' },
  strength: (ci, input) => ntcStrength(ci, input),
  service: (ci, input) => ntcService(ci, input),
  categoryOf: (symbol) => CIRSOC_CATEGORY[symbol] ?? 'other',
};

export const NTC_LOADS: ImposedLoadCode = {
  ...base, adapterId: MX_ADAPTER.loads, role: 'loads', title: 'NTC-Criterios',
  sections: { dead: '§5.1', live: 'Tabla 6.1.2.2', reduction: 'Tabla 6.1.2.2 [1], [2]', roof: 'Tabla 6.1.2.2 h' },
  occupancy: (key) => findNtcOccupancy(key),
  occupancies: ntcOccupancies,
  defaultOccupancy: 'ntc_dwelling',
  generationBlockers({ occupancies }) {
    const notes = [...new Map(occupancies.map((o) => [o.key, o])).values()]
      .flatMap((o) => (o.concentratedKN !== null && o.concentratedKN > 0
        ? [msg('loads.ntc.live.concentrated', { occupancy: msg(o.labelKey), force: round(o.concentratedKN, 2) })] : []));
    return { messages: [], refs: notes.length ? [NTC_CRITERIOS('Tabla 6.1.2.2', 'carga concentrada')] : [], notes };
  },
  roofOccupancies: () => ntcOccupancies().filter((o) => o.category === 'roof'),
  reduce: (o) => reduceNtc(o),
  partition: ntcPartition,
  partitionInput: { kind: 'typed' },
  roofLive: (i) => ntcRoofLive(i),
};

export const NTC_WIND: WindCode = {
  ...base, adapterId: MX_ADAPTER.wind, role: 'wind', title: 'NTC-Viento', sections: { wind: '§3.1, §5.1, Tabla 5.2.1.1.1' },
  plan: (input, levels, sink) => planNtcWind(input, levels, sink),
  lowRise: ntcLowRise,
  defaults: { basicSpeed: 0, exposure: WIND_DEFAULTS.roughness, enclosure: 'enclosed' },
};

export const NTC_HAIL: SnowCode = {
  ...base, adapterId: MX_ADAPTER.snow, role: 'snow', title: 'NTC-Criterios', sections: { hail: '§7.3' },
  plan: (input, sink, layout) => planNtcHail(input, sink, layout),
};

export const NTC_SEISMIC: SeismicCode = {
  ...base, adapterId: MX_ADAPTER.seismic, role: 'seismic', title: 'NTC-Sismo', sections: { spectrum: '§3.1.2', static: '§6.3' },
  planFromLevels: (input, levels, sink) => planNtcSeismic(input, levels, sink),
  liveInMass: ntcLiveInMass,
  roofLiveInMass: (slope) => ratiosOf(roofRow(slope))?.wa ?? 0,
  defaults: { zone: 2, site: 'B', group: 'normal' },
};

export const MEXICO_FAMILY: readonly AnyLoadCode[] = [NTC_BASIS, NTC_LOADS, NTC_WIND, NTC_HAIL, NTC_SEISMIC];
