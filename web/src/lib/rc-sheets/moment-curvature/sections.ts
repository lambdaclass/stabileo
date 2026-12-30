import type { BeamRow } from '../beam-row';
import type { LineLayout } from '../beam-line';
import type { ColumnRow } from '../column-row';
import type { Fmt } from '../format';
import { lineSections } from '../line-geometry';
import { columnSectionOf } from '../plans/column-elevation';
import type { SheetCode } from '../types';
import type { SectionToBend } from './input';

export type BendingPlane = 'x' | 'y' | 'sagging' | 'hogging';
export interface NamedSection { key: string; title: string; section: SectionToBend }

/** Where the most compressed edge lies in each plane, rad from x. */
export const DIRECTION: Record<BendingPlane, number> = { x: Math.PI / 2, y: 0, sagging: Math.PI / 2, hogging: -Math.PI / 2 };

/** `mat`: the cylinder strength, and the bars' where the row keeps none. */
export function columnToBend(r: ColumnRow, all: readonly ColumnRow[], mat: { fc: number | undefined; fy: number }, o: { code: SheetCode; endZones: boolean }): NamedSection[] {
  const fc = mat.fc ?? r.mat?.fc;
  return fc && !r.pier ? [{ key: r.key, title: r.name, section: { drawing: columnSectionOf(r, all, o), spacing: r.adopted.tieSpacing, mat: { fc, fy: r.mat?.fy ?? mat.fy } } }] : [];
}

/** The axial force of the combination chosen, or of the one that governs the row, kN, compression positive. */
export const columnAxial = (r: ColumnRow, acting: { n: number } | undefined): number => acting?.n ?? r.demand.cases.find((c) => c.combo === r.req.governing)?.pu ?? 0;

/** Each different section along the line, as it is drawn. */
export const lineToBend = (line: LineLayout, spans: readonly BeamRow[], mat: SectionToBend['mat'], fmt: Fmt): NamedSection[] =>
  lineSections(line, spans, fmt, false).map((g) => ({ key: g.key, title: g.title, section: { drawing: g.drawing, spacing: g.spacing, mat } }));

/** What a combination asks of each plane, kN·m; a round column has one. */
export function columnDemands(r: ColumnRow, acting: { mx: number; my: number } | undefined): Partial<Record<BendingPlane, number>> | undefined {
  if (!acting) return undefined;
  return r.demand.round ? { x: Math.hypot(acting.mx, acting.my) } : { x: Math.abs(acting.mx), y: Math.abs(acting.my) };
}
