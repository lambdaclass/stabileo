/**
 * What a plan of formwork draws over the elements, for the plan view: concrete cut through hatched,
 * a composite column's steel profile inside its concrete, each element's name and size beside it, and a stair's risers with the arrow that goes up it (a
 * ramp's arrow with its slope). Lines drawn over the model, not pickable.
 */
import * as THREE from 'three';
import type { P2 } from '../model/building/draw-on-plan';
import type { CirculationLayout } from '../model/building/circulation';
import { flightCorners3 } from '../model/building/circulation';
import { createTextSprite } from './selection-helpers';
import { ink3 } from '../theme/ink';

/** Text in model units, as a plan of formwork writes it: about 15 cm high. */
const textLabel = (text: string, color: string): THREE.Sprite => { const s = createTextSprite(text, color, 28); s.scale.multiplyScalar(2.2); return s; };

const HATCH = () => ink3(0x9aa4ad), STAIR = () => ink3(0xc8d2da), STEEL = () => ink3(0x8fb6e6), DROP = () => ink3(0xd25fd2);

function lines(pts: number[], color: number, order = 5, opacity = 1): THREE.LineSegments {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: opacity < 1, opacity }));
  l.renderOrder = order;
  l.userData.noPick = true;
  return l;
}

/** The chords of a convex outline cut by lines at 45°, `step` apart. */
export function hatchChords(outline: readonly P2[], step: number): Array<[P2, P2]> {
  const c = Math.SQRT1_2;
  const rot = (p: P2): P2 => ({ x: c * (p.x + p.y), y: c * (p.y - p.x) });
  const back = (p: P2): P2 => ({ x: c * (p.x - p.y), y: c * (p.x + p.y) });
  const r = outline.map(rot);
  const ys = r.map((p) => p.y);
  const out: Array<[P2, P2]> = [];
  for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) {
    const hits: number[] = [];
    for (let i = 0; i < r.length; i++) {
      const a = r[i]!, b = r[(i + 1) % r.length]!;
      if ((a.y > y) === (b.y > y)) continue;
      hits.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
    }
    hits.sort((p, q) => p - q);
    for (let k = 0; k + 1 < hits.length; k += 2) out.push([back({ x: hits[k]!, y }), back({ x: hits[k + 1]!, y })]);
  }
  return out;
}

export interface PlanLabel { at: P2; text: string; color: string }
export interface StairMark { layout: CirculationLayout; width: number; up: string }

export function buildPlanMarks(o: { hatch: P2[][]; labels: PlanLabel[]; stairs: StairMark[]; profiles?: P2[][]; dashed?: Array<[P2, P2]>; drops?: P2[][]; z: number }): THREE.Group | null {
  const profiles = o.profiles ?? [], dashed = o.dashed ?? [], drops = o.drops ?? [];
  if (!o.hatch.length && !o.labels.length && !o.stairs.length && !profiles.length && !dashed.length && !drops.length) return null;
  const group = new THREE.Group();
  group.name = 'planMarks';
  group.userData.noPick = true;
  const z = o.z;
  if (o.hatch.length) {
    const pts: number[] = [];
    for (const out of o.hatch) {
      const step = Math.max(0.04, Math.min(0.08, Math.sqrt(Math.abs(area(out))) / 5));
      for (const [a, b] of hatchChords(out, step)) pts.push(a.x, a.y, z, b.x, b.y, z);
    }
    group.add(lines(pts, HATCH(), 6, 0.9));
  }
  if (profiles.length) {
    const pts: number[] = [];
    for (const out of profiles) out.forEach((p, k) => { const q = out[(k + 1) % out.length]!; pts.push(p.x, p.y, z, q.x, q.y, z); });
    group.add(lines(pts, STEEL(), 7));
  }
  if (drops.length) {
    const pts: number[] = [];
    for (const out of drops) out.forEach((p, k) => { const q = out[(k + 1) % out.length]!; pts.push(p.x, p.y, z, q.x, q.y, z); });
    group.add(lines(pts, DROP(), 7));
  }
  if (dashed.length) {
    const pts: number[] = [];
    for (const [a, b] of dashed) {
      const L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.round(L / 0.2));
      for (let k = 0; k < n; k += 2) {
        const t0 = k / n, t1 = Math.min(1, (k + 1) / n);
        pts.push(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0, z, a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1, z);
      }
    }
    group.add(lines(pts, STAIR(), 7));
  }
  for (const l of o.labels) {
    const s = textLabel(l.text, l.color);
    s.position.set(l.at.x, l.at.y, z);
    s.userData.noPick = true;
    group.add(s);
  }
  for (const st of o.stairs) {
    const pts: number[] = [];
    const seg = (a: P2, b: P2, zz: number) => pts.push(a.x, a.y, zz, b.x, b.y, zz);
    for (const f of st.layout.flights) {
      const c = flightCorners3(f, st.width);
      const zz = Math.min(f.zA, f.zB) + 0.01;
      seg(c[0], c[3], zz); seg(c[1], c[2], zz);
      if (f.kind === 'stairs' && f.risers && f.risers > 1) {
        for (let k = 0; k < f.risers; k++) {
          const t = k / (f.risers - 1);
          seg({ x: c[0].x + (c[3].x - c[0].x) * t, y: c[0].y + (c[3].y - c[0].y) * t }, { x: c[1].x + (c[2].x - c[1].x) * t, y: c[1].y + (c[2].y - c[1].y) * t }, zz);
        }
      }
      seg(f.a, f.b, zz);
      const L = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y) || 1;
      const u = { x: (f.b.x - f.a.x) / L, y: (f.b.y - f.a.y) / L }, v = { x: -u.y, y: u.x };
      const head = Math.min(0.25, L / 4);
      const tip = (f.zB >= f.zA) ? f.b : f.a, dir = (f.zB >= f.zA) ? u : { x: -u.x, y: -u.y };
      seg(tip, { x: tip.x - dir.x * head + v.x * head * 0.5, y: tip.y - dir.y * head + v.y * head * 0.5 }, zz);
      seg(tip, { x: tip.x - dir.x * head - v.x * head * 0.5, y: tip.y - dir.y * head - v.y * head * 0.5 }, zz);
      const text = f.kind === 'ramp' ? `${((f.slope ?? 0) * 100).toFixed(1)} %` : st.up;
      const s = textLabel(text, '#c8d2da');
      s.position.set((f.a.x + f.b.x) / 2 + v.x * 0.15, (f.a.y + f.b.y) / 2 + v.y * 0.15, zz);
      s.userData.noPick = true;
      group.add(s);
    }
    for (const l of st.layout.landings) l.corners.forEach((p, k) => seg(p, l.corners[(k + 1) % l.corners.length]!, l.z + 0.01));
    group.add(lines(pts, STAIR(), 6));
  }
  return group;
}

function area(ps: readonly P2[]): number {
  return ps.reduce((s, p, i) => { const q = ps[(i + 1) % ps.length]!; return s + p.x * q.y - q.x * p.y; }, 0) / 2;
}
