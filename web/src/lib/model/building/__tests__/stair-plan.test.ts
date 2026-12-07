import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import { uiStore } from '../../../store/ui.svelte';
import '../../../store/index';
import { layoutCirculation, type CirculationSpec } from '../circulation';
import { placeCirculation, placeCirculationAsLoads } from '../circulation-on-plan';
import { insideFootprint, stairPlan, STAIR_CUT_M } from '../stair-plan';
import { deleteElements, moveElements, selectedPhysical, selectPhysical } from '../edit-physical';
import { placeBeamOnPlan } from '../draw-on-plan';
import { physicalGroups } from '../../../store/physical';
import { stairAt, wallAt } from '../../../viewport3d/plan-symbols';
import { placeWallOnPlan } from '../wall-on-plan';
import type { Level } from '../../grid';

const straight: CirculationSpec = { path: [{ x: 0, y: 0 }, { x: 4.5, y: 0 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 };
const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];

describe('a stair as a plan draws it', () => {
  it('draws the treads solid up to the cut, a break line across the flight there, and the rest dashed', () => {
    const p = stairPlan(layoutCirculation(straight), 1.2, STAIR_CUT_M, straight.path);
    expect(p.cut.length, 'the break line with its zigzag').toBe(5);
    const xs = (segs: typeof p.solid) => segs.flatMap(([a, b]) => [a.x, b.x]);
    // The cut at 1.2 m of 3 m crosses the run at 40 %: what is under it lies before, what is over after, give or take the slant.
    expect(Math.max(...xs(p.solid))).toBeLessThan(4.5 * 0.4 + 0.5);
    expect(Math.min(...xs(p.over))).toBeGreaterThan(4.5 * 0.4 - 0.5);
    expect(p.solid.length + p.over.length).toBeGreaterThan(17);
  });

  it('starts its walking line at the foot with the label to go up, and ends it with an arrow at the head', () => {
    const p = stairPlan(layoutCirculation(straight), 1.2, STAIR_CUT_M, straight.path);
    expect(p.foot).toEqual({ x: 0, y: 0 });
    expect(p.walk[p.walk.length - 1]).toEqual({ x: 4.5, y: 0 });
    for (const [a] of p.arrow) expect(a).toEqual({ x: 4.5, y: 0 });
    expect(p.labels.filter((l) => l.text === 'up')).toHaveLength(1);
  });

  it('draws a flight wholly under the cut solid, with no break', () => {
    const p = stairPlan(layoutCirculation(straight), 1.2, 3.5, straight.path);
    expect(p.over).toEqual([]);
    expect(p.cut).toEqual([]);
  });

  it('outlines the landing of a U and marks it over the cut, the walking line through its turn', () => {
    const u = { ...straight, path: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 2 }, { x: 0, y: 2 }] };
    const lay = layoutCirculation(u);
    const p = stairPlan(lay, 1.2, STAIR_CUT_M, u.path);
    expect(p.landings).toHaveLength(lay.landings.length);
    expect(p.landings.length).toBeGreaterThan(0);
    expect(p.landings.every((l) => l.over), 'a landing half way up a 3 m storey lies over a 1.2 m cut').toBe(true);
    expect(p.walk).toEqual(u.path);
    expect(insideFootprint({ x: 3, y: 1 }, p.footprint), 'the landing is part of the stair a click takes').toBe(true);
    expect(insideFootprint({ x: 1.5, y: 1 }, p.footprint), 'the well between the flights is not').toBe(false);
  });
});

describe('a stair picked on the plan', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); uiStore.clearSelection(); modelStore.setGrid({ axes: [], levels }); });

  it('is taken by a click inside its drawing on the floor it starts from, and only there', () => {
    const r = placeCirculation(straight, layoutCirculation(straight), { materialId: 1, waist: 0.15 });
    expect(stairAt({ x: 2, y: 0.3 }, 0)).toBe(r.groupId);
    expect(stairAt({ x: 2, y: 1 }, 0)).toBeNull();
    expect(stairAt({ x: 2, y: 0.3 }, 3), 'on the storey it arrives at, the floor is not where it starts').toBeNull();
  });

  it('takes a wall by its cut on the plan, which a ray from above only grazes', () => {
    placeWallOnPlan({ a: { x: 0, y: 3 }, b: { x: 4, y: 3 }, thickness: 0.2, levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, meshSize: 1 });
    const wall = physicalGroups().find((g) => g.physical.kind === 'wall')!;
    expect(wallAt({ x: 2, y: 3.05 }, 3)).toBe(wall.id);
    expect(wallAt({ x: 2, y: 3.4 }, 3)).toBeNull();
    moveElements([wall], { x: 0, y: 1 });
    expect(wallAt({ x: 2, y: 4.05 }, 3), 'moved, it is taken where it went').toBe(wall.id);
    expect(wallAt({ x: 2, y: 3.05 }, 3)).toBeNull();
  });

  it('is selected whole, its plates with it, and adds to what was selected', () => {
    const beam = placeBeamOnPlan({ a: { x: 0, y: 5 }, b: { x: 4, y: 5 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    const r = placeCirculation(straight, layoutCirculation(straight), { materialId: 1, waist: 0.15 });
    selectPhysical([beam.groupId!]);
    selectPhysical([r.groupId!], true);
    expect(selectedPhysical().map((g) => g.id).sort()).toEqual([beam.groupId!, r.groupId!].sort());
    const quads = physicalGroups().find((g) => g.id === r.groupId)!.members.quads ?? [];
    expect(quads.length).toBeGreaterThan(0);
    for (const q of quads) expect(uiStore.selectedShells.has(`q${q}`)).toBe(true);
  });

  it('put on its supports as loads, is selected though it has nothing of its own to light, and deleted with its loads', () => {
    placeBeamOnPlan({ a: { x: 4.5, y: -2 }, b: { x: 4.5, y: 2 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    const r = placeCirculationAsLoads(straight, layoutCirculation(straight), { materialId: 1, waist: 0.15, live: 3 });
    expect(r.loads).toBeGreaterThan(0);
    selectPhysical([r.groupId!]);
    const picked = selectedPhysical();
    expect(picked.map((g) => g.id)).toEqual([r.groupId]);
    deleteElements(picked);
    expect(modelStore.model.groups.has(r.groupId!)).toBe(false);
    expect(modelStore.model.loads.filter((l) => l.type === 'distributed3d'), 'its loads go with it').toHaveLength(0);
  });
});
