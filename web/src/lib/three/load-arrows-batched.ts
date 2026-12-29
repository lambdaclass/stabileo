// Batched load-arrow rendering — the draw-call fix for load-heavy models.
//
// create-load-arrow.ts builds one THREE.Group per load, and each ArrowHelper is
// a Line + a Mesh with two fresh materials: ~18 draw calls per distributed load,
// ~35 per surface load. With "all the loads" on a real structure (a load per
// member + one per shell quad) that is 15-30k draw calls — every frame that
// renders the full scene (wheel-zoom tick, keyboard nav, orbit damping tail,
// drag end) turns GPU-bound, and each syncLoads rebuild pays the CPU to create
// ~10k material instances.
//
// This module produces the SAME visuals (same lengths, head sizes, colors,
// label positions) from the SAME inputs, but accumulates everything into five
// renderable objects total:
//   - one LineSegments for all arrow shafts          (vertex colors, opaque)
//   - one LineSegments for envelopes / outlines      (vertex colors, 0.5 alpha)
//   - one InstancedMesh for every arrowhead cone     (per-instance color)
//   - one InstancedMesh for curved-moment torus arcs (per-instance color)
//   - one Mesh for all surface-load fill quads       (vertex colors, 0.15 alpha)
// Labels stay sprites (one draw call each) but share cached canvas textures
// (createTextSpriteCached), so repeated "5.0 kN/m²" labels cost one texture.
//
// Loads are not raycast: the batch records, per load, the world segments it
// drew (`footprints`), and a click in loads mode is measured against those on
// screen.
//
// Reactions/constraint forces keep using create-load-arrow.ts (few per model).

import { unifiedPlates } from '../features';
import { userComponent } from '../axes/display';
import * as THREE from 'three';
import { COLORS, LABEL_SCREEN, createTextSpriteCached } from './selection-helpers';

/** Past this many load values on screen they cover the model: only the arrows are drawn, the values stay in the table. */
const LOAD_LABELS_READABLE = 80;
import {
  GLOBAL_X, GLOBAL_Y, GLOBAL_Z,
  GRAVITY_VECTOR_3D, UP_VECTOR,
  THREEJS_CYLINDER_AXIS,
} from '../geometry/coordinate-system';

const ARROW_SCALE_MAX = 2.5;
const ARROW_HEAD_LENGTH = 0.12;
const ARROW_HEAD_WIDTH = 0.05;

/** Same scaling rule as create-load-arrow.ts. */
function arrowLength(magnitude: number, maxMag: number): number {
  if (maxMag < 1e-10) return 1.0;
  return (Math.abs(magnitude) / maxMag) * ARROW_SCALE_MAX;
}

interface ConeInstance {
  tipX: number; tipY: number; tipZ: number;       // world position of the cone tip
  qx: number; qy: number; qz: number; qw: number; // orientation (unit +Y → dir)
  sx: number; sy: number; sz: number;             // headWidth, headLength, headWidth
  color: number;
}

interface TorusInstance {
  px: number; py: number; pz: number;
  qx: number; qy: number; qz: number; qw: number;
  color: number;
}

interface LabelInstance {
  text: string; colorHex: string; fontSize: number;
  x: number; y: number; z: number;
  /** What the value is: its kind and the way it acts. Labels merge only when this, the text and the colour (the case) are the same. */
  meaning?: string;
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** How a load's labels read its values: the project's units and decimals (scene-sync sets it). */
export interface LoadLabelFormat {
  force(v: number): string;
  moment(v: number): string;
  distributed(v: number): string;
  pressure(v: number): string;
}

const SI_FORMAT: LoadLabelFormat = {
  force: (v) => `${v.toFixed(1)} kN`,
  moment: (v) => `${v.toFixed(1)} kN·m`,
  distributed: (v) => `${v.toFixed(1)} kN/m`,
  pressure: (v) => `${v.toFixed(1)} kN/m²`,
};

export class LoadArrowsBatched {
  private shaftPos: number[] = [];
  private shaftCol: number[] = [];
  private envPos: number[] = [];
  private envCol: number[] = [];
  private fillPos: number[] = [];
  private fillCol: number[] = [];
  private cones: ConeInstance[] = [];
  private toruses: TorusInstance[] = [];
  private labels: LabelInstance[] = [];
  private owner: number | null = null;
  /** The labels' units and decimals. */
  format: LoadLabelFormat = SI_FORMAT;
  /** The reader's factor on every arrow's length, beside the scale to the largest load. */
  scale = 1;
  private tint: number | null = null;
  /** The world segments each load drew, by load id, six numbers per segment. */
  readonly footprints = new Map<number, number[]>();
  /**
   * The faces a load covers, by load id, three numbers per corner: a load on a plate is clicked
   * anywhere on its fill, not only on its arrows (`viewport/load-pick.ts`).
   */
  readonly areas = new Map<number, number[][]>();

