import * as THREE from 'three';
import { cornerShares, locate, withinShell, type Frame } from './shell-field';

type Pt = { x: number; y: number; z: number };

export interface CarrierLine { a: Pt; b: Pt }

/** The point of a shell (`shell`, at `a`, `b`) or of a line (`line`, at `a` of its length) nearest to another point. */
export interface Anchor { kind: 'shell' | 'line'; i: number; a: number; b: number; distance: number }

const MAX_RINGS = 3;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

const hash = (x: number, y: number, z: number) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) | 0;

/** The shells and lines of a structure by where they are, to find what a point stands on. */
export class CarrierIndex {
  /** By a hash of the cell: two cells that share one only add candidates, which are measured anyway. */
  private readonly cells = new Map<number, number[]>();
  private readonly size: number;
  private readonly at = new THREE.Vector3();
  private readonly foot = new THREE.Vector3();
  /** Each one's centre and radius. */
  private readonly balls: Float64Array;
  private readonly seen: Int32Array;
  private turn = 0;

  constructor(private readonly frames: readonly Frame[], private readonly shells: readonly number[], private readonly lines: readonly CarrierLine[] = []) {
    let sum = 0;
    for (const i of shells) sum += frames[i]!.corners[0]!.distanceTo(frames[i]!.corners[2]!);
    for (const l of lines) sum += Math.min(4, Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y, l.b.z - l.a.z));
    const count = shells.length + lines.length;
    this.size = Math.max(0.05, sum / Math.max(1, count));
    this.balls = new Float64Array(count * 4);
    this.seen = new Int32Array(count);
    const box = new THREE.Box3(), c = new THREE.Vector3();
    const ball = (k: number, points: readonly THREE.Vector3[]) => {
      box.setFromPoints(points as THREE.Vector3[]).getCenter(c);
      this.balls.set([c.x, c.y, c.z, Math.max(...points.map((q) => q.distanceTo(c)))], k * 4);
    };
    shells.forEach((i, k) => { ball(k, frames[i]!.corners); this.fill(box.min, box.max, k); });
    lines.forEach((l, i) => {
      const n = Math.max(1, Math.ceil(Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y, l.b.z - l.a.z) / this.size)), k = shells.length + i;
      const p = (t: number) => new THREE.Vector3(l.a.x + (l.b.x - l.a.x) * t, l.a.y + (l.b.y - l.a.y) * t, l.a.z + (l.b.z - l.a.z) * t);
      ball(k, [p(0), p(1)]);
      for (let s = 0; s < n; s++) { box.setFromPoints([p(s / n), p((s + 1) / n)]); this.fill(box.min, box.max, k); }
    });
  }

  private fill(lo: Pt, hi: Pt, k: number): void {
    const c = (v: number) => Math.floor(v / this.size);
    for (let x = c(lo.x); x <= c(hi.x); x++) for (let y = c(lo.y); y <= c(hi.y); y++) for (let z = c(lo.z); z <= c(hi.z); z++) {
      const id = hash(x, y, z), l = this.cells.get(id);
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

  /** What `p` stands on; null when nothing is `within` that distance, or within `rings` cells of it. */
  nearest(p: Pt, within = Infinity, rings = MAX_RINGS): Anchor | null {
    this.at.set(p.x, p.y, p.z);
    const s = this.size, cx = Math.floor(p.x / s), cy = Math.floor(p.y / s), cz = Math.floor(p.z / s), turn = ++this.turn;
    const wall = Math.min(...[p.x / s - cx, p.y / s - cy, p.z / s - cz].map((f) => Math.min(f, 1 - f))) * s;
    let best: Anchor | null = null, reach = within;
    for (let r = 0; r <= rings; r++) {
      if (r > 0 && reach <= (r - 1) * s + wall) break;
      for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) {
        const step = Math.abs(x) === r || Math.abs(y) === r ? 1 : 2 * r;
        for (let z = -r; z <= r; z += step || 1) {
          for (const k of this.cells.get(hash(cx + x, cy + y, cz + z)) ?? []) {
            if (this.seen[k] === turn) continue;
            this.seen[k] = turn;
            const o = k * 4, B = this.balls;
            if (Math.hypot(B[o]! - p.x, B[o + 1]! - p.y, B[o + 2]! - p.z) - B[o + 3]! >= reach) continue;
            const m = this.measure(k);
            if (best ? m.distance < best.distance - 1e-9 : m.distance <= within) { best = m; reach = m.distance; }
          }
        }
      }
    }
    return best;
  }
}
