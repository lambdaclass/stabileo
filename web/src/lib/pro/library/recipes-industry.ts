import { FrameBuilder } from './frame-builder';
import { generateTruss, type TrussParams } from '../../engine/generators/truss-topology';
import { translation } from '../../model/edit/affine';
import { roofLiveLoad } from '../../codes/cirsoc101/roof-live';
import { G_RIGID, monoslopeFreeRoofCn, velocityPressure } from '../../codes/cirsoc102/wind';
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

interface PipeRack { levels: number[]; loads: number[]; bents: number; step: number; moduleBents: number }

function pipeRack(r: PipeRack) {
  return (o: RecipeOptions): RecipeModel => {
    const b = new FrameBuilder();
    b.loadCase('D', o.names.dead);
    const L = b.loadCase('L', o.names.pipes ?? 'L'), T = b.loadCase('T', o.names.friction ?? 'T');
    const width = 6, last = (r.bents - 1) * r.step;
    const ys = Array.from({ length: r.bents }, (_, i) => i * r.step);
    for (const y of ys) {
      for (const x of [0, width]) { b.support([x, y, 0], 'fixed'); b.run([[x, y, 0], ...r.levels.map((z): P => [x, y, z])], 'column'); }
      r.levels.forEach((z, k) => {
        const m = b.member([0, y, z], [width, y, z], 'beam');
        const q = r.loads[k]! * (y === 0 || y === last ? r.step / 2 : r.step);
        b.line(m, L, { z: -q });
        for (const x of [0, width]) b.nodal([x, y, z], T, { y: (0.1 * q * width) / 2 });
      });
    }
    for (let i = 1; i < ys.length; i++) for (const x of [0, width]) for (const z of r.levels) b.member([x, ys[i - 1]!, z], [x, ys[i]!, z], 'purlin');
    const braced = Array.from({ length: Math.floor((r.bents - 1) / r.moduleBents) }, (_, m) => m * r.moduleBents + Math.floor(r.moduleBents / 2));
    for (const i of braced) for (const x of [0, width]) {
      const zs = [0, ...r.levels];
      for (let k = 1; k < zs.length; k++) { b.member([x, ys[i]!, zs[k - 1]!], [x, ys[i + 1]!, zs[k]!], 'bracing', true); b.member([x, ys[i + 1]!, zs[k - 1]!], [x, ys[i]!, zs[k]!], 'bracing', true); }
    }
    return [{ fragment: b.fragment({ column: 'HEB 240', beam: 'IPE 270', purlin: 'IPE 200', bracing: 'L 76x76x6.4' }), at: HERE }];
  };
}

function pipeBridge(o: RecipeOptions): RecipeModel {
  const b = new FrameBuilder();
  b.loadCase('D', o.names.dead);
  const L = b.loadCase('L', o.names.pipes ?? 'L');
  const span = 30, panel = 3, depth = 3, width = 4, h = 8;
  const xs = Array.from({ length: span / panel + 1 }, (_, i) => i * panel);
  for (const y of [0, width]) {
    b.run(xs.map((x): P => [x, y, h]), 'chord');
    b.run(xs.map((x): P => [x, y, h + depth]), 'chord');
    xs.forEach((x, i) => {
      b.member([x, y, h], [x, y, h + depth], 'post');
      if (i) { const up = x <= span / 2; b.member(up ? [x, y, h] : [xs[i - 1]!, y, h], up ? [xs[i - 1]!, y, h + depth] : [x, y, h + depth], 'diagonal', true); }
    });
  }
  xs.forEach((x, i) => {
    const m = b.member([x, 0, h], [x, width, h], 'beam');
    b.member([x, 0, h + depth], [x, width, h + depth], 'beam');
    b.line(m, L, { z: -2.5 * (i === 0 || i === xs.length - 1 ? panel / 2 : panel) });
    if (i) for (const z of [h, h + depth]) { b.member([xs[i - 1]!, 0, z], [x, width, z], 'bracing', true); b.member([xs[i - 1]!, width, z], [x, 0, z], 'bracing', true); }
  });
  for (const x of [0, span]) {
    for (const y of [0, width]) { b.support([x, y, 0], 'fixed'); b.member([x, y, 0], [x, y, h], 'column'); }
    b.member([x, 0, 0], [x, width, h], 'bracing', true); b.member([x, width, 0], [x, 0, h], 'bracing', true);
  }
  return [{ fragment: b.fragment({ chord: 'HEB 200', post: 'HEB 140', diagonal: 'L 76x76x7.9', beam: 'IPE 220', bracing: 'L 64x64x6.4', column: 'HEB 300' }), at: HERE }];
}

