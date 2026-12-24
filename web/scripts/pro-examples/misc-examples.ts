import { roofLiveLoad } from '../../src/lib/codes/cirsoc101/roof-live';
import { CP_WINDWARD_WALL, cpLeewardWall, flatRoofCp, G_RIGID } from '../../src/lib/codes/cirsoc102/wind';
import { Model, STEEL, concrete, range } from './model';
import { combinations, qAt, roofCombos, type Combo } from './stadium-examples';

/** Each pallet position, kN: an example value; the rack's own design states it. */
export const PALLET = 10;

export const CLAD_RACK = { bays: 10, bay: 2.7, levels: [0, 2, 4, 6, 8, 10, 12, 14, 15], rows: [[0, 1.1], [1.4, 2.5], [5.7, 6.8], [7.1, 8.2]] as Array<[number, number]>, pallets: 3, cladding: 0.15 };

function cladRack(): Model {
  const o = CLAD_RACK;
  const m = new Model('Depósito autoportante (clad rack)', [
    `A ${o.bays * o.bay} m long, ${o.levels[o.levels.length - 1]} m high high-bay store whose structure is the rack: four rows of cold-formed upright frames, two of them`,
    `back to back, with seven pallet levels, a roof on the uprights and the wall cladding on the outer ones. Wind on the cladding goes into the rack.`,
  ]);
  const steel = m.material('Acero F-24', STEEL);
  const upright = m.profile('PC 200x70x25x3.2'), lacing = m.profile('PC 80x40x15x2'), beam = m.profile('PC 140x60x20x2'), roof = m.profile('PC 160x60x20x2.5'), brace = m.profile('CHS 63.5x4');
  const D = m.case('D', 'Peso propio y cerramientos');
  const L = m.case('L', 'Pallets');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const Wy = m.case('W', 'Viento Y'), Wx = m.case('W', 'Viento X');
  const xs = range(o.bays + 1).map((k) => k * o.bay), ys = o.rows.flat(), H = o.levels[o.levels.length - 1]!, Lx = o.bays * o.bay, Ly = ys[ys.length - 1]!;
  const at = (x: number, y: number, z: number) => m.node(x, y, z);
  const lr = roofLiveLoad({ weight: 'light', atM2: o.bay * 2, slopePercent: 0 }).lr;
  for (const x of xs) for (const y of ys) {
    m.support(at(x, y, 0), 'pinned3d');
    o.levels.slice(1).forEach((z, k) => m.member(at(x, y, o.levels[k]!), at(x, y, z), upright, steel));
  }
  for (const x of xs) for (const [y0, y1] of o.rows) o.levels.forEach((z, k) => {
    m.member(at(x, y0, z), at(x, y1, z), lacing, steel, {}, 'truss');
    if (k + 1 < o.levels.length) m.member(at(x, k % 2 ? y1 : y0, z), at(x, k % 2 ? y0 : y1, o.levels[k + 1]!), lacing, steel, {}, 'truss');
  });
  for (const x of xs) for (const [a, b] of [[o.rows[0]![1], o.rows[1]![0]], [o.rows[2]![1], o.rows[3]![0]]]) for (const z of o.levels.slice(1)) m.member(at(x, a!, z), at(x, b!, z), lacing, steel, {}, 'truss');
  const loaded = o.levels.slice(1, -1);
  xs.slice(1).forEach((x, i) => {
    for (const y of ys) {
      for (const z of loaded) m.global(m.member(at(xs[i]!, y, z), at(x, y, z), beam, steel), L, { z: -(o.pallets * PALLET) / 2 / o.bay });
      const trib = ys.includes(y) ? ((ys[ys.indexOf(y) + 1] ?? y) - (ys[ys.indexOf(y) - 1] ?? y)) / 2 : 0;
      const el = m.member(at(xs[i]!, y, H), at(x, y, H), roof, steel);
      m.global(el, D, { z: -o.cladding * trib });
      m.global(el, Lr, { z: -lr * trib });
    }
    if (i === 0 || i === o.bays - 1) for (const y of [0, Ly]) o.levels.slice(1).forEach((z, k) => m.member(at(xs[i]!, y, o.levels[k]!), at(x, y, z), brace, steel, {}, 'truss'));
    if (i === 0 || i === o.bays - 1) ys.slice(1).forEach((y, k) => m.member(at(xs[i]!, ys[k]!, H), at(x, y, H), brace, steel, {}, 'truss'));
  });
  for (const x of xs) ys.slice(1).forEach((y, k) => m.member(at(x, ys[k]!, H), at(x, y, H), roof, steel));
  for (const [id, along, width, depth] of [[Wy, 'y', Lx, Ly], [Wx, 'x', Ly, Lx]] as const) {
    const qh = qAt(H, false, depth, width);
    const pw = qh * G_RIGID * CP_WINDWARD_WALL, pl = -qh * G_RIGID * cpLeewardWall(depth / width);
    const face = along === 'y' ? xs : ys;
    o.levels.slice(1).forEach((z, k) => {
      const h = ((o.levels[k + 2] ?? z) - o.levels[k]!) / 2;
      face.forEach((v, i) => {
        const w = ((face[i + 1] ?? v) - (face[i - 1] ?? v)) / 2;
        for (const [pos, p] of [[0, pw], [along === 'y' ? Ly : Lx, pl]] as const) {
          m.nodal(along === 'y' ? at(v, pos, z) : at(pos, v, z), id, along === 'y' ? { fy: p * w * h } : { fx: p * w * h });
        }
      });
    });
    for (const x of xs) for (const y of ys) {
      const tx = ((xs[xs.indexOf(x) + 1] ?? x) - (xs[xs.indexOf(x) - 1] ?? x)) / 2, ty = ((ys[ys.indexOf(y) + 1] ?? y) - (ys[ys.indexOf(y) - 1] ?? y)) / 2;
      const cp = flatRoofCp(H / depth, along === 'y' ? y : x, H).cp[0];
      m.nodal(at(x, y, H), id, { fz: -qh * (G_RIGID * cp - 0.18) * tx * ty });
    }
  }
  combinations(m, roofCombos(D, Lr, [[Wy, 'Wy'], [Wx, 'Wx']], L), D, false);
  return m;
}

