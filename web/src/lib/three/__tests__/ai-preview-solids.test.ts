import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { previewSolidsGroup } from '../ai-preview-solids';

const mesh = (g: THREE.Group) => g.children.find((c): c is THREE.Mesh => c instanceof THREE.Mesh)!;

describe('the AI preview drawn with sections', () => {
  it('extrudes a catalogue profile with its real outline along the member', () => {
    const beam = { kind: 'member' as const, a: [0, 0, 4] as [number, number, number], b: [6, 0, 4] as [number, number, number], w: 0.15, h: 0.3 };
    const shaped = mesh(previewSolidsGroup([{ ...beam, profile: 'IPE 300' }], 0x4ecdc4)).geometry;
    const boxed = mesh(previewSolidsGroup([beam], 0x4ecdc4)).geometry;
    expect(shaped.getAttribute('position').count).toBeGreaterThan(boxed.getAttribute('position').count);
    shaped.computeBoundingBox();
    const box = shaped.boundingBox!;
    expect(box.max.x - box.min.x).toBeCloseTo(6, 6);
    expect(box.max.z - box.min.z).toBeCloseTo(0.3, 6);
    expect(box.max.y - box.min.y).toBeCloseTo(0.15, 6);
    expect((box.max.z + box.min.z) / 2).toBeCloseTo(4, 6);
  });

  it('falls back to a box for a name the catalogue does not hold', () => {
    const g = previewSolidsGroup([{ kind: 'member', a: [0, 0, 0], b: [0, 0, 3], w: 0.3, h: 0.3, profile: 'not a profile' }], 0x4ecdc4);
    expect(mesh(g).geometry.getAttribute('position').count).toBe(36);
  });
});