  /** The face the current owner's load covers, in world coordinates. */
  markArea(corners: ReadonlyArray<{ x: number; y: number; z: number }>): void {
    if (this.owner === null || corners.length < 3) return;
    let list = this.areas.get(this.owner);
    if (!list) this.areas.set(this.owner, (list = []));
    list.push(corners.flatMap((p) => [p.x, p.y, p.z]));
  }

  /**
   * What is drawn next belongs to load `id`, painted in `tint` when one is given (a selected
   * load, or one dimmed beside a selection) instead of the colours the load would take.
   */
  own(id: number | null, tint: number | null = null): void {
    this.owner = id;
    this.tint = tint;
  }

  private mark(a: THREE.Vector3, b: THREE.Vector3): void {
    if (this.owner === null) return;
    let f = this.footprints.get(this.owner);
    if (!f) this.footprints.set(this.owner, (f = []));
    f.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }

  private paint(color: number): number {
    return this.tint ?? color;
  }

  // ── Accumulator primitives ─────────────────────────────────

  private segment(a: THREE.Vector3, b: THREE.Vector3, color: number, into: { pos: number[]; col: number[] }): void {
    into.pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    this.mark(a, b);
    const c = new THREE.Color(this.paint(color));
    into.col.push(c.r, c.g, c.b, c.r, c.g, c.b);
  }

  private shaft(a: THREE.Vector3, b: THREE.Vector3, color: number): void {
    this.segment(a, b, color, { pos: this.shaftPos, col: this.shaftCol });
  }

  private envelope(a: THREE.Vector3, b: THREE.Vector3, color: number): void {
    this.segment(a, b, color, { pos: this.envPos, col: this.envCol });
  }

  /** Arrow equivalent to ArrowHelper(dir, origin, len, color, headLen, headWid):
   *  shaft from origin toward the tip, cone tip landing at origin + dir·len. */
  private arrow(dir: THREE.Vector3, origin: THREE.Vector3, len: number, color: number, headLen: number, headWid: number): void {
    const shaftLen = Math.max(0.0001, len - headLen);
    this.shaft(origin, origin.clone().addScaledVector(dir, shaftLen), color);
    const tip = origin.clone().addScaledVector(dir, len);
    this.mark(origin.clone().addScaledVector(dir, shaftLen), tip); // the head, where the load acts
    const q = new THREE.Quaternion().setFromUnitVectors(Y_AXIS, dir);
    this.cones.push({
      tipX: tip.x, tipY: tip.y, tipZ: tip.z,
      qx: q.x, qy: q.y, qz: q.z, qw: q.w,
      sx: headWid, sy: headLen, sz: headWid,
      color: this.paint(color),
    });
  }

  private len(magnitude: number, maxMag: number): number {
    return arrowLength(magnitude, maxMag) * this.scale;
  }

  private label(text: string, colorHex: string, fontSize: number, at: THREE.Vector3, meaning?: string): void {
    // A click on the value means its load too: the label's anchor is part of the footprint.
    this.mark(at, at);
    if (this.tint !== null) colorHex = '#' + new THREE.Color(this.tint).getHexString();
    this.labels.push({ text, colorHex, fontSize, x: at.x, y: at.y, z: at.z, ...(meaning ? { meaning } : {}) });
  }

