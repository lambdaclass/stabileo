/**
 * The slabs' symbols in the plan view, as a plan of formwork draws them, to scale and inside the
 * slab, its holes left out: a solid slab crossed; a joist slab's joists, each by its two faces, at
 * their spacing along their direction; a waffle's ribs both ways, so its coffers show at their size,
 * none over its drop panels; a hollow-core floor's joints between planks; a composite deck's ribs;
 * a one-way slab's span by a double arrow; and a raised or lowered slab outlined in
 * its own colour with its rise. Drawn just under each slab's top, so the plan view's cut at the
 * level leaves them in sight, and not pickable. A beam's released end is marked with a small
 * circle just inside it, as a plan of formwork marks a pin, and a load drawn on the plan by the
 * outline it is spread over, with its value and case.
 */
import * as THREE from 'three';
import type { P2 } from '../model/building/draw-on-plan';
import { createTextSprite } from './selection-helpers';
import { spanVector } from '../model/building/slab-span';
import { ink3 } from '../theme/ink';

/** Text in model units, as a plan of formwork writes it: about 15 cm high. */
const textLabel = (text: string, color: string): THREE.Sprite => { const s = createTextSprite(text, color, 28); s.scale.multiplyScalar(2.2); return s; };

export interface SlabSymbol {
  outline: P2[];
  holes?: P2[][];
  /** The slab's top, m. */
  z: number;
  typology?: string;
  /** A ribbed slab's rib spacing and width, m. */
  ribs?: { spacing: number; rib?: number };
  /** The direction its joists, planks or deck ribs run, degrees from X; a waffle's first ribs. */
  angle?: number;
  /** A hollow-core plank's width, m. */
  plankWidth?: number;
  /** A composite deck's rib pitch, m. */
  deckPitch?: number;
  /** Solid parts of a waffle, its drop panels, where no ribs are drawn. */
  solid?: P2[][];
  rise?: number;
}

const COLOR = () => ink3(0x8fa3b3), ARROW = () => ink3(0xe8eef3), RAISED = () => ink3(0xd9a441), RELEASED = () => ink3(0xe8eef3), LOAD = () => ink3(0x5fb0e0), PENDING = () => ink3(0xe0a030);

/** The parts of the segment `a`–`b` inside the region the loops bound, by the even-odd rule: an outline less its holes. */
export function clipToRegion(a: P2, b: P2, loops: ReadonlyArray<readonly P2[]>): Array<[P2, P2]> {
  const d = { x: b.x - a.x, y: b.y - a.y };
  const ts = [0, 1];
  for (const loop of loops) for (let i = 0; i < loop.length; i++) {
    const p = loop[i]!, q = loop[(i + 1) % loop.length]!, e = { x: q.x - p.x, y: q.y - p.y };
    const den = d.x * e.y - d.y * e.x;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((p.x - a.x) * e.y - (p.y - a.y) * e.x) / den, u = ((p.x - a.x) * d.y - (p.y - a.y) * d.x) / den;
    if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
  }
  ts.sort((x, y) => x - y);
  const at = (t: number): P2 => ({ x: a.x + d.x * t, y: a.y + d.y * t });
  const out: Array<[P2, P2]> = [];
  for (let i = 0; i + 1 < ts.length; i++) {
    if (ts[i + 1]! - ts[i]! < 1e-9) continue;
    const m = at((ts[i]! + ts[i + 1]!) / 2);
    let inside = false;
    for (const loop of loops) for (let j = 0, k = loop.length - 1; j < loop.length; k = j++) {
      const p = loop[j]!, q = loop[k]!;
      if ((p.y > m.y) !== (q.y > m.y) && m.x < ((q.x - p.x) * (m.y - p.y)) / (q.y - p.y) + p.x) inside = !inside;
    }
    if (inside) out.push([at(ts[i]!), at(ts[i + 1]!)]);
  }
  return out;
}

/**
 * Lines along the direction `deg` across the outline, clipped to it less its holes: one at each of
 * `offsets` (m across the direction, from the outline's lowest point across it).
 */
export function linesAcross(loops: ReadonlyArray<readonly P2[]>, deg: number, offsets: (lo: number, hi: number) => number[]): Array<[P2, P2]> {
  const u = spanVector(deg), v = { x: -u.y, y: u.x };
  const outline = loops[0] ?? [];
  const along = outline.map((p) => p.x * u.x + p.y * u.y), across = outline.map((p) => p.x * v.x + p.y * v.y);
  const a0 = Math.min(...along) - 1, a1 = Math.max(...along) + 1, lo = Math.min(...across), hi = Math.max(...across);
  const out: Array<[P2, P2]> = [];
  for (const c of offsets(lo, hi)) {
    const p = { x: u.x * a0 + v.x * c, y: u.y * a0 + v.y * c }, q = { x: u.x * a1 + v.x * c, y: u.y * a1 + v.y * c };
    out.push(...clipToRegion(p, q, loops));
  }
  return out;
}

/** Offsets from `lo` to `hi` every `step`, starting at `first` past `lo`. */
function every(lo: number, hi: number, step: number, first: number): number[] {
  const out: number[] = [];
  for (let c = lo + first; c < hi - 1e-6 && out.length < 4000; c += step) out.push(c);
  return out;
}

