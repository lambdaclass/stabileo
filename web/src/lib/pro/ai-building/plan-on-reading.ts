import type { Level } from '../../model/grid';
import type { P2 } from '../../model/building/draw-on-plan';
import { openPanelsAt, panelAround } from '../../model/building/slab-panels';
import type { ConfirmedReading } from '../../plan-reading/stair-study';
import type { PlanBuildingSpec, XY } from './plan-spec';
import { p2, placeSlab, placeStair } from './plan-place';
import { planStairsOnReading, unaskedUnderSlabs, wellsAt, type SlabRing } from './plan-stairs';
import { checkPlacedStairs, exitLine, type RoofExit } from './stair-checks';
import { cutWells } from './stair-wells';

const f2 = (v: number) => +v.toFixed(2);
const at = ([x, y]: XY) => `${f2(x)}, ${f2(y)}`;

const UNDECIDED: Record<string, string> = {
  noPlanBelow: 'the storey below has no plan',
  notAligned: 'its plan is not placed over the one below with certainty',
  noneBelow: 'no flight from the storey below lands in it',
  outline: 'its flights were guessed from its outline',
};

/**
 * The slabs and stairs of a building drawn from a confirmed reading. Everything is decided first,
 * with the slabs' outlines and the stairs' wells in hand: which stairs stand, which wells stay
 * open on which level, how each slab is cut. Only then is anything placed, and what was placed is
 * read back to check that no slab lies over a stair and what covers a stair on to the roof.
 */
export function placeOnReading(s: PlanBuildingSpec, levels: readonly Level[], reading: ConfirmedReading, materialId: number): { slabs: number; refused: string[]; problems: string[]; exits: RoofExit[] } {
  const id = new Map(levels.map((l) => [l.name, l]));
  const refused: string[] = [];
  const note = (what: string, i: number, why: string, where: string) => refused.push(`${what} ${i + 1} (${where}): ${why}`);
  const plan = planStairsOnReading(s, levels, reading);
  for (const r of plan.refused) note('stair', r.i, r.why, r.where);

  const rings: Array<SlabRing & { where: string; corners: P2[] }> = [];
  s.slabs.forEach((sl, i) => {
    const level = id.get(sl.level)!;
    const where = `${sl.level} at ${at(sl.at ?? sl.outline![0]!)}`;
    const corners = sl.outline ? sl.outline.map(p2) : panelAround(p2(sl.at!), level.z) ?? panelAround(p2(sl.at!), level.z, openPanelsAt(level.z));
    if (!corners) { note('slab', i, 'noPanel', where); return; }
    rings.push({ i, level, ring: corners.map((p) => [p.x, p.y] as [number, number]), where, corners });
  });
  const out = new Set(plan.refused.map((r) => r.i));
  const before = plan.refused.length;
  for (const i of unaskedUnderSlabs(plan, rings)) out.add(i);
  for (const r of plan.refused.slice(before)) note('stair', r.i, r.why, r.where);

  let slabs = 0;
  const missing: string[] = [];
  for (const r of rings) {
    const sl = s.slabs[r.i]!;
    const cut = cutWells(r.ring, wellsAt(plan, r.level, out));
    if (cut.kind === 'whole') {
      const why = placeSlab(sl, r.level, r.corners, materialId);
      if (why) note('slab', r.i, why, r.where); else slabs++;
      continue;
    }
    const slivers = cut.slivers > 0.005 ? `, and ${f2(cut.slivers)} m² of strips too narrow to stand beside it went with it` : '';
    if (!cut.pieces.length) { note('slab', r.i, `left out: it lies over a stair well, which stays open (${f2(cut.cut)} m²${slivers})`, r.where); continue; }
    note('slab', r.i, `cut around the stair well, which stays open: ${f2(cut.cut)} m² taken out${slivers}`, r.where);
    for (const piece of cut.pieces) {
      const [outer, ...holes] = piece.map((loop) => loop.map(([x, y]) => ({ x, y })));
      const why = placeSlab(sl, r.level, outer!, materialId, holes);
      if (!why) { slabs++; continue; }
      note('slab', r.i, why, r.where);
      missing.push(`slab ${r.i + 1} (${r.where}): the part of it left round the stair well could not be placed (${why}), so that floor is missing there`);
    }
  }

  const built = new Set<number>();
  for (const p of plan.stairs) {
    if (out.has(p.i)) continue;
    const where = `${p.st.bottom}→${p.st.top} from ${at(p.st.path[0]!)}`;
    const r = placeStair(p.st, p.spec, p.layout, materialId, s.liveLoad);
    for (const why of r.notes) note('stair', p.i, why === 'layout' && p.confirmed ? 'layout: no flight could be built; its well stays open as the reading draws it' : why, where);
    for (const why of r.problems) missing.push(`stair ${p.i + 1} (${where}): ${why}`);
    if (r.placed) built.add(p.i);
    else if (p.confirmed) missing.push(`stair ${p.i + 1} (${where}): the reading's flight could not be built (${p.layout.issues.map((x) => x.kind).join(', ') || 'nothing carries it'}); its well is open with no stair in it`);
  }

  for (const t of reading.top) {
    if (t.roof !== 'doubt') continue;
    refused.push(`stair on ${t.storey}: whether it climbs on to the roof is undecided (${UNDECIDED[t.why] ?? t.why}); the roof was kept closed over it until the engineer decides`);
  }
  refused.push(...plan.notes);

  const check = checkPlacedStairs(plan.stairs.filter((p) => !out.has(p.i)), plan.kept, built, plan.roof?.z ?? null, levels[0]?.z ?? null);
  const problems = [...plan.missing, ...missing, ...check.problems];
  for (const e of check.exits) {
    const p = plan.stairs.find((x) => x.i === e.stair)!;
    const line = exitLine(e, `${p.st.bottom}→${p.st.top}`);
    if (e.status === 'covered') refused.push(line); else problems.push(line);
  }
  return { slabs, refused, problems, exits: check.exits };
}
