import { it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../draw-on-plan';
import { physicalGroups } from '../../../store/physical';
import type { Level } from '../../grid';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

it('a beam drawn over a stretch another beam holds becomes two beams, one each side of it', () => {
  for (const x of [0, 3, 6, 9]) placeColumnOnPlan({ footprint: footprintAt({ x, y: 0 }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
  placeBeamOnPlan({ a: { x: 3, y: 0 }, b: { x: 6, y: 0 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
  const r = placeBeamOnPlan({ a: { x: 0, y: 0 }, b: { x: 9, y: 0 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
  expect(r.created, 'it says it placed two beams').toBe(2);
  expect(r.groups).toHaveLength(2);
  const beams = physicalGroups().filter((g) => g.physical.kind === 'beam').map((g) => ({ name: g.name, xs: (g.members.elements ?? []).flatMap((id) => { const e = modelStore.elements.get(id)!; return [modelStore.nodes.get(e.nodeI)!.x, modelStore.nodes.get(e.nodeJ)!.x]; }) }));
  expect(beams.map((b) => [b.name, Math.min(...b.xs), Math.max(...b.xs)])).toEqual([['V1', 3, 6], ['V2', 0, 3], ['V3', 6, 9]]);
});
