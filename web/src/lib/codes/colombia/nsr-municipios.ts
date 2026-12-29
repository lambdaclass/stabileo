import table from './nsr-municipios.json';

type Row = [name: string, code: string, aa: number, av: number];
const BY_DEPARTMENT = table as unknown as Readonly<Record<string, readonly Row[]>>;

/** Apéndice A-4: the departments, in the order of their names. */
export const DEPARTMENTS: readonly string[] = Object.keys(BY_DEPARTMENT);

export interface Municipality { name: string; code: string; department: string; aa: number; av: number; appendix?: { aa: number; av: number } }

/** Tabla A.2.3-2, where Apéndice A-4 prints other values for the same capital: the larger of the two is taken. */
const TABLE_A23_2: Readonly<Record<string, { aa: number; av: number }>> = {
  '54001': { aa: 0.35, av: 0.3 }, '23001': { aa: 0.1, av: 0.15 }, '50001': { aa: 0.35, av: 0.3 },
};

const ALL = new Map<string, Municipality>(
  DEPARTMENTS.flatMap((department) => BY_DEPARTMENT[department]!.map(([name, code, aa, av]) => {
    const table = TABLE_A23_2[code];
    const row: Municipality = table && (table.aa !== aa || table.av !== av)
      ? { name, code, department, aa: Math.max(aa, table.aa), av: Math.max(av, table.av), appendix: { aa, av } }
      : { name, code, department, aa, av };
    return [code, row] as const;
  })),
);

export const municipalitiesOf = (department: string): readonly Municipality[] =>
  (BY_DEPARTMENT[department] ?? []).map((r) => ALL.get(r[1])!);

/** By the DIVIPOLA code the appendix lists each municipality with. */
export const municipality = (code: string | undefined): Municipality | undefined => (code ? ALL.get(code) : undefined);
export const municipalityCount = (): number => ALL.size;
