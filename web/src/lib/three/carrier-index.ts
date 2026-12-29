import * as THREE from 'three';
import { cornerShares, locate, withinShell, type Frame } from './shell-field';

type Pt = { x: number; y: number; z: number };

export interface CarrierLine { a: Pt; b: Pt }

/** The point of a shell (`shell`, at `a`, `b`) or of a line (`line`, at `a` of its length) nearest to another point. */
export interface Anchor { kind: 'shell' | 'line'; i: number; a: number; b: number; distance: number }

const MAX_RINGS = 3;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** The shells and lines of a structure by where they are, to find what a point stands on. */
export class CarrierIndex {
  private readonly cells = new Map<string, number[]>();
  private readonly size: number;
  private readonly at = new THREE.Vector3();
  private readonly foot = new THREE.Vector3();

  constructor(private readonly frames: readonly Frame[], private readonly shells: readonly number[], private readonly lines: readonly CarrierLine[] = []) {
    let sum = 0;
    for (const i of shells) sum += frames[i]!.corners[0]!.distanceTo(frames[i]!.corners[2]!);
    for (const l of lines) sum += Math.min(4, Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y, l.b.z - l.a.z));
    this.size = Math.max(0.05, sum / Math.max(1, shells.length + lines.length));
    shells.forEach((i, k) => {
      const box = new THREE.Box3().setFromPoints(frames[i]!.corners);
      this.fill(box.min, box.max, k);
    });
    lines.forEach((l, k) => {
      const n = Math.max(1, Math.ceil(Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y, l.b.z - l.a.z) / this.size));
      const p = (t: number) => new THREE.Vector3(l.a.x + (l.b.x - l.a.x) * t, l.a.y + (l.b.y - l.a.y) * t, l.a.z + (l.b.z - l.a.z) * t);
      for (let s = 0; s < n; s++) { const box = new THREE.Box3().setFromPoints([p(s / n), p((s + 1) / n)]); this.fill(box.min, box.max, shells.length + k); }
    });
  }

  private fill(lo: Pt, hi: Pt, k: number): void {
    const c = (v: number) => Math.floor(v / this.size);
    for (let x = c(lo.x); x <= c(hi.x); x++) for (let y = c(lo.y); y <= c(hi.y); y++) for (let z = c(lo.z); z <= c(hi.z); z++) {
      const id = `${x},${y},${z}`, l = this.cells.get(id);
      if (!l) this.cells.set(id, [k]); else if (l[l.length - 1] !== k) l.push(k);
    }
  }

  private measure(k: number): Anchor {
    if (k < this.shells.length) {
      const i = this.shells[k]!, f = this.frames[i]!;
      const [a, b] = withinShell(f.corners.length, ...locate(f, this.at));
      const c = f.corners, w = cornerShares(c.length, a, b);
      this.foot.set(0, 0, 0);
      c.forEach((q, j) => this.foot.addScaledVector(q, w[j]!));
      return { kind: 'shell', i, a, b, distance: this.foot.distanceTo(this.at) };
    }
    const i = k - this.shells.length, { a, b } = this.lines[i]!;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d2 = dx * dx + dy * dy + dz * dz;
    const t = d2 > 0 ? clamp(((this.at.x - a.x) * dx + (this.at.y - a.y) * dy + (this.at.z - a.z) * dz) / d2) : 0;
    return { kind: 'line', i, a: t, b: 0, distance: this.foot.set(a.x + dx * t, a.y + dy * t, a.z + dz * t).distanceTo(this.at) };
  }

  /** What `p` stands on; null when nothing is within a few cells of it. */
  nearest(p: Pt): Anchor | null {
    this.at.set(p.x, p.y, p.z);
    const cx = Math.floor(p.x / this.size), cy = Math.floor(p.y / this.size), cz = Math.floor(p.z / this.size);
    let best: Anchor | null = null;
    for (let r = 0; r <= MAX_RINGS; r++) {
      if (best && best.distance <= (r - 1) * this.size) break;
      for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) {
        if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== r) continue;
        for (const k of this.cells.get(`${cx + x},${cy + y},${cz + z}`) ?? []) {
          const m = this.measure(k);
          if (!best || m.distance < best.distance - 1e-9) best = m;
        }
      }
    }
    return best;
  }
}