  /** Double-chevron moment arrow (>>---) along `axis`, right-hand rule. */
  private doubleMomentArrow(origin: THREE.Vector3, axis: THREE.Vector3, val: number, color: number): void {
    const shaftLen = 0.7;
    const dir = axis.clone();
    if (val < 0) dir.negate();
    const tail = origin.clone().addScaledVector(dir, -shaftLen / 2);
    const tip = origin.clone().addScaledVector(dir, shaftLen / 2);
    this.shaft(tail, tip, color);
    const q = new THREE.Quaternion().setFromUnitVectors(Y_AXIS, dir);
    // Two arrowheads, one at the tip and one a head-length behind (double chevron).
    for (const back of [0, ARROW_HEAD_LENGTH]) {
      this.cones.push({
        tipX: tip.x - dir.x * back, tipY: tip.y - dir.y * back, tipZ: tip.z - dir.z * back,
        qx: q.x, qy: q.y, qz: q.z, qw: q.w,
        sx: ARROW_HEAD_WIDTH, sy: ARROW_HEAD_LENGTH, sz: ARROW_HEAD_WIDTH,
        color: this.paint(color),
      });
    }
  }

  /** Curved (270° torus arc) moment indicator with a cone at the arc tip. */
  private curvedMomentArrow(origin: THREE.Vector3, axis: THREE.Vector3, val: number, color: number): void {
    const arcRadius = 0.2;
    const arcAngle = Math.PI * 1.5;

    const quat = new THREE.Quaternion().setFromUnitVectors(GLOBAL_Z, axis);
    this.toruses.push({
      px: origin.x, py: origin.y, pz: origin.z,
      qx: quat.x, qy: quat.y, qz: quat.z, qw: quat.w,
      color: this.paint(color),
    });
    // The arc as a cross of its diameters, so a click on it finds the load.
    const u = new THREE.Vector3(arcRadius, 0, 0).applyQuaternion(quat);
    const v = new THREE.Vector3(0, arcRadius, 0).applyQuaternion(quat);
    this.mark(origin.clone().sub(u), origin.clone().add(u));
    this.mark(origin.clone().sub(v), origin.clone().add(v));

    // Arrowhead cone at the arc tip (same placement math as create-load-arrow).
    const ccw = val > 0;
    const tipAngle = ccw ? arcAngle : 0;
    const tipLocal = new THREE.Vector3(Math.cos(tipAngle) * arcRadius, Math.sin(tipAngle) * arcRadius, 0);
    const tangentLocal = new THREE.Vector3(-Math.sin(tipAngle), Math.cos(tipAngle), 0);
    if (!ccw) tangentLocal.negate();
    const tipWorld = tipLocal.applyQuaternion(quat).add(origin);
    const tangentWorld = tangentLocal.applyQuaternion(quat).normalize();

    const coneHeight = 0.05;
    const coneRadius = 0.02;
    // The shared cone geometry is tip-anchored; old code centered the cone at
    // tipWorld, so anchor the tip half a cone-height ahead along the tangent.
    const anchor = tipWorld.clone().addScaledVector(tangentWorld, coneHeight / 2);
    const q = new THREE.Quaternion().setFromUnitVectors(THREEJS_CYLINDER_AXIS, tangentWorld);
    this.cones.push({
      tipX: anchor.x, tipY: anchor.y, tipZ: anchor.z,
      qx: q.x, qy: q.y, qz: q.z, qw: q.w,
      sx: coneRadius * 2, sy: coneHeight, sz: coneRadius * 2,
      color: this.paint(color),
    });
  }

  // ── Public load API (same inputs as the create-load-arrow functions) ──

  addNodalLoadArrow(
    pos: { x: number; y: number; z: number },
    fx: number, fy: number, fz: number,
    mx: number, my: number, mz: number,
    maxForce: number,
    momentStyle: 'double-arrow' | 'curved' = 'double-arrow',
    caseColor?: number,
  ): void {
    const origin = new THREE.Vector3(pos.x, pos.y, pos.z);
    const forceColor = caseColor ?? COLORS.load;
    const labelHex = '#' + new THREE.Color(forceColor).getHexString();

    const forces = [
      { val: fx, dir: GLOBAL_X.clone(), k: 0 as const },
      { val: fy, dir: GLOBAL_Y.clone(), k: 1 as const },
      { val: fz, dir: GLOBAL_Z.clone(), k: 2 as const },
    ];
    for (const f of forces) {
      if (Math.abs(f.val) < 1e-10) continue;
      const dir = f.dir.clone();
      if (f.val < 0) dir.negate();
      const len = this.len(f.val, maxForce);
      const farEnd = origin.clone().addScaledVector(dir, -len);
      this.arrow(dir, farEnd, len, forceColor, ARROW_HEAD_LENGTH, ARROW_HEAD_WIDTH);
      this.label(this.format.force(userComponent(f.k, f.val, 'vector')), labelHex, 28,
        farEnd.clone().addScaledVector(dir, -0.15), `force ${f.k} ${Math.sign(f.val)}`);
    }

    const moments = [
      { val: mx, axis: GLOBAL_X.clone(), k: 0 as const },
      { val: my, axis: GLOBAL_Y.clone(), k: 1 as const },
      { val: mz, axis: GLOBAL_Z.clone(), k: 2 as const },
    ];
    for (const m of moments) {
      if (Math.abs(m.val) < 1e-10) continue;
      if (momentStyle === 'double-arrow') {
        this.doubleMomentArrow(origin, m.axis, m.val, COLORS.moment);
      } else {
        this.curvedMomentArrow(origin, m.axis, m.val, COLORS.moment);
      }
      this.label(this.format.moment(userComponent(m.k, m.val, 'pseudovector')), '#ffaa44', 24,
        origin.clone().addScaledVector(m.axis, 0.35), `moment ${m.k} ${Math.sign(m.val)}`);
    }
  }