function boilerFrame(o: RecipeOptions): RecipeModel {
  const b = new FrameBuilder();
  const D = b.loadCase('D', o.names.dead);
  const s = [0, 10], zs = [0, 6, 12, 18, 24], hang = [3.5, 6.5];
  for (const x of s) for (const y of s) { b.support([x, y, 0], 'fixed'); b.run(zs.map((z): P => [x, y, z]), 'column'); }
  for (const z of zs.slice(1)) {
    for (const y of s) b.run([[0, y, z], ...hang.map((x): P => [x, y, z]), [10, y, z]], z === 24 ? 'beam' : 'purlin');
    for (const x of s) b.run([[x, 0, z], [x, 10, z]], 'purlin');
  }
  for (const x of hang) b.run([[x, 0, 24], ...hang.map((y): P => [x, y, 24]), [x, 10, 24]], 'beam');
  for (const x of hang) for (const y of hang) b.nodal([x, y, 24], D, { z: -300 });
  for (let k = 1; k < zs.length; k++) {
    const [z0, z1] = [zs[k - 1]!, zs[k]!];
    for (const y of s) { b.member([0, y, z0], [10, y, z1], 'bracing', true); b.member([10, y, z0], [0, y, z1], 'bracing', true); }
    for (const x of s) { b.member([x, 0, z0], [x, 10, z1], 'bracing', true); b.member([x, 10, z0], [x, 0, z1], 'bracing', true); }
  }
  return [{ fragment: b.fragment({ column: 'HEB 500', beam: 'HEB 600', purlin: 'IPE 330', bracing: 'L 102x102x9.5' }), at: HERE }];
}

function conveyorGallery(o: RecipeOptions): RecipeModel {
  const b = new FrameBuilder();
  const D = b.loadCase('D', o.names.dead), L = b.loadCase('L', o.names.stored ?? 'L');
  const length = 80, rise = 12, panel = 2.5, depth = 2.5, width = 3, n = length / panel;
  const at = (i: number, y: number, top = false): P => [i * panel, y, (rise * i) / n + (top ? depth : 0) + 1];
  for (const y of [0, width]) {
    b.run(Array.from({ length: n + 1 }, (_, i) => at(i, y)), 'chord');
    b.run(Array.from({ length: n + 1 }, (_, i) => at(i, y, true)), 'chord');
    for (let i = 0; i <= n; i++) { b.member(at(i, y), at(i, y, true), 'post'); if (i) b.member(i % 2 ? at(i - 1, y) : at(i - 1, y, true), i % 2 ? at(i, y, true) : at(i, y), 'diagonal', true); }
  }
  for (let i = 0; i <= n; i++) {
    const m = b.member(at(i, 0), at(i, width), 'beam');
    b.member(at(i, 0, true), at(i, width, true), 'beam');
    const trib = i === 0 || i === n ? panel / 2 : panel;
    b.line(m, D, { z: -1.5 * trib / width });
    b.line(m, L, { z: -3 * trib / width });
    if (i) for (const top of [false, true]) { b.member(at(i - 1, 0, top), at(i, width, top), 'bracing', true); b.member(at(i - 1, width, top), at(i, 0, top), 'bracing', true); }
  }
  for (const i of [0, n]) for (const y of [0, width]) { const p = at(i, y); b.member([p[0], y, 0], p, 'column'); b.support([p[0], y, 0], 'pinned'); }
  for (const i of [8, 16, 24]) {
    for (const y of [0, width]) { const p = at(i, y); b.support([p[0], y, 0], 'fixed'); b.member([p[0], y, 0], p, 'column'); }
    const x = i * panel, z = at(i, 0)[2];
    b.member([x, 0, 0], [x, width, z], 'bracing', true); b.member([x, width, 0], [x, 0, z], 'bracing', true);
  }
  return [{ fragment: b.fragment({ chord: 'HEB 160', post: 'HEB 120', diagonal: 'L 76x76x6.4', beam: 'IPE 160', bracing: 'L 50x50x5', column: 'HEB 300' }), at: HERE }];
}

