import type { AnyLoadCode, CombinationCode, ImposedLoadCode, SeismicCode, SnowCode, WindCode } from '../families/load-codes';
import { CIRSOC_CATEGORY } from '../families/cirsoc';
import { msg, round } from '../message';
import { clService, clStrength } from './nch3171-combinations';
import { PARTITION_MIN_KNM2, clOccupancies, clPartition, clRoofLive, findClOccupancy, reduceCl } from './nch1537-loads';
import { planClWind } from './nch432-wind';
import { planClSnow } from './nch431-snow';
import { LIVE_SHARE, clLiveInMass, planClSeismic } from './nch433-seismic';
import { clIndustrialCombinations, clIndustrialLiveInMass, planClIndustrial } from './nch2369-seismic';
import { clLowRise } from './low-rise';
import { BASIS_DEFAULTS, CL_ADAPTER, INDUSTRIAL_DEFAULTS, SEISMIC_DEFAULTS, WIND_DEFAULTS } from './inputs';
import { N1537 } from './refs';

const base = { family: 'chile' } as const;

export const CL_BASIS: CombinationCode = {
  ...base, edition: '2017', adapterId: CL_ADAPTER.basis, role: 'basis', title: 'NCh 3171', sections: { combinations: '9.1.1', service: '9.2.1' },
  strength: (ci) => clStrength(ci),
  service: (ci) => clService(ci),
  categoryOf: (symbol) => CIRSOC_CATEGORY[symbol] ?? 'other',
};

export const CL_LOADS: ImposedLoadCode = {
  ...base, edition: '2009', adapterId: CL_ADAPTER.loads, role: 'loads', title: 'NCh 1537',
  sections: { live: 'Tabla 4', reduction: '8.1', roof: '8.2', partition: '5.2.1' },
  occupancy: (key) => findClOccupancy(key),
  occupancies: clOccupancies,
  defaultOccupancy: 'cl_dwellings',
  generationBlockers({ occupancies, roof }) {
    const notes = [...new Map(occupancies.map((o) => [o.key, o])).values()].flatMap((o) => (o.concentratedKN !== null && o.concentratedKN > 0
      ? [msg('loads.cl.live.concentrated', { occupancy: msg(o.labelKey), force: round(o.concentratedKN, 2) })] : []));
    if (roof) notes.push(msg('loads.cl.live.purlins'));
    return { messages: [], refs: notes.length ? [N1537('5.2.1', 'cargas concentradas'), ...(roof ? [N1537('5.1.2', 'carga puntual en costaneras')] : [])] : [], notes };
  },
  roofOccupancies: () => clOccupancies().filter((o) => o.category === 'roof'),
  reduce: (o) => reduceCl(o),
  partition: clPartition,
  partitionInput: { kind: 'minimum', min: PARTITION_MIN_KNM2 },
  roofLive: (i) => clRoofLive(i),
};

export const CL_WIND: WindCode = {
  ...base, edition: '2025', adapterId: CL_ADAPTER.wind, role: 'wind', title: 'NCh 432', sections: { speed: 'Tabla 1', pressures: '5.8.2, 6.3.1', cases: 'Figura 11' },
  plan: (input, levels, sink) => planClWind(input, levels, sink),
  lowRise: clLowRise,
  defaults: { basicSpeed: 0, exposure: WIND_DEFAULTS.exposure, enclosure: WIND_DEFAULTS.enclosure },
};

export const CL_SNOW: SnowCode = {
  ...base, edition: '2010', adapterId: CL_ADAPTER.snow, role: 'snow', title: 'NCh 431', sections: { snow: 'Tabla 1, 5.1, 8' },
  plan: (input, sink, layout) => planClSnow(input, sink, layout),
};

export const CL_SEISMIC: SeismicCode = {
  ...base, edition: '2026', adapterId: CL_ADAPTER.seismic, role: 'seismic', title: 'NCh 433', sections: { spectrum: '6.3.4', static: '6.2' },
  planFromLevels: (input, levels, sink) => planClSeismic(input, levels, sink),
  liveInMass: clLiveInMass,
  roofLiveInMass: () => LIVE_SHARE,
  defaults: { zone: 3, site: SEISMIC_DEFAULTS.site, group: BASIS_DEFAULTS.category },
};

export const CL_INDUSTRIAL: SeismicCode = {
  ...base, edition: '2025', adapterId: CL_ADAPTER.industrial, role: 'seismic', title: 'NCh 2369', sections: { spectrum: '5.4.1', static: '5.5' },
  planFromLevels: (input, levels, sink) => planClIndustrial(input, levels, sink),
  liveInMass: clIndustrialLiveInMass,
  vertical: clIndustrialCombinations,
  verticalByCode: true,
  defaults: { zone: 3, site: INDUSTRIAL_DEFAULTS.site, group: BASIS_DEFAULTS.category },
};

export const CHILE_FAMILY: readonly AnyLoadCode[] = [CL_BASIS, CL_LOADS, CL_WIND, CL_SNOW, CL_SEISMIC, CL_INDUSTRIAL];
