// Section Profile Shapes for 3D Visualization
// Creates THREE.Shape objects for different section types,
// which can be extruded along element axes.

import * as THREE from 'three';
import type { Section } from '../store/model.svelte';
import { buildSectionOutline } from '../engine/generators/section-outline';
import { ARRANGEMENTS, type BuiltUpArrangement } from '../engine/generators/built-up-section';
import { canCompose, findProfile, resolveProfile } from '../engine/generators/profile-resolve';
import { familyToShape } from '../data/steel-profiles';
import { zedOutline } from '../profiles/cold-formed';
import { drawingGeometry } from '../section/drawing';
import { isSolidCircle } from '../section/solid-circle';
import { profileByName } from '../data/steel-profiles';
import { makeOf } from '../joint-study/sections';
import type { FeSectionMake } from '../connection/fe/types';

/**
 * Create an I/H beam shape (doubly-symmetric).
 * Profile centered at origin, strong axis along Y.
 *
 *    ┌────────b────────┐
 *    │      tf         │
 *    └──┐          ┌───┘
 *       │   tw     │
 *       │          │  h
 *       │          │
 *    ┌──┘          └───┐
 *    │      tf         │
 *    └─────────────────┘
 */
export function createIShape(h: number, b: number, tw: number, tf: number, r = 0): THREE.Shape {
  const halfH = h / 2;
  const halfB = b / 2;
  const halfTw = tw / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-halfB, -halfH);
  shape.lineTo(halfB, -halfH);
  shape.lineTo(halfB, -halfH + tf);
  root(shape, halfTw + r, -halfH + tf + r, r, 270, 180, halfTw, -halfH + tf);
  root(shape, halfTw + r, halfH - tf - r, r, 180, 90, halfTw, halfH - tf);
  shape.lineTo(halfB, halfH - tf);
  shape.lineTo(halfB, halfH);
  shape.lineTo(-halfB, halfH);
  shape.lineTo(-halfB, halfH - tf);
  root(shape, -halfTw - r, halfH - tf - r, r, 90, 0, -halfTw, halfH - tf);
  root(shape, -halfTw - r, -halfH + tf + r, r, 0, -90, -halfTw, -halfH + tf);
  shape.lineTo(-halfB, -halfH + tf);
  shape.closePath();
  return shape;
}

/** Segments in a quarter round: few enough to keep a large model light, and no edge drawn along it (15° each). */
const ROUND = 6;

/**
 * Continue `path` round a corner of radius `r` centred at (cx, cy), from angle `from` to `to` in
 * degrees; with no radius, to the sharp corner (x, y) instead.
 */
function root(path: THREE.Path, cx: number, cy: number, r: number, from: number, to: number, x: number, y: number): void {
  if (!(r > 0)) { path.lineTo(x, y); return; }
  for (let k = 0; k <= ROUND; k++) {
    const a = ((from + ((to - from) * k) / ROUND) * Math.PI) / 180;
    path.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
}

/**
 * Create a rectangular hollow section (RHS/tube).
 */
export function createRHSShape(h: number, b: number, t: number, bend = 0): THREE.Shape {
  const halfH = h / 2;
  const halfB = b / 2;
  const rounded = (path: THREE.Path, x: number, y: number, r: number) => {
    path.moveTo(-x + r, -y);
    root(path, x - r, -y + r, r, 270, 360, x, -y);
    root(path, x - r, y - r, r, 0, 90, x, y);
    root(path, -x + r, y - r, r, 90, 180, -x, y);
    root(path, -x + r, -y + r, r, 180, 270, -x, -y);
    path.closePath();
  };
  const outer = new THREE.Shape();
  rounded(outer, halfB, halfH, bend > 0 ? Math.min(bend + t, halfB, halfH) : 0);
  const inner = new THREE.Path();
  rounded(inner, halfB - t, halfH - t, bend > 0 ? Math.min(bend, halfB - t, halfH - t) : 0);
  outer.holes.push(inner);
  return outer;
}

/**
 * Create a circular hollow section (CHS/pipe).
 */
export function createCHSShape(r: number, t: number): THREE.Shape {
  const outer = new THREE.Shape();
  outer.absellipse(0, 0, r, r, 0, Math.PI * 2, false, 0);

  if (t > 0 && t < r) {
    const inner = new THREE.Path();
    inner.absellipse(0, 0, r - t, r - t, 0, Math.PI * 2, false, 0);
    outer.holes.push(inner);
  }

  return outer;
}

/**
 * Create a solid rectangular section.
 */
export function createRectShape(h: number, b: number): THREE.Shape {
  const halfH = h / 2;
  const halfB = b / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-halfB, -halfH);
  shape.lineTo(halfB, -halfH);
  shape.lineTo(halfB, halfH);
  shape.lineTo(-halfB, halfH);
  shape.closePath();
  return shape;
}

