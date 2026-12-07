import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../draw-on-plan';
import { placeSlabOnPlan } from '../slab-on-plan';
import { layoutCirculation } from '../circulation';
import { placeCirculation, storedCirculations } from '../circulation-on-plan';
import { editCirculation } from '../element-edits';
import { buildingIssues } from '../review';
import { preparePlatesForAnalysis } from '../../../store/physical-plates';
import type { Level } from '../../grid';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

function building(withSlab: boolean) {
  for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
  for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 5]], [[6, 5], [0, 5]], [[0, 5], [0, 0]]] as const) placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
  if (withSlab) placeSlabOnPlan({ corners: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }], level: levels[1]!, thickness: 0.15, materialId: 1 });
  const spec = { path: [{ x: 0.8, y: 1.2 }, { x: 5, y: 1.2 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 };
  return placeCirculation(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15 }).groupId!;
}

describe('a stair modeled with plates on a slab', () => {
  it('is listed by the review, naming the slab, and put as loads from there it no longer stops the analysis', () => {
    const id = building(true);
    const issue = buildingIssues().find((i) => i.kind === 'stairOnSlab');
    expect(issue).toMatchObject({ name: 'E1', slab: 'L1', group: id, severity: 'error' });
    const prep = preparePlatesForAnalysis();
    expect(prep.ok).toBe(false);
    expect(prep.ok === false && 'error' in prep ? prep.error : '', 'the analysis names the stair, not a plate').toContain('E1');
    editCirculation(id, { asLoads: true }, 1);
    expect(storedCirculations()[0]!.circulation.asLoads).toBeTruthy();
    expect(buildingIssues().some((i) => i.kind === 'stairOnSlab')).toBe(false);
    expect(preparePlatesForAnalysis().ok).toBe(true);
  });

  it('is not listed when it meets no slab', () => {
    building(false);
    expect(buildingIssues().some((i) => i.kind === 'stairOnSlab')).toBe(false);
  });

  it('is not listed when its head lands on the beam that edges a slab: the beam carries it', () => {
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
    for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 5]], [[6, 5], [0, 5]], [[0, 5], [0, 0]], [[3, 0], [3, 5]]] as const) placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    placeSlabOnPlan({ corners: [{ x: 3, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 3, y: 5 }], level: levels[1]!, thickness: 0.15, materialId: 1 });
    const spec = { path: [{ x: 0.2, y: 1.2 }, { x: 3, y: 1.2 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 };
    placeCirculation(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15 });
    const issues = buildingIssues();
    expect(issues.some((i) => i.kind === 'stairOnSlab'), JSON.stringify(issues.filter((i) => i.severity === 'error'))).toBe(false);
    expect(issues.some((i) => i.kind === 'circulationLoose')).toBe(false);
  });
});