export const RECT_TANK = { xs: [0, 1.6, 3.2, 4.8, 6.4, 8, 9.6, 11.2, 12.8, 14.4, 16], ys: [0, 1.6, 3.2, 4.8, 6.4, 8], partitions: [16 / 3, (2 * 16) / 3], height: 4, rows: 4, wall: 0.3, base: 0.4, water: 3.6, subgrade: 20000 };

function rectangularTank(): Model {
  const o = RECT_TANK;
  const m = new Model('Tanque rectangular de H.A. con tabiques', [
    `A 16 × 8 m open concrete tank ${o.height} m deep, split by two partitions into three chambers: 30 cm walls on a 40 cm base on soil springs of`,
    `${o.subgrade} kN/m³ (an example value). Water ${o.water} m deep in every chamber, or in the outer two with the middle one empty, or in one alone.`,
  ]);
  const conc = m.material('Hormigón H-30', concrete(30));
  const D = m.case('D', 'Peso propio');
  const cases = [m.case('F', 'Agua en las tres cámaras'), m.case('F', 'Agua en las cámaras extremas'), m.case('F', 'Agua en una cámara extrema')];
  const fills = [[true, true, true], [true, false, true], [true, false, false]];
  const xs = [...o.xs, ...o.partitions].sort((a, b) => a - b), X = 16, Y = 8;
  const zs = range(o.rows + 1).map((r) => (o.height * r) / o.rows);
  const chamber = (x: number) => (x < o.partitions[0]! ? 0 : x < o.partitions[1]! ? 1 : 2);
  const pressure = (z: number) => Math.max(0, 9.81 * (o.water - z));
  const quad = (pts: Array<[number, number, number]>, t: number) => m.quad(pts.map((p) => m.node(...p)) as [number, number, number, number], conc, t);
  xs.slice(1).forEach((x, i) => o.ys.slice(1).forEach((y, j) => {
    const q = quad([[xs[i]!, o.ys[j]!, 0], [x, o.ys[j]!, 0], [x, y, 0], [xs[i]!, y, 0]], o.base);
    fills.forEach((f, c) => { if (f[chamber((x + xs[i]!) / 2)]) m.surface(q, cases[c]!, 9.81 * o.water); });
  }));
  for (const x of xs) for (const y of o.ys) {
    const ax = ((xs[xs.indexOf(x) + 1] ?? x) - (xs[xs.indexOf(x) - 1] ?? x)) / 2, ay = ((o.ys[o.ys.indexOf(y) + 1] ?? y) - (o.ys[o.ys.indexOf(y) - 1] ?? y)) / 2;
    m.spring(m.node(x, y, 0), { kz: o.subgrade * ax * ay, kx: o.subgrade * ax * ay * 0.5, ky: o.subgrade * ax * ay * 0.5 });
  }
  const walls: Array<{ pts: Array<[number, number]>; side: (u: number) => Array<[number, [number, number, number]]> }> = [
    { pts: xs.map((x) => [x, 0]), side: (u) => [[chamber(u), [0, -1, 0]]] },
    { pts: xs.map((x) => [x, Y]), side: (u) => [[chamber(u), [0, 1, 0]]] },
    { pts: o.ys.map((y) => [0, y]), side: () => [[0, [-1, 0, 0]]] },
    { pts: o.ys.map((y) => [X, y]), side: () => [[2, [1, 0, 0]]] },
    ...o.partitions.map((px, k) => ({ pts: o.ys.map((y): [number, number] => [px, y]), side: (): Array<[number, [number, number, number]]> => [[k, [1, 0, 0]], [k + 1, [-1, 0, 0]]] })),
  ];
  for (const w of walls) w.pts.slice(1).forEach(([x, y], i) => {
    const [px, py] = w.pts[i]!;
    zs.slice(1).forEach((z, r) => {
      const q = quad([[px, py, zs[r]!], [x, y, zs[r]!], [x, y, z], [px, py, z]], o.wall);
      const p = pressure((zs[r]! + z) / 2);
      if (p <= 0) return;
      fills.forEach((f, c) => {
        for (const [ch, dir] of w.side((px + x) / 2)) if (f[ch]) m.surface(q, cases[c]!, p, dir);
      });
    });
  });
  combinations(m, [
    ['1.4 D', [[D, 1.4]]],
    ...cases.flatMap((c, k): Combo[] => [[`1.4 D + 1.4 F${k + 1}`, [[D, 1.4], [c, 1.4]]], [`D + F${k + 1}`, [[D, 1], [c, 1]]]]),
  ], D, false);
  return m;
}

