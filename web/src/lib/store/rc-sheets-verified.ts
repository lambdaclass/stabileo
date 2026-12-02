import type { SheetRows } from './rc-sheets.svelte';
import type { PlanFamily } from '../rc-sheets/plans/sheets';
import { unverifiedProposal } from './rc-sheets-resize';
import { meshRefused } from '../rc-sheets/vertical-list';

export interface UnverifiedRow { family: PlanFamily; key: string; name: string; level?: string | undefined }

export function unverifiedRows(rows: SheetRows): UnverifiedRow[] {
  const refusedPiers = new Set(rows.wall.filter((w) => w.pier && meshRefused(w)).map((w) => w.pier!.key));
  const spans = (group: number) => rows.beam.filter((r) => r.demand.line?.group === group);
  const of = (family: PlanFamily, list: ReadonlyArray<{ key: string; name: string; level?: string | undefined }>, none: (i: number) => boolean) =>
    list.flatMap((r, i) => (none(i) ? [{ family, key: r.key, name: r.name, level: r.level }] : []));
  return [
    ...of('beam', rows.line, (i) => unverifiedProposal(rows.line[i]!, spans(rows.line[i]!.group))),
    ...of('slab', rows.slab, (i) => unverifiedProposal(rows.slab[i]!)),
    ...of('vertical', rows.column, (i) => unverifiedProposal(rows.column[i]!) || (!rows.column[i]!.isAdopted && refusedPiers.has(rows.column[i]!.pier?.key ?? ''))),
    ...of('vertical', rows.wall, (i) => unverifiedProposal(rows.wall[i]!)),
    ...of('footing', rows.footing, (i) => unverifiedProposal(rows.footing[i]!)),
    ...of('stair', rows.stair, (i) => unverifiedProposal(rows.stair[i]!)),
  ];
}

export function verifiedRows(rows: SheetRows): SheetRows {
  const out = new Set(unverifiedRows(rows).map((r) => r.key));
  if (!out.size) return rows;
  const keep = <R extends { key: string }>(list: R[]) => list.filter((r) => !out.has(r.key));
  const slabPlan = rows.slabPlan.map((p) => (p.packages.some((pk) => pk.panels.every((k) => out.has(k))) ? { ...p, packages: p.packages.filter((pk) => !pk.panels.every((k) => out.has(k))) } : p));
  return { ...rows, line: keep(rows.line), column: keep(rows.column), slab: keep(rows.slab), slabPlan, wall: keep(rows.wall), footing: keep(rows.footing), stair: keep(rows.stair) };
}
