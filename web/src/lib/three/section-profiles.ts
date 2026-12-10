// Section Profile Shapes for 3D Visualization
// Creates THREE.Shape objects for different section types,
// which can be extruded along element axes.

import * as THREE from 'three';
import type { Section } from '../store/model.svelte';
import { buildSectionOutline } from '../engine/generators/section-outline';
import type { BuiltUpArrangement } from '../engine/generators/built-up-section';
import { zedOutline } from '../profiles/cold-formed';
import { drawingGeometry } from '../section/drawing';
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

/**
 * Create a THREE.Shape for the given section profile.
 * Returns null if section data is insufficient (fallback to cylinder).
 */
/**
 * Every closed outline this section is made of, for the extruded 3-D view.
 *
 * ── Why a list and not a shape ──────────────────────────────────────
 *
 * Because a built-up member is several profiles at a spacing, and `createSectionShape`
 * cannot say that: it returns one outline, chosen by `sec.shape`. A generated section carries
 * no `shape` — deliberately, so the canonical resolver cannot rebuild one part's geometry and
 * overwrite the assembly's properties — and so it fell to the `default:` branch below, which
 * says "Default to I-shape". Measured: a double-channel box chord and a back-to-back angle
 * post BOTH rendered as a fabricated 13-point I-beam.
 *
 * When `sec.composition` is present the outline comes from the SAME placement table the
 * section's own properties came from, so the picture and the numbers describe one assembly.
 * It is also the accurate outline rather than an idealised one — root radii, flange taper and
 * all — because it is the geometry engine's own polygon set.
 *
 * Falls through to the single-shape path for every section that is not a generated assembly,
 * so nothing that renders correctly today changes.
 */
export function createSectionShapes(sec: Section): THREE.Shape[] {
  const composition = sec.composition;
  if (composition) {
    const outline = buildSectionOutline({
      profileName: composition.profileName,
      arrangement: composition.arrangement as BuiltUpArrangement,
      gapMm: composition.gapMm,
      ...(composition.tiltDeg !== undefined ? { tiltDeg: composition.tiltDeg } : {}),
      // The section's own rotation, if any. Element roll is applied to the mesh, not here.
      rotationDeg: sec.rotation ?? 0,
    });
    if (!outline.unavailable && outline.polygons.length > 0) {
      const solid = outline.polygons.filter((p) => !p.isVoid);
      const voids = outline.polygons.filter((p) => p.isVoid);
      const shapes = solid.map((p) => {
        const s = new THREE.Shape(p.vertices.map(([y, z]) => new THREE.Vector2(y, z)));
        /*
         * Voids are attached to EVERY solid outline rather than matched to their own part.
         * `CanonicalPolygon` does not say which outer ring a hole belongs to, and a hole that
         * lies outside a shape is ignored by the triangulator — so attaching all of them is
         * correct for the arrangements here, where each part is a translated copy of one
         * profile and its own void is the only one inside it.
         */
        for (const v of voids) {
          s.holes.push(new THREE.Path(v.vertices.map(([y, z]) => new THREE.Vector2(y, z))));
        }
        return s;
      });
      if (shapes.length > 0) return shapes;
    }
    // An assembly whose outline could not be built contributes no shapes here; the caller
    // (`create-element-mesh.ts`) then falls back to a plain cylinder rather than drawing
    // nothing. What this early return avoids is the other stand-in — a fabricated I-beam
    // where two angles belong.
    return [];
  }

  /*
   * A drawn section, one with no shape, and the inverted L take the canonical outline: the
   * polygons the analysis integrates, about the centroid the member's axis runs through. A
   * drawing has no shape unless it is a welded I or one profile, so it fell to the `default:`
   * branch below and every cover-plated, boxed or filled section rendered as a plain I.
   */
  if (sec.drawn || !sec.shape || sec.shape === 'invL') {
    const canonical = canonicalShapes(sec);
    if (canonical.length > 0) return canonical;
  }
  const single = createSectionShape(sec);
  return single ? [single] : [];
}

