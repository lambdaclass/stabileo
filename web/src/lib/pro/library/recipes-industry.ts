import { FrameBuilder } from './frame-builder';
import { translation } from '../../model/edit/affine';
import type { RecipeModel, RecipeOptions } from './recipes';

type P = [number, number, number];
const HERE = [translation([0, 0, 0])];

function palletRack(o: RecipeOptions): RecipeModel {
  const b = new FrameBuilder();
  const D = b.loadCase('D', o.names.dead), L = b.loadCase('L', o.names.pallets ?? 'L');
  const bay = 2.7, frames = 6, depth = 1.1, levels = [1.5, 3, 4.5, 6], top = 6.5, pallet = 10;
  const xs = Array.from({ length: frames }, (_, i) => +(i * bay).toFixed(3));
  const zs = [0, 0.75, ...levels.flatMap((z) => [z, z + 0.75]).filter((z) => z < top), top].sort((a, c) => a - c);
  const heights = [...new Set(zs)];
  for (const x of xs) {
    for (const y of [0, depth]) { b.support([x, y, 0], 'pinned'); b.run(heights.map((z): P => [x, y, z]), 'column'); }
    for (let k = 1; k < heights.length; k++) {
      const [z0, z1] = [heights[k - 1]!, heights[k]!];
      b.member(k % 2 ? [x, 0, z0] : [x, depth, z0], k % 2 ? [x, depth, z1] : [x, 0, z1], 'bracing', true);
    }
    for (const z of [heights[1]!, top]) b.member([x, 0, z], [x, depth, z], 'bracing', true);
  }
  for (const z of levels) for (const y of [0, depth]) for (let i = 1; i < xs.length; i++) {
    const m = b.member([xs[i - 1]!, y, z], [xs[i]!, y, z], 'beam');
    b.line(m, L, { z: -(2 * pallet) / bay / 2 });
    b.line(m, D, { z: -0.05 });
  }
  return [{ fragment: b.fragment({ column: 'Pentaka C 100x50x15x2', beam: 'RHS 100x40x2.5', bracing: 'L 30x30x3' }), at: HERE }];
}

function cantileverRack(o: RecipeOptions): RecipeModel {
  const b = new FrameBuilder();
  b.loadCase('D', o.names.dead);
  const L = b.loadCase('L', o.names.stored ?? 'L');
  const xs = [0, 1.5, 3, 4.5], levels = [1.2, 2.4, 3.6, 4.8], arm = 1.2, base = 1.2;
  for (const x of xs) {
    for (const y of [-base / 2, base / 2]) b.support([x, y, 0], 'fixed');
    b.member([x, -base / 2, 0], [x, 0, 0], 'beam'); b.member([x, 0, 0], [x, base / 2, 0], 'beam');
    b.run([[x, 0, 0], ...levels.map((z): P => [x, 0, z]), [x, 0, 5.4]], 'column');
    for (const z of levels) for (const side of [-1, 1]) {
      const m = b.member([x, 0, z], [x, side * arm, z + 0.05], 'rafter');
      b.line(m, L, { z: -8 });
    }
  }
  for (let i = 1; i < xs.length; i++) {
    b.run([[xs[i - 1]!, 0, 2.4], [xs[i]!, 0, 2.4]], 'purlin'); b.run([[xs[i - 1]!, 0, 5.4], [xs[i]!, 0, 5.4]], 'purlin');
    if (i === 2) { b.member([xs[1]!, 0, 0], [xs[2]!, 0, 2.4], 'bracing', true); b.member([xs[2]!, 0, 0], [xs[1]!, 0, 2.4], 'bracing', true); b.member([xs[1]!, 0, 2.4], [xs[2]!, 0, 5.4], 'bracing', true); b.member([xs[2]!, 0, 2.4], [xs[1]!, 0, 5.4], 'bracing', true); }
  }
  return [{ fragment: b.fragment({ column: 'IPE 300', beam: 'IPE 300', rafter: 'IPE 160', purlin: 'UPN 120', bracing: 'L 64x64x6.4' }), at: HERE }];
}

