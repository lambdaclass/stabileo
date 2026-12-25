import type { AnyLoadCode, CombinationCode, ImposedLoadCode, SeismicCode, SnowCode, WindCode } from '../families/load-codes';
import { CIRSOC_CATEGORY } from '../families/cirsoc';
import { asce7Service, asce7Strength } from './combinations';
import { findAsce7Occupancy, asce7Occupancies, reduceAsce7, storageOccupancies } from './live-loads';
import { planAsce7Wind } from './wind-plan';
import { planAsce7Snow } from './snow';
import { asce7Vertical, planAsce7Seismic, STORAGE_SHARE } from './seismic-plan';
import { ADAPTER, WIND_DEFAULTS } from './inputs';
import { asce7RoofLive } from './roof-live';
import { ASCE7_PARTITION_MIN, asce7Partition } from '../families/partitions';
import { msg, round } from '../message';
import { A7 } from './refs';
import { asce7LowRise } from './low-rise';

const TITLE = 'ASCE/SEI 7-22';
const base = { family: 'aci-aisc', edition: '7-22', title: TITLE } as const;

export const ASCE7_BASIS: CombinationCode = {
  ...base, adapterId: ADAPTER.basis, role: 'basis', sections: { combinations: '§2.3.1, §2.3.6', special: 'Appendix C' },
  strength: (ci) => asce7Strength(ci),
  service: (ci) => asce7Service(ci),
  categoryOf: (symbol) => CIRSOC_CATEGORY[symbol] ?? 'other',
};

export const ASCE7_LOADS: ImposedLoadCode = {
  ...base, adapterId: ADAPTER.loads, role: 'loads', sections: { dead: '§3.1', live: 'Table 4.3-1', roof: '§4.8', partition: '§4.3.2', reduction: '§4.7', patterns: '§4.3.3' },
  occupancy: (key) => findAsce7Occupancy(key),
  occupancies: asce7Occupancies,
  defaultOccupancy: 'residentialPrivate',
  generationBlockers({ occupancies, roof }) {
    const messages = [...new Map(occupancies.map((o) => [o.key, o])).values()]
      .flatMap((o) => (o.concentratedKN !== null && o.concentratedKN > 0
        ? [msg('loads.asce7.blocked.concentratedLive', { occupancy: msg(o.labelKey), force: round(o.concentratedKN, 2) })] : []));
    if (roof || occupancies.some((o) => o.category === 'roof')) messages.push(msg('loads.asce7.blocked.concentratedRoof'));
    return { messages, refs: messages.length ? [A7('4.4', 'concentrated live loads'), A7('Table 4.3-1', 'concentrated live loads')] : [] };
  },
  roofOccupancies: () => asce7Occupancies().filter((o) => o.category === 'roof' && o.key !== 'roofOrdinary' && o.key !== 'awningsFabric'),
  reduce: (o) => reduceAsce7(o),
  partition: asce7Partition,
  partitionInput: { kind: 'minimum', min: ASCE7_PARTITION_MIN },
  roofLive: asce7RoofLive,
};

export const ASCE7_WIND: WindCode = {
  ...base, adapterId: ADAPTER.wind, role: 'wind', sections: { site: '§26.5–26.10', pressures: '§27.3', cases: 'Figure 27.3-8' },
  plan: (input, levels, sink) => planAsce7Wind(input, levels, sink),
  lowRise: asce7LowRise,
  defaults: { basicSpeed: 0, exposure: WIND_DEFAULTS.exposure, enclosure: WIND_DEFAULTS.enclosure },
};

export const ASCE7_SNOW: SnowCode = {
  ...base, adapterId: ADAPTER.snow, role: 'snow', sections: { roof: '§7.3, §7.4' },
  plan: (input, sink, layout) => planAsce7Snow(input, sink, layout),
};

export const ASCE7_SEISMIC: SeismicCode = {
  ...base, adapterId: ADAPTER.seismic, role: 'seismic', sections: { spectrum: '§11.4', static: '§12.8' },
  planFromLevels: (input, levels, sink) => planAsce7Seismic(input, levels, sink),
  liveInMass: (occupancy) => (storageOccupancies().has(occupancy) ? STORAGE_SHARE : 0),
  vertical: (combinations, detail, sink) => asce7Vertical(combinations, detail, sink),
  verticalByCode: true,
  defaults: { zone: 4, site: 'SD', group: 'B' },
};

export const ASCE7_FAMILY: readonly AnyLoadCode[] = [ASCE7_BASIS, ASCE7_LOADS, ASCE7_WIND, ASCE7_SNOW, ASCE7_SEISMIC];
