import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as THREE from 'three';
vi.mock('../../three/selection-helpers', async (orig) => ({ ...(await orig<object>()), createTextSprite: () => new THREE.Sprite(), createTextSpriteCached: () => new THREE.Sprite() }));
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import '../../store/index';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../../model/building/draw-on-plan';
import { layoutCirculation } from '../../model/building/circulation';
import { placeCirculation } from '../../model/building/circulation-on-plan';
import { hatchChords } from '../../three/plan-marks';
import { compositeSection, sectionForProfile } from '../../model/building/catalogue-section';
import { planSymbols } from '../plan-symbols';
import type { Level } from '../../model/grid';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

const sprites = (g: THREE.Object3D | null) => { const out: THREE.Sprite[] = []; g?.traverse((o) => { if (o instanceof THREE.Sprite) out.push(o); }); return out; };

describe('the plan of formwork over a storey', () => {
  it('hatches a square at 45°, every chord inside it', () => {
    const sq = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
    const ch = hatchChords(sq, 0.1);
    expect(ch.length).toBeGreaterThan(10);
    for (const [a, b] of ch) for (const p of [a, b]) { expect(p.x).toBeGreaterThan(-1e-9); expect(p.x).toBeLessThan(1 + 1e-9); expect(p.y).toBeGreaterThan(-1e-9); expect(p.y).toBeLessThan(1 + 1e-9); }
  });

  it('names each column and beam with its size, hatches the concrete cut, and draws the stairs that start on the floor and those that arrive at it', () => {
    const concrete = modelStore.addMaterial({ name: 'H-30', e: 30000, nu: 0.2, rho: 25, fc: 30 } as never);
    for (const [x, y] of [[0, 0], [5, 0]] as const) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.4, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: concrete });
    placeBeamOnPlan({ a: { x: 0, y: 0 }, b: { x: 5, y: 0 }, width: 0.25, height: 0.5, level: levels[1]!, materialId: concrete });
    const spec = { path: [{ x: 1, y: 2 }, { x: 5.5, y: 2 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 };
    placeCirculation(spec, layoutCirculation(spec), { materialId: concrete, waist: 0.15 });
    const g = planSymbols(0, 3)!;
    const marks = g.getObjectByName('planMarks')!;
    const texts = sprites(marks).length;
    expect(texts).toBeGreaterThanOrEqual(4);
    const segs = (g: THREE.Object3D) => { const out: THREE.LineSegments[] = []; g.traverse((o) => { if (o instanceof THREE.LineSegments) out.push(o); }); return out; };
    expect(segs(marks).length).toBeGreaterThanOrEqual(2);
    const top = planSymbols(3, 3)!.getObjectByName('planMarks')!;
    expect(sprites(top).length, 'on the storey it arrives at, the stair is labelled to go down instead of up').toBe(texts);
    expect(segs(top).some((l) => (l.material as THREE.LineBasicMaterial).opacity < 1), 'and drawn fainter').toBe(true);
  });

  it('draws a composite column\'s steel profile inside its hatched concrete', () => {
    const concrete = modelStore.addMaterial({ name: 'H-30', e: 30000, nu: 0.2, rho: 25, fc: 30 } as never);
    const sectionId = compositeSection({ kind: 'encasedRect', profile: 'HEB 160', b: 0.4, h: 0.4, concreteId: concrete })!;
    placeColumnOnPlan({ footprint: footprintAt({ x: 0, y: 0 }, 0.4, 0.4, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: concrete, sectionId });
    const marks = planSymbols(0, 3)!.getObjectByName('planMarks')!;
    const steel = marks.children.find((c) => c instanceof THREE.LineSegments && ((c as THREE.LineSegments).material as THREE.LineBasicMaterial).color.getHex() === 0xdcebff) as THREE.LineSegments | undefined;
    expect(steel).toBeDefined();
    const pos = steel!.geometry.getAttribute('position');
    expect(pos.count, 'the twelve sides of the H').toBe(24);
    expect(marks.children.some((c) => c instanceof THREE.Mesh), 'filled').toBe(true);
  });

  it('fills a steel column\'s profile, so it stands out from the slab under it', () => {
    const steelMat = modelStore.addMaterial({ name: 'A36', e: 200000, nu: 0.3, rho: 78.5, fy: 250 } as never);
    const sectionId = sectionForProfile('HEB 200')!;
    placeColumnOnPlan({ footprint: footprintAt({ x: 0, y: 0 }, 0.2, 0.2, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: steelMat, sectionId });
    const marks = planSymbols(0, 3)!.getObjectByName('planMarks')!;
    const fill = marks.children.find((c) => c instanceof THREE.Mesh) as THREE.Mesh | undefined;
    expect(fill, 'the H filled in steel blue').toBeDefined();
    expect((fill!.material as THREE.MeshBasicMaterial).color.getHex()).toBe(0x5f95dd);
    const edge = marks.children.find((c) => c instanceof THREE.LineSegments && ((c as THREE.LineSegments).material as THREE.LineBasicMaterial).color.getHex() === 0xdcebff) as THREE.LineSegments;
    expect(edge.geometry.getAttribute('position').count).toBe(24);
  });
});