  addDistributedLoad(
    nI: { x: number; y: number; z: number },
    nJ: { x: number; y: number; z: number },
    qI: number, qJ: number,
    maxQ: number,
    axis: 'Y' | 'Z' = 'Y',
    localAxisDir?: { x: number; y: number; z: number },
    caseColor?: number,
  ): void {
    const pI = new THREE.Vector3(nI.x, nI.y, nI.z);
    const pJ = new THREE.Vector3(nJ.x, nJ.y, nJ.z);
    const length = pJ.clone().sub(pI).length();
    if (length < 1e-10) return;

    const avgQ = (qI + qJ) / 2;
    const sign = avgQ < 0 ? -1 : 1;
    let loadDir: THREE.Vector3;
    if (localAxisDir) {
      loadDir = new THREE.Vector3(localAxisDir.x, localAxisDir.y, localAxisDir.z)
        .normalize().multiplyScalar(sign);
    } else {
      loadDir = axis === 'Z'
        ? GLOBAL_Z.clone().multiplyScalar(sign)
        : GLOBAL_Y.clone().multiplyScalar(sign);
    }

    const defaultColor = axis === 'Z' ? 0xff8844 : COLORS.load;
    const arrowColor = caseColor ?? defaultColor;
    const labelColor = '#' + new THREE.Color(arrowColor).getHexString();

    const numArrows = 7;
    for (let i = 0; i <= numArrows; i++) {
      const t = i / numArrows;
      const pos = pI.clone().lerp(pJ, t);
      const q = qI + (qJ - qI) * t;
      if (Math.abs(q) < 1e-10) continue;
      const len = this.len(q, maxQ) * 0.6;
      const farEnd = pos.clone().addScaledVector(loadDir, -len);
      this.arrow(loadDir, farEnd, len, arrowColor, ARROW_HEAD_LENGTH * 0.8, ARROW_HEAD_WIDTH * 0.8);
    }

    if (Math.abs(qI) > 1e-10) {
      this.label(this.format.distributed(qI), labelColor, 24,
        pI.clone().addScaledVector(loadDir, -(this.len(qI, maxQ) * 0.6 + 0.2)), `line ${loadDir.x.toFixed(3)} ${loadDir.y.toFixed(3)} ${loadDir.z.toFixed(3)}`);
    }
    if (Math.abs(qJ) > 1e-10 && Math.abs(qJ - qI) > 0.01) {
      this.label(this.format.distributed(qJ), labelColor, 24,
        pJ.clone().addScaledVector(loadDir, -(this.len(qJ, maxQ) * 0.6 + 0.2)), `line ${loadDir.x.toFixed(3)} ${loadDir.y.toFixed(3)} ${loadDir.z.toFixed(3)}`);
    }

    // Envelope polyline through the arrow tails.
    let prev: THREE.Vector3 | null = null;
    for (let i = 0; i <= numArrows; i++) {
      const t = i / numArrows;
      const pos = pI.clone().lerp(pJ, t);
      const q = qI + (qJ - qI) * t;
      const len = Math.abs(q) > 1e-10 ? this.len(q, maxQ) * 0.6 : 0;
      const tailPt = pos.clone().addScaledVector(loadDir, -len);
      if (prev) this.envelope(prev, tailPt, arrowColor);
      prev = tailPt;
    }
  }

