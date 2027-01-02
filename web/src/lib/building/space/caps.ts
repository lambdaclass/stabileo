import * as THREE from 'three';
import type { Cut } from './cut';
import type { Vec3 } from '../solids';

export interface Filling { position: Float32Array; colour: number }

/**
 * Hides what the cuts hide, and fills what they go through: the faces beyond a cut are counted into
 * the stencil, back ones up and front ones down, and the cut is painted where the count is not none.
 */
export class Cutter {
  readonly group = new THREE.Group();
  private planes: THREE.Plane[] = [];
  private sheets: Array<{ mesh: THREE.Mesh; cut: number }> = [];
  private built = '';

  /** Puts the planes of the cuts on all the materials under some objects. */
  apply(...roots: THREE.Object3D[]): void {
    for (const r of roots) r.traverse((o) => { const m = (o as THREE.Mesh).material; for (const k of Array.isArray(m) ? m : m ? [m] : []) { k.clippingPlanes = this.planes.length ? this.planes : null; } });
  }
  /** `which` names the building and what of it is shown, for what fills the cuts to be made again with it. */
  set(cuts: readonly Cut[], which: string, fillings: () => Filling[], middle: Vec3, wide: number): boolean {
    const now = cuts.length ? `${cuts.map((c) => c.id).join()}|${which}` : '', anew = now !== this.built;
    if (anew) { this.built = now; this.planes = cuts.map(() => new THREE.Plane()); }
    cuts.forEach((c, i) => this.planes[i]!.setFromNormalAndCoplanarPoint(new THREE.Vector3(...c.n), new THREE.Vector3(...c.p)));
    if (anew) { this.clear(); if (cuts.length) this.build(fillings(), wide); }
    for (const { mesh, cut } of this.sheets) { const p = this.planes[cut]!, at = p.projectPoint(new THREE.Vector3(...middle), new THREE.Vector3()); mesh.position.copy(at); mesh.lookAt(at.clone().sub(p.normal)); }
    return anew;
  }
  private build(fillings: readonly Filling[], wide: number): void {
    let order = 1;
    for (const f of fillings) {
      if (!f.position.length) continue;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(f.position, 3));
      this.planes.forEach((plane, i) => {
        for (const [side, op] of [[THREE.BackSide, THREE.IncrementWrapStencilOp], [THREE.FrontSide, THREE.DecrementWrapStencilOp]] as const) {
          const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op, clippingPlanes: [plane] }));
          m.renderOrder = order; m.raycast = () => {}; this.group.add(m);
        }
        const sheet = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide), new THREE.MeshBasicMaterial({ color: f.colour, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp, clippingPlanes: this.planes.filter((p) => p !== plane) }));
        sheet.renderOrder = order + 1; sheet.raycast = () => {}; sheet.onAfterRender = (r) => r.clearStencil();
        this.group.add(sheet); this.sheets.push({ mesh: sheet, cut: i });
        order += 2;
      });
    }
  }
  clear(): void {
    const gone = new Set<THREE.BufferGeometry>();
    for (const o of this.group.children as THREE.Mesh[]) { gone.add(o.geometry); (o.material as THREE.Material).dispose(); }
    gone.forEach((g) => g.dispose()); this.group.clear(); this.sheets = [];
  }
}