/**
 * Create a U/channel shape (open to the right).
 */
export function createUShape(h: number, b: number, tw: number, tf: number, r = 0): THREE.Shape {
  const halfH = h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(0, -halfH);
  shape.lineTo(b, -halfH);
  shape.lineTo(b, -halfH + tf);
  root(shape, tw + r, -halfH + tf + r, r, 270, 180, tw, -halfH + tf);
  root(shape, tw + r, halfH - tf - r, r, 180, 90, tw, halfH - tf);
  shape.lineTo(b, halfH - tf);
  shape.lineTo(b, halfH);
  shape.lineTo(0, halfH);
  shape.closePath();
  return shape;
}

/**
 * Lipped channel (cold-formed C): web at x=0, two flanges to +x, return lips of
 * length `c` and thickness `lipT` at the flange tips, turned back toward centre.
 */
export function createCShape(h: number, b: number, tw: number, tf: number, c: number, lipT: number): THREE.Shape {
  const halfH = h / 2;
  // Clamp so lips/flanges never overrun the section.
  const lip = Math.min(c, halfH - tf);
  // Degenerate lip guard: the outline below walks DOWN from (b, -halfH+lip) to
  // (b-lipT, -halfH+tf), so lip must exceed tf or the path reverses and
  // self-intersects (earcut then emits garbage triangles). This happens when a
  // user fills `t` as a wall thickness — its meaning on every other profile —
  // instead of the lip length this shape expects. Render a plain (unlipped)
  // channel in that case.
  if (lip <= tf || lipT <= 0) {
    const u = new THREE.Shape();
    u.moveTo(0, -halfH);
    u.lineTo(b, -halfH);
    u.lineTo(b, -halfH + tf);
    u.lineTo(tw, -halfH + tf);
    u.lineTo(tw, halfH - tf);
    u.lineTo(b, halfH - tf);
    u.lineTo(b, halfH);
    u.lineTo(0, halfH);
    u.closePath();
    return u;
  }
  const s = new THREE.Shape();
  s.moveTo(0, -halfH);              // bottom-left (web outer, bottom)
  s.lineTo(b, -halfH);             // bottom flange outer → tip
  s.lineTo(b, -halfH + lip);       // bottom lip, outer face (up by c)
  s.lineTo(b - lipT, -halfH + lip);// across lip thickness
  s.lineTo(b - lipT, -halfH + tf); // lip inner → flange inner
  s.lineTo(tw, -halfH + tf);       // bottom flange inner → web inner
  s.lineTo(tw, halfH - tf);        // web inner face (up)
  s.lineTo(b - lipT, halfH - tf);  // top flange inner
  s.lineTo(b - lipT, halfH - lip); // top lip inner
  s.lineTo(b, halfH - lip);        // across top lip thickness
  s.lineTo(b, halfH);              // top lip outer → flange tip
  s.lineTo(0, halfH);              // top flange outer → web
  s.closePath();
  return s;
}