  addSurfaceLoad(
    nodes: Array<{ x: number; y: number; z: number }>,
    q: number,
    maxQ: number,
    caseColor?: number,
  ): void {
    if (Math.abs(q) < 1e-10 || nodes.length < 4) return;

    const p0 = new THREE.Vector3(nodes[0].x, nodes[0].y, nodes[0].z ?? 0);
    const p1 = new THREE.Vector3(nodes[1].x, nodes[1].y, nodes[1].z ?? 0);
    const p2 = new THREE.Vector3(nodes[2].x, nodes[2].y, nodes[2].z ?? 0);
    const p3 = new THREE.Vector3(nodes[3].x, nodes[3].y, nodes[3].z ?? 0);

    const lerpQuad = (u: number, v: number): THREE.Vector3 => {
      const a = p0.clone().lerp(p1, u);
      const b = p3.clone().lerp(p2, u);
      return a.lerp(b, v);
    };

    const loadDir = q > 0 ? GRAVITY_VECTOR_3D.clone() : UP_VECTOR.clone();
    const arrowColor = caseColor ?? COLORS.load;

    const N = 3;
    for (let i = 0; i <= N; i++) {
      for (let j = 0; j <= N; j++) {
        const pos = lerpQuad(i / N, j / N);
        const len = this.len(q, maxQ) * 0.5;
        const farEnd = pos.clone().addScaledVector(loadDir, -len);
        this.arrow(loadDir, farEnd, len, arrowColor, ARROW_HEAD_LENGTH * 0.7, ARROW_HEAD_WIDTH * 0.7);
      }
    }

    // Translucent fill at arrow-tail height (two triangles).
    const offset = this.len(q, maxQ) * 0.5;
    const corners = [
      lerpQuad(0, 0).addScaledVector(loadDir, -offset),
      lerpQuad(1, 0).addScaledVector(loadDir, -offset),
      lerpQuad(1, 1).addScaledVector(loadDir, -offset),
      lerpQuad(0, 1).addScaledVector(loadDir, -offset),
    ];
    const c = new THREE.Color(this.paint(arrowColor));
    for (const tri of [[0, 1, 2], [0, 2, 3]]) {
      for (const k of tri) {
        this.fillPos.push(corners[k].x, corners[k].y, corners[k].z);
        this.fillCol.push(c.r, c.g, c.b);
      }
    }

    // Outline at arrow tails.
    for (let k = 0; k < 4; k++) {
      this.envelope(corners[k], corners[(k + 1) % 4], arrowColor);
    }

    const center = lerpQuad(0.5, 0.5);
    const labelHex = '#' + new THREE.Color(arrowColor).getHexString();
    this.label(this.format.pressure(q), labelHex, 26,
      center.addScaledVector(loadDir, -(offset + 0.2)));
  }

