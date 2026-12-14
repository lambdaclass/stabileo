import type { AnyLoadCode, CombinationCode, ImposedLoadCode } from '../families/load-codes';
import { CIRSOC_CATEGORY } from '../families/cirsoc';
import { msg, round } from '../message';
import { isService, isStrength } from './is-combinations';
import { findIsOccupancy, isOccupancies, isPartition, isRoofLive, PARTITION_MIN_KNM2, reduceIs } from './is-loads';
import { IN_ADAPTER } from './inputs';
import { IS_875_2 } from './refs';

export const IS_BASIS: CombinationCode = {
  family: 'india', edition: '2000', adapterId: IN_ADAPTER.basis, role: 'basis', title: 'IS 456 / IS 800', sections: { combinations: 'Table 18 · Table 4' },
  strength: (ci, input) => isStrength(ci, input),
  service: (ci, input) => isService(ci, input),
  categoryOf: (symbol) => CIRSOC_CATEGORY[symbol] ?? 'other',
};

export const IS_LOADS: ImposedLoadCode = {
  family: 'india', edition: '1987', adapterId: IN_ADAPTER.loads, role: 'loads', title: 'IS 875 (Part 2)',
  sections: { live: 'Table 1', reduction: '3.2', roof: 'Table 2', partition: '3.1.2' },
  occupancy: (key) => findIsOccupancy(key),
  occupancies: isOccupancies,
  defaultOccupancy: 'is_resRooms',
  generationBlockers({ occupancies }) {
    const notes = [...new Map(occupancies.map((o) => [o.key, o])).values()]
      .flatMap((o) => (o.concentratedKN !== null && o.concentratedKN > 0
        ? [msg('loads.is.live.concentrated', { occupancy: msg(o.labelKey), force: round(o.concentratedKN, 2) })] : []));
    return { messages: [], refs: notes.length ? [IS_875_2('3.1', 'concentrated load')] : [], notes };
  },
  roofOccupancies: () => isOccupancies().filter((o) => o.category === 'roof'),
  reduce: (o) => reduceIs(o),
  partition: isPartition,
  partitionInput: { kind: 'minimum', min: PARTITION_MIN_KNM2 },
  roofLive: (i) => isRoofLive(i),
};

export const INDIA_FAMILY: readonly AnyLoadCode[] = [IS_BASIS, IS_LOADS];
