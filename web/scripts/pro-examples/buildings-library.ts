import { Building, CITY_WIND, H25, approximate, axes, storeys, type Box } from './buildings';
import { STEEL } from './model';
import type { GeneratorSettings } from './generator-settings';

const floors = (n: number, h: number, first = h, top = 'Azotea'): Array<[string, number]> =>
  [['PB', 0], ...Array.from({ length: n }, (_, k): [string, number] => [k === n - 1 ? top : `${k + 1}º piso`, +(first + h * k).toFixed(3)])];



const BA = (system: 'concreteMomentFrame' | 'steelMomentFrame' | 'otherSteelOrConcrete'): GeneratorSettings => ({ ...CITY_WIND, windDyn: approximate(system) });
const slabData = (k: number) => ({ kind: 'slab', typology: 'solid', levelFrom: `lv-${k}` });
const PIN = { releaseI: { my: true, mz: true }, releaseJ: { my: true, mz: true } };

// ─── Two towers on a common podium ───────────────────────────────────────────────────────────
function twinTowers(): string {
  const levels = storeys(floors(10, 3, 3.5));
  const xs = [0, 6, 12, 18, 24, 30], ys = [0, 6, 12, 18];
  const b = new Building('Dos torres sobre basamento común', [
    'Two eight-storey towers of 12 × 12 m on a two-storey podium of 30 × 18 m that joins them, in Buenos',
    'Aires (V = 45 m/s). The towers sway together through the podium: their modes couple, and the wind on',
    'the long face reaches both. Loads and wind from the load generator.',
  ], { x: axes(xs, '1'), y: axes(ys, 'A') }, levels, {}, 1.5);
  const hc = b.m.material('Hormigón H-30', H25);
  const low = b.m.rect('Col 50×50', 0.5, 0.5), up = b.m.rect('Col 40×40', 0.4, 0.4), beam = b.m.rect('Viga 25×55', 0.25, 0.55);
  const tower = (x: number, y: number) => y <= 12 && (x <= 12 || x >= 18);
  for (const x of xs) for (const y of ys) b.column(x, y, 0, tower(x, y) ? 10 : 2, (k) => (k < 4 ? low : up), hc);
  for (let k = 1; k <= 10; k++) {
    if (k <= 2) { b.axisBeams(k, beam, beam, hc); b.slab(k, 0.15, hc, { x0: 0, x1: 30, y0: 0, y1: 18 }); continue; }
    b.axisBeams(k, beam, beam, hc, (axis, at, from, to) => (axis === 'x' ? at > 12 || (from >= 12 && to <= 18) : at > 12 && at < 18 || from >= 12));
    for (const [x0, x1] of [[0, 12], [18, 30]] as const) b.slab(k, 0.15, hc, { x0, x1, y0: 0, y1: 12 });
  }
  b.flushOnLevels();
  return b.text(BA('concreteMomentFrame'));
}


// ─── A flat slab with drop panels ────────────────────────────────────────────────────────────
function flatSlabDrops(): string {
  const levels = storeys(floors(3, 3.2, 3.6));
  const xs = [0, 7, 14, 21], drop = 1.2;
  const cuts = xs.flatMap((x) => [x - drop, x + drop]).filter((v) => v > 0 && v < 21);
  const b = new Building('Losa sin vigas con ábacos', [
    'Three storeys of flat slab on columns 7 m apart, in Buenos Aires: a 22 cm slab with no beams,',
    'thickened to 35 cm in a drop panel 2.4 m square over every column. The moments gather in the',
    'column strips, and the drop panels take the peak over the columns.',
  ], { x: axes(xs, '1'), y: axes(xs, 'A') }, levels, { x: cuts, y: cuts }, 1.2);
  const hc = b.m.material('Hormigón H-30', H25);
  const col = b.m.rect('Col 45×45', 0.45, 0.45);
  for (const x of xs) for (const y of xs) b.column(x, y, 0, 3, () => col, hc);
  const grid = [0, ...cuts, 21].sort((a, c) => a - c);
  const near = (v: number) => xs.some((x) => Math.abs(v - x) < drop + 1e-6);
  for (let k = 1; k <= 3; k++) {
    const z = b.z(k);
    for (let i = 1; i < grid.length; i++) for (let j = 1; j < grid.length; j++) {
      const x0 = grid[i - 1]!, x1 = grid[i]!, y0 = grid[j - 1]!, y1 = grid[j]!;
      const thick = near((x0 + x1) / 2) && near((y0 + y1) / 2);
      b.plate(`${thick ? 'Ábaco' : 'Losa'} ${i}·${j} · ${levels[k]!.name}`, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], slabData(k), hc, thick ? 0.35 : 0.22);
    }
  }
  return b.text(BA('concreteMomentFrame'));
}

