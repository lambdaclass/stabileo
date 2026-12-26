import type { AnyLoadCode, CombinationCode, ImposedLoadCode, SeismicCode, SnowCode, WindCode } from '../families/load-codes';
import { CIRSOC_CATEGORY } from '../families/cirsoc';
import { peService, peStrength } from './pe-combinations';
import { findPeOccupancy, peOccupancies, pePartition, peRoofLive, reducePe, PARTITION_MIN_KNM2 } from './e020-loads';
import { planPeWind } from './e020-wind';
import { planPeSnow } from './e020-snow';
import { peLiveInMass, planPeSeismic, ROOF_SHARE } from './e030-seismic';
import { PE_ADAPTER, SEISMIC_DEFAULTS } from './inputs';
import { peLowRise } from './low-rise';

export const PE_BASIS: CombinationCode = {
  family: 'peru', edition: '2009', adapterId: PE_ADAPTER.basis, role: 'basis', title: 'E.060 / E.090', sections: { combinations: '9.2 · 1.4.1' },
  strength: (ci, input) => peStrength(ci, input),
  service: (ci) => peService(ci),
  categoryOf: (symbol) => CIRSOC_CATEGORY[symbol] ?? 'other',
};

export const PE_LOADS: ImposedLoadCode = {
  family: 'peru', edition: '2006', adapterId: PE_ADAPTER.loads, role: 'loads', title: 'E.020',
  sections: { live: 'Tabla 1', reduction: 'Artículo 10', roof: '7.1', partition: '6.3' },
  occupancy: (key) => findPeOccupancy(key),
  occupancies: peOccupancies,
  defaultOccupancy: 'pe_dwellings',
  generationBlockers: () => ({ messages: [], refs: [] }),
  roofOccupancies: () => peOccupancies().filter((o) => o.category === 'roof'),
  reduce: (o) => reducePe(o),
  partition: pePartition,
  partitionInput: { kind: 'minimum', min: PARTITION_MIN_KNM2 },
  roofLive: (i) => peRoofLive(i),
};

export const PE_WIND: WindCode = {
  family: 'peru', edition: '2006', adapterId: PE_ADAPTER.wind, role: 'wind', title: 'E.020', sections: { wind: 'Artículo 12' },
  plan: (input, levels, sink) => planPeWind(input, levels, sink),
  lowRise: peLowRise,
  defaults: { basicSpeed: 75 / 3.6, exposure: '1', enclosure: 'enclosed' },
};

export const PE_SNOW: SnowCode = {
  family: 'peru', edition: '2006', adapterId: PE_ADAPTER.snow, role: 'snow', title: 'E.020', sections: { snow: 'Artículo 11' },
  plan: (input, sink, layout) => planPeSnow(input, sink, layout),
};

export const PE_SEISMIC: SeismicCode = {
  family: 'peru', edition: '2026', adapterId: PE_ADAPTER.seismic, role: 'seismic', title: 'E.030', sections: { spectrum: 'Artículo 18', static: 'Artículo 34' },
  planFromLevels: (input, levels, sink) => planPeSeismic(input, levels, sink),
  liveInMass: peLiveInMass,
  roofLiveInMass: () => ROOF_SHARE,
  defaults: { zone: 4, site: SEISMIC_DEFAULTS.soil, group: 'C' },
};

export const PERU_FAMILY: readonly AnyLoadCode[] = [PE_BASIS, PE_LOADS, PE_WIND, PE_SNOW, PE_SEISMIC];
