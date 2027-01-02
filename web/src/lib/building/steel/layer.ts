import * as THREE from 'three';
import { ownerOf, steelCells, steelMesh, type SteelCell, type SteelLook } from './mesh';
import type { SteelJoint, SteelModel } from './types';

/** How far bolts and fillets are drawn from, m. */
const NEAR = 45;
export interface SteelLayer { group: THREE.Group; /** The parts that are picked. */ body: THREE.Mesh; ownerOf: (face: number) => string | null; /** Draws only the detail there is to see from there; whether anything changed. */ near: (eye: THREE.Vector3) => boolean; /** Paints its parts again where they are. */ tint: (look: SteelLook) => void; /** Each part with its triangles. */ pieces: (each: (position: ArrayLike<number>, id: string, from: number, to: number) => void) => void; counts: { triangles: number; bolts: number; calls: number } }

const HEX = () => { const g = new THREE.CylinderGeometry(0.5774, 0.5774, 1, 6); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5); return g; };
const ROUND = () => { const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 8); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5); return g; };

export function steelLayer(m: SteelModel, look: SteelLook, shown: (j: SteelJoint) => boolean, light: boolean): SteelLayer {
  const group = new THREE.Group(), mesh = steelMesh(m, look), g = new THREE.BufferGeometry(), e = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(mesh.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(mesh.normal, 3)); g.setAttribute('color', new THREE.BufferAttribute(mesh.colour, 3, true));
  e.setAttribute('position', new THREE.BufferAttribute(mesh.edges, 3));
  const body = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  const edges = new THREE.LineSegments(e, new THREE.LineBasicMaterial({ color: light ? 0x1f2d38 : 0x081018, transparent: true, opacity: light ? 0.42 : 0.55 }));
  edges.raycast = () => {};
  g.computeBoundingSphere();
  const ink = edges.material.opacity, middle = g.boundingSphere?.center ?? new THREE.Vector3(), wide = g.boundingSphere?.radius ?? 0;
  group.add(body, edges);
  const hex = HEX(), round = ROUND(), bolt = new THREE.MeshStandardMaterial({ color: 0xc9cdd1, roughness: 0.45, metalness: 0.35 }), weld = new THREE.MeshStandardMaterial({ color: 0xa88f5a, roughness: 0.8, side: THREE.DoubleSide });
  const many = (shape: THREE.BufferGeometry, mats: Float32Array) => { const i = new THREE.InstancedMesh(shape, bolt, mats.length / 16); (i.instanceMatrix.array as Float32Array).set(mats); i.raycast = () => {}; return i; };
  const cells = steelCells(m, shown).map((c: SteelCell) => {
    const part = new THREE.Group(), w = new THREE.BufferGeometry();
    if (c.hex.length) part.add(many(hex, c.hex), many(round, c.shank));
    if (c.welds.length) { w.setAttribute('position', new THREE.BufferAttribute(c.welds, 3)); w.setAttribute('normal', new THREE.BufferAttribute(c.weldNormals, 3)); const o = new THREE.Mesh(w, weld); o.raycast = () => {}; part.add(o); }
    group.add(part);
    return { part, at: new THREE.Vector3(...c.at), bolts: c.owners.length };
  });
  const tint = (next: SteelLook) => {
    const a = g.getAttribute('color') as THREE.BufferAttribute, joints = new Map(m.joints.map((j) => [j.id, j]));
    mesh.owners.forEach(({ id, from, own }, i) => {
      if (own) return;
      const b = m.bars.get(id), j = joints.get(id), c = b ? next.bar(b) : j ? next.joint(j) : null, to = mesh.owners[i + 1]?.from ?? mesh.position.length / 9;
      if (c) for (let k = from * 3; k < to * 3; k++) a.setXYZ(k, c[0] / 255, c[1] / 255, c[2] / 255);
    });
    a.needsUpdate = true;
  };
  return {
    group, body, tint, pieces: (each) => mesh.owners.forEach((o, i) => each(mesh.position, o.id, o.from, mesh.owners[i + 1]?.from ?? mesh.position.length / 9)), ownerOf: (face) => ownerOf(mesh, face),
    near: (eye) => { edges.material.opacity = ink * Math.min(1, Math.max(0.3, 18 / Math.max(1, middle.distanceTo(eye) - wide * 0.5))); return cells.reduce((changed, c) => { const on = c.at.distanceTo(eye) < NEAR + 8; if (c.part.visible === on) return changed; c.part.visible = on; return true; }, false); },
    counts: { triangles: mesh.position.length / 9, bolts: cells.reduce((t, c) => t + c.bolts, 0), calls: 2 + cells.length * 3 },
  };
}
