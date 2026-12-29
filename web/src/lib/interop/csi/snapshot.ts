import type { CsiRow, CsiTables } from './tables';

/** What Stabileo Connect reads from a running SAP2000 or ETABS (`connect/src/Stabileo.Connect.Csi`): SAP2000's tables, in kN, m and °C. */
export interface CsiSnapshot {
  schema: 'stabileo.csi';
  version: 1;
  program: 'sap2000' | 'etabs';
  programVersion: string;
  units: string;
  tables: Record<string, CsiRow[]>;
}

/** A frame to take section `name`, which the program defines from these values (kN, m) when it has none of that name. */
export interface CsiSectionChange {
  frame: string;
  name: string;
  shape: string;
  material?: string;
  t3?: number;
  t2?: number;
  tf?: number;
  tw?: number;
  area: number;
  i33: number;
  i22: number;
  j: number;
}

export interface CsiChanges { schema: 'stabileo.csi.changes'; version: 1; sections: CsiSectionChange[] }

export function isCsiSnapshot(d: unknown): d is CsiSnapshot {
  const s = d as CsiSnapshot;
  return !!s && typeof s === 'object' && s.schema === 'stabileo.csi' && (s.program === 'sap2000' || s.program === 'etabs')
    && !!s.tables && typeof s.tables === 'object' && !Array.isArray(s.tables);
}

/** The snapshot's tables as the assembler reads them: rows that are objects of text, anything else left out. */
export function snapshotTables(s: CsiSnapshot): CsiTables {
  const t: CsiTables = new Map();
  for (const [name, rows] of Object.entries(s.tables)) {
    if (!Array.isArray(rows)) continue;
    t.set(name.toUpperCase(), rows.filter((r): r is CsiRow => !!r && typeof r === 'object' && !Array.isArray(r))
      .map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => typeof v === 'string' || typeof v === 'number').map(([k, v]) => [k, String(v)]))));
  }
  return t;
}
