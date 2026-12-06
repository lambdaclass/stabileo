/**
 * What a plan of formwork draws over the elements, for the plan view: concrete cut through hatched,
 * a steel column's profile filled, inside its concrete when composite, each element's name and size beside it, and a stair's risers with the arrow that goes up it (a
 * ramp's arrow with its slope). Lines drawn over the model, not pickable.
 */
import * as THREE from 'three';
import type { P2 } from '../model/building/draw-on-plan';
import type { StairPlan, Seg } from '../model/building/stair-plan';
import { COLORS, createTextSprite } from './selection-helpers';
import { slabChords } from './slab-detail';
import { ink3 } from '../theme/ink';

/** Text in model units, as a plan of formwork writes it: about 15 cm high. */
const textLabel = (text: string, color: string): THREE.Sprite => { const s = createTextSprite(text, color, 28); s.scale.multiplyScalar(2.2); return s; };

const HATCH = () => ink3(0x9aa4ad), STAIR = () => ink3(0xc8d2da), STEEL = () => ink3(0x5f95dd), STEEL_EDGE = () => ink3(0xdcebff), DROP = () => ink3(0xd25fd2);

function lines(pts: number[], color: number, order = 5, opacity = 1): THREE.LineSegments {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: opacity < 1, opacity }));
  l.renderOrder = order;
  l.userData.noPick = true;
  return l;
}

/** The chords of an outline cut by lines at 45°, `step` apart. */
export function hatchChords(outline: readonly P2[], step: number): Array<[P2, P2]> {
  const c = Math.SQRT1_2;
  const rot = (p: P2): P2 => ({ x: c * (p.x + p.y), y: c * (p.y - p.x) });
  const back = (p: P2): P2 => ({ x: c * (p.x - p.y), y: c * (p.x + p.y) });
  const r = outline.map(rot);
  const ys = r.map((p) => p.y);
  const out: Array<[P2, P2]> = [];
  for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) for (const [p, q] of slabChords(r, y, 'x')) out.push([back(p), back(q)]);
  return out;
}

export interface PlanLabel { at: P2; text: string; color: string }
/** A stair on the plan: departing from the storey's floor, or arriving at it from the storey below (drawn fainter, its part over the lower plan's cut). */
export interface StairMark { plan: StairPlan; z: number; arriving?: boolean; selected?: boolean; text: { up: string; down: string } }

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
    const fill = new THREE.MeshBasicMaterial({ color: STEEL(), transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    for (const out of profiles) {
      out.forEach((p, k) => { const q = out[(k + 1) % out.length]!; pts.push(p.x, p.y, z, q.x, q.y, z); });
      const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(out.map((p) => new THREE.Vector2(p.x, p.y)))), fill);
      m.position.z = z;
      m.renderOrder = 7;
      m.userData.noPick = true;
      m.raycast = () => {};
      group.add(m);
    }
    group.add(lines(pts, STEEL_EDGE(), 8));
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
  for (const st of o.stairs) group.add(stairLines(st));
  return group;
}

function area(ps: readonly P2[]): number {
  return ps.reduce((s, p, i) => { const q = ps[(i + 1) % ps.length]!; return s + p.x * q.y - q.x * p.y; }, 0) / 2;
}

/** `a`–`b` in dashes `len` long, as a drawing marks what lies over its cut. */
function dashes(a: P2, b: P2, len = 0.1): Seg[] {
  const L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.round(L / len));
  const out: Seg[] = [];
  for (let k = 0; k < n; k += 2) {
    const t0 = k / n, t1 = Math.min(1, (k + 1) / n);
    out.push([{ x: a.x + (b.x - a.x) * t0, y: a.y + (b.y - a.y) * t0 }, { x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1 }]);
  }
  return out;
}

/** A stair's plan: under the cut solid, over it dashed, the break line, the landings outlined over a light fill, and the walking line. */
function stairLines(st: StairMark): THREE.Group {
  const g = new THREE.Group();
  g.userData.noPick = true;
  const z = st.z, p = st.plan;
  const color = st.selected ? COLORS.elementSelected : STAIR();
  const opacity = st.arriving ? 0.55 : 1;
  const flat = (segs: readonly Seg[]) => segs.flatMap(([a, b]) => [a.x, a.y, z, b.x, b.y, z]);
  // Arriving from below, what lay over the lower plan's cut is what this one sees; under it, the floor hides it.
  const seen = st.arriving ? p.over : p.solid, hidden = st.arriving ? [] : p.over;
  const sides = (o: readonly P2[]): Seg[] => o.map((q, k) => [q, o[(k + 1) % o.length]!]);
  const shown = p.landings.filter((l) => l.over === !!st.arriving);
  const solid = [...seen, ...p.cut, ...shown.flatMap((l) => sides(l.outline))];
  const walk: Seg[] = p.walk.slice(1).map((q, k) => [p.walk[k]!, q]);
  if (p.foot && !st.arriving) {
    const r = 0.07;
    for (let k = 0; k < 12; k++) {
      const a0 = (k / 12) * Math.PI * 2, a1 = ((k + 1) / 12) * Math.PI * 2;
      walk.push([{ x: p.foot.x + r * Math.cos(a0), y: p.foot.y + r * Math.sin(a0) }, { x: p.foot.x + r * Math.cos(a1), y: p.foot.y + r * Math.sin(a1) }]);
    }
  }
  const dashed = [...hidden, ...(st.arriving ? [] : p.landings.filter((l) => l.over).flatMap((l) => sides(l.outline)))].flatMap(([a, b]) => dashes(a, b));
  g.add(lines(flat(solid), color, 6, opacity));
  if (dashed.length) g.add(lines(flat(dashed), color, 6, 0.75 * opacity));
  g.add(lines(flat([...walk, ...p.arrow]), color, 6, opacity));
  for (const l of st.arriving ? shown : p.landings) {
    if (l.outline.length < 3) continue;
    const fade = l.over && !st.arriving ? 0.6 : 1;
    const shape = new THREE.Shape(l.outline.map((q) => new THREE.Vector2(q.x, q.y)));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: (st.selected ? 0.22 : 0.14) * opacity * fade, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    m.position.z = z;
    m.renderOrder = 4;
    m.userData.noPick = true;
    g.add(m);
  }
  for (const l of p.labels) {
    if (l.text === 'up' && st.arriving) continue;
    const s = textLabel(l.text === 'slope' ? `${((l.slope ?? 0) * 100).toFixed(1)} %` : st.text.up, st.selected ? '#e5482a' : '#c8d2da');
    s.position.set(l.at.x, l.at.y, z);
    s.userData.noPick = true;
    g.add(s);
  }
  if (st.arriving && p.walk.length) {
    const head = p.walk[p.walk.length - 1]!, prev = p.walk[p.walk.length - 2] ?? head;
    const L = Math.hypot(head.x - prev.x, head.y - prev.y) || 1;
    const s = textLabel(st.text.down, '#c8d2da');
    s.position.set(head.x - (head.x - prev.x) / L * 0.45, head.y - (head.y - prev.y) / L * 0.45, z);
    s.userData.noPick = true;
    g.add(s);
  }
  return g;
}