  /**
   * A uniform area load over a whole plate of any outline, holes cut out: arrows at points spread
   * inside it, a fill and its border at the arrows' tails, one label. `dir` is the way a positive
   * value acts (down for a floor, normal to a wall).
   */
  addPlateLoad(
    outer: Array<{ x: number; y: number; z: number }>,
    holes: Array<Array<{ x: number; y: number; z: number }>>,
    q: number, maxQ: number, dir: THREE.Vector3, caseColor?: number,
  ): void {
    if (!unifiedPlates() || Math.abs(q) < 1e-10 || outer.length < 3) return;
    const V = (p: { x: number; y: number; z: number }) => new THREE.Vector3(p.x, p.y, p.z);
    const o = V(outer[0]!);
    const n = new THREE.Vector3();
    for (let i = 0; i < outer.length; i++) { const a = outer[i]!, b = outer[(i + 1) % outer.length]!; n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y); }
    if (n.lengthSq() < 1e-18) return;
    n.normalize();
    const u = V(outer[1]!).sub(o);
    u.addScaledVector(n, -u.dot(n)).normalize();
    const v = new THREE.Vector3().crossVectors(n, u);
    const to2 = (p: { x: number; y: number; z: number }) => { const d = V(p).sub(o); return new THREE.Vector2(d.dot(u), d.dot(v)); };
    const to3 = (q2: THREE.Vector2) => o.clone().addScaledVector(u, q2.x).addScaledVector(v, q2.y);
    const ring = outer.map(to2), rings = holes.map((h) => h.map(to2));
    const inside = (q2: THREE.Vector2, l: THREE.Vector2[]) => {
      let c = false;
      for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[i]!, b = l[j]!; if ((a.y > q2.y) !== (b.y > q2.y) && q2.x < ((b.x - a.x) * (q2.y - a.y)) / (b.y - a.y) + a.x) c = !c; }
      return c;
    };
    const xs = ring.map((p) => p.x), ys = ring.map((p) => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const loadDir = (q > 0 ? dir.clone() : dir.clone().negate()).normalize();
    const arrowColor = caseColor ?? COLORS.load;
    const len = this.len(q, maxQ) * 0.5;
    const N = 4;
    const at: THREE.Vector2[] = [];
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const q2 = new THREE.Vector2(x0 + ((x1 - x0) * (i + 0.5)) / (N + 1), y0 + ((y1 - y0) * (j + 0.5)) / (N + 1));
      if (inside(q2, ring) && !rings.some((h) => inside(q2, h))) at.push(q2);
    }
    for (const q2 of at) {
      const pos = to3(q2);
      this.arrow(loadDir, pos.clone().addScaledVector(loadDir, -len), len, arrowColor, ARROW_HEAD_LENGTH * 0.7, ARROW_HEAD_WIDTH * 0.7);
    }
    const lift = (q2: THREE.Vector2) => to3(q2).addScaledVector(loadDir, -len);
    const c = new THREE.Color(this.paint(arrowColor));
    for (const tri of THREE.ShapeUtils.triangulateShape(ring, rings)) {
      const all = [...ring, ...rings.flat()];
      for (const k of tri) { const p = lift(all[k]!); this.fillPos.push(p.x, p.y, p.z); this.fillCol.push(c.r, c.g, c.b); }
    }
    for (const l of [ring, ...rings]) for (let k = 0; k < l.length; k++) this.envelope(lift(l[k]!), lift(l[(k + 1) % l.length]!), arrowColor);
    const mid = new THREE.Vector2((x0 + x1) / 2, (y0 + y1) / 2);
    const labelAt = at.length ? at.reduce((b, p) => (p.distanceTo(mid) < b.distanceTo(mid) ? p : b)) : mid;
    this.label(this.format.pressure(q), '#' + new THREE.Color(arrowColor).getHexString(), 26, lift(labelAt).addScaledVector(loadDir, -0.2));
  }

  /**
   * An area load that is not a plain downward one: an arrow at each sample, along `dir` for a
   * positive value, its length by the value there (`shellLoadSamples`), and the label of the
   * largest value at the shell's middle.
   */
  addShellLoad(
    samples: ReadonlyArray<{ X: [number, number, number]; q: number }>,
    dir: [number, number, number],
    maxQ: number,
    label: string,
    caseColor?: number,
  ): void {
    const arrowColor = caseColor ?? COLORS.load;
    const d = new THREE.Vector3(...dir).normalize();
    let peak = 0;
    const mid = new THREE.Vector3();
    for (const s of samples) {
      mid.add(new THREE.Vector3(...s.X).multiplyScalar(1 / samples.length));
      if (Math.abs(s.q) > Math.abs(peak)) peak = s.q;
      if (Math.abs(s.q) < 1e-10) continue;
      const along = s.q > 0 ? d.clone() : d.clone().negate();
      const len = this.len(s.q, maxQ) * 0.5;
      const pos = new THREE.Vector3(...s.X);
      this.arrow(along, pos.clone().addScaledVector(along, -len), len, arrowColor, ARROW_HEAD_LENGTH * 0.7, ARROW_HEAD_WIDTH * 0.7);
    }
    if (Math.abs(peak) < 1e-10) return;
    const along = peak > 0 ? d.clone() : d.clone().negate();
    this.label(label, '#' + new THREE.Color(arrowColor).getHexString(), 24, mid.addScaledVector(along, -(this.len(peak, maxQ) * 0.5 + 0.2)));
  }

  /** A text at a point: a temperature, a strain, an imposed displacement. */
  addTag(pos: { x: number; y: number; z: number }, text: string, caseColor: number): void {
    const p = new THREE.Vector3(pos.x, pos.y, pos.z);
    this.mark(p, p.clone().add(new THREE.Vector3(0, 0, 0.05)));
    this.label(text, '#' + new THREE.Color(caseColor).getHexString(), 22, p);
  }

  /**
   * A "+" or "−" beside a member: a temperature, warmer or colder. Red for warmer, blue for
   * colder, as the 2D drawing paints them; part of the load's footprint so it can be clicked.
   */
  addSign(pos: { x: number; y: number; z: number }, warmer: boolean): void {
    const p = new THREE.Vector3(pos.x, pos.y, pos.z);
    this.mark(p, p);
    this.label(warmer ? '+' : '−', warmer ? '#e5482a' : '#4a8fd4', 60, p);
  }

  /** A line through points: a tendon's profile. */
  addPolyline(points: ReadonlyArray<{ x: number; y: number; z: number }>, caseColor: number): void {
    for (let k = 0; k + 1 < points.length; k++) {
      const a = points[k]!, b = points[k + 1]!;
      this.envelope(new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(b.x, b.y, b.z), caseColor);
    }
  }

  /** An arrow of a given direction and length, its tip at `tip`: an imposed displacement. */
  addPointer(tip: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, length: number, caseColor: number): void {
    const d = new THREE.Vector3(dir.x, dir.y, dir.z);
    if (d.lengthSq() < 1e-20) return;
    d.normalize();
    const origin = new THREE.Vector3(tip.x, tip.y, tip.z).addScaledVector(d, -length);
    this.arrow(d, origin, length, caseColor, ARROW_HEAD_LENGTH, ARROW_HEAD_WIDTH);
  }

  // ── Build the renderable group ─────────────────────────────

  /** `occluded`: hidden behind the members and shells in front of them, as in a solid view; else drawn over everything. */
  build(occluded = unifiedPlates()): THREE.Group {
    const group = new THREE.Group();
    group.name = 'loadsBatched';

    const overlay = <T extends THREE.Object3D>(o: T): T => {
      o.renderOrder = 3;
      o.frustumCulled = false; // spans the whole model; always drawn
      const m = (o as unknown as { material?: THREE.Material }).material;
      if (m) m.depthTest = occluded;
      return o;
    };

    if (this.shaftPos.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(this.shaftPos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(this.shaftCol, 3));
      group.add(overlay(new THREE.LineSegments(geo, shared('shaft', () => new THREE.LineBasicMaterial({
        vertexColors: true, toneMapped: false, depthTest: occluded, depthWrite: false,
      })))));
    }

    if (this.envPos.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(this.envPos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(this.envCol, 3));
      group.add(overlay(new THREE.LineSegments(geo, shared('envelope', () => new THREE.LineBasicMaterial({
        vertexColors: true, toneMapped: false, transparent: true, opacity: 0.5, depthTest: occluded, depthWrite: false,
      })))));
    }

    if (this.cones.length > 0) {
      // Same shape as ArrowHelper's cone: base radius 0.5·(w/0.5), unit height,
      // translated so the tip sits at the local origin.
      const geo = new THREE.ConeGeometry(0.5, 1, 8, 1);
      geo.translate(0, -0.5, 0);
      const mat = shared('cone', () => new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: occluded, depthWrite: false }));
      const mesh = new THREE.InstancedMesh(geo, mat, this.cones.length);
      const m = new THREE.Matrix4();
      const pos = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const scl = new THREE.Vector3();
      const col = new THREE.Color();
      this.cones.forEach((cn, i) => {
        m.compose(
          pos.set(cn.tipX, cn.tipY, cn.tipZ),
          quat.set(cn.qx, cn.qy, cn.qz, cn.qw),
          scl.set(cn.sx, cn.sy, cn.sz),
        );
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, col.setHex(cn.color));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      group.add(overlay(mesh));
    }

    if (this.toruses.length > 0) {
      const geo = new THREE.TorusGeometry(0.2, 0.007, 8, 24, Math.PI * 1.5);
      const mat = shared('torus', () => new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: occluded, depthWrite: false }));
      const mesh = new THREE.InstancedMesh(geo, mat, this.toruses.length);
      const m = new THREE.Matrix4();
      const pos = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const one = new THREE.Vector3(1, 1, 1);
      const col = new THREE.Color();
      this.toruses.forEach((tr, i) => {
        m.compose(pos.set(tr.px, tr.py, tr.pz), quat.set(tr.qx, tr.qy, tr.qz, tr.qw), one);
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, col.setHex(tr.color));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      group.add(overlay(mesh));
    }

    if (this.fillPos.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(this.fillPos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(this.fillCol, 3));
      group.add(overlay(new THREE.Mesh(geo, shared('fill', () => new THREE.MeshBasicMaterial({
        vertexColors: true, toneMapped: false, transparent: true, opacity: 0.15,
        side: THREE.DoubleSide, depthTest: occluded, depthWrite: false, ...(occluded ? { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } : {}),
      })))));
    }

    const labels = mergeRepeatedLabels(this.labels, REPEAT_RADIUS);
    for (const l of occluded ? thinLabels(labels, LOAD_LABEL_BUDGET) : labels.length <= LOAD_LABELS_READABLE ? labels : []) {
      const sprite = createTextSpriteCached(l.text, l.colorHex, l.fontSize, true, occluded);
      sprite.scale.set(LABEL_SCREEN, LABEL_SCREEN, 1);
      sprite.position.set(l.x, l.y, l.z);
      group.add(overlay(sprite));
    }

    return group;
  }
}

