import { FrameBuilder } from './frame-builder';
import { translation } from '../../model/edit/affine';
import { G_RIGID, latticeTowerCf, solidSignCaseC, solidSignCf, velocityPressure } from '../../codes/cirsoc102/wind';
import type { RecipeModel, RecipeOptions } from './recipes';

type P = [number, number, number];
const HERE = [translation([0, 0, 0])];
const SITE = { basicSpeed: 45, exposure: 'C', siteAltitudeM: 0, kzt: 1, kztSurveyed: true, structureKind: 'building', rigid: true, roofSlopeDeg: 0, enclosure: 'open', L: 10, B: 10 } as const;
const qz = (z: number) => velocityPressure(z, { ...SITE, meanRoofHeight: z }) / 1000;
const range = (from: number, to: number, step: number) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, k) => +(from + k * step).toFixed(6));

interface Panel { x0: number; x1: number; z0: number; z1: number; y: number; step: number; back?: number }
export interface Cases { D: number; A: number; B: number; C: number }

function cases(b: FrameBuilder, o: RecipeOptions, caseC = true): Cases {
  const w = o.names.wind ?? 'W';
  return { D: b.loadCase('D', o.names.dead), A: b.loadCase('W', `${w} A`), B: b.loadCase('W', `${w} B`), C: caseC ? b.loadCase('W', `${w} C`) : 0 };
}

/**
 * A sign panel in the plane y = `y`: posts every `step` and rails at its bottom, middle and top, with
 * its weight and its wind normal to the face (+y) as Figura 4.4-1 gives it. Case A puts the force at
 * the centre; case B the same force 0,2 B toward the windward edge, carried evenly by the windward
 * 60 % of the face; case C by regions from the windward edge when B/s ≥ 2. A `back` plane of rails,
 * struts and plan diagonals makes each rail level a horizontal truss that carries the face to its supports.
 */
function panel(b: FrameBuilder, c: Cases, p: Panel, dead: number) {
  const xs = range(p.x0, p.x1, p.step), zs = [p.z0, (p.z0 + p.z1) / 2, p.z1];
  for (const z of zs) b.run(xs.map((x): P => [x, p.y, z]), 'beam');
  if (p.back !== undefined) for (const z of zs) {
    b.run(xs.map((x): P => [x, p.back!, z]), 'beam');
    xs.forEach((x, k) => {
      b.member([x, p.back!, z], [x, p.y, z], 'post');
      if (k) b.member(k % 2 ? [xs[k - 1]!, p.back!, z] : [xs[k - 1]!, p.y, z], k % 2 ? [x, p.y, z] : [x, p.back!, z], 'diagonal', true);
    });
  }
  const B = p.x1 - p.x0, s = p.z1 - p.z0, q = qz(p.z1) * G_RIGID, cf = solidSignCf(s / p.z1, B / s).cf, from = p.x0 + 0.4 * B;
  for (const x of xs) {
    const lo = Math.max(x - p.step / 2, p.x0), hi = Math.min(x + p.step / 2, p.x1), width = hi - lo;
    const regionCf = solidSignCaseC(s / p.z1, B / s, (p.x1 - x) / s)?.cf ?? cf;
    for (const m of b.run(zs.map((z): P => [x, p.y, z]), 'column')) {
      b.line(m, c.A, { y: q * cf * width });
      b.line(m, c.B, { y: (q * cf * Math.max(0, hi - Math.max(lo, from))) / 0.6 });
      if (c.C) b.line(m, c.C, { y: q * regionCf * width });
    }
    b.nodal([x, p.y, p.z1], c.D, { z: -dead * width * s });
  }
}

/**
 * A square X-braced lattice tower on fixed legs at the corners of the `width` square from (x0, y0),
 * from `z0` to `z1`, and its own wind along +y as Figura 4.5-3 gives it, from the solidity of a face.
 */
export function latticeTower(b: FrameBuilder, c: Cases, x0: number, y0: number, width: number, z0: number, z1: number, panelH: number, leg: number, brace: number) {
  const zs = range(z0, z1, panelH);
  const corners: Array<[number, number]> = [[x0, y0], [x0 + width, y0], [x0 + width, y0 + width], [x0, y0 + width]];
  const legs = corners.map(([x, y]) => { b.support([x, y, z0], 'fixed'); return b.run(zs.map((z): P => [x, y, z]), 'column'); });
  for (let k = 0; k < 4; k++) {
    const [ax, ay] = corners[k]!, [bx, by] = corners[(k + 1) % 4]!;
    for (let j = 1; j < zs.length; j++) {
      b.member([ax, ay, zs[j - 1]!], [bx, by, zs[j]!], 'bracing', true);
      b.member([bx, by, zs[j - 1]!], [ax, ay, zs[j]!], 'bracing', true);
    }
  }
  for (const z of zs.slice(1)) b.run([...corners, corners[0]!].map(([x, y]): P => [x, y, z]), 'bracing', true);
  const eps = (2 * leg * panelH + 2 * brace * Math.hypot(width, panelH) + brace * width) / (width * panelH);
  const cf = latticeTowerCf(eps, 'square').cf;
  for (const seg of legs) seg.forEach((m, j) => { const z = (zs[j]! + zs[j + 1]!) / 2; for (const id of [c.A, c.B, c.C].filter(Boolean)) b.line(m, id, { y: (qz(z) * G_RIGID * cf * eps * width) / 4 }); });
}

