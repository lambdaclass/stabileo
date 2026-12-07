/**
 * The slabs' symbols in the plan view, as a plan of formwork draws them: a solid slab crossed, the
 * ribs of a joist or waffle slab along their direction, and a raised or lowered slab outlined in
 * its own colour with its rise. Drawn just under each slab's top, so the plan view's cut at the
 * level leaves them in sight, and not pickable. A beam's released end is marked with a small
 * circle just inside it, as a plan of formwork marks a pin, and a load drawn on the plan by the
 * outline it is spread over, with its value and case.
 */
import * as THREE from 'three';
import type { P2 } from '../model/building/draw-on-plan';
import { createTextSprite } from './selection-helpers';
import { ink3 } from '../theme/ink';

/** Text in model units, as a plan of formwork writes it: about 15 cm high. */
const textLabel = (text: string, color: string): THREE.Sprite => { const s = createTextSprite(text, color, 28); s.scale.multiplyScalar(2.2); return s; };

export interface SlabSymbol {
  outline: P2[];
  /** The slab's top, m. */
  z: number;
  typology?: string;
  /** Rib spacing and direction, for a ribbed slab. */
  ribs?: { spacing: number; direction: 'x' | 'y' };
  rise?: number;
}

const COLOR = () => ink3(0x8fa3b3), RAISED = () => ink3(0xd9a441), RELEASED = () => ink3(0xe8eef3), LOAD = () => ink3(0x5fb0e0), PENDING = () => ink3(0xe0a030);

/** The segments where the line `y = c` (or `x = c`) cuts a polygon, inside it. */
function chords(outline: readonly P2[], c: number, along: 'x' | 'y'): Array<[number, number]> {
  const hits: number[] = [];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!, b = outline[(i + 1) % outline.length]!;
    const [ac, bc, aa, ba] = along === 'x' ? [a.y, b.y, a.x, b.x] : [a.x, b.x, a.y, b.y];
    if ((ac > c) === (bc > c)) continue;
    hits.push(aa + ((c - ac) / (bc - ac)) * (ba - aa));
  }
  hits.sort((p, q) => p - q);
  const out: Array<[number, number]> = [];
  for (let i = 0; i + 1 < hits.length; i += 2) out.push([hits[i]!, hits[i + 1]!]);
  return out;
}

export interface ReleaseSymbol extends P2 { z: number; toward: P2 }

const RELEASE_R = 0.07, RELEASE_IN = 0.16;

export interface LoadSymbol { outline: P2[]; label: string }

export function buildSlabSymbols(list: readonly SlabSymbol[], releases: readonly ReleaseSymbol[] = [], loads: readonly LoadSymbol[] = [], z = 0): THREE.Group | null {
  if (!list.length && !releases.length && !loads.length) return null;
  const group = new THREE.Group();
  group.name = 'slabSymbols';
  group.userData.noPick = true;
  for (const s of list) {
    if (s.outline.length < 3) continue;
    const z = s.z - 0.003;
    const pts: number[] = [];
    const seg = (a: P2, b: P2) => pts.push(a.x, a.y, z, b.x, b.y, z);
    const xs = s.outline.map((p) => p.x), ys = s.outline.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    if (s.typology === 'pending') {
      for (let i = 0; i < s.outline.length; i++) seg(s.outline[i]!, s.outline[(i + 1) % s.outline.length]!);
      const q = textLabel('?', '#e0a030');
      q.position.set((x0 + x1) / 2, (y0 + y1) / 2, z);
      q.scale.multiplyScalar(2);
      q.userData.noPick = true;
      group.add(q);
    } else if (s.ribs && s.ribs.spacing > 0.05) {
      const dirs: Array<'x' | 'y'> = s.typology === 'waffle' ? ['x', 'y'] : [s.ribs.direction];
      for (const d of dirs) {
        const [lo, hi] = d === 'x' ? [y0, y1] : [x0, x1];
        for (let c = lo + s.ribs.spacing / 2; c < hi; c += s.ribs.spacing) {
          for (const [p, q] of chords(s.outline, c, d)) seg(d === 'x' ? { x: p, y: c } : { x: c, y: p }, d === 'x' ? { x: q, y: c } : { x: c, y: q });
        }
      }
    } else {
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = Math.min(x1 - x0, y1 - y0) * 0.18;
      seg({ x: cx - r, y: cy - r }, { x: cx + r, y: cy + r });
      seg({ x: cx - r, y: cy + r }, { x: cx + r, y: cy - r });
    }
    if (s.rise) for (let i = 0; i < s.outline.length; i++) seg(s.outline[i]!, s.outline[(i + 1) % s.outline.length]!);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    const mat = new THREE.LineBasicMaterial({ color: s.typology === 'pending' ? PENDING() : s.rise ? RAISED() : COLOR(), transparent: true, opacity: 0.8, depthTest: false });
    const lines = new THREE.LineSegments(geo, mat);
    lines.renderOrder = 4;
    lines.userData.noPick = true;
    group.add(lines);
    if (s.rise) {
      const label = textLabel(`${s.rise > 0 ? '+' : '−'}${Math.abs(s.rise).toFixed(2)}`, '#d9a441');
      label.position.set((x0 + x1) / 2, (y0 + y1) / 2 - Math.min(y1 - y0, 2) * 0.3, z);
      label.userData.noPick = true;
      group.add(label);
    }
  }
  for (const l of loads) {
    if (l.outline.length < 3) continue;
    const pts: number[] = [];
    l.outline.forEach((p, i) => { const q = l.outline[(i + 1) % l.outline.length]!; pts.push(p.x, p.y, z - 0.005, q.x, q.y, z - 0.005); });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: LOAD(), depthTest: false }));
    lines.renderOrder = 5;
    lines.userData.noPick = true;
    group.add(lines);
    const cx = l.outline.reduce((s, p) => s + p.x, 0) / l.outline.length, cy = l.outline.reduce((s, p) => s + p.y, 0) / l.outline.length;
    const label = textLabel(l.label, '#5fb0e0');
    label.position.set(cx, cy, z - 0.005);
    label.userData.noPick = true;
    group.add(label);
  }
  if (releases.length) {
    const pts: number[] = [];
    for (const r of releases) {
      const L = Math.hypot(r.toward.x - r.x, r.toward.y - r.y) || 1;
      const c = { x: r.x + (r.toward.x - r.x) / L * RELEASE_IN, y: r.y + (r.toward.y - r.y) / L * RELEASE_IN };
      for (let k = 0; k < 16; k++) {
        const a0 = (k / 16) * Math.PI * 2, a1 = ((k + 1) / 16) * Math.PI * 2;
        pts.push(c.x + RELEASE_R * Math.cos(a0), c.y + RELEASE_R * Math.sin(a0), r.z - 0.004, c.x + RELEASE_R * Math.cos(a1), c.y + RELEASE_R * Math.sin(a1), r.z - 0.004);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: RELEASED(), depthTest: false }));
    lines.renderOrder = 5;
    lines.name = 'releasedEnds';
    lines.userData.noPick = true;
    group.add(lines);
  }
  return group;
}
