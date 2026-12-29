import type { AnyLoadCode, CombinationCode, ImposedLoadCode, SeismicCode, WindCode } from '../families/load-codes';
import { CIRSOC_CATEGORY } from '../families/cirsoc';
import { msg, round } from '../message';
import { boService, boStrength } from './nb-combinations';
import { boOccupancies, boPartition, boRoofLive, findBoOccupancy, reduceBo, PARTITION_MIN_KNM2 } from './nb-loads';
import { planBoWind } from './nb-wind';
import { LIVE_SHARE, boLiveInMass, planBoSeismic } from './nbds-seismic';
import { boLowRise } from './low-rise';
import { BASIS_DEFAULTS, BO_ADAPTER, SEISMIC_DEFAULTS, WIND_DEFAULTS } from './inputs';
import { NB2 } from './refs';

const base = { family: 'bolivia' } as const;

export const BO_BASIS: CombinationCode = {
  ...base, edition: '1', adapterId: BO_ADAPTER.basis, role: 'basis', title: 'APNB 1225002-1', sections: { combinations: '2.3.1', service: '2.4.1.2' },
  strength: (ci) => boStrength(ci),
  service: (ci) => boService(ci),
  categoryOf: (symbol) => CIRSOC_CATEGORY[symbol] ?? 'other',
};

export const BO_LOADS: ImposedLoadCode = {
  ...base, edition: '1', adapterId: BO_ADAPTER.loads, role: 'loads', title: 'APNB 1225002-1',
  sections: { live: 'Tabla 4.1', reduction: '4.8', roof: '4.9', partition: '4.2.2' },
  occupancy: (key) => findBoOccupancy(key),
  occupancies: boOccupancies,
  defaultOccupancy: 'bo_dwellings',
  generationBlockers({ occupancies }) {
    const notes = [...new Map(occupancies.map((o) => [o.key, o])).values()].flatMap((o) => (o.concentratedKN !== null && o.concentratedKN > 0
      ? [msg('loads.bo.live.concentrated', { occupancy: msg(o.labelKey), force: round(o.concentratedKN, 2) })] : []));
    return { messages: [], refs: notes.length ? [NB2('4.2.3', 'cargas concentradas')] : [], notes };
  },
  roofOccupancies: () => boOccupancies().filter((o) => o.category === 'roof'),
  reduce: (o) => reduceBo(o),
  partition: boPartition,
  partitionInput: { kind: 'minimum', min: PARTITION_MIN_KNM2 },
  roofLive: (i) => boRoofLive(i),
};

export const BO_WIND: WindCode = {
  ...base, edition: '1', adapterId: BO_ADAPTER.wind, role: 'wind', title: 'APNB 1225003-1', sections: { speed: 'Tabla 5.3', pressures: '5.8, 7.2.1' },
  plan: (input, levels, sink) => planBoWind(input, levels, sink),
  lowRise: boLowRise,
  defaults: { basicSpeed: 0, exposure: WIND_DEFAULTS.exposure, enclosure: WIND_DEFAULTS.enclosure },
};

export const BO_SEISMIC: SeismicCode = {
  ...base, edition: '2023', adapterId: BO_ADAPTER.seismic, role: 'seismic', title: 'NBDS', sections: { spectrum: 'Artículo 19', static: 'Artículo 22' },
  planFromLevels: (input, levels, sink) => planBoSeismic(input, levels, sink),
  liveInMass: boLiveInMass,
  roofLiveInMass: () => LIVE_SHARE,
  defaults: { zone: 0, site: SEISMIC_DEFAULTS.soil, group: BASIS_DEFAULTS.category },
};

export const BOLIVIA_FAMILY: readonly AnyLoadCode[] = [BO_BASIS, BO_LOADS, BO_WIND, BO_SEISMIC];
