import type { AnyLoadCode, CombinationCode, ImposedLoadCode, SeismicCode, WindCode } from '../families/load-codes';
import { CIRSOC_CATEGORY } from '../families/cirsoc';
import { msg, round } from '../message';
import { nbrService, nbrStrength } from './nbr-combinations';
import { findNbrOccupancy, nbrOccupancies, nbrPartition, nbrRoofLive, NBR_PARTITIONS, reduceNbr } from './nbr-loads';
import { planNbrWind } from './nbr-wind';
import { nbrLiveInMass, planNbrSeismic } from './nbr-seismic';
import { BR_ADAPTER, WIND_DEFAULTS } from './inputs';
import { NBR_6120 } from './refs';
import { nbrLowRise } from './low-rise';

const base = { family: 'brazil', edition: '2019' } as const;

export const NBR_BASIS: CombinationCode = {
  ...base, adapterId: BR_ADAPTER.basis, edition: '2003', role: 'basis', title: 'ABNT NBR 8681', sections: { combinations: '§5.1.3' },
  strength: (ci, input) => nbrStrength(ci, input),
  service: (ci, input) => nbrService(ci, input),
  categoryOf: (symbol) => CIRSOC_CATEGORY[symbol] ?? 'other',
};

export const NBR_LOADS: ImposedLoadCode = {
  ...base, adapterId: BR_ADAPTER.loads, role: 'loads', title: 'ABNT NBR 6120',
  sections: { live: 'Tabela 10', reduction: '§6.12, Tabela 19', roof: '§6.4', partition: '§6.2' },
  occupancy: (key) => findNbrOccupancy(key),
  occupancies: nbrOccupancies,
  defaultOccupancy: 'nbr_resRooms',
  generationBlockers({ occupancies }) {
    const notes = [...new Map(occupancies.map((o) => [o.key, o])).values()]
      .flatMap((o) => (o.concentratedKN !== null && o.concentratedKN > 0
        ? [msg('loads.nbr.live.concentrated', { occupancy: msg(o.labelKey), force: round(o.concentratedKN, 2) })] : []));
    return { messages: [], refs: notes.length ? [NBR_6120('Tabela 10', 'carga concentrada')] : [], notes };
  },
  roofOccupancies: () => nbrOccupancies().filter((o) => o.category === 'roof'),
  reduce: (o) => reduceNbr(o),
  partition: nbrPartition,
  partitionInput: { kind: 'choices', ...NBR_PARTITIONS },
  roofLive: (i) => nbrRoofLive(i),
};

export const NBR_WIND: WindCode = {
  ...base, adapterId: BR_ADAPTER.wind, edition: '2023', role: 'wind', title: 'ABNT NBR 6123', sections: { wind: '§5, Tabelas 1, 4 e 6' },
  plan: (input, levels, sink) => planNbrWind(input, levels, sink),
  lowRise: nbrLowRise,
  defaults: { basicSpeed: WIND_DEFAULTS.v0, exposure: WIND_DEFAULTS.category, enclosure: 'enclosed' },
};

export const NBR_SEISMIC: SeismicCode = {
  ...base, adapterId: BR_ADAPTER.seismic, edition: '2023', role: 'seismic', title: 'ABNT NBR 15421', sections: { spectrum: '§6.3', static: '§9' },
  planFromLevels: (input, levels, sink) => planNbrSeismic(input, levels, sink),
  liveInMass: nbrLiveInMass,
  defaults: { zone: 2, site: 'D', group: 'normal' },
};

export const BRAZIL_FAMILY: readonly AnyLoadCode[] = [NBR_BASIS, NBR_LOADS, NBR_WIND, NBR_SEISMIC];
