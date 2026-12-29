import type { AnyLoadCode, CombinationCode, ImposedLoadCode, SeismicCode, WindCode } from '../families/load-codes';
import { CIRSOC_CATEGORY } from '../families/cirsoc';
import { msg, round } from '../message';
import { idService, idStrength } from './sni-combinations';
import { findIdOccupancy, idOccupancies, idPartition, idRoofLive, reduceId, PARTITION_MIN_KNM2 } from './sni-loads';
import { idLowRise, planIdWind } from './sni-wind';
import { idLiveInMass, idVertical, planIdSeismic } from './sni-seismic';
import { ID_ADAPTER, SEISMIC_DEFAULTS, WIND_DEFAULTS } from './inputs';
import { SNI1727 } from './refs';

const sni1726 = { family: 'indonesia', edition: '2019', title: 'SNI 1726:2019' } as const;
const sni1727 = { family: 'indonesia', edition: '2020', title: 'SNI 1727:2020' } as const;

export const ID_BASIS: CombinationCode = {
  ...sni1726, adapterId: ID_ADAPTER.basis, role: 'basis', sections: { combinations: 'Pasal 4.2.2', service: 'SNI 1727 Appendix C' },
  strength: (ci) => idStrength(ci),
  service: (ci) => idService(ci),
  categoryOf: (symbol) => CIRSOC_CATEGORY[symbol] ?? 'other',
};

const ORDINARY_ROOFS = ['id_roofOrdinary', 'id_awningsFabric'];

export const ID_LOADS: ImposedLoadCode = {
  ...sni1727, adapterId: ID_ADAPTER.loads, role: 'loads',
  sections: { live: 'Tabel 4.3-1', reduction: 'Pasal 4.7', roof: 'Pasal 4.8.2', partition: 'Pasal 4.3.2' },
  occupancy: (key) => findIdOccupancy(key),
  occupancies: idOccupancies,
  defaultOccupancy: 'id_residentialPrivate',
  generationBlockers({ occupancies }) {
    const notes = [...new Map(occupancies.map((o) => [o.key, o])).values()]
      .flatMap((o) => (o.concentratedKN !== null && o.concentratedKN > 0
        ? [msg('loads.id.live.concentrated', { occupancy: msg(o.labelKey), force: round(o.concentratedKN, 2) })] : []));
    return { messages: [], refs: notes.length ? [SNI1727('4.4', 'concentrated live loads')] : [], notes: [msg('loads.id.live.unread'), ...notes] };
  },
  roofOccupancies: () => idOccupancies().filter((o) => o.category === 'roof' && !ORDINARY_ROOFS.includes(o.key)),
  reduce: (o) => reduceId(o),
  partition: idPartition,
  partitionInput: { kind: 'minimum', min: PARTITION_MIN_KNM2 },
  roofLive: (i) => idRoofLive(i),
};

export const ID_WIND: WindCode = {
  ...sni1727, adapterId: ID_ADAPTER.wind, role: 'wind', sections: { speed: 'Pasal 26.5.1', pressures: 'Pasal 26.10, 27.3', cases: 'Gambar 27.3-8' },
  plan: (input, levels, sink) => planIdWind(input, levels, sink),
  lowRise: idLowRise,
  defaults: { basicSpeed: 0, exposure: WIND_DEFAULTS.exposure, enclosure: WIND_DEFAULTS.enclosure },
};

export const ID_SEISMIC: SeismicCode = {
  ...sni1726, adapterId: ID_ADAPTER.seismic, role: 'seismic', sections: { spectrum: 'Pasal 6', static: 'Pasal 7.8' },
  planFromLevels: (input, levels, sink) => planIdSeismic(input, levels, sink),
  liveInMass: (occupancy) => idLiveInMass(occupancy),
  vertical: (combinations, detail, sink) => idVertical(combinations, detail, sink),
  verticalByCode: true,
  defaults: { zone: 0, site: SEISMIC_DEFAULTS.siteClass, group: 'II' },
};

export const INDONESIA_FAMILY: readonly AnyLoadCode[] = [ID_BASIS, ID_LOADS, ID_WIND, ID_SEISMIC];
