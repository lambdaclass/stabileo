import { OCCUPANCY_TABLE_2025, type OccupancyEntry } from '../cirsoc101/live-loads';
import { occupancyTable } from '../eurocode/imposed';
import { asce7Occupancies } from '../asce7/live-loads';
import { ts498Occupancies } from '../turkey/ts498-loads';
import { necOccupancies } from '../ecuador/nec-loads';
import { nbrOccupancies } from '../brazil/nbr-loads';
import { ntcOccupancies } from '../mexico/ntc-loads';
import { isOccupancies } from '../india/is-loads';
import { nsrOccupancies } from '../colombia/nsr-loads';
import { peOccupancies } from '../peru/e020-loads';
import { bdOccupancies } from '../bangladesh/bnbc-loads';
import { pkOccupancies } from '../pakistan/bcp-loads';
import { clOccupancies } from '../chile/nch1537-loads';
import { boOccupancies } from '../bolivia/nb-loads';
import { vnOccupancies } from '../vietnam/tcvn-loads';
import { idOccupancies } from '../indonesia/sni-loads';

const tables = new Map<string, readonly OccupancyEntry[]>([['cirsoc101-2025-loads', OCCUPANCY_TABLE_2025]]);
tables.set('en1991-1-1', occupancyTable('eurocode'));
tables.set('en1991-1-1-uk', occupancyTable('uk'));
tables.set('asce7-22-loads', asce7Occupancies());
tables.set('ts498-1997-loads', ts498Occupancies());
tables.set('nec15-loads', necOccupancies());
tables.set('nbr6120-loads', nbrOccupancies());
tables.set('ntc23-loads', ntcOccupancies());
tables.set('is875-loads', isOccupancies());
tables.set('nsr10-loads', nsrOccupancies());
tables.set('e020-loads', peOccupancies());
tables.set('bnbc2020-loads', bdOccupancies());
tables.set('bcp2021-loads', pkOccupancies());
tables.set('nch1537-loads', clOccupancies());
tables.set('nb1225002-loads', boOccupancies());
tables.set('tcvn2737-loads', vnOccupancies());
tables.set('sni1727-loads', idOccupancies());

export function occupancyTableFor(loadsAdapterId: string | null | undefined): readonly OccupancyEntry[] {
  return (loadsAdapterId && tables.get(loadsAdapterId)) || OCCUPANCY_TABLE_2025;
}

export function findAnyOccupancy(key: string | null | undefined): OccupancyEntry | undefined {
  if (!key) return undefined;
  for (const table of tables.values()) {
    const row = table.find(entry => entry.key === key);
    if (row) return row;
  }
  return undefined;
}