function gantryCrane(o: RecipeOptions): RecipeModel {
  const b = new FrameBuilder();
  b.loadCase('D', o.names.dead);
  const L = b.loadCase('L', o.names.crane ?? 'L');
  const span = 20, h = 10, gap = 4, panels = 10;
  const xs = Array.from({ length: panels + 1 }, (_, i) => (i * span) / panels);
  for (const y of [0, gap]) {
    b.run(xs.map((x): P => [x, y, h]), 'beam');
    for (const x of [0, span]) { b.support([x, y, 0], 'pinned'); b.run([[x, y, 0], [x, y, h / 2], [x, y, h]], 'column'); }
  }
  for (const x of xs) b.member([x, 0, h], [x, gap, h], 'purlin');
  for (const x of [0, span]) { b.member([x, 0, 0], [x, gap, h], 'bracing', true); b.member([x, gap, 0], [x, 0, h], 'bracing', true); b.member([x, 0, h / 2], [x, gap, h / 2], 'purlin'); }
  for (const y of [0, gap]) b.nodal([span / 2, y, h], L, { z: -100 });
  return [{ fragment: b.fragment({ beam: 'HEB 600', column: 'HEB 500', purlin: 'IPE 300', bracing: 'L 102x102x9.5' }), at: HERE }];
}

function sawtooth(o: RecipeOptions): RecipeModel {
  const b = new FrameBuilder();
  const D = b.loadCase('D', o.names.dead), Lr = b.loadCase('Lr', o.names.roofLive ?? 'Lr');
  const teeth = 4, tooth = 12, panels = 6, eave = 6, low = 0.5, rise = 3, bay = 6, frames = 6, cladding = 0.1, glazing = 0.3;
  const width = teeth * tooth, dx = tooth / panels;
  const lr = roofLiveLoad({ weight: 'light', atM2: bay * dx, slopePercent: (100 * (rise - low)) / tooth }).lr;
  const top = (i: number) => eave + low + ((rise - low) * i) / panels;
  const ys = Array.from({ length: frames }, (_, f) => f * bay);
  for (const y of ys) {
    for (let k = 0; k <= teeth; k++) { b.support([k * tooth, y, 0], 'fixed'); b.member([k * tooth, y, 0], [k * tooth, y, eave], 'column'); }
    for (let k = 0; k < teeth; k++) {
      const x = (i: number) => k * tooth + i * dx;
      b.run(Array.from({ length: panels + 1 }, (_, i): P => [x(i), y, eave]), 'chord');
      b.run(Array.from({ length: panels + 1 }, (_, i): P => [x(i), y, top(i)]), 'chord');
      for (let i = 0; i <= panels; i++) {
        if (i === panels) b.run([[x(i), y, eave], [x(i), y, eave + low], [x(i), y, top(i)]], 'post');
        else if (i > 0 || k === 0) b.member([x(i), y, eave], [x(i), y, top(i)], 'post', i > 0);
        if (i) b.member([x(i - 1), y, eave], [x(i), y, top(i)], 'diagonal', true);
      }
    }
  }
  for (let k = 0; k <= teeth; k++) for (let f = 1; f < frames; f++) {
    const m = b.member([k * tooth, ys[f - 1]!, eave], [k * tooth, ys[f]!, eave], 'beam');
    if (k === teeth) b.line(m, D, { z: -glazing * rise / 2 });
  }
  for (let k = 0; k < teeth; k++) for (let i = 0; i <= panels; i++) {
    const x = k * tooth + i * dx, z = top(i);
    const horizontal = i === 0 || i === panels ? dx / 2 : dx;
    const sloped = horizontal / Math.cos(Math.atan((rise - low) / tooth));
    const face = i === panels ? glazing * (k === teeth - 1 ? rise : rise - low) / 2 : i === 0 && k > 0 ? glazing * (rise - low) / 2 : 0;
    for (let f = 1; f < frames; f++) {
      const m = b.member([x, ys[f - 1]!, z], [x, ys[f]!, z], 'purlin');
      b.line(m, D, { z: -(cladding * sloped + face) });
      b.line(m, Lr, { z: -lr * horizontal });
    }
  }

  for (const f of [1, frames - 1]) {
    const [y0, y1] = [ys[f - 1]!, ys[f]!];
    for (let k = 0; k < teeth; k++) for (let i = 0; i + 2 <= panels; i += 2) {
      const [xa, xb] = [k * tooth + i * dx, k * tooth + (i + 2) * dx];
      b.member([xa, y0, top(i)], [xb, y1, top(i + 2)], 'bracing', true);
      b.member([xb, y0, top(i + 2)], [xa, y1, top(i)], 'bracing', true);
    }
    for (const x of [0, width]) { b.member([x, y0, 0], [x, y1, eave], 'bracing', true); b.member([x, y1, 0], [x, y0, eave], 'bracing', true); }
  }
  return [{ fragment: b.fragment({ column: 'HEB 220', chord: 'L 76x76x6.4', post: 'L 50x50x5', diagonal: 'L 64x64x6.4', purlin: 'Pentaka C 180x70x25x1.6', beam: 'IPE 200', bracing: 'L 50x50x5' }), at: HERE }];
}