/**
 * Create a lipped zed (Z) outline — a cold-formed section whose flanges point OPPOSITE ways.
 *
 * Same parameter meanings as `createCShape`, so a Z section stores exactly what a C does:
 * `t` is the lip LENGTH and `tl` the lip thickness. For a real cold-formed profile `tw`, `tf`
 * and `tl` are all the sheet thickness; they stay separate here only because the `Section` that
 * reaches this function carries them separately.
 *
 * ── Geometry lives in one place ───────────────────────────────────────
 *
 * The vertex loop comes from `zedOutline` in `profiles/cold-formed.ts`, which is the SINGLE
 * definition of this outline; this function only turns points into a `THREE.Shape`. The app draws
 * sections in three separate modules and the channel is implemented separately in each — the
 * zed is not, deliberately, because hand-transcribing it into the second renderer produced a
 * duplicated vertex and a reversed edge on the first attempt.
 *
 * Frame, set there: web's outer face at `x = 0`, vertically centred, so a zed and a channel of
 * the same dimensions line up on the same face.
 *
 * ── Point symmetry is the invariant worth knowing ─────────────────────
 *
 * Every vertex has a partner at `(tw − x, −y)`. That is what makes the section a Z rather than
 * a channel drawn wrong, and `cold-formed-shapes.test.ts` asserts it over the vertex list
 * instead of eyeballing the picture.
 *
 * ── The degenerate cases, and why they are guarded ────────────────────
 *
 * The path walks along the flange undersides toward the lips, so it self-intersects — and
 * earcut then emits garbage triangles — if a lip is shorter than the sheet is thick (`c ≤ tl`)
 * or if the flange is not wider than two thicknesses (`b ≤ 2·tw`). `createCShape` guards the
 * first for the same reason; the second is specific to the zed, whose flanges are traversed in
 * both directions. Either way the honest fallback is the same section without lips.
 */
export function createZShape(h: number, b: number, tw: number, tf: number, c: number, lipT: number): THREE.Shape {
  const pts = zedOutline(h, b, tw, tf, c, lipT);
  const s = new THREE.Shape();
  s.moveTo(pts[0].x, pts[0].y);
  for (const p of pts.slice(1)) s.lineTo(p.x, p.y);
  s.closePath();
  return s;
}

/**
 * Create an L-angle shape.
 */
export function createLShape(h: number, b: number, t: number, r = 0): THREE.Shape {
  const cx = b / 2, cy = h / 2, toe = r / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-cx, -cy);
  shape.lineTo(b - cx, -cy);
  root(shape, b - toe - cx, t - toe - cy, toe, 0, 90, b - cx, t - cy);
  root(shape, t + r - cx, t + r - cy, r, 270, 180, t - cx, t - cy);
  root(shape, t - toe - cx, h - toe - cy, toe, 0, 90, t - cx, h - cy);
  shape.lineTo(-cx, h - cy);
  shape.closePath();
  return shape;
}

/**
 * Create a T-shape.
 */
export function createTShape(h: number, b: number, tw: number, tf: number, r = 0): THREE.Shape {
  const halfB = b / 2;
  const halfH = h / 2;
  const halfTw = tw / 2;

  const shape = new THREE.Shape();
  shape.moveTo(-halfTw, -halfH);
  shape.lineTo(halfTw, -halfH);
  root(shape, halfTw + r, halfH - tf - r, r, 180, 90, halfTw, halfH - tf);
  shape.lineTo(halfB, halfH - tf);
  shape.lineTo(halfB, halfH);
  shape.lineTo(-halfB, halfH);
  shape.lineTo(-halfB, halfH - tf);
  root(shape, -halfTw - r, halfH - tf - r, r, 90, 0, -halfTw, halfH - tf);
  shape.closePath();

  return shape;
}

/** A spandrel beam: a web of width `tw` flush with one edge of a flange `tf` deep, the outline `canonical.ts` resolves. */
export function createInvLShape(h: number, b: number, tw: number, tf: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(tw, 0);
  s.lineTo(tw, h - tf);
  s.lineTo(b, h - tf);
  s.lineTo(b, h);
  s.lineTo(0, h);
  s.closePath();
  return s;
}

type Ring = ReadonlyArray<readonly [number, number]>;

function insideRing(pt: readonly [number, number], poly: Ring): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, zi] = poly[i]!, [yj, zj] = poly[j]!;
    if ((zi > pt[1]) !== (zj > pt[1]) && pt[0] < ((yj - yi) * (pt[1] - zi)) / (zj - zi) + yi) c = !c;
  }
  return c;
}

/** Each solid outline with only the holes inside it: earcut bridges a hole lying outside its outline into garbage triangles. */
function ringsToShapes(solids: readonly Ring[], holes: readonly Ring[]): THREE.Shape[] {
  return solids.filter((p) => p.length >= 3).map((solid) => {
    const s = new THREE.Shape(solid.map(([y, z]) => new THREE.Vector2(y, z)));
    for (const h of holes) {
      if (h.length >= 3 && insideRing(h[0]!, solid)) s.holes.push(new THREE.Path(h.map(([y, z]) => new THREE.Vector2(y, z))));
    }
    return s;
  });
}