// ─── Ribbed slabs: one way, and a waffle ─────────────────────────────────────────────────────
function ribbed(twoWay: boolean): string {
  const levels = storeys(floors(2, 3.2, 3.6));
  const xs = twoWay ? [0, 10, 20] : [0, 6, 12, 18], ys = twoWay ? [0, 10, 20] : [0, 6, 12];
  const step = twoWay ? 1 : 0.6;
  const ribsX = [...new Set(xs.slice(0, -1).flatMap((x) => Array.from({ length: Math.round((twoWay ? 10 : 6) / step) - 1 }, (_, i) => +(x + step * (i + 1)).toFixed(3))))];
  const ribsY = twoWay ? [...new Set(ys.slice(0, -1).flatMap((y) => Array.from({ length: 9 }, (_, i) => y + i + 1)))] : [];
  const b = new Building(twoWay ? 'Losa casetonada (waffle)' : 'Losa nervurada en una dirección', twoWay ? [
    'Two storeys of 20 × 20 m on four bays of 10 m in Buenos Aires, with no dropped beams: ribs of',
    '15 × 40 cm every metre both ways under a 7 cm slab, the ribs and the slab between them meshed together.',
  ] : [
    'Two storeys on bays of 6 × 6 m in Buenos Aires: ribs of 12 × 30 cm every 60 cm spanning between the',
    'beams on the x axes, under a 5 cm slab; the slab between ribs carries the floor to them.',
  ], { x: axes(xs, '1'), y: axes(ys, 'A') }, levels, { x: ribsX, y: ribsY }, twoWay ? 1 : 0.6);
  const hc = b.m.material('Hormigón H-25', H25);
  const col = b.m.rect('Col 40×40', 0.4, 0.4), beam = b.m.rect('Viga 25×50', 0.25, 0.5);
  const rib = twoWay ? b.m.rect('Nervio 15×40', 0.15, 0.4) : b.m.rect('Nervio 12×30', 0.12, 0.3);
  for (const x of xs) for (const y of ys) b.column(x, y, 0, 2, () => col, hc);
  for (let k = 1; k <= 2; k++) {
    b.axisBeams(k, twoWay ? rib : beam, twoWay ? rib : beam, hc);
    for (const x of ribsX) b.beamY(k, x, ys[0]!, ys[ys.length - 1]!, rib, hc);
    for (const y of ribsY) b.beamX(k, y, xs[0]!, xs[xs.length - 1]!, rib, hc);
    b.slab(k, twoWay ? 0.07 : 0.05, hc, { x0: xs[0]!, x1: xs[xs.length - 1]!, y0: ys[0]!, y1: ys[ys.length - 1]! });
  }
  return b.text(BA('concreteMomentFrame'));
}

// ─── Precast prestressed joists ──────────────────────────────────────────────────────────────
function precastJoists(): string {
  const levels = storeys(floors(2, 3, 3));
  const xs = [0, 5, 10, 15], ys = [0, 4.5, 9];
  const joists = xs.slice(0, -1).flatMap((x) => Array.from({ length: 9 }, (_, i) => +(x + 0.5 * (i + 1)).toFixed(2)));
  const b = new Building('Losa con viguetas pretensadas', [
    'Two storeys of a house in Buenos Aires floored with precast prestressed joists every 50 cm, simply',
    'supported on the concrete beams of the y axes, under a 5 cm cast topping: a one-way floor whose',
    'beams take the joists\' reactions.',
  ], { x: axes(xs, '1'), y: axes(ys, 'A') }, levels, { x: joists }, 0.5);
  const hc = b.m.material('Hormigón H-25', H25);
  const col = b.m.rect('Col 20×30', 0.2, 0.3), beam = b.m.rect('Viga 20×40', 0.2, 0.4), joist = b.m.rect('Vigueta 10×12', 0.1, 0.12);
  for (const x of xs) for (const y of ys) b.column(x, y, 0, 2, () => col, hc);
  for (let k = 1; k <= 2; k++) {
    b.axisBeams(k, beam, beam, hc);
    for (const x of joists) for (let j = 1; j < ys.length; j++) b.m.member(b.node([x, ys[j - 1]!, b.z(k)]), b.node([x, ys[j]!, b.z(k)]), joist, hc, PIN);
    b.slab(k, 0.05, hc, { x0: 0, x1: 15, y0: 0, y1: 9 });
  }
  return b.text(BA('concreteMomentFrame'));
}