/** Labels this close (m) saying the same value are one label: the ends of members meeting at a node otherwise stack. */
const REPEAT_RADIUS = 0.5;

/** One label for each value said again within `radius`, by a load of the same kind, acting the same way, in the same case. */
export function mergeRepeatedLabels<L extends { text: string; x: number; y: number; z: number; colorHex?: string; meaning?: string }>(labels: readonly L[], radius: number): L[] {
  const kept: L[] = [];
  const cells = new Map<string, L[]>();
  const cell = (v: number) => Math.floor(v / radius);
  for (const l of labels) {
    // A label whose meaning is not stated (pressures, tags, signs) is never folded into another.
    if (!l.meaning) { kept.push(l); continue; }
    const cx = cell(l.x), cy = cell(l.y), cz = cell(l.z);
    let near = false;
    for (let dx = -1; dx <= 1 && !near; dx++) for (let dy = -1; dy <= 1 && !near; dy++) for (let dz = -1; dz <= 1 && !near; dz++) {
      near = (cells.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []).some((k) => k.text === l.text && k.meaning === l.meaning && k.colorHex === l.colorHex && Math.hypot(k.x - l.x, k.y - l.y, k.z - l.z) <= radius);
    }
    if (near) continue;
    kept.push(l);
    const key = `${cx},${cy},${cz}`;
    cells.set(key, [...(cells.get(key) ?? []), l]);
  }
  return kept;
}

