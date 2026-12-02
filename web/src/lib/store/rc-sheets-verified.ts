import type { SheetRows } from './rc-sheets.svelte';
import type { PlanFamily } from '../rc-sheets/plans/sheets';
import { unverifiedProposal } from './rc-sheets-resize';

export interface UnverifiedRow { family: PlanFamily; key: string; name: string; level?: string | undefined }

/** The rows whose proposal does not verify, in the families a drawing or a schedule builds from. */
export function unverifiedRows(rows: SheetRows): UnverifiedRow[] {
  const spans = (group: number) => rows.beam.filter((r) => r.demand.line?.group === group);
  const of = (family: PlanFamily, list: ReadonlyArray<{ key: string; name: string; level?: string | undefined }>, none: (i: number) => boolean) =>
    list.flatMap((r, i) => (none(i) ? [{ family, key: r.key, name: r.name, level: r.level }] : []));
  return [
    ...of('beam', rows.line, (i) => unverifiedProposal(rows.line[i]!, spans(rows.line[i]!.group))),
    ...of('vertical', rows.column, (i) => unverifiedProposal(rows.column[i]!)),
    ...of('vertical', rows.wall, (i) => unverifiedProposal(rows.wall[i]!)),
    ...of('footing', rows.footing, (i) => unverifiedProposal(rows.footing[i]!)),
    ...of('stair', rows.stair, (i) => unverifiedProposal(rows.stair[i]!)),
  ];
}

/** The rows with every unverified proposal taken out: what plans and schedules are built from. */
export function verifiedRows(rows: SheetRows): SheetRows {
  const out = new Set(unverifiedRows(rows).map((r) => r.key));
  if (!out.size) return rows;
  const keep = <R extends { key: string }>(list: R[]) => list.filter((r) => !out.has(r.key));
  return { ...rows, line: keep(rows.line), column: keep(rows.column), wall: keep(rows.wall), footing: keep(rows.footing), stair: keep(rows.stair) };
}
