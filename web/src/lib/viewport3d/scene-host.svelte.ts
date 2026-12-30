/**
 * The 3D scene, for layers drawn by parts of the app the viewport does not import (PRO's linked
 * models): they add their objects to it, name the view category that tones them, and ask for a
 * frame.
 */
import { reinforcementSheets } from '../features';
import type * as THREE from 'three';
import type { ViewCategory } from '../store/view-categories.svelte';

interface Host { scene: THREE.Scene; redraw: () => void; /** The camera in use and the canvas it draws on. */ eye?: () => { camera: THREE.Camera; canvas: HTMLElement } }

let host = $state<Host | null>(null);
let solo = $state(false);
const toned = new Map<THREE.Object3D, ViewCategory>();

export const sceneHost = {
  get current() { return host; },
  attach(h: Host | null) { host = h; },
  /** An object drawn in the state of `category`, from now until it is released. */
  tone(obj: THREE.Object3D, category: ViewCategory) { toned.set(obj, category); host?.redraw(); },
  release(obj: THREE.Object3D) { toned.delete(obj); },
  get toned(): ReadonlyMap<THREE.Object3D, ViewCategory> { return toned; },
  /** While on, the viewport draws and picks only the objects marked `userData.solo`; the model and its overlays keep their own state. */
  get solo() { return solo; },
  setSolo(on: boolean) { const next = reinforcementSheets() && on; if (solo !== next) { solo = next; host?.redraw(); } },
};
