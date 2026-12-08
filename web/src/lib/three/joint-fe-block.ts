/**
 * The concrete block under a base plate as three.js objects: a pale box before the analysis, and
 * after it either the whole block faint, or, when a field of the concrete is shown, the half of
 * it behind the plate's centre with its cut face, painted with that field.
 */
import * as THREE from 'three';
import { colourFor } from './colour-maps';
import { ink3 } from '../theme/ink';
import type { FeBlockGeometry, FeBlockResult } from '../connection/fe/types';

export const CONCRETE_FIELDS = ['concreteCompression', 'concreteCracking'] as const;
export type ConcreteField = (typeof CONCRETE_FIELDS)[number];

const KPA_TO_MPA = 1e-3;
const concrete = () => ink3(0xb8b2a7);
const edge = () => ink3(0x6b665e);

export const isConcreteField = (field: string): field is ConcreteField => (CONCRETE_FIELDS as readonly string[]).includes(field);

/** The field at each corner of the block's faces: compression in MPa, or the share of the concrete cracked. */
export function blockField(block: FeBlockResult, field: ConcreteField): number[] {
  return field === 'concreteCompression' ? block.minStress.map((s) => Math.max(0, -s) * KPA_TO_MPA) : block.cracked;
}

export function blockRange(block: FeBlockResult, field: ConcreteField): { min: number; max: number } {
  if (field === 'concreteCracking') return { min: 0, max: 1 };
  const max = Math.max(0, ...blockField(block, field));
  return { min: 0, max: max > 0 ? max : 1 };
}

function box(shape: FeBlockGeometry): THREE.BufferGeometry {
  const [length, width, depth] = shape.size;
  const geometry = new THREE.BoxGeometry(length, width, depth);
  geometry.translate(0, 0, -depth / 2);
  const [u, w, n] = shape.axes.map((a) => new THREE.Vector3(a[0], a[1], a[2])) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  geometry.applyMatrix4(new THREE.Matrix4().makeBasis(u, w, n).setPosition(new THREE.Vector3(...shape.origin)));
  return geometry;
}

/** The block as stated, before any analysis: pale and see-through, so the plate and the anchors in it show. */
export function blockPreview(shape: FeBlockGeometry): THREE.Object3D {
  const geometry = box(shape);
  const group = new THREE.Group();
  group.name = 'concrete';
  group.add(new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: concrete(), transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })));
  group.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: edge() })));
  return group;
}

/**
 * The analysed block. With a field of the concrete, the faces behind the plane through the plate's
 * centre and the cut along that plane, painted; otherwise the whole block faint and unpainted.
 */
export function blockResult(block: FeBlockResult, shape: FeBlockGeometry, field: string, range: { min: number; max: number }, deformation: number): THREE.Object3D {
  const painted = isConcreteField(field);
  const across = new THREE.Vector3(...shape.axes[1]), origin = new THREE.Vector3(...shape.origin);
  const behind = (i: number) => new THREE.Vector3(...block.nodes[i]!).sub(origin).dot(across) <= 1e-6;
  const quads = painted ? [...block.section, ...block.quads.filter((q) => q.every(behind))] : block.quads;
  const values = painted ? blockField(block, field) : [];
  const positions = new Float32Array(block.nodes.length * 3), colours = new Float32Array(block.nodes.length * 3);
  const colour = new THREE.Color();
  block.nodes.forEach((n, i) => {
    const d = block.displacement[i]!;
    for (let k = 0; k < 3; k++) positions[3 * i + k] = n[k]! + deformation * d[k]!;
    colour.setHex(painted ? colourFor('shell', values[i]!, range.min, range.max) : concrete());
    colours[3 * i] = colour.r; colours[3 * i + 1] = colour.g; colours[3 * i + 2] = colour.b;
  });
  const index: number[] = [], lines: number[] = [];
  for (const [a, b, c, d] of quads) { index.push(a, b, c, a, c, d); lines.push(a, b, b, c, c, d, d, a); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.setIndex(index);
  const wire = new THREE.BufferGeometry();
  wire.setAttribute('position', geometry.getAttribute('position'));
  wire.setIndex(lines);
  const group = new THREE.Group();
  group.name = 'concrete';
  group.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: !painted, opacity: painted ? 1 : 0.3, depthWrite: painted, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })));
  group.add(new THREE.LineSegments(wire, new THREE.LineBasicMaterial({ color: edge(), transparent: true, opacity: painted ? 0.3 : 0.15 })));
  return group;
}