interface OpenRoof { depth: number; slopeDeg: number; low: number; bay: number; frames: number; posts: number[]; purlins: number; panels: number; roofLive: boolean; blocked: boolean; profiles: Record<string, string> }

function openMonoslope(r: OpenRoof) {
  return (o: RecipeOptions): RecipeModel => {
    const b = new FrameBuilder();
    const D = b.loadCase('D', o.names.dead);
    const Lr = r.roofLive ? b.loadCase('Lr', o.names.roofLive ?? 'Lr') : 0;
    const winds = ([[180, 'A'], [180, 'B'], [0, 'A'], [0, 'B']] as const).map(([gamma, c]) => ({ gamma, c, id: b.loadCase('W', `${o.names.wind ?? 'W'} ${gamma}° ${c}`) }));
    const beta = (r.slopeDeg * Math.PI) / 180, rise = r.depth * Math.tan(beta);
    const z = (x: number) => r.low + x * Math.tan(beta);
    const h = r.low + rise / 2;
    const qh = velocityPressure(h, { basicSpeed: 45, exposure: 'C', siteAltitudeM: 0, kzt: 1, kztSurveyed: true, structureKind: 'building', enclosure: 'open', meanRoofHeight: h, rigid: true, L: r.depth, B: r.bay * (r.frames - 1), roofSlopeDeg: r.slopeDeg }) / 1000;
    const xs = Array.from({ length: r.purlins }, (_, i) => (r.depth * i) / (r.purlins - 1));
    const stations = [...new Set([...xs, ...r.posts])].sort((a, c) => a - c);
    const ys = Array.from({ length: r.frames }, (_, f) => f * r.bay);
    for (const y of ys) {
      b.run(stations.map((x): P => [x, y, z(x)]), 'rafter');
      for (const x of r.posts) { b.support([x, y, 0], 'fixed'); b.member([x, y, 0], [x, y, z(x)], 'column'); }
    }
    const lr = r.roofLive ? roofLiveLoad({ weight: 'light', atM2: r.bay * (r.depth / (r.purlins - 1)), slopePercent: 100 * Math.tan(beta) }).lr : 0;
    for (const [i, x] of xs.entries()) {
      const horizontal = ((xs[i + 1] ?? x) - (xs[i - 1] ?? x)) / 2, sloped = horizontal / Math.cos(beta);
      for (let f = 1; f < r.frames; f++) {
        const m = b.member([x, ys[f - 1]!, z(x)], [x, ys[f]!, z(x)], 'purlin');
        b.line(m, D, { z: -r.panels * sloped });
        if (Lr) b.line(m, Lr, { z: -lr * horizontal });
        for (const w of winds) {
          const cn = monoslopeFreeRoofCn(r.slopeDeg, w.gamma, w.c, r.blocked)!;
          const windward = w.gamma === 180 ? x <= r.depth / 2 : x >= r.depth / 2;
          const p = qh * G_RIGID * (windward ? cn.windward : cn.leeward);
          b.line(m, w.id, { x: p * sloped * Math.sin(beta), z: -p * sloped * Math.cos(beta) });
        }
      }
    }
    for (const f of [1, r.frames - 1]) for (let i = 0; i + 1 < xs.length; i += 2) {
      const [xa, xb] = [xs[i]!, xs[i + 1]!], [y0, y1] = [ys[f - 1]!, ys[f]!];
      b.member([xa, y0, z(xa)], [xb, y1, z(xb)], 'bracing', true);
      b.member([xb, y0, z(xb)], [xa, y1, z(xa)], 'bracing', true);
    }
    return [{ fragment: b.fragment(r.profiles), at: HERE }];
  };
}