/** A plan's centroid of area. */
function centroid(ps: readonly P2[]): P2 {
  let a = 0, x = 0, y = 0;
  ps.forEach((p, i) => { const q = ps[(i + 1) % ps.length]!, k = p.x * q.y - q.x * p.y; a += k; x += (p.x + q.x) * k; y += (p.y + q.y) * k; });
  return Math.abs(a) < 1e-12 ? ps[0]! : { x: x / (3 * a), y: y / (3 * a) };
}

/** The segments that draw a slab's system on the plan, as its type gives it. */
export function slabPattern(s: SlabSymbol): Array<[P2, P2]> {
  const loops = [s.outline, ...(s.holes ?? [])];
  const deg = s.angle ?? 0;
  const ty = s.typology ?? 'solid';
  const out: Array<[P2, P2]> = [];
  if ((ty === 'joist' || ty === 'waffle') && s.ribs && s.ribs.spacing > 0.05) {
    const rib = Math.min(s.ribs.rib ?? 0.12, s.ribs.spacing * 0.9), sp = s.ribs.spacing;
    const faces = (lo: number, hi: number) => every(lo, hi + sp, sp, sp / 2).flatMap((c) => [c - rib / 2, c + rib / 2]).filter((c) => c > lo && c < hi);
    const ribLoops = [...loops, ...(ty === 'waffle' ? s.solid ?? [] : [])];
    out.push(...linesAcross(ribLoops, deg, faces));
    if (ty === 'waffle') out.push(...linesAcross(ribLoops, deg + 90, faces));
  } else if (ty === 'hollowCore') {
    const w = s.plankWidth && s.plankWidth > 0.1 ? s.plankWidth : 1.2;
    out.push(...linesAcross(loops, deg, (lo, hi) => every(lo, hi, w, w)));
  } else if (ty === 'composite') {
    const p = s.deckPitch && s.deckPitch > 0.05 ? s.deckPitch : 0.2;
    out.push(...linesAcross(loops, deg, (lo, hi) => every(lo, hi, p, p / 2)));
  } else {
    const xs = s.outline.map((p) => p.x), ys = s.outline.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = Math.min(x1 - x0, y1 - y0) * 0.18;
    out.push(...clipToRegion({ x: cx - r, y: cy - r }, { x: cx + r, y: cy + r }, loops), ...clipToRegion({ x: cx - r, y: cy + r }, { x: cx + r, y: cy - r }, loops));
  }
  return out;
}

/** A one-way slab's span, as a plan of formwork marks it: a double arrow through the slab along its joists or planks. */
export function spanArrow(s: SlabSymbol): Array<[P2, P2]> {
  const ty = s.typology ?? '';
  if (ty !== 'joist' && ty !== 'hollowCore' && ty !== 'composite') return [];
  const u = spanVector(s.angle ?? 0), c = centroid(s.outline);
  const pieces = clipToRegion({ x: c.x - u.x * 1e3, y: c.y - u.y * 1e3 }, { x: c.x + u.x * 1e3, y: c.y + u.y * 1e3 }, [s.outline]);
  const span = pieces.reduce((m, [p, q]) => Math.max(m, Math.hypot(q.x - p.x, q.y - p.y)), 0);
  const half = Math.min(span * 0.3, 1.5);
  if (half < 0.2) return [];
  const a = { x: c.x - u.x * half, y: c.y - u.y * half }, b = { x: c.x + u.x * half, y: c.y + u.y * half };
  const head = Math.min(0.25, half * 0.4), v = { x: -u.y, y: u.x };
  const tip = (p: P2, sgn: number): Array<[P2, P2]> => [-1, 1].map((k) => [p, { x: p.x - sgn * u.x * head + k * v.x * head * 0.6, y: p.y - sgn * u.y * head + k * v.y * head * 0.6 }] as [P2, P2]);
  return [[a, b], ...tip(b, 1), ...tip(a, -1)];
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
    } else for (const [a, b] of slabPattern(s)) seg(a, b);
    const arrow = spanArrow(s);
    if (arrow.length) {
      const ap: number[] = [];
      for (const [a, b] of arrow) ap.push(a.x, a.y, z, b.x, b.y, z);
      const ag = new THREE.BufferGeometry();
      ag.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ap), 3));
      const al = new THREE.LineSegments(ag, new THREE.LineBasicMaterial({ color: ARROW(), depthTest: false }));
      al.renderOrder = 5;
      al.name = 'spanArrow';
      al.userData.noPick = true;
      group.add(al);
    }
    if (s.rise) for (let i = 0; i < s.outline.length; i++) seg(s.outline[i]!, s.outline[(i + 1) % s.outline.length]!);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    const mat = new THREE.LineBasicMaterial({ color: s.typology === 'pending' ? PENDING() : s.rise ? RAISED() : COLOR(), transparent: true, opacity: 0.7, depthTest: false });
    const lines = new THREE.LineSegments(geo, mat);
    lines.renderOrder = 4;
    lines.name = 'slabPattern';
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