function equipmentPlatform(o: RecipeOptions): RecipeModel {
  const b = new FrameBuilder();
  const D = b.loadCase('D', o.names.dead), L = b.loadCase('L', o.names.live ?? 'L');
  const xs = [0, 4, 8], ys = [0, 6], zs = [0, 3.5, 7];
  for (const x of xs) for (const y of ys) { b.support([x, y, 0], 'fixed'); b.run(zs.map((z): P => [x, y, z]), 'column'); }
  for (const z of zs.slice(1)) {
    for (const y of [0, 3, 6]) { const ms = b.run(xs.map((x): P => [x, y, z]), 'beam'); for (const m of ms) { b.line(m, L, { z: -5 * (y === 3 ? 3 : 1.5) }); b.line(m, D, { z: -0.5 * (y === 3 ? 3 : 1.5) }); } }
    for (const x of xs) b.run([[x, 0, z], [x, 3, z], [x, 6, z]], 'beam');
  }
  for (const [x0, x1] of [[0, 4], [4, 8]] as const) for (const y of ys) for (let k = 1; k < zs.length; k++) {
    b.member([x0, y, zs[k - 1]!], [x1, y, zs[k]!], 'bracing', true); b.member([x1, y, zs[k - 1]!], [x0, y, zs[k]!], 'bracing', true);
  }
  for (const x of [0, 8]) for (let k = 1; k < zs.length; k++) { b.member([x, 0, zs[k - 1]!], [x, 6, zs[k]!], 'bracing', true); b.member([x, 6, zs[k - 1]!], [x, 0, zs[k]!], 'bracing', true); }
  b.nodal([4, 3, 7], D, { z: -40 }); b.nodal([4, 3, 3.5], D, { z: -15 }); b.nodal([0, 3, 3.5], D, { z: -15 });
  return [{ fragment: b.fragment({ column: 'HEB 200', beam: 'IPE 300', bracing: 'L 64x64x6.4' }), at: HERE }];
}

function transferTower(o: RecipeOptions): RecipeModel {
  const b = new FrameBuilder();
  const D = b.loadCase('D', o.names.dead), L = b.loadCase('L', o.names.live ?? 'L');
  const s = [0, 6], zs = [0, 4, 8, 12, 16];
  for (const x of s) for (const y of s) { b.support([x, y, 0], 'fixed'); b.run(zs.map((z): P => [x, y, z]), 'column'); }
  for (const z of zs.slice(1)) {
    for (const y of [0, 3, 6]) { const ms = b.run([[0, y, z], [3, y, z], [6, y, z]], 'beam'); for (const m of ms) { b.line(m, L, { z: -5 * (y === 3 ? 3 : 1.5) }); b.line(m, D, { z: -0.5 * (y === 3 ? 3 : 1.5) }); } }
    for (const x of s) b.run([[x, 0, z], [x, 3, z], [x, 6, z]], 'beam');
  }
  for (let k = 1; k < zs.length; k++) {
    const [z0, z1] = [zs[k - 1]!, zs[k]!];
    for (const y of s) { b.member([0, y, z0], [6, y, z1], 'bracing', true); b.member([6, y, z0], [0, y, z1], 'bracing', true); }
    for (const x of s) { b.member([x, 0, z0], [x, 6, z1], 'bracing', true); b.member([x, 6, z0], [x, 0, z1], 'bracing', true); }
  }
  for (const [z, f] of [[16, 60], [12, 60], [8, 30]] as const) b.nodal([3, 3, z], D, { z: -f });
  return [{ fragment: b.fragment({ column: 'HEB 260', beam: 'IPE 330', bracing: 'L 76x76x6.4' }), at: HERE }];
}

export const INDUSTRY_RECIPES: Record<string, (o: RecipeOptions) => RecipeModel | null> = {
  'pro-pallet-rack': palletRack,
  'pro-cantilever-rack': cantileverRack,
  'pro-equipment-platform': equipmentPlatform,
  'pro-transfer-tower': transferTower,
};