export const FOLDED = { span: 24, folds: 5, width: 5, depth: 1.6, thickness: 0.1, pieces: 16, height: 6, roofing: 1 };

function foldedPlates(): Model {
  const o = FOLDED;
  const m = new Model('Cubierta de losas plegadas', [
    `A ${o.span} m concrete roof of ${o.folds} V-shaped folds ${o.width} m wide and ${o.depth} m deep, ${o.thickness * 100} cm thick, between two end frames whose beams`,
    'are the diaphragms: each inclined plate works as a deep beam over the span and as a slab across its width.',
  ]);
  const conc = m.material('Hormigón H-30', concrete(30));
  const col = m.rect('C 40×40', 0.4, 0.4), diaphragm = m.rect('V 30×160', 0.3, 1.6);
  const D = m.case('D', 'Peso propio y cubierta');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const ys = range(2 * o.folds + 1).map((k) => (k * o.width) / 2);
  const zOf = (k: number) => o.height + (k % 2 ? -o.depth : 0);
  const xs = range(o.pieces + 1).map((k) => (k * o.span) / o.pieces);
  const at = (x: number, k: number) => m.node(x, ys[k]!, zOf(k));
  const lr = roofLiveLoad({ weight: 'heavy', atM2: o.span * o.width / 2, slopePercent: 0 }).lr;
  const plates: number[][] = ys.slice(1).map(() => []);
  xs.slice(1).forEach((x, i) => ys.slice(1).forEach((_, k) => {
    const q = m.quad([at(xs[i]!, k), at(x, k), at(x, k + 1), at(xs[i]!, k + 1)], conc, o.thickness);
    m.surface(q, D, o.roofing);
    m.surface(q, Lr, lr);
    plates[k]!.push(q);
  }));
  plates.forEach((quads, k) => m.group('physicalMember', `Placa ${k + 1}`, { quads }, { kind: 'slab', typology: 'solid', provenance: 'declared' }));
  for (const x of [0, o.span]) {
    ys.slice(1).forEach((_, k) => m.member(at(x, k), at(x, k + 1), diaphragm, conc));
    ys.forEach((y, k) => {
      if (k % 2) return;
      const base = m.node(x, y, 0);
      m.support(base, 'fixed3d');
      m.member(base, at(x, k), col, conc);
    });
  }
  combinations(m, roofCombos(D, Lr, []), D, false);
  return m;
}


export const SKYBRIDGE = { span: 30, width: 3, depth: 3.5, panel: 3, level: 3, storey: 3.5, storeys: 5, bay: 6, deck: 0.12, paving: 1, corridor: 5, office: 2.5, floor: 5 };