// ─── Composite beams under a slab on decking ─────────────────────────────────────────────────
function compositeBeams(): string {
  const levels = storeys(floors(3, 3.8, 4.2));
  const xs = [0, 9, 18, 27], ys = [0, 8, 16];
  const b = new Building('Vigas compuestas con losa colaborante', [
    'Three storeys of steel offices in Buenos Aires: girders on the grid and secondary beams every 3 m',
    'under a 12 cm slab on steel decking, the beams under the slab: their axis below its mid-plane,',
    'so beam and slab bend together as one section.',
  ], { x: axes(xs, '1'), y: axes(ys, 'A') }, levels, { x: [3, 6, 12, 15, 21, 24] });
  const steel = b.m.material('Acero F-24', STEEL), hc = b.m.material('Hormigón H-25', H25);
  const col = b.m.profile('HEB 300'), girder = b.m.profile('IPE 500'), secondary = b.m.profile('IPE 300');
  const off = (d: number) => ({ offset: { frame: 'global', i: { x: 0, y: 0, z: d }, j: { x: 0, y: 0, z: d } } });
  for (const x of xs) for (const y of ys) b.column(x, y, 0, 3, () => col, steel);
  for (let k = 1; k <= 3; k++) {
    b.axisBeams(k, girder, girder, steel, () => false, off(-(0.5 / 2 + 0.06)));
    for (const x of [3, 6, 12, 15, 21, 24]) b.beamY(k, x, 0, 16, secondary, steel, off(-(0.3 / 2 + 0.06)));
    b.slab(k, 0.12, hc, { x0: 0, x1: 27, y0: 0, y1: 16 });
  }
  b.flushOnLevels();
  return b.text(BA('steelMomentFrame'));
}

// ─── A car park of four levels with ramps ────────────────────────────────────────────────────
function carPark(): string {
  const n = 4, h = 2.8, levels = storeys(floors(n, h, h));
  const xs = [0, 7.5, 15, 22.5, 30], ys = [0, 6, 12, 18];
  const b = new Building('Cochera de cuatro niveles con rampas', [
    'Four levels of parking on bays of 7.5 × 6 m in Buenos Aires, with a straight ramp 15 m long between',
    'each level and the next, an 18.7 % slope: the ramp is a sloped slab carried by the columns at its',
    'corners, the middle ones meeting it halfway up; the floors around it are flat slabs at the ramp. Its loads are written in the model: the slabs\' weight, 1.5 kN/m² of finishes and the',
    'CIRSOC 101 Tabla 4.1 live load for cars, 2.0 kN/m²; the generator would rightly stop at §4.10.1,',
    'the concentrated wheel loads, which are checked on the slab locally.',
  ], { x: axes(xs, '1'), y: axes(ys, 'A') }, levels, {}, 1.5);
  const hc = b.m.material('Hormigón H-30', H25);
  const col = b.m.rect('Col 40×40', 0.4, 0.4), beam = b.m.rect('Viga 25×60', 0.25, 0.6);
  const D = b.m.case('D', 'Cargas permanentes'), L = b.m.case('L', 'Sobrecarga de uso');
  const ramp = (x: number, y: number) => x === 7.5 && y >= 12;
  for (const x of xs) for (const y of ys) {
    if (!ramp(x, y)) { b.column(x, y, 0, n, () => col, hc); continue; }
    b.m.support(b.node([x, y, 0]), 'fixed3d');
    for (let k = 0; k < n; k++) {
      const a = b.node([x, y, b.z(k)]), m = b.node([x, y, b.z(k) + h / 2]), c = b.node([x, y, b.z(k + 1)]);
      b.m.member(a, m, col, hc); b.m.member(m, c, col, hc);
    }
  }
  const load = (id: number, name: string, live: number) => { b.loadPlate(id, `${name} · D`, D, 1.5); b.loadPlate(id, `${name} · L`, L, live); };
  for (let k = 1; k <= n; k++) {
    b.axisBeams(k, beam, beam, hc, (axis, at, from, to) => k < n && (axis === 'x' ? (at === 12 || at === 18) && to <= 15 : at <= 15 && from >= 12));
    const ids = b.slab(k, 0.18, hc, { x0: 0, x1: 30, y0: 0, y1: 18 }, k < n ? [{ x0: 0, x1: 15, y0: 12, y1: 18 }] : []);
    ids.forEach((id, i) => load(id, `Losa ${i + 1} · ${levels[k]!.name}`, 2.0));
  }
  for (let k = 0; k < n - 1; k++) {
    const z0 = b.z(k), zm = z0 + h / 2, z1 = b.z(k + 1);
    for (const [x0, x1, za, zb] of [[0, 7.5, z0, zm], [7.5, 15, zm, z1]] as const) {
      const id = b.plate(`Rampa ${k + 1} · ${x0}–${x1}`, [[x0, 12, za], [x1, 12, zb], [x1, 18, zb], [x0, 18, za]], slabData(k), hc, 0.2);
      load(id, `Rampa ${k + 1} · ${x0}–${x1}`, 2.0);
    }
  }
  b.m.setting('analysis', { selfWeight: [{ caseId: D, direction: 'Z', factor: -1 }] });
  return b.m.text();
}