/** A monopole billboard: a 12 × 4 m sign on arms off one fixed tube. */
function monopole(o: RecipeOptions): RecipeModel {
  const b = new FrameBuilder(), c = cases(b, o);
  b.support([0, 0, 0], 'fixed');
  b.run([[0, 0, 0], [0, 0, 12], [0, 0, 14], [0, 0, 16]], 'chord');
  panel(b, c, { x0: -6, x1: 6, z0: 12, z1: 16, y: 1, step: 2, back: 0 }, 0.5);
  return [{ fragment: b.fragment({ chord: 'CHS 914.4x15.87', post: 'CHS 88.9x4', diagonal: 'CHS 88.9x4', column: 'CHS 101.6x4', beam: 'CHS 168.3x6.35' }), at: HERE }];
}

/** A flag sign: a 3 × 2 m sign between two arms off a fixed post. */
function flag(o: RecipeOptions): RecipeModel {
  const b = new FrameBuilder(), c = cases(b, o, false);
  b.support([0, 0, 0], 'fixed');
  b.run([[0, 0, 0], [0, 0, 3.5], [0, 0, 5.5], [0, 0, 6]], 'chord');
  for (const z of [3.5, 5.5]) b.member([0, 0, z], [0.5, 0, z], 'post');
  panel(b, c, { x0: 0.5, x1: 3.5, z0: 3.5, z1: 5.5, y: 0, step: 1 }, 0.3);
  return [{ fragment: b.fragment({ chord: 'CHS 273x11.1', post: 'CHS 168.3x6.35', column: 'CHS 88.9x4', beam: 'CHS 168.3x6.35' }), at: HERE }];
}

/** A spectacular billboard: a 20 × 4 m sign on two square lattice towers 4 m wide. */
function twoTowers(o: RecipeOptions): RecipeModel {
  const b = new FrameBuilder(), c = cases(b, o);
  panel(b, c, { x0: -10, x1: 10, z0: 20, z1: 24, y: 3, step: 2, back: 2 }, 0.5);
  for (const x0 of [-8, 4]) latticeTower(b, c, x0, -2, 4, 0, 24, 2, 0.102, 0.064);
  return [{ fragment: b.fragment({ column: 'L 102x102x9.5', bracing: 'L 64x64x6.4', post: 'CHS 88.9x4', diagonal: 'CHS 88.9x4', beam: 'CHS 168.3x6.35' }), at: HERE }];
}

/** A highway sign gantry: a 30 m square box truss on two lattice columns, carrying two signs. */
function gantry(o: RecipeOptions): RecipeModel {
  const b = new FrameBuilder(), c = cases(b, o);
  const span = 30, z = 7.2, w = 1.2, xs = range(w, span - w, w);
  for (const y of [0, w]) for (const zz of [z, z + w]) b.run(xs.map((x): P => [x, y, zz]), 'chord');
  xs.forEach((x, k) => {
    if (k > 0 && k < xs.length - 1) {
      b.member([x, 0, z], [x, w, z], 'post', true); b.member([x, 0, z + w], [x, w, z + w], 'post', true);
      b.member([x, 0, z], [x, 0, z + w], 'post', true); b.member([x, w, z], [x, w, z + w], 'post', true);
    }
    if (!k) return;
    for (const y of [0, w]) b.member([xs[k - 1]!, y, z], [x, y, z + w], 'diagonal', true);
    for (const zz of [z, z + w]) b.member([xs[k - 1]!, 0, zz], [x, w, zz], 'diagonal', true);
  });
  for (const [x0, x1] of [[6, 10.8], [19.2, 24]] as const) {
    panel(b, c, { x0, x1, z0: 6, z1: 8.4, y: -0.3, step: 1.2 }, 0.4);
    for (const x of range(x0, x1, 1.2)) for (const zz of [z, z + w]) b.member([x, -0.3, zz], [x, 0, zz], 'post');
  }
  for (const x0 of [0, span - w]) latticeTower(b, c, x0, 0, w, 0, z + w, 1.2, 0.089, 0.051);
  return [{ fragment: b.fragment({ chord: 'L 89x89x7.9', post: 'L 64x64x6.4', diagonal: 'L 64x64x6.4', column: 'L 102x102x9.5', bracing: 'L 51x51x6.4', beam: 'UPN 100' }), at: HERE }];
}

export const SIGN_RECIPES: Record<string, (o: RecipeOptions) => RecipeModel | null> = {
  'pro-billboard-monopole': monopole,
  'pro-sign-flag': flag,
  'pro-billboard-two-towers': twoTowers,
  'pro-sign-gantry': gantry,
};
