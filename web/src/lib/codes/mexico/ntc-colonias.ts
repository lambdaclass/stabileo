import table from './ntc-viento-colonias.json';
import type { Group } from './inputs';

/** NTC-Viento 2023 Tabla A.1: VR of each colonia listed, by alcaldía, for 10, 50 and 200 years; a name the table repeats carries "(2)". */
type Row = readonly [name: string, v10: number, v50: number, v200: number];
const TABLE = table as unknown as Readonly<Record<string, readonly Row[]>>;

export interface Colonia { alcaldia: string; name: string }

export const ALCALDIAS: readonly string[] = Object.keys(TABLE);
export const coloniasOf = (alcaldia: string): readonly string[] => (TABLE[alcaldia] ?? []).map((r) => r[0]);

/** §3.1.2.1: 200 years for Group A, 50 for Group B, 10 for temporary buildings. */
export const RETURN_PERIOD: Readonly<Record<Group, 10 | 50 | 200>> = { A: 200, B: 50, temporary: 10 };

export function coloniaSpeeds(c: Colonia | undefined): { 10: number; 50: number; 200: number } | undefined {
  const row = c ? TABLE[c.alcaldia]?.find((r) => r[0] === c.name) : undefined;
  return row ? { 10: row[1], 50: row[2], 200: row[3] } : undefined;
}

export function coloniaVr(c: Colonia | undefined, group: Group): number | undefined {
  return coloniaSpeeds(c)?.[RETURN_PERIOD[group]];
}
