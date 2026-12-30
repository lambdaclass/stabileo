import { makeFmt } from '../../format';
import type { ColumnCase, ColumnContext, ColumnDemand, ColumnRow } from '../../column-row';

export const fmt = makeFmt('.');

export const roundDemand = (D: number, cases: Array<Partial<ColumnCase> & { pu: number }>, o: Partial<ColumnDemand> = {}): ColumnDemand => ({
  key: 'c1', name: 'C1', b: D, h: D, round: true, length: 3.2, lu: 2.7, psiTop: 1, psiBot: 1,
  cases: cases.map((x, i) => ({ combo: `U${i + 1}`, mxTop: 0, mxBot: 0, myTop: 0, myBot: 0, ...x })), ...o,
});

export const context = (o: Partial<ColumnContext> = {}): ColumnContext => ({
  mat: { fc: 30, fy: 420 }, cover: 0.04, tieDia: 8, diameters: [12, 16, 20, 25, 32], tieDiameters: [6, 8, 10, 12], minTieSpacing: 0.1, aggregate: 19, ...o,
} as ColumnContext);

export const lineOf = (row: ColumnRow, label: string) => row.verifications.find((v) => v.label === label);
export const failed = (row: ColumnRow) => row.verifications.filter((v) => !v.ok).map((v) => v.label);
