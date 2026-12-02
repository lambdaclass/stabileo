import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { createLoadArrowsBatched } from '../load-arrows-batched';

const sheet = { width: 0, height: 0, getContext: () => ({ fillStyle: '', font: '', textAlign: 'center', textBaseline: 'middle', fillText() {}, measureText: () => ({ width: 10 }) }) };
const writing = () => {
  const texts: string[] = [];
  return { texts, width: 0, height: 0, getContext: () => ({ fillStyle: '', font: '', textAlign: 'center', textBaseline: 'middle', fillText(t: string) { texts.push(t); }, measureText: () => ({ width: 10 }) }) };
};
const readable = 80;
const threshold = 250;
const q = (x: number) => (x % 2 ? 1 : -1) * (x + 1.25);

it('keeps the published load values, with their signs, on both sides of the readable cap and the enhanced label budget', () => {
  vi.stubGlobal('document', { createElement: writing });
  try {
    for (const count of [1, readable - 1, readable, readable + 1, threshold - 1, threshold, threshold + 1]) {
      const batch = createLoadArrowsBatched();
      for (let x = 0; x < count; x++) batch.addDistributedLoad({ x, y: 0, z: 0 }, { x: x + 1, y: 0, z: 0 }, q(x), q(x), 10, 'Z', undefined, 0xff4444);
      const labels = batch.build().children.filter((o): o is THREE.Sprite => o instanceof THREE.Sprite);
      if (!__PUBLIC_FEATURES__.proPlatesUnified) expect(labels, `${count} loads`).toHaveLength(count <= readable ? count : 0);
      else if (count > threshold) { expect(labels.length).toBeLessThanOrEqual(threshold); expect(labels.length, `${count} loads`).toBeGreaterThan(0); }
      else expect(labels, `${count} loads`).toHaveLength(count);
      const at = labels.map((l) => l.position.x);
      expect(new Set(at).size, `${count} loads`).toBe(labels.length);
      for (const l of labels) {
        const x = l.position.x;
        expect(Number.isInteger(x) && x >= 0 && x < count, `label at x = ${x}`).toBe(true);
        const shown = ((l.material.map!.image as { texts: string[] }).texts).join('');
        expect(shown, `load ${x}`).toBe(`${q(x).toFixed(1)} kN/m`);
        expect(shown.startsWith('-'), `sign of load ${x}`).toBe(q(x) < 0);
      }
    }
  } finally { vi.unstubAllGlobals(); }
});

it('draws published surface and member loads as overlays of their structure', () => {
  vi.stubGlobal('document', { createElement: () => sheet });
  try {
    const batch = createLoadArrowsBatched();
    const nodes = [{ x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }, { x: 4, y: 4, z: 0 }, { x: 0, y: 4, z: 0 }];
    batch.addDistributedLoad(nodes[0]!, nodes[1]!, -5, -5, 10, 'Z', undefined, 0xff4444);
    batch.addSurfaceLoad(nodes, -3, 3, 0x44ff44);
    batch.addNodalLoadArrow(nodes[0]!, 0, 0, -10, 0, 0, 5, 10, 'curved', 0x4444ff);
    const materials = batch.build().children.map(o => (o as THREE.Mesh).material as THREE.Material);
    expect(materials.length).toBeGreaterThan(4);
    expect(materials.some(m => m instanceof THREE.SpriteMaterial)).toBe(true);
    for (const material of materials) expect(material.depthTest).toBe(Boolean(__PUBLIC_FEATURES__.proPlatesUnified));
  } finally { vi.unstubAllGlobals(); }
});