// ─── Stairs ──────────────────────────────────────────────────────────────────────────────────
function helicalStair(): string {
  const levels = storeys([['PB', 0], ['1º piso', 3.2]]);
  const b = new Building('Escalera helicoidal de H.A.', [
    'A concrete helical stair turning once in 3.2 m, 1.1 m wide between radii 1 and 2.1 m, an 18 cm',
    'slab fixed at the floor below and the landing above and held by nothing between: it carries its',
    'load by bending and twisting together. The stair\'s live load from the load generator.',
  ], { x: axes([-2.5, 2.5], '1'), y: axes([-2.5, 2.5], 'A') }, levels, {}, 0.5, 'tri');
  const hc = b.m.material('Hormigón H-25', H25);
  const n = 24, ri = 1, ro = 2.1, H = 3.2;
  const at = (r: number, i: number): [number, number, number] => { const a = (2 * Math.PI * i) / n; return [+(r * Math.cos(a)).toFixed(4), +(r * Math.sin(a)).toFixed(4), +((H * i) / n).toFixed(4)]; };
  const data = { kind: 'slab', typology: 'solid', liveOccupancy: 'escalera_otros', levelFrom: 'lv-0' };
  for (let i = 0; i < n; i++) {
    const a = at(ri, i), c = at(ro, i), d = at(ro, i + 1), e = at(ri, i + 1);
    b.plate(`Tramo ${i + 1} a`, i === 0 ? [a, c, d] : [a, c, d], data, hc, 0.18, i === 0);
    b.plate(`Tramo ${i + 1} b`, i === n - 1 ? [e, d, a] : [a, d, e], data, hc, 0.18, i === n - 1);
  }
  return b.text({ ...CITY_WIND, enableWind: false });
}

function cantileverStair(): string {
  const steps = 11, rise = 0.175, tread = 0.28, width = 1.0, t = 0.15;
  const levels = storeys([['PB', 0], ['Entrepiso', +(steps * rise).toFixed(3)]]);
  const b = new Building('Escalera en ménsula desde tabique', [
    `A stair of ${steps} risers of 17.5 cm on 28 cm treads cantilevered 1 m from a 15 cm concrete wall, with`,
    'no stringer: each tread a slab fixed along the wall, the wall cut at every tread so their edges',
    'meet. The wall bends out of its plane at every step. The stair\'s live load from the load generator.',
  ], { x: axes([0, steps * tread], '1'), y: axes([0, width], 'A') }, levels);
  const hc = b.m.material('Hormigón H-25', H25);
  const xs = Array.from({ length: steps + 1 }, (_, i) => +(i * tread).toFixed(3)), zs = Array.from({ length: steps + 1 }, (_, i) => +(i * rise).toFixed(3));
  const wall = { kind: 'wall', typology: 'concrete', levelFrom: 'lv-0', levelTo: 'lv-1' };
  for (let i = 1; i <= steps; i++) for (let j = 1; j <= steps; j++) {
    b.plate(`Tabique ${i}·${j}`, [[xs[i - 1]!, 0, zs[j - 1]!], [xs[i]!, 0, zs[j - 1]!], [xs[i]!, 0, zs[j]!], [xs[i - 1]!, 0, zs[j]!]], wall, hc, 0.15, j === 1);
  }
  const step = { kind: 'slab', typology: 'solid', liveOccupancy: 'escalera_otros', levelFrom: 'lv-0' };
  for (let i = 1; i <= steps; i++) {
    const z = zs[i]!;
    b.plate(`Peldaño ${i}`, [[xs[i - 1]!, 0, z], [xs[i]!, 0, z], [xs[i]!, width, z], [xs[i - 1]!, width, z]], step, hc, t);
  }
  return b.text({ ...CITY_WIND, enableWind: false });
}

