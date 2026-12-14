import type { SheetRows } from './rc-sheets.svelte';
import type { PlanFamily } from '../rc-sheets/plans/sheets';
import { notBuilt, notVerified } from './rc-sheets-resize';
import { meshRefused } from '../rc-sheets/vertical-list';

export interface UnverifiedRow { family: PlanFamily; key: string; name: string; level?: string | undefined }

const refusedPiersOf = (rows: SheetRows) => new Set(rows.wall.filter((w) => w.pier && (meshRefused(w) || !w.pier.ok)).map((w) => w.pier!.key));

export function unverifiedRows(rows: SheetRows): UnverifiedRow[] {
  const refusedPiers = refusedPiersOf(rows);
  const spans = (group: number) => rows.beam.filter((r) => r.demand.line?.group === group);
  const of = (family: PlanFamily, list: ReadonlyArray<{ key: string; name: string; level?: string | undefined }>, none: (i: number) => boolean) =>
    list.flatMap((r, i) => (none(i) ? [{ family, key: r.key, name: r.name, level: r.level }] : []));
  return [
    ...of('beam', rows.line, (i) => notBuilt(rows.line[i]!, spans(rows.line[i]!.group))),
    ...of('slab', rows.slab, (i) => notBuilt(rows.slab[i]!)),
    ...of('vertical', rows.column, (i) => notBuilt(rows.column[i]!) || (!rows.column[i]!.isAdopted && refusedPiers.has(rows.column[i]!.pier?.key ?? ''))),
    ...of('vertical', rows.wall, (i) => notBuilt(rows.wall[i]!) || (!rows.wall[i]!.isAdopted && refusedPiers.has(rows.wall[i]!.pier?.key ?? ''))),
    ...of('slab', rows.punching, (i) => notBuilt(rows.punching[i]!)),
    ...of('footing', rows.footing, (i) => notBuilt(rows.footing[i]!)),
    ...of('stair', rows.stair, (i) => notBuilt(rows.stair[i]!)),
  ];
}

export interface IncompleteRow extends UnverifiedRow { with: string[] }

export function incompleteRows(rows: SheetRows): IncompleteRow[] {
  const failing = new Map(rows.slab.filter((r) => notBuilt(r)).map((r) => [r.key, r.name]));
  if (!failing.size) return [];
  const packages = rows.slabPlan.flatMap((p) => p.packages);
  return rows.slab.filter((r) => !failing.has(r.key)).flatMap((r) => {
    const sharedWith = new Set(packages.filter((pk) => pk.panels.includes(r.key)).flatMap((pk) => pk.panels.filter((k) => failing.has(k))));
    return sharedWith.size ? [{ family: 'slab' as const, key: r.key, name: r.name, level: r.level, with: [...sharedWith].map((k) => failing.get(k)!) }] : [];
  });
}

export function handSetUnverifiedRows(rows: SheetRows): UnverifiedRow[] {
  const refusedPiers = refusedPiersOf(rows);
  const inRefusedPier = (r: { pier?: { key: string } | undefined }) => refusedPiers.has(r.pier?.key ?? '');
  const spans = (group: number) => rows.beam.filter((r) => r.demand.line?.group === group);
  const set = <R extends { key: string; name: string; level?: string | undefined; isAdopted: boolean }>(family: PlanFamily, list: readonly R[], failing: (r: R) => boolean) =>
    list.filter((r) => r.isAdopted && failing(r)).map((r) => ({ family, key: r.key, name: r.name, level: r.level }));
  return [
    ...set('beam', rows.line, (r) => notVerified(r, spans(r.group))),
    ...set('slab', rows.slab, (r) => notVerified(r)),
    ...set('vertical', rows.column, (r) => notVerified(r) || inRefusedPier(r)),
    ...set('vertical', rows.wall, (r) => notVerified(r) || inRefusedPier(r)),
    ...set('footing', rows.footing, (r) => notVerified(r)),
    ...set('stair', rows.stair, (r) => notVerified(r)),
  ];
}

export function verifiedRows(rows: SheetRows): SheetRows {
  const out = new Set(unverifiedRows(rows).map((r) => r.key));
  if (!out.size) return rows;
  const keep = <R extends { key: string }>(list: R[]) => list.filter((r) => !out.has(r.key));
  const slabPlan = rows.slabPlan.map((p) => (p.packages.some((pk) => pk.panels.some((k) => out.has(k))) ? { ...p, packages: p.packages.filter((pk) => !pk.panels.some((k) => out.has(k))) } : p));
  return { ...rows, line: keep(rows.line), column: keep(rows.column), slab: keep(rows.slab), slabPlan, wall: keep(rows.wall), punching: keep(rows.punching), footing: keep(rows.footing), stair: keep(rows.stair) };
}