function skybridge(): Model {
  const o = SKYBRIDGE;
  const m = new Model('Puente peatonal mixto entre edificios', [
    `A ${o.span} m steel Warren footbridge ${o.depth} m deep with a ${o.deck * 100} cm composite concrete deck between two five-storey concrete buildings, at their third floor,`,
    'pinned to each at both ends, so it ties their sway together. The deck carries the live load of an exit corridor.',
  ]);
  const steel = m.material('Acero F-24', STEEL);
  const conc = m.material('Hormigón H-30', concrete(30));
  const col = m.rect('C 50×50', 0.5, 0.5), beam = m.rect('V 30×60', 0.3, 0.6);
  const chord = m.profile('HEB 240'), web = m.profile('CHS 168.3x7.1'), cross = m.profile('IPE 300'), top = m.profile('CHS 127x6.35');
  const D = m.case('D', 'Peso propio y terminaciones');
  const L = m.case('L', 'Sobrecarga de uso');
  const PL = m.case('L', 'Corredor del puente');
  const PH = m.case('L', 'Corredor del puente en media luz');
  const zs = range(o.storeys + 1).map((k) => k * o.storey), zb = o.level * o.storey;
  const y0 = o.bay - o.width / 2, y1 = o.bay + o.width / 2;
  const building = (x0: number) => {
    const xs = [x0, x0 + o.bay, x0 + 2 * o.bay], ys = [0, o.bay, 2 * o.bay];
    for (const x of xs) for (const y of ys) {
      m.support(m.node(x, y, 0), 'fixed3d');
      zs.slice(1).forEach((z, k) => m.member(m.node(x, y, zs[k]!), m.node(x, y, z), col, conc));
    }
    for (const z of zs.slice(1)) {
      for (const y of ys) xs.slice(1).forEach((x, i) => m.member(m.node(xs[i]!, y, z), m.node(x, y, z), beam, conc));
      for (const x of xs) {
        const stops = Math.abs(z - zb) < 1e-9 && (x === 0 || x === o.span) ? [0, y0, o.bay, y1, 2 * o.bay] : ys;
        stops.slice(1).forEach((y, i) => m.member(m.node(x, stops[i]!, z), m.node(x, y, z), beam, conc));
      }
    }
  };
  building(-2 * o.bay);
  building(o.span);
  for (const z of zs.slice(1)) {
    m.floor(z, o.floor, D);
    m.floor(z, o.office, L);
  }
  const xs = range(o.span / o.panel + 1).map((k) => k * o.panel);
  for (const y of [y0, y1]) {
    xs.slice(1).forEach((x, i) => {
      const end = i === 0 ? { releaseI: { my: true, mz: true } } : i === xs.length - 2 ? { releaseJ: { my: true, mz: true } } : {};
      m.member(m.node(xs[i]!, y, zb), m.node(x, y, zb), chord, steel, end);
      if (i > 0 && i < xs.length - 2) m.member(m.node(xs[i]!, y, zb + o.depth), m.node(x, y, zb + o.depth), chord, steel);
      const [a, b] = i % 2 ? [m.node(xs[i]!, y, zb + o.depth), m.node(x, y, zb)] : [m.node(xs[i]!, y, zb), m.node(x, y, zb + o.depth)];
      m.member(a, b, web, steel);
    });
    for (const x of xs.slice(1, -1)) m.member(m.node(x, y, zb), m.node(x, y, zb + o.depth), web, steel);
  }
  for (const x of xs.slice(1, -1)) {
    m.member(m.node(x, y0, zb), m.node(x, o.bay, zb), cross, steel);
    m.member(m.node(x, o.bay, zb), m.node(x, y1, zb), cross, steel);
    m.member(m.node(x, y0, zb + o.depth), m.node(x, y1, zb + o.depth), top, steel);
  }
  xs.slice(1).forEach((x, i) => {
    for (const [ya, yb] of [[y0, o.bay], [o.bay, y1]] as const) {
      const q = m.quad([m.node(xs[i]!, ya, zb), m.node(x, ya, zb), m.node(x, yb, zb), m.node(xs[i]!, yb, zb)], conc, o.deck);
      m.surface(q, D, o.paving);
      m.surface(q, PL, o.corridor);
      if (x <= o.span / 2) m.surface(q, PH, o.corridor);
    }
  });
  combinations(m, [
    ['1.4 D', [[D, 1.4]]],
    ['1.2 D + 1.6 L + 1.6 Lp', [[D, 1.2], [L, 1.6], [PL, 1.6]]],
    ['1.2 D + 1.6 L + 1.6 Lp/2', [[D, 1.2], [L, 1.6], [PH, 1.6]]],
    ['D + L + Lp', [[D, 1], [L, 1], [PL, 1]]],
  ], D);
  return m;
}

export const MISC_EXAMPLES: Record<string, () => string> = {
  'pro-skybridge': () => skybridge().text(),
  'pro-clad-rack': () => cladRack().text(),
  'pro-rect-tank': () => rectangularTank().text(),
  'pro-folded-plates': () => foldedPlates().text(),
};
