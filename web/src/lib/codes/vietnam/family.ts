import type { AnyLoadCode, CombinationCode, ImposedLoadCode, SeismicCode, WindCode } from '../families/load-codes';
import { CIRSOC_CATEGORY } from '../families/cirsoc';
import { msg, round } from '../message';
import { groupVnLoads, vnService, vnStrength } from './tcvn-combinations';
import { PARTITION_MIN_KNM2, areaOf, findVnOccupancy, reduceVn, vnOccupancies, vnPartition, vnRoofLive } from './tcvn-loads';
import { planVnWind, vnLowRise } from './tcvn-wind';
import { planVnSeismic, vnPsiE, vnVertical } from './tcvn-seismic';
import { BASIS_DEFAULTS, VN_ADAPTER, WIND_DEFAULTS } from './inputs';
import { TCVN2737 } from './refs';

const base = { family: 'vietnam', edition: '2023', title: 'TCVN 2737' } as const;

export const VN_BASIS: CombinationCode = {
  ...base, adapterId: VN_ADAPTER.basis, role: 'basis', sections: { combinations: '6.2, 6.4', service: '6.2, 8.3.3' },
  strength: (ci, input) => vnStrength(ci, input),
  service: (ci, input) => vnService(ci, input),
  categoryOf: (symbol) => CIRSOC_CATEGORY[symbol] ?? 'other',
};

export const VN_LOADS: ImposedLoadCode = {
  ...base, adapterId: VN_ADAPTER.loads, role: 'loads',
  sections: { dead: 'Bảng 1', live: 'Bảng 4', reduction: '6.7, 6.8', roof: 'Bảng 4, H', partition: '8.3.2' },
  occupancy: (key) => findVnOccupancy(key),
  occupancies: vnOccupancies,
  defaultOccupancy: 'vn_A1',
  generationBlockers({ occupancies }) {
    const notes = [...new Map(occupancies.map((o) => [o.key, o])).values()].flatMap((o) => (o.concentratedKN !== null && o.concentratedKN > 0
      ? [msg('loads.vn.live.concentrated', { occupancy: msg(o.labelKey), force: round(o.concentratedKN, 2) })] : []));
    return { messages: [], refs: notes.length ? [TCVN2737('8.4', 'tải trọng tập trung')] : [], notes };
  },
  roofOccupancies: () => vnOccupancies().filter((o) => o.category === 'roof' || areaOf(o.key) === 'F'),
  reduce: reduceVn,
  groupRoofLoads: groupVnLoads,
  partition: vnPartition,
  partitionInput: { kind: 'minimum', min: PARTITION_MIN_KNM2 },
  roofLive: vnRoofLive,
};

export const VN_WIND: WindCode = {
  ...base, adapterId: VN_ADAPTER.wind, role: 'wind', sections: { speed: '10.2.3', pressures: '10.2.2, F.4' },
  plan: planVnWind,
  lowRise: vnLowRise,
  defaults: { basicSpeed: 0, exposure: WIND_DEFAULTS.vnTerrain, enclosure: WIND_DEFAULTS.enclosure },
};

export const VN_SEISMIC: SeismicCode = {
  family: 'vietnam', edition: '2025', title: 'TCVN 9386-1', adapterId: VN_ADAPTER.seismic, role: 'seismic', sections: { spectrum: '3.2.2.5', static: '4.3.3.2' },
  planFromLevels: planVnSeismic,
  liveInMass: (occupancy) => (areaOf(occupancy) ? vnPsiE(occupancy, false, 'correlated') : undefined),
  vertical: vnVertical,
  verticalByCode: true,
  defaults: { zone: 0, site: 'C', group: BASIS_DEFAULTS.consequence },
};

export const VIETNAM_FAMILY: readonly AnyLoadCode[] = [VN_BASIS, VN_LOADS, VN_WIND, VN_SEISMIC];
