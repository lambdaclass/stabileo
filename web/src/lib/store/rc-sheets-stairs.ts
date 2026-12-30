/**
 * The stairs of the reinforcement sheets: the Building mode's stairs and ramps (`rc-sheets/stair-circulation.ts`),
 * the desk's stairs and the flights the model holds that no stair of the desk is (`rc-sheets/stair-demands.ts`),
 * each designed, proposed or as adopted.
 */
import { modelStore } from './model.svelte';
import { stairEntries } from './stairs-pt';
import { physicalPlates } from './physical-plates';
import { findOccupancy } from '../codes/cirsoc101/live-loads';
import { stairDemands } from '../rc-sheets/stair-demands';
import { circulationDemands, type CirculationInput } from '../rc-sheets/stair-circulation';
import { storedCirculations } from '../model/building/circulation-on-plan';
import { stairBearings, type BearingBeam, type BearingWall } from '../rc-sheets/stair-bearings';
import { stairRow, stairSection, type StairAdopted, type StairContext, type StairRow } from '../rc-sheets/stair-row';
import type { Fmt } from '../rc-sheets/format';
import type { Adopted, SheetCode } from '../rc-sheets/types';

const isStairAdopted = (a: Adopted | undefined): a is StairAdopted => !!a && typeof a === 'object' && 'main' in a && 'dist' in a;

export interface StairInputs { code: SheetCode; fmt: Fmt; adopted: Readonly<Record<string, Adopted>>; diameters: readonly number[]; cover: number; fy: number; fcOf: (quads: number[]) => number; levelAt: (z: number) => string; /** The concrete shells; absent, every shell. */ quads?: ReadonlyMap<number, { id: number; nodes: number[]; thickness: number }> }

/** Every stair the project has, designed. */
export function sheetStairs(o: StairInputs): StairRow[] {
  const declaredSteps = new Map<number, number>(), slabs = new Set<number>();
  for (const pl of physicalPlates()) {
    if (pl.physical.stair?.steps) for (const q of pl.group.members.quads ?? []) declaredSteps.set(q, pl.physical.stair.steps);
    else if (pl.physical.kind === 'slab' && pl.physical.provenance !== 'inferred') for (const q of pl.group.members.quads ?? []) slabs.add(q);
  }
  const at = (id: number) => { const n = modelStore.nodes.get(id); return n ? { x: n.x, y: n.y, z: n.z ?? 0 } : null; };
  const bars = [...modelStore.elements.values()].flatMap((e) => { const a = at(e.nodeI), b = at(e.nodeJ); return a && b && Math.abs(a.z - b.z) < 1e-6 ? [[a, b] as const] : []; });
  const quads = o.quads ?? modelStore.quads, live = findOccupancy('escalera_otros')?.uniformKNm2 ?? 5, entries = stairEntries();
  const fromBuilding = storedCirculations().map((c) => circulationDemands(circulationInput(c), { nodes: modelStore.nodes, quads, entries, levelAt: o.levelAt, live }));
  const desk = new Set(fromBuilding.flatMap((c) => [...c.desk]));
  for (const c of fromBuilding) for (const q of c.quads) slabs.add(q);
  for (const c of storedCirculations()) for (const q of c.quads) slabs.add(q);
  const demands = [...fromBuilding.flatMap((c) => c.demands), ...stairDemands({ nodes: modelStore.nodes, quads, entries: entries.filter((e) => !desk.has(e.id)), levelAt: o.levelAt, live, declaredSteps, notFlights: slabs, bars })];
  const beams: BearingBeam[] = [], walls: BearingWall[] = [];
  if (demands.some((d) => d.place)) {
    for (const e of modelStore.elements.values()) { const a = at(e.nodeI), b = at(e.nodeJ), s = modelStore.sections.get(e.sectionId); if (a && b && s?.b && s.h && Math.abs(a.z - b.z) < 0.05) beams.push({ a, b, width: s.b, depth: s.h }); }
    for (const q of quads.values()) { const points = q.nodes.map(at).filter((p) => p !== null); if (points.length === 4 && Math.max(...points.map((p) => p.z)) - Math.min(...points.map((p) => p.z)) > 0.05 && upright(points)) walls.push({ points, thickness: q.thickness }); }
  }
  return demands.map((found) => {
    const sec = stairSection(found.spec), d = found.place ? { ...found, bearings: stairBearings(found, sec.run, sec.rise, beams, walls) } : found;
    const c: StairContext = { fc: o.fcOf(d.quads), fy: o.fy, cover: o.cover, diameters: o.diameters };
    const a = o.adopted[d.key];
    return stairRow(d, c, isStairAdopted(a) ? a : undefined, o.fmt, o.code);
  });
}

/** Whether a shell stands: its plan is a line. */
function upright(ps: ReadonlyArray<{ x: number; y: number }>): boolean {
  let area = 0;
  ps.forEach((p, i) => { const q = ps[(i + 1) % ps.length]!; area += p.x * q.y - q.x * p.y; });
  return Math.abs(area) < 1e-3;
}

function circulationInput(c: ReturnType<typeof storedCirculations>[number]): CirculationInput {
  const k = c.circulation;
  return {
    id: c.id, name: modelStore.model.groups.get(c.id)?.name ?? `E${c.id}`, kind: c.kind, width: k.width, quads: c.quads,
    flights: c.layout.flights, landings: c.layout.landings,
    ...(k.asLoads ? { asLoads: { waist: k.asLoads.waist, live: k.asLoads.live } } : {}), ...(k.live !== undefined ? { live: k.live } : {}),
  };
}
