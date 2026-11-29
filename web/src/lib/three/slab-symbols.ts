/**
 * The slabs' symbols in the plan view, as a plan of formwork draws them: a solid slab crossed, the
 * ribs of a joist or waffle slab along their direction, and a raised or lowered slab outlined in
 * its own colour with its rise. Drawn at each slab's top, not pickable.
 */
import * as THREE from 'three';
import type { P2 } from '../model/building/draw-on-plan';
import { createTextSprite } from './selection-helpers';
import { ink3 } from '../theme/ink';

export interface SlabSymbol {
  outline: P2[];
  /** The slab's top, m. */
  z: number;
  typology?: string;
  /** Rib spacing and direction, for a ribbed slab. */
  ribs?: { spacing: number; direction: 'x' | 'y' };
  rise?: number;
}

const COLOR = () => ink3(0x8fa3b3), RAISED = () => ink3(0xd9a441);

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

export function buildSlabSymbols(list: readonly SlabSymbol[]): THREE.Group | null {
  if (!list.length) return null;
  const group = new THREE.Group();
  group.name = 'slabSymbols';
  group.userData.noPick = true;
  for (const s of list) {
    if (s.outline.length < 3) continue;
    const z = s.z + 0.002;
    const pts: number[] = [];
    const seg = (a: P2, b: P2) => pts.push(a.x, a.y, z, b.x, b.y, z);
    const xs = s.outline.map((p) => p.x), ys = s.outline.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    if (s.ribs && s.ribs.spacing > 0.05) {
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
    const mat = new THREE.LineBasicMaterial({ color: s.rise ? RAISED() : COLOR(), transparent: true, opacity: 0.8, depthTest: false });
    const lines = new THREE.LineSegments(geo, mat);
    lines.renderOrder = 4;
    lines.userData.noPick = true;
    group.add(lines);
    if (s.rise) {
      const label = createTextSprite(`${s.rise > 0 ? '+' : '−'}${Math.abs(s.rise).toFixed(2)}`, '#d9a441', 30);
      label.position.set((x0 + x1) / 2, (y0 + y1) / 2 - Math.min(y1 - y0, 2) * 0.3, z);
      label.userData.noPick = true;
      group.add(label);
    }
  }
  return group;
}