/**
 * Every closed outline this section is made of, for the extruded 3-D view, in the section's own
 * unrotated frame about its centroid (the mesh applies `rotation` and the member's roll). Empty
 * only for a section with no geometry to draw, which the viewer then draws as a line.
 *
 * In order: a catalogue assembly's outline, the canonical outline the analysis integrates, and
 * the outline of the section's own `shape` and dimensions. The last is what remains when the
 * engine has not resolved the section (still loading, the feature off, a properties-only family).
 */
export function createSectionShapes(sec: Section): THREE.Shape[] {
  const assembly = sec.composition ? assemblyShapes(sec.composition) : [];
  if (assembly.length > 0) return assembly;
  const canonical = canonicalShapes(sec);
  if (canonical.length > 0) return canonical;
  if (!sec.shape && (sec.drawn || sec.composition)) return [];
  if (sec.polygon && sec.polygon.length >= 3) return aboutCentroid(ringsToShapes([sec.polygon], sec.holes ?? []));
  const single = createSectionShape(sec);
  return single ? aboutCentroid([single]) : [];
}

function assemblyShapes(composition: NonNullable<Section['composition']>): THREE.Shape[] {
  const arrangement = composition.arrangement as BuiltUpArrangement;
  const outline = buildSectionOutline({ profileName: composition.profileName, arrangement, gapMm: composition.gapMm, tiltDeg: composition.tiltDeg, rotationDeg: 0 });
  if (!outline.unavailable && outline.polygons.length > 0) {
    return ringsToShapes(
      outline.polygons.filter((p) => !p.isVoid).map((p) => p.vertices),
      outline.polygons.filter((p) => p.isVoid).map((p) => p.vertices),
    );
  }
  return outline.unavailable === 'noGeometry' ? platedAssembly(composition.profileName, arrangement, composition.gapMm, composition.tiltDeg) : [];
}

/**
 * An assembly of a profile the engine has no outline for (a properties-only family): each copy
 * drawn from the profile's published plates, placed where `composeBuiltUp` places it.
 */
function platedAssembly(profileName: string, arrangement: BuiltUpArrangement, gapMm: number, tiltDeg = 0): THREE.Shape[] {
  const resolved = resolveProfile(profileName);
  const profile = findProfile(profileName);
  const spec = ARRANGEMENTS[arrangement];
  if (!resolved || !profile || !spec || canCompose(resolved, arrangement)) return [];
  const mm = (v: number | undefined) => (v == null ? undefined : v / 1000);
  const part = createSectionShape({
    id: -1, name: profile.name, a: profile.a * 1e-4, iz: profile.iz * 1e-8, shape: familyToShape(profile.family),
    h: mm(profile.h), b: mm(profile.b), tw: mm(profile.tw), tf: mm(profile.tf), t: mm(profile.t),
  });
  if (!part) return [];
  const [own] = aboutCentroid([part]);
  if (!own) return [];
  const places = spec.place(resolved.profile.extent, Math.max(0, gapMm) / 1000, (tiltDeg * Math.PI) / 180);
  const yBar = places.reduce((t, p) => t + p.dy, 0) / places.length;
  const zBar = places.reduce((t, p) => t + p.dz, 0) / places.length;
  const { shape, holes } = own.extractPoints(OUTLINE_CURVE_SEGMENTS);
  return places.map((place) => {
    const c = Math.cos(place.turn ?? 0), s = Math.sin(place.turn ?? 0);
    const at = (ring: THREE.Vector2[]) => ring.map((v) => {
      const y = place.mirrorY ? -v.x : v.x, z = place.mirrorZ ? -v.y : v.y;
      return [y * c - z * s + place.dy - yBar, y * s + z * c + place.dz - zBar] as [number, number];
    });
    return ringsToShapes([at(shape)], holes.map(at))[0]!;
  });
}

/** The section's canonical outline as shapes, each solid with the holes inside it. */
export function canonicalShapes(sec: Section): THREE.Shape[] {
  const state = sec.canonical;
  if (!state || state.kind !== 'geometry-backed') return [];
  const g = drawingGeometry(state);
  return ringsToShapes(g.solids, g.holes);
}

