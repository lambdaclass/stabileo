import type { AnyLoadCode, CombinationCode, ImposedLoadCode, SeismicCode, WindCode } from '../families/load-codes';
import { CIRSOC_CATEGORY } from '../families/cirsoc';
import { msg, round } from '../message';
import { pkService, pkStrength } from './bcp-combinations';
import { findPkOccupancy, pkOccupancies, pkPartition, pkRoofLive, reducePk, PARTITION_MIN_KNM2 } from './bcp-loads';
import { planPkWind } from './bcp-wind';
import { pkLiveInMass, pkVertical, planPkSeismic } from './bcp-seismic';
import { pkLowRise } from './low-rise';
import { PK_ADAPTER, SEISMIC_DEFAULTS, WIND_DEFAULTS } from './inputs';
import { BCP } from './refs';

const base = { family: 'pakistan', edition: '2021', title: 'BCP 2021' } as const;

export const PK_BASIS: CombinationCode = {
  ...base, adapterId: PK_ADAPTER.basis, role: 'basis', sections: { combinations: 'Section 1605.1 · ASCE 7-16 2.3.1, 2.3.6', service: 'ASCE 7-16 Appendix C' },
  strength: (ci) => pkStrength(ci),
  service: (ci) => pkService(ci),
  categoryOf: (symbol) => CIRSOC_CATEGORY[symbol] ?? 'other',
};

export const PK_LOADS: ImposedLoadCode = {
  ...base, adapterId: PK_ADAPTER.loads, role: 'loads',
  sections: { live: 'Table 1607.1', reduction: 'Section 1607.12.1', roof: 'Section 1607.14.2', partition: 'Section 1607.5' },
  occupancy: (key) => findPkOccupancy(key),
  occupancies: pkOccupancies,
  defaultOccupancy: 'pk_residentialPrivate',
  generationBlockers({ occupancies }) {
    const notes = [...new Map(occupancies.map((o) => [o.key, o])).values()]
      .flatMap((o) => (o.concentratedKN !== null && o.concentratedKN > 0
        ? [msg('loads.pk.live.concentrated', { occupancy: msg(o.labelKey), force: round(o.concentratedKN, 2) })] : []));
    return { messages: [], refs: notes.length ? [BCP('1607.4', 'concentrated live loads')] : [], notes };
  },
  roofOccupancies: () => pkOccupancies().filter((o) => o.category === 'roof' && o.key !== 'pk_roofOrdinary' && o.key !== 'pk_awningsFabric' && o.key !== 'pk_awningsOther' && o.key !== 'pk_canopiesDwellings'),
  reduce: (o) => reducePk(o),
  partition: pkPartition,
  partitionInput: { kind: 'minimum', min: PARTITION_MIN_KNM2 },
  roofLive: (i) => pkRoofLive(i),
};

export const PK_WIND: WindCode = {
  ...base, adapterId: PK_ADAPTER.wind, role: 'wind', sections: { speed: 'Section 1609.3', pressures: 'ASCE 7-16 26.10, 27.3', cases: 'ASCE 7-16 Figure 27.3-8' },
  plan: (input, levels, sink) => planPkWind(input, levels, sink),
  lowRise: pkLowRise,
  defaults: { basicSpeed: 0, exposure: WIND_DEFAULTS.exposure, enclosure: WIND_DEFAULTS.enclosure },
};

export const PK_SEISMIC: SeismicCode = {
  ...base, adapterId: PK_ADAPTER.seismic, role: 'seismic', sections: { spectrum: 'Section 1613.2', static: 'ASCE 7-16 12.8' },
  planFromLevels: (input, levels, sink) => planPkSeismic(input, levels, sink),
  liveInMass: (occupancy) => pkLiveInMass(occupancy),
  vertical: (combinations, detail, sink) => pkVertical(combinations, detail, sink),
  verticalByCode: true,
  defaults: { zone: 0, site: SEISMIC_DEFAULTS.siteClass, group: 'II' },
};

export const PAKISTAN_FAMILY: readonly AnyLoadCode[] = [PK_BASIS, PK_LOADS, PK_WIND, PK_SEISMIC];
