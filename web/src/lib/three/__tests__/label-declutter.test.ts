import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import fc from 'fast-check';
import { clearLabels, declutterLabels, type ScreenLabel } from '../label-declutter';

const label = (says: string, x: number, y: number, shown = true): ScreenLabel => ({ says, x, y, w: 60, h: 14, shown });
const touch = (a: ScreenLabel, b: ScreenLabel) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;

describe('labels clear of one another', () => {
  it('draws no two that touch, and leaves out only one that would touch another', () => {
    fc.assert(fc.property(fc.array(fc.record({ says: fc.constantFrom('a', 'b', 'c'), x: fc.integer({ min: 0, max: 390 }), y: fc.integer({ min: 0, max: 600 }), w: fc.integer({ min: 20, max: 90 }), h: fc.integer({ min: 10, max: 20 }), shown: fc.boolean() }), { maxLength: 80 }), (ls) => {
      const keep = clearLabels(ls), on = ls.filter((_, i) => keep[i]);
      on.forEach((a, i) => on.slice(i + 1).forEach((b) => expect(touch(a, b)).toBe(false)));
      ls.forEach((l, i) => { if (!keep[i]) expect(on.some((o) => Math.abs(o.x - l.x) < (o.w + l.w) / 2 + 2 && Math.abs(o.y - l.y) < (o.h + l.h) / 2 + 2)).toBe(true); });
    }));
  });

  it('puts one of each value before a second of any', () => {
    expect(clearLabels([label('1.50', 0, 0), label('1.50', 100, 0), label('0.95', 110, 0)])).toEqual([true, false, true]);
  });

  it('keeps the one already on the screen, and settles: asked again it answers the same', () => {
    const ls = [label('a', 0, 0, false), label('a', 20, 0, true), label('a', 200, 0, false)], keep = clearLabels(ls);
    expect(keep).toEqual([false, true, true]);
    expect(clearLabels(ls.map((l, i) => ({ ...l, shown: keep[i]! })))).toEqual(keep);
  });

  it('answers for two thousand labels within a frame', () => {
    const ls = Array.from({ length: 2000 }, (_, i) => label(`${i % 7}`, (i * 37) % 390, (i * 53) % 600));
    clearLabels(ls);
    const t = performance.now();
    for (let i = 0; i < 5; i++) clearLabels(ls);
    expect((performance.now() - t) / 5).toBeLessThan(16);
  });
});

it('hides on the camera’s view the label that falls on another, and shows them all when off', () => {
  const root = new THREE.Group(), sprites = [0, 0.05, 3].map((x) => {
    const m = new THREE.SpriteMaterial({ sizeAttenuation: false }); m.userData.labelShape = [4, 0.65];
    const s = new THREE.Sprite(m); s.scale.set(0.026, 0.026, 1); s.position.set(x, 0, 0); root.add(s); return s;
  });
  const camera = new THREE.PerspectiveCamera(50, 390 / 600, 0.1, 100);
  camera.position.set(1.5, 0, 12); camera.lookAt(1.5, 0, 0); camera.updateProjectionMatrix();
  declutterLabels(root, camera, 390, 600, true);
  expect(sprites.map((s) => s.visible)).toEqual([true, false, true]);
  camera.position.z = 0.3; camera.position.x = 0; camera.lookAt(0, 0, 0);
  declutterLabels(root, camera, 390, 600, true);
  expect(sprites[1]!.visible).toBe(true);
  camera.position.set(1.5, 0, 12); camera.lookAt(1.5, 0, 0);
  declutterLabels(root, camera, 390, 600, false);
  expect(sprites.every((s) => s.visible)).toBe(true);
});