/** Outline points as the extrusion samples them. */
export const OUTLINE_CURVE_SEGMENTS = 24;

/** Area and centroid of shapes, holes subtracted, as the extrusion would sample them. */
export function shapesAreaCentroid(shapes: readonly THREE.Shape[]): { area: number; y: number; z: number } {
  let area = 0, sy = 0, sz = 0;
  const add = (ring: THREE.Vector2[], sign: number) => {
    let a = 0, cy = 0, cz = 0;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i]!, q = ring[(i + 1) % ring.length]!;
      const c = p.x * q.y - q.x * p.y;
      a += c; cy += (p.x + q.x) * c; cz += (p.y + q.y) * c;
    }
    if (a === 0) return;
    const signed = (Math.abs(a) / 2) * sign;
    area += signed; sy += signed * (cy / (3 * a)); sz += signed * (cz / (3 * a));
  };
  for (const s of shapes) {
    const { shape, holes } = s.extractPoints(OUTLINE_CURVE_SEGMENTS);
    add(shape, 1);
    for (const h of holes) add(h, -1);
  }
  return area > 0 ? { area, y: sy / area, z: sz / area } : { area: 0, y: 0, z: 0 };
}

/** The shapes moved so their centroid is the origin: the member's axis runs through the centroid, as the analysis has it. */
function aboutCentroid(shapes: THREE.Shape[]): THREE.Shape[] {
  const c = shapesAreaCentroid(shapes);
  if (c.area <= 0) return [];
  const size = Math.max(...shapes.flatMap((s) => s.getPoints().map((p) => Math.max(Math.abs(p.x), Math.abs(p.y)))));
  if (Math.hypot(c.y, c.z) <= 1e-9 * Math.max(size, 1)) return shapes;
  const move = (pts: THREE.Vector2[]) => pts.map((p) => new THREE.Vector2(p.x - c.y, p.y - c.z));
  return shapes.map((s) => {
    const { shape, holes } = s.extractPoints(OUTLINE_CURVE_SEGMENTS);
    const out = new THREE.Shape(move(shape));
    for (const h of holes) out.holes.push(new THREE.Path(move(h)));
    return out;
  });
}

/**
 * The radii a section is drawn with: a rolled catalogue profile's root radius, a cold-formed
 * tube's bends. None for a section declared welded, one whose numbers are declared, or one whose
 * sizes are not the catalogue's of its name. Kept per section, as every member drawn asks.
 */
const radii = new Map<string, FeSectionMake>();
export function radiiOf(sec: Section): FeSectionMake {
  if (sec.declared || sec.fabrication === 'welded' || !sec.name) return {};
  const key = `${sec.name}|${sec.h}|${sec.b}|${sec.fabrication ?? ''}`;
  const known = radii.get(key);
  if (known) return known;
  const p = profileByName(sec.name);
  const same = !!p && Math.abs(p.h * 1e-3 - (sec.h ?? 0)) < 1e-6 && Math.abs(p.b * 1e-3 - (sec.b ?? 0)) < 1e-6;
  const made = same ? makeOf(p!) : {};
  radii.set(key, made);
  return made;
}

