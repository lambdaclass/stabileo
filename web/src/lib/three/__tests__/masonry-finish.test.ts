import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { applyMasonry, BOND, BOND_CODE, finishOf } from '../masonry-finish';
import { DeformedShells, type ShellSolid } from '../deformed-shells';
import { createQuadMesh, type ShellRenderMode } from '../create-shell-mesh';
import { ShellBatch } from '../shell-batch';

const quad = (id: number, masonry?: 'brick' | 'block', renderMode: ShellRenderMode = 'solid') =>
  createQuadMesh({ x: id, y: 0, z: 0 }, { x: id + 1, y: 0, z: 0 }, { x: id + 1, y: 0, z: 1 }, { x: id, y: 0, z: 1 }, id, { renderMode, thickness: 0.2, faceColor: 0xb5654a, ...(masonry ? { masonry } : {}) });
const face = (g: THREE.Group) => g.children.find((c) => c.userData.shellFace) as THREE.Mesh;
const material = (g: THREE.Group) => face(g).material as THREE.MeshStandardMaterial;
function compiled(m: THREE.Material) {
  const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(shader as never, null as never);
  return shader;
}

describe('the bond of a masonry wall', () => {
  it('goes into the standard shader at its true size, once in each stage', () => {
    for (const finish of ['brick', 'block'] as const) {
      const s = compiled(applyMasonry(new THREE.MeshStandardMaterial(), finish));
      expect(s.vertexShader.match(/vBondAt = /g)).toHaveLength(1);
      expect(s.fragmentShader.match(/diffuseColor = bonded\(diffuseColor, vBondAt, bondUnit/g)).toHaveLength(1);
      expect(s.fragmentShader.indexOf('#include <color_fragment>')).toBeLessThan(s.fragmentShader.indexOf('diffuseColor = bonded('));
      expect((s.uniforms.bondUnit!.value as THREE.Vector2).toArray()).toEqual([BOND[finish].length, BOND[finish].course]);
    }
  });

  it('a wall with it is more see-through than its solid and less than a plain shell without thickness', () => {
    for (const mode of ['wireframe', 'solid'] as const) {
      const wall = material(quad(1, 'brick', mode)), plain = material(quad(1, undefined, mode));
      expect(wall.transparent).toBe(true);
      expect(wall.opacity).toBeGreaterThan(plain.opacity); expect(wall.opacity).toBeLessThan(1);
    }
    expect(material(quad(1, 'brick', 'sections')).opacity).toBe(1);
    expect(finishOf(material(quad(1)))).toBeUndefined();
  });

  it('a batch keeps walls apart from slabs, and brick from block, and draws each with its own', () => {
    const parent = new THREE.Group(), batch = new ShellBatch(parent);
    parent.add(quad(1, 'brick'), quad(3, 'brick'), quad(5, 'block'), quad(7));
    batch.sync();
    const faces = batch.batches().filter((b) => b instanceof THREE.Mesh);
    expect(faces.map((f) => [finishOf(f.material as THREE.Material), f.geometry.getAttribute('position').count]).sort()).toEqual([['block', 216], ['brick', 432], [undefined, 216]].sort());
    for (const f of faces) expect('BOND_OVER_COLOUR' in ((f.material as THREE.Material).defines ?? {})).toBe(!!finishOf(f.material as THREE.Material));
  });

  it('a result painted on a wall is drawn plain, and the bond comes back when it goes', () => {
    const parent = new THREE.Group(), batch = new ShellBatch(parent), wall = quad(1, 'brick');
    parent.add(wall);
    batch.sync();
    const bonds = () => batch.batches().filter((b) => (b.material as THREE.Material).defines && 'BOND_OVER_COLOUR' in (b.material as THREE.Material).defines!).length;
    expect(bonds()).toBe(1);
    const g = face(wall).geometry;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3), 3));
    material(wall).vertexColors = true;
    batch.sync();
    expect(bonds()).toBe(0);
    material(wall).vertexColors = false;
    batch.sync();
    expect(bonds()).toBe(1);
  });

  it('on the deformed shape goes with its wall: each vertex carries it, from where the wall stood', () => {
    let look: 'brick' | 'block' | undefined = 'brick';
    const wall = (key: string, x: number, extra: Partial<ShellSolid>): ShellSolid => ({
      key, nodes: [x * 4 + 1, x * 4 + 2, x * 4 + 3, x * 4 + 4], thickness: 0.2, color: () => new THREE.Color(0xb5654a),
      corners: [{ x: x * 3, y: 0, z: 0 }, { x: x * 3 + 2, y: 0, z: 0 }, { x: x * 3 + 2, y: 0, z: 3 }, { x: x * 3, y: 0, z: 3 }], ...extra,
    });
    const s = new DeformedShells([wall('a', 0, { masonry: () => look }), wall('b', 1, {})], [], { look: 'solid', curved: true, edgeColor: 0 }, { value: 1 });
    const mesh = s.group.children[0] as THREE.Mesh, at = mesh.geometry.getAttribute('position'), bond = mesh.geometry.getAttribute('aBond');
    const codes = (first: boolean) => new Set(Array.from({ length: at.count }, (_, i) => i).filter((i) => (at.getX(i) < 2.5) === first).map((i) => bond.getX(i)));
    expect([codes(true), codes(false)]).toEqual([new Set([BOND_CODE.brick]), new Set([0])]);
    for (const [next, code] of [['block', BOND_CODE.block], [undefined, 0]] as const) {
      look = next;
      s.recolor();
      expect([codes(true), codes(false)]).toEqual([new Set([code]), new Set([0])]);
    }
    const shader = compiled(mesh.material as THREE.Material);
    expect(shader.vertexShader).toContain('vBondAt = position;');
    expect(shader.fragmentShader.match(/vec4 withBond = bonded\(/g)).toHaveLength(1);
    for (const f of ['brick', 'block'] as const) expect(shader.fragmentShader).toContain(`vec2(${BOND[f].length.toFixed(4)}, ${BOND[f].course.toFixed(4)})`);
  });
});
