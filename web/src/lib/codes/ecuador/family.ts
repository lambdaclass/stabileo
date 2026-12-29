import type { AnyLoadCode, CombinationCode, ImposedLoadCode, SeismicCode, SnowCode, WindCode } from '../families/load-codes';
import { CIRSOC_CATEGORY } from '../families/cirsoc';
import { msg, round } from '../message';
import { necService, necStrength } from './nec-combinations';
import { findNecOccupancy, necOccupancies, necPartition, necRoofLive, reduceNec } from './nec-loads';
import { planNecWind } from './nec-wind';
import { planNecHail } from './nec-hail';
import { necLiveInMass, planNecSeismic } from './nec-seismic';
import { EC_ADAPTER, SEISMIC_DEFAULTS, WIND_DEFAULTS } from './inputs';
import { NEC_CG } from './refs';
import { necLowRise } from './low-rise';

const base = { family: 'ecuador', edition: '2015' } as const;

export const NEC_BASIS: CombinationCode = {
  ...base, adapterId: EC_ADAPTER.basis, role: 'basis', title: 'NEC-SE-CG', sections: { combinations: '§3.4.3' },
  strength: (ci) => necStrength(ci),
  service: (ci) => necService(ci),
  categoryOf: (symbol) => CIRSOC_CATEGORY[symbol] ?? 'other',
};

export const NEC_LOADS: ImposedLoadCode = {
  ...base, adapterId: EC_ADAPTER.loads, role: 'loads', title: 'NEC-SE-CG',
  sections: { dead: '§3.1, Tabla 8', live: 'Tabla 9', reduction: '§3.2.2, Tabla 2', roof: '§3.2.3' },
  occupancy: (key) => findNecOccupancy(key),
  occupancies: necOccupancies,
  defaultOccupancy: 'nec_residentialPrivate',
  generationBlockers({ occupancies }) {
    const notes = [...new Map(occupancies.map((o) => [o.key, o])).values()]
      .flatMap((o) => (o.concentratedKN !== null && o.concentratedKN > 0
        ? [msg('loads.nec.live.concentrated', { occupancy: msg(o.labelKey), force: round(o.concentratedKN, 2) })] : []));
    return { messages: [], refs: notes.length ? [NEC_CG('Tabla 9', 'carga concentrada')] : [], notes };
  },
  roofOccupancies: () => necOccupancies().filter((o) => o.category === 'roof' && o.key !== 'nec_roofOrdinary' && o.key !== 'nec_awningsFabric' && o.key !== 'nec_awningsOther'),
  reduce: (o) => reduceNec(o),
  partition: necPartition,
  partitionInput: { kind: 'typed' },
  roofLive: (i, input) => necRoofLive(i, input),
};

export const NEC_WIND: WindCode = {
  ...base, adapterId: EC_ADAPTER.wind, role: 'wind', title: 'NEC-SE-CG', sections: { wind: '§3.2.4, Tablas 5 y 6' },
  plan: (input, levels, sink) => planNecWind(input, levels, sink),
  lowRise: necLowRise,
  defaults: { basicSpeed: WIND_DEFAULTS.speed, exposure: WIND_DEFAULTS.exposure, enclosure: 'enclosed' },
};

export const NEC_HAIL: SnowCode = {
  ...base, adapterId: EC_ADAPTER.snow, role: 'snow', title: 'NEC-SE-CG', sections: { hail: '§3.2.5' },
  plan: (input, sink, layout) => planNecHail(input, sink, layout),
};

export const NEC_SEISMIC: SeismicCode = {
  ...base, adapterId: EC_ADAPTER.seismic, role: 'seismic', title: 'NEC-SE-DS', sections: { spectrum: '§3.3.1', static: '§6.3' },
  planFromLevels: (input, levels, sink) => planNecSeismic(input, levels, sink),
  liveInMass: necLiveInMass,
  defaults: { zone: 5, site: SEISMIC_DEFAULTS.soil, group: 'normal' },
};

export const ECUADOR_FAMILY: readonly AnyLoadCode[] = [NEC_BASIS, NEC_LOADS, NEC_WIND, NEC_HAIL, NEC_SEISMIC];