function steelStair(): string {
  const levels = storeys([['PB', 0], ['1º piso', 3.2]]);
  const b = new Building('Escalera metálica de zancas', [
    'A steel stair of two flights a storey up, each flight two UPN 200 stringers 1.1 m apart carrying',
    'angle treads, and a landing between them cantilevered from the wall on IPE 200 beams. Its loads are',
    'written in the model: the steel\'s weight, 0.5 kN/m² for the treads\' plate and the CIRSOC 101',
    'Tabla 4.1 live load for stairs, 5 kN/m², over each tread\'s 28 cm.',
  ], { x: axes([0, 3.36], '1'), y: axes([0, 1.1, 2.4, 3.5], 'A') }, levels);
  const steel = b.m.material('Acero F-24', STEEL);
  const stringer = b.m.profile('UPN 200'), tread = b.m.profile('L 50x50x5'), land = b.m.profile('IPE 200');
  const D = b.m.case('D', 'Cargas permanentes'), L = b.m.case('L', 'Sobrecarga de uso');
  const run = 3.36, half = 1.6, steps = 12;
  const flight = (y0: number, y1: number, x0: number, x1: number, z0: number, z1: number) => {
    const pts = Array.from({ length: steps + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / steps, z0 + ((z1 - z0) * i) / steps] as const);
    for (const y of [y0, y1]) for (let i = 1; i <= steps; i++) b.m.member(b.node([pts[i - 1]![0], y, pts[i - 1]![1]]), b.node([pts[i]![0], y, pts[i]![1]]), stringer, steel);
    for (let i = 1; i < steps; i++) {
      const tr = b.m.member(b.node([pts[i]![0], y0, pts[i]![1]]), b.node([pts[i]![0], y1, pts[i]![1]]), tread, steel, PIN);
      b.m.global(tr, D, { z: -0.5 * 0.28 }); b.m.global(tr, L, { z: -5 * 0.28 });
    }
  };
  flight(0, 1.1, 0, run, 0, half);
  flight(2.4, 3.5, run, 0, half, 3.2);
  for (const y of [0, 1.1, 2.4, 3.5]) b.m.member(b.node([run, y, half]), b.node([run + 1.2, y, half]), land, steel);
  for (const x of [run, run + 1.2]) for (const [a, c] of [[0, 1.1], [1.1, 2.4], [2.4, 3.5]] as const) b.m.member(b.node([x, a, half]), b.node([x, c, half]), land, steel);
  for (const y of [0, 1.1, 2.4, 3.5]) b.m.support(b.node([run + 1.2, y, half]), 'fixed3d');
  for (const y of [0, 1.1]) b.m.support(b.node([0, y, 0]), 'pinned3d');
  for (const y of [2.4, 3.5]) b.m.support(b.node([0, y, 3.2]), 'pinned3d');
  b.m.setting('analysis', { selfWeight: [{ caseId: D, direction: 'Z', factor: -1 }] });
  return b.m.text();
}

export const LIBRARY_BUILDINGS: Record<string, () => string> = {
  'pro-twin-towers': twinTowers,
  'pro-flat-slab-drops': flatSlabDrops,
  'pro-ribbed-slab': () => ribbed(false),
  'pro-waffle-slab': () => ribbed(true),
  'pro-precast-joists': precastJoists,
  'pro-composite-beams': compositeBeams,
  'pro-car-park': carPark,
  'pro-helical-stair': helicalStair,
  'pro-cantilever-stair': cantileverStair,
  'pro-steel-stair': steelStair,
};

export type { Box };
