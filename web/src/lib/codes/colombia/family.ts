import type { AnyLoadCode, CombinationCode, ImposedLoadCode, SeismicCode, SnowCode, WindCode } from '../families/load-codes';
import { CIRSOC_CATEGORY } from '../families/cirsoc';
import { nsrService, nsrStrength } from './nsr-combinations';
import { LIGHT_ROOFS, findNsrOccupancy, nsrOccupancies, nsrPartition, nsrRoofLive, reduceNsr } from './nsr-loads';
import { planNsrWind } from './nsr-wind';
import { planNsrHail } from './nsr-hail';
import { nsrLiveInMass, planNsrSeismic } from './nsr-seismic';
import { CO_ADAPTER, SEISMIC_DEFAULTS, WIND_DEFAULTS } from './inputs';
import { UNSTUDIED_SPEED } from './nsr-wind';
import { nsrLowRise } from './low-rise';

const base = { family: 'colombia', edition: '2010' } as const;

export const NSR_BASIS: CombinationCode = {
  ...base, adapterId: CO_ADAPTER.basis, role: 'basis', title: 'NSR-10 Título B', sections: { combinations: 'B.2.4.2' },
  strength: (ci) => nsrStrength(ci),
  service: (ci) => nsrService(ci),
  categoryOf: (symbol) => CIRSOC_CATEGORY[symbol] ?? 'other',
};

export const NSR_LOADS: ImposedLoadCode = {
  ...base, adapterId: CO_ADAPTER.loads, role: 'loads', title: 'NSR-10 Título B',
  sections: { dead: 'B.3', live: 'Tabla B.4.2.1-1', reduction: 'B.4.5.1', roof: 'Tabla B.4.2.1-2' },
  occupancy: (key) => findNsrOccupancy(key),
  occupancies: nsrOccupancies,
  defaultOccupancy: 'nsr_residentialRooms',
  generationBlockers: () => ({ messages: [], refs: [] }),
  roofOccupancies: () => nsrOccupancies().filter((o) => !LIGHT_ROOFS.includes(o.key)),
  reduce: (o) => reduceNsr(o),
  partition: nsrPartition,
  partitionInput: { kind: 'typed' },
  roofLive: (i) => nsrRoofLive(i),
};

export const NSR_WIND: WindCode = {
  ...base, adapterId: CO_ADAPTER.wind, role: 'wind', title: 'NSR-10 Título B', sections: { wind: 'B.6.5' },
  plan: (input, levels, sink) => planNsrWind(input, levels, sink),
  lowRise: nsrLowRise,
  defaults: { basicSpeed: UNSTUDIED_SPEED, exposure: WIND_DEFAULTS.exposure, enclosure: 'enclosed' },
};

export const NSR_HAIL: SnowCode = {
  ...base, adapterId: CO_ADAPTER.snow, role: 'snow', title: 'NSR-10 Título B', sections: { hail: 'B.4.8.3' },
  plan: (input, sink, layout) => planNsrHail(input, sink, layout),
};

export const NSR_SEISMIC: SeismicCode = {
  ...base, adapterId: CO_ADAPTER.seismic, role: 'seismic', title: 'NSR-10 Título A', sections: { spectrum: 'A.2.6', static: 'A.4' },
  planFromLevels: (input, levels, sink) => planNsrSeismic(input, levels, sink),
  liveInMass: nsrLiveInMass,
  defaults: { zone: 3, site: SEISMIC_DEFAULTS.soil, group: 'normal' },
};

export const COLOMBIA_FAMILY: readonly AnyLoadCode[] = [NSR_BASIS, NSR_LOADS, NSR_WIND, NSR_HAIL, NSR_SEISMIC];