/** Most load values drawn at once: each is a draw call, and past a few hundred they cover one another and the model. */
export const LOAD_LABEL_BUDGET = 250;

/**
 * At most `budget` labels, spread over the model: one a cell of a grid made coarser until they fit,
 * the first of each cell kept, so every part of the model still shows its values.
 */
export function thinLabels<L extends { x: number; y: number; z: number }>(labels: readonly L[], budget: number): L[] {
  if (labels.length <= budget) return [...labels];
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const l of labels) { lo = [Math.min(lo[0]!, l.x), Math.min(lo[1]!, l.y), Math.min(lo[2]!, l.z)]; hi = [Math.max(hi[0]!, l.x), Math.max(hi[1]!, l.y), Math.max(hi[2]!, l.z)]; }
  let cell = Math.max(1e-3, Math.hypot(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!) / Math.sqrt(budget) / 4);
  for (;;) {
    const kept = new Map<string, L>();
    for (const l of labels) { const k = `${Math.floor((l.x - lo[0]!) / cell)},${Math.floor((l.y - lo[1]!) / cell)},${Math.floor((l.z - lo[2]!) / cell)}`; if (!kept.has(k)) kept.set(k, l); }
    if (kept.size <= budget) return [...kept.values()];
    cell *= 1.25;
  }
}

/**
 * The arrows' materials, one of each, made once and kept (`userData.shared`, so disposing a group
 * leaves them). The arrows are rebuilt on every edit; freeing their materials each time made WebGL
 * drop the programs they use and compile them again on the next frame, which was most of the cost
 * of an edit in a loaded model.
 */
const materials = new Map<string, THREE.Material>();
function shared<M extends THREE.Material>(key: string, make: () => M): M {
  let m = materials.get(key) as M | undefined;
  if (!m) { m = make(); m.userData.shared = true; materials.set(key, m); }
  return m;
}

export function createLoadArrowsBatched(): LoadArrowsBatched {
  return new LoadArrowsBatched();
}
