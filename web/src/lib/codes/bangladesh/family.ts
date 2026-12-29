import type { AnyLoadCode, CombinationCode, ImposedLoadCode, SeismicCode, WindCode } from '../families/load-codes';
import { CIRSOC_CATEGORY } from '../families/cirsoc';
import { msg, round } from '../message';
import { bdService, bdStrength } from './bnbc-combinations';
import { bdOccupancies, bdPartition, bdRoofLive, findBdOccupancy, reduceBd, PARTITION_MIN_KNM2 } from './bnbc-loads';
import { planBdWind } from './bnbc-wind';
import { bdLiveInMass, bdVertical, planBdSeismic } from './bnbc-seismic';
import { bdLowRise } from './low-rise';
import { BD_ADAPTER, SEISMIC_DEFAULTS, WIND_DEFAULTS } from './inputs';
import { BNBC } from './refs';

const base = { family: 'bangladesh', edition: '2020', title: 'BNBC 2020' } as const;

export const BD_BASIS: CombinationCode = {
  ...base, adapterId: BD_ADAPTER.basis, role: 'basis', sections: { combinations: 'Sec 2.7.3', service: 'Sec 2.7.5' },
  strength: (ci) => bdStrength(ci),
  service: (ci) => bdService(ci),
  categoryOf: (symbol) => CIRSOC_CATEGORY[symbol] ?? 'other',
};

export const BD_LOADS: ImposedLoadCode = {
  ...base, adapterId: BD_ADAPTER.loads, role: 'loads',
  sections: { live: 'Table 6.2.3', reduction: 'Sec 2.3.13', roof: 'Table 6.2.4, Sec 2.3.14', partition: 'Sec 2.3.6' },
  occupancy: (key) => findBdOccupancy(key),
  occupancies: bdOccupancies,
  defaultOccupancy: 'bd_dwellings',
  generationBlockers({ occupancies }) {
    const notes = [...new Map(occupancies.map((o) => [o.key, o])).values()]
      .flatMap((o) => (o.concentratedKN !== null && o.concentratedKN > 0
        ? [msg('loads.bd.live.concentrated', { occupancy: msg(o.labelKey), force: round(o.concentratedKN, 2) })] : []));
    return { messages: [], refs: notes.length ? [BNBC('2.3.5', 'concentrated loads')] : [], notes };
  },
  roofOccupancies: () => bdOccupancies().filter((o) => o.category === 'roof' && o.key !== 'bd_roofOrdinary' && o.key !== 'bd_awningsFabric' && o.key !== 'bd_awningsOther'),
  reduce: (o) => reduceBd(o),
  partition: bdPartition,
  partitionInput: { kind: 'minimum', min: PARTITION_MIN_KNM2 },
  roofLive: (i) => bdRoofLive(i),
};

export const BD_WIND: WindCode = {
  ...base, adapterId: BD_ADAPTER.wind, role: 'wind', sections: { speed: 'Table 6.2.8', pressures: 'Sec 2.4.9.5, 2.4.11.2', cases: 'Figure 6.2.9' },
  plan: (input, levels, sink) => planBdWind(input, levels, sink),
  lowRise: bdLowRise,
  defaults: { basicSpeed: 0, exposure: WIND_DEFAULTS.exposure, enclosure: WIND_DEFAULTS.enclosure },
};

export const BD_SEISMIC: SeismicCode = {
  ...base, adapterId: BD_ADAPTER.seismic, role: 'seismic', sections: { spectrum: 'Sec 2.5.4.3', static: 'Sec 2.5.7' },
  planFromLevels: (input, levels, sink) => planBdSeismic(input, levels, sink),
  liveInMass: (occupancy) => bdLiveInMass(occupancy),
  vertical: (combinations, detail, sink) => bdVertical(combinations, detail, sink),
  verticalByCode: true,
  defaults: { zone: 2, site: SEISMIC_DEFAULTS.site, group: 'II' },
};

export const BANGLADESH_FAMILY: readonly AnyLoadCode[] = [BD_BASIS, BD_LOADS, BD_WIND, BD_SEISMIC];