export function createSectionShape(sec: Section): THREE.Shape | null {
  const shape = sec.shape;
  const { r: rolled = 0, bend = 0 } = radiiOf(sec);
  const fits = (radius: number, limit: number) => (radius > 0 && radius < limit ? radius : 0);
  const h = sec.h ?? 0;
  const b = sec.b ?? 0;
  const tw = sec.tw ?? 0;
  const tf = sec.tf ?? 0;
  const t = sec.t ?? 0;
  const tl = sec.tl ?? 0;

  if (!shape && h <= 0 && b <= 0) return null;
  /*
   * No shape and a single dimension: a round bar of that diameter. A tie or a rod is entered
   * that way ("Ø16" with h = 16 mm), and it fell to the cylinder every unknown section gets,
   * 12 cm across, so the shed's 116 ties looked like the heaviest members in it. An area alone
   * still draws nothing: that is a guess, and the viewer does not make one.
   */
  if (!shape && !(h > 0 && b > 0)) {
    const d = h > 0 ? h : b;
    return createCHSShape(d / 2, d / 2);
  }

  /** A wall thickness `x` from the section's area, where `area(x)` rises with it; the fixed proportion when there is no area to honour. */
  const wall = (area: (x: number) => number, max: number, proportion: number): number => {
    const target = sec.a;
    if (!(target > 0) || !(max > 0) || area(max) <= target) return proportion;
    let lo = 0, hi = max;
    for (let k = 0; k < 60; k++) {
      const mid = (lo + hi) / 2;
      if (area(mid) < target) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const FLANGE_TO_WEB = 1.6;
  if (!(h > 0 && b > 0) && shape !== 'CHS') return null;

  switch (shape) {
    case 'I':
    case 'H':
    case 'U': {
      let web = tw, fl = tf;
      if (!(web > 0 && fl > 0)) {
        const x = wall((x) => 2 * b * FLANGE_TO_WEB * x + (h - 2 * FLANGE_TO_WEB * x) * x, Math.min(h / (2 * FLANGE_TO_WEB), b) * 0.999, h * 0.05);
        web = web > 0 ? web : x;
        fl = fl > 0 ? fl : FLANGE_TO_WEB * x;
      }
      const round = tw > 0 && tf > 0 ? rolled : 0;
      return shape === 'U'
        ? createUShape(h, b, web, fl, fits(round, Math.min(b - web, (h - 2 * fl) / 2)))
        : createIShape(h, b, web, fl, fits(round, Math.min((b - web) / 2, (h - 2 * fl) / 2)));
    }

    case 'RHS':
      if (t > 0) return createRHSShape(h, b, t, fits(bend, Math.min(h, b) / 2 - t));
      return createRHSShape(h, b, wall((x) => 2 * x * (b + h) - 4 * x * x, Math.min(h, b) / 2 * 0.999, Math.min(h, b) * 0.1));

    case 'CHS': {
      const radius = h > 0 ? h / 2 : b / 2;
      if (!(radius > 0)) return null;
      if (t > 0) return createCHSShape(radius, t);
      if (isSolidCircle({ ...sec, h: 2 * radius })) return createCHSShape(radius, radius);
      return createCHSShape(radius, wall((x) => Math.PI * (radius ** 2 - (radius - x) ** 2), radius * 0.999, radius * 0.1));
    }

    case 'rect':
    case 'generic':
      return createRectShape(h, b);

    case 'L':
      if (t > 0) return createLShape(h, b, t, fits(rolled, Math.min(h, b) - t));
      return createLShape(h, b, wall((x) => x * (b + h - x), Math.min(h, b) * 0.999, Math.min(h, b) * 0.1));

    case 'T':
    case 'invL': {
      let web = tw, fl = tf;
      if (!(web > 0 && fl > 0)) {
        const x = wall((x) => b * FLANGE_TO_WEB * x + (h - FLANGE_TO_WEB * x) * x, Math.min(h / FLANGE_TO_WEB, b) * 0.999, h * 0.05);
        web = web > 0 ? web : x;
        fl = fl > 0 ? fl : FLANGE_TO_WEB * x;
      }
      return shape === 'T' ? createTShape(h, b, web, fl, tw > 0 && tf > 0 ? fits(rolled, Math.min((b - web) / 2, h - fl)) : 0) : createInvLShape(h, b, web, fl);
    }

    case 'C': {
      // Lipped (cold-formed) channel. Section model: t = lip length (c), tl = lip thickness.
      if (h > 0 && b > 0) {
        const web = tw > 0 ? tw : h * 0.04;
        const fl = tf > 0 ? tf : h * 0.04;
        const lip = t > 0 ? t : Math.min(h, b) * 0.2;
        const lipT = tl > 0 ? tl : fl;
        return createCShape(h, b, web, fl, lip, lipT);
      }
      return null;
    }

    case 'Z': {
      // Lipped (cold-formed) zed. Section model matches the channel's: t = lip length (c),
      // tl = lip thickness. See `createZShape` on the origin and the degenerate guards.
      if (h > 0 && b > 0) {
        const web = tw > 0 ? tw : h * 0.04;
        const fl = tf > 0 ? tf : h * 0.04;
        const lip = t > 0 ? t : Math.min(h, b) * 0.2;
        const lipT = tl > 0 ? tl : fl;
        return createZShape(h, b, web, fl, lip, lipT);
      }
      return null;
    }

    default:
      return null;
  }
}
