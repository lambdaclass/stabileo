import type * as THREE from 'three';
import { HALFTONE_OPACITY, type CategoryState } from '../store/view-categories.svelte';

type Tone = { opacity: number; transparent: boolean; depthWrite: boolean };

/** Draw a category's objects as its state says: as they are, in halftone, or not at all. */
export function toneObject(root: THREE.Object3D | null | undefined, state: CategoryState): void {
  if (!root) return;
  root.visible = state !== 'hidden';
  if (state === 'hidden') return;
  const half = state === 'halftone';
  root.traverse((o) => {
    // A shell batch copies its sources' toned look; toning it as well tones them twice.
    if (o.userData?.pickingHelper || o.userData?.shellBatch) return;
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!m) return;
    for (const mat of Array.isArray(m) ? m : [m]) tone(mat, half);
  });
}

function tone(mat: THREE.Material, half: boolean): void {
  const saved = mat.userData.halftone as Tone | undefined;
  if (half) {
    if (saved) return;
    mat.userData.halftone = { opacity: mat.opacity, transparent: mat.transparent, depthWrite: mat.depthWrite } satisfies Tone;
    mat.transparent = true;
    mat.opacity = mat.opacity * HALFTONE_OPACITY;
    mat.depthWrite = false;
    mat.needsUpdate = true;
  } else if (saved) {
    mat.opacity = saved.opacity;
    mat.transparent = saved.transparent;
    mat.depthWrite = saved.depthWrite;
    delete mat.userData.halftone;
    mat.needsUpdate = true;
  }
}

export type BaseLook = Pick<Tone, 'opacity' | 'transparent'>;

/** A material's look apart from its category's halftone. */
export function baseLook(mat: THREE.Material): BaseLook {
  const { opacity, transparent } = (mat.userData.halftone as Tone | undefined) ?? mat;
  return { opacity, transparent };
}

/** Change that look, whether or not its category is in halftone now. */
export function setBaseLook(mat: THREE.Material, look: BaseLook): void {
  const saved = mat.userData.halftone as Tone | undefined;
  if (saved) Object.assign(saved, look);
  mat.opacity = saved ? look.opacity * HALFTONE_OPACITY : look.opacity;
  mat.transparent = !!saved || look.transparent;
  mat.needsUpdate = true;
}
