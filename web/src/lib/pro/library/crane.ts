import { FrameBuilder } from './frame-builder';
import { translation } from '../../model/edit/affine';
import { G_RIGID, latticeTowerCf, velocityPressure } from '../../codes/cirsoc102/wind';
import type { RecipeModel, RecipeOptions } from './recipes';

type P = [number, number, number];
const SITE = { basicSpeed: 45, exposure: 'C', siteAltitudeM: 0, kzt: 1, kztSurveyed: true, structureKind: 'building', rigid: true, roofSlopeDeg: 0, enclosure: 'open', L: 10, B: 10 } as const;
const qz = (z: number) => velocityPressure(z, { ...SITE, meanRoofHeight: z }) / 1000;
const range = (from: number, to: number, step: number) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, k) => +(from + k * step).toFixed(6));

/**
 * A top-slewing tower crane: a square lattice mast fixed at its foot, a triangular lattice jib and a
 * counter-jib at its head with the counterweight, both hung by tie bars from a braced cat head. Hook loads at
 * the tip and near the mast as a load chart gives them, and CIRSOC 102 wind (Figura 4.5-3) on the
 * mast along the jib, the way the crane stands out of service with its slewing brake released.
 */
export function towerCrane(o: RecipeOptions): RecipeModel {
  const b = new FrameBuilder();
  const D = b.loadCase('D', o.names.dead);
  const tip = b.loadCase('L', `${o.names.crane ?? 'L'} 50 m`, 'hook'), near = b.loadCase('L', `${o.names.crane ?? 'L'} 15 m`, 'hook');
  const W = b.loadCase('W', o.names.wind ?? 'W');
  const H = 40, a = 2, panel = 2, jib = 50, counter = 14, depth = 1.6, apex = 10;
  const zs = range(0, H, panel), half = a / 2;
  const corners: Array<[number, number]> = [[-half, -half], [half, -half], [half, half], [-half, half]];
  const legs = corners.map(([x, y]) => { b.support([x, y, 0], 'fixed'); return b.run(zs.map((z): P => [x, y, z]), 'column'); });
  for (let k = 0; k < 4; k++) {
    const [ax, ay] = corners[k]!, [bx, by] = corners[(k + 1) % 4]!;
    for (let j = 1; j < zs.length; j++) b.member(j % 2 ? [ax, ay, zs[j - 1]!] : [bx, by, zs[j - 1]!], j % 2 ? [bx, by, zs[j]!] : [ax, ay, zs[j]!], 'bracing', true);
  }
  for (const z of zs.slice(1)) b.run([...corners, corners[0]!].map(([x, y]): P => [x, y, z]), 'bracing', true);
  const eps = (2 * 0.2 * panel + 0.0889 * Math.hypot(a, panel) + 0.0889 * a) / (a * panel);
  const cf = latticeTowerCf(eps, 'square').cf;
  for (const seg of legs) seg.forEach((m, j) => b.line(m, W, { x: (qz((zs[j]! + zs[j + 1]!) / 2) * G_RIGID * cf * eps * a) / 4 }));

  const jx = range(half, half + jib, panel), cx = range(-half - counter, -half, panel);
  const chord = (x: number, side: number): P => [x, side * half, H];
  const topChord = (x: number): P => [x, 0, H + depth];
  for (const side of [-1, 1]) b.run(jx.map((x) => chord(x, side)), 'chord');
  b.run(jx.map(topChord), 'chord');
  jx.forEach((x, k) => {
    if (k) b.member(chord(x, -1), chord(x, 1), 'post', true);
    for (const side of [-1, 1]) b.member(chord(x, side), topChord(x), 'post', k > 0);
    if (k) { for (const side of [-1, 1]) b.member(chord(jx[k - 1]!, side), topChord(x), 'diagonal', true); b.member(chord(jx[k - 1]!, -1), chord(x, 1), 'diagonal', true); }
  });
  for (const side of [-1, 1]) b.run(cx.map((x): P => [x, side * half, H]), 'beam');
  cx.forEach((x, k) => { if (k < cx.length - 1) b.member([x, -half, H], [x, half, H], 'post', true); if (k) b.member([cx[k - 1]!, -half, H], [x, half, H], 'diagonal', true); });
  const peak: P = [0, 0, H + apex];
  const mid = (x: number, y: number): P => [x / 2, y / 2, H + apex / 2];
  for (const [x, y] of corners) b.run([[x, y, H], mid(x, y), peak], 'column');
  b.run([...corners, corners[0]!].map(([x, y]) => mid(x, y)), 'bracing', true);
  for (let k = 0; k < 4; k++) {
    const [ax, ay] = corners[k]!, [bx, by] = corners[(k + 1) % 4]!;
    b.member([ax, ay, H], mid(bx, by), 'bracing', true); b.member([bx, by, H], mid(ax, ay), 'bracing', true);
  }
  const nearest = (at: number) => jx.reduce((p, c) => (Math.abs(c - at) < Math.abs(p - at) ? c : p));
  for (const at of [18, 38]) b.member(peak, topChord(nearest(at)), 'rafter', true);
  for (const side of [-1, 1]) b.member(peak, [cx[0]!, side * half, H], 'rafter', true);

  jx.forEach((x) => { for (const side of [-1, 1]) b.nodal(chord(x, side), D, { z: -0.25 * panel }); });
  for (const side of [-1, 1]) for (const x of cx.slice(0, 3)) b.nodal([x, side * half, H], D, { z: -120 / 6 });
  const hook = (id: number, at: number, kN: number) => { for (const side of [-1, 1]) b.nodal(chord(nearest(at), side), id, { z: -kN / 2 }); };
  hook(tip, half + jib, 13); hook(near, 15, 60);
  return [{ fragment: b.fragment({ column: 'SHS 200x200x12', bracing: 'CHS 88.9x4', chord: 'CHS 127x6.35', post: 'CHS 63.5x4', diagonal: 'CHS 63.5x4', beam: 'UPN 200', rafter: 'CHS 101.6x6.35' }), at: [translation([0, 0, 0])] }];
}