const TRUSS_TYPES: Array<Partial<TrussParams>> = [
  { kind: 'parallelChord', depthM: 2.4, webPattern: 'pratt' },
  { kind: 'parallelChord', depthM: 2.4, webPattern: 'howe' },
  { kind: 'parallelChord', depthM: 2.4, webPattern: 'warren' },
  { kind: 'parallelChord', depthM: 2.4, webPattern: 'x' },
  { kind: 'parallelChord', depthM: 2.4, webPattern: 'k' },
  { kind: 'trapezoidal', endDepthM: 0, riseM: 2.4, webPattern: 'pratt' },
  { kind: 'trapezoidal', endDepthM: 0, riseM: 2.4, webPattern: 'howe' },
  { kind: 'trapezoidal', endDepthM: 0.8, riseM: 1.6, webPattern: 'pratt' },
  { kind: 'trapezoidal', endDepthM: 0.8, riseM: 1.6, webPattern: 'warren' },
  { kind: 'arch', archCurve: 'semiArch', riseM: 2.4, webPattern: 'pratt' },
  { kind: 'arch', archCurve: 'parallelChord', riseM: 3, endDepthM: 1.2, webPattern: 'warren' },
  { kind: 'trapezoidal', endDepthM: 0.6, riseM: 1.8, webPattern: 'pratt', halfTruss: true },
];

function trussComparator(o: RecipeOptions): RecipeModel {
  const b = new FrameBuilder();
  const C = b.loadCase('L', o.names.compare ?? 'L');
  const span = 24, q = 10, gap = 4;
  TRUSS_TYPES.forEach((t, k) => {
    const topo = generateTruss({ ...t, spanM: span, panelsPerHalf: 6, chordContinuity: 'frame', webContinuity: 'truss' });
    const y = k * gap;
    const at = (i: number): P => { const n = topo.nodes[i]!; return [n.x, y, n.z]; };
    for (const m of topo.members) b.member(at(m.a), at(m.b), m.role, m.type === 'truss');
    for (const sup of topo.supports) b.support(at(sup.node), sup.type);
    const tops = new Map<number, number>();
    for (const n of topo.nodes) { const x = +n.x.toFixed(6); if (!tops.has(x) || topo.nodes[tops.get(x)!]!.z < n.z) tops.set(x, n.i); }
    const xs = [...tops.keys()].sort((a, c) => a - c);
    xs.forEach((x, i) => b.nodal(at(tops.get(x)!), C, { z: -q * ((xs[i + 1] ?? x) - (xs[i - 1] ?? x)) / 2 }));
  });
  return [{ fragment: b.fragment({ chord: 'L 102x102x9.5', post: 'L 64x64x6.4', diagonal: 'L 76x76x6.4' }), at: HERE }];
}

export const INDUSTRY_RECIPES: Record<string, (o: RecipeOptions) => RecipeModel | null> = {
  'pro-pallet-rack': palletRack,
  'pro-cantilever-rack': cantileverRack,
  'pro-equipment-platform': equipmentPlatform,
  'pro-transfer-tower': transferTower,
  'pro-pipe-rack-modules': pipeRack({ levels: [4.5, 6.5], loads: [2.5, 1], bents: 13, step: 4, moduleBents: 3 }),
  'pro-pipe-bridge': pipeBridge,
  'pro-boiler-frame': boilerFrame,
  'pro-conveyor-gallery': conveyorGallery,
  'pro-gantry-crane': gantryCrane,
  'pro-sawtooth-shed': sawtooth,
  'pro-truss-comparator': trussComparator,
  'pro-solar-carport': openMonoslope({
    depth: 5.5, slopeDeg: 7.5, low: 2.6, bay: 5, frames: 7, posts: [2.75], purlins: 6, panels: 0.15, roofLive: true, blocked: false,
    profiles: { column: 'HEB 220', rafter: 'IPE 240', purlin: 'Pentaka C 180x70x25x1.6', bracing: 'L 50x50x5' },
  }),
  'pro-solar-tables': openMonoslope({
    depth: 4, slopeDeg: 25, low: 0.8, bay: 3, frames: 9, posts: [0.6, 3.2], purlins: 4, panels: 0.15, roofLive: false, blocked: false,
    profiles: { column: 'HEB 120', rafter: 'Pentaka C 180x70x25x1.6', purlin: 'Pentaka C 100x50x15x2', bracing: 'L 50x50x5' },
  }),
};