/** The section's canonical outline as shapes, each solid with the holes inside it. */
export function canonicalShapes(sec: Section): THREE.Shape[] {
  const state = sec.canonical;
  if (!state || state.kind !== 'geometry-backed') return [];
  const g = drawingGeometry(state);
  const inside = (pt: readonly [number, number], poly: ReadonlyArray<readonly [number, number]>) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [yi, zi] = poly[i]!, [yj, zj] = poly[j]!;
      if ((zi > pt[1]) !== (zj > pt[1]) && pt[0] < ((yj - yi) * (pt[1] - zi)) / (zj - zi) + yi) c = !c;
    }
    return c;
  };
  return g.solids.filter((p) => p.length >= 3).map((solid) => {
    const s = new THREE.Shape(solid.map(([y, z]) => new THREE.Vector2(y, z)));
    for (const h of g.holes) if (h.length >= 3 && inside(h[0]!, solid)) s.holes.push(new THREE.Path(h.map(([y, z]) => new THREE.Vector2(y, z))));
    return s;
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
  const fits = (limit: number) => (rolled > 0 && rolled < limit ? rolled : 0);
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

  switch (shape) {
    case 'I':
    case 'H':
      if (h > 0 && b > 0 && tw > 0 && tf > 0) {
        return createIShape(h, b, tw, tf, fits(Math.min((b - tw) / 2, (h - 2 * tf) / 2)));
      }
      // Estimate from h and b
      if (h > 0 && b > 0) {
        return createIShape(h, b, h * 0.05, h * 0.08);
      }
      return null;

    case 'RHS':
      if (h > 0 && b > 0 && t > 0) {
        return createRHSShape(h, b, t, bend > 0 && bend < Math.min(h, b) / 2 - t ? bend : 0);
      }
      if (h > 0 && b > 0) {
        return createRHSShape(h, b, Math.min(h, b) * 0.1);
      }
      return null;

    case 'CHS': {
      const radius = h > 0 ? h / 2 : b > 0 ? b / 2 : 0;
      if (radius > 0) {
        return createCHSShape(radius, t > 0 ? t : radius * 0.1);
      }
      return null;
    }

    case 'rect':
      if (h > 0 && b > 0) {
        return createRectShape(h, b);
      }
      return null;

    case 'U':
      if (h > 0 && b > 0 && tw > 0 && tf > 0) {
        return createUShape(h, b, tw, tf, fits(Math.min(b - tw, (h - 2 * tf) / 2)));
      }
      if (h > 0 && b > 0) {
        return createUShape(h, b, h * 0.05, h * 0.08);
      }
      return null;

    case 'L':
      if (h > 0 && b > 0 && t > 0) {
        return createLShape(h, b, t, fits(Math.min(h, b) - t));
      }
      if (h > 0 && b > 0) {
        return createLShape(h, b, Math.min(h, b) * 0.1);
      }
      return null;

    case 'T':
      if (h > 0 && b > 0 && tw > 0 && tf > 0) {
        return createTShape(h, b, tw, tf, fits(Math.min((b - tw) / 2, h - tf)));
      }
      if (h > 0 && b > 0) {
        return createTShape(h, b, h * 0.05, h * 0.08);
      }
      return null;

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

    case 'invL':
      // Inverted/unequal angle — render with the same L outline (orientation
      // difference is cosmetic; geometry is representative).
      if (h > 0 && b > 0) {
        return createLShape(h, b, t > 0 ? t : Math.min(h, b) * 0.1);
      }
      return null;

    case 'generic':
      // Try to make something from h and b
      if (h > 0 && b > 0) {
        return createRectShape(h, b);
      }
      return null;

    default:
      // No shape specified, try to use h/b
      if (h > 0 && b > 0) {
        // Default to I-shape if we have h and b
        return createIShape(h, b, h * 0.05, h * 0.08);
      }
      return null;
  }
}
