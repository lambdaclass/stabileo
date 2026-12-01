import { it, expect } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import '../../../store/index';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../draw-on-plan';
import { slabFraming } from '../slab-on-plan';
import { sectionForProfile } from '../catalogue-section';
it('a slab drawn to the faces of columns wider than the beams, or past a narrow column, rests on its three beams and is free on the fourth', () => {
  modelStore.clear();
  const levels = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
  modelStore.setGrid({ axes: [], levels });
  const conc = modelStore.addMaterial({ name: 'H-30', e: 30000, nu: 0.2, rho: 25, fc: 30 } as never);
  placeColumnOnPlan({ footprint: footprintAt({ x: 0, y: 0 }, 0.4, 0.4, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: conc });
  placeColumnOnPlan({ footprint: footprintAt({ x: 6, y: 0 }, 0.4, 0.4, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: conc });
  const heb = sectionForProfile('HEB 400')!;
  placeColumnOnPlan({ footprint: footprintAt({ x: 0, y: -6 }, 0.3, 0.4, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, sectionId: heb });
  placeColumnOnPlan({ footprint: footprintAt({ x: 6, y: -6 }, 0.3, 0.4, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, sectionId: heb });
  placeBeamOnPlan({ a: { x: 0, y: 0 }, b: { x: 0, y: -6 }, width: 0.4, height: 0.5, level: levels[1]!, materialId: conc, axisZ: -0.25 });
  placeBeamOnPlan({ a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, width: 0.3, height: 0.5, level: levels[1]!, materialId: conc, axisZ: -0.25 });
  placeBeamOnPlan({ a: { x: 6, y: 0 }, b: { x: 6, y: -6 }, width: 0.4, height: 0.5, level: levels[1]!, materialId: conc, axisZ: -0.25 });
  for (const corners of [
    [{ x: 0.2, y: -0.2 }, { x: 5.8, y: -0.2 }, { x: 5.8, y: -6 }, { x: 0.2, y: -6 }],
    [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: -6 }, { x: 0, y: -6 }],
    [{ x: 0.2, y: -0.15 }, { x: 5.8, y: -0.15 }, { x: 5.8, y: -6.2 }, { x: 0.2, y: -6.2 }],
  ]) expect(slabFraming(corners, 3).map((e) => e.support)).toEqual(['beam', 'beam', 'free', 'beam']);
});
