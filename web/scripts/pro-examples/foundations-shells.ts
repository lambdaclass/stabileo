/**
 * Foundations and earth-retaining structures as shells on springs: cells of half a metre to a
 * metre, which the app reads as plates at their own mesh, each loaded by the pressure at its
 * depth, and the ground as springs at the nodes, its subgrade modulus times their share of area.
 * Every soil parameter is an example value, stated in the model's header.
 */
import { Model, GRAVITY, concrete } from './model';

type P3 = [number, number, number];
interface Cell { id: number; c: P3; tri: boolean; area: number; nodes: number[] }

const add = (a: P3, b: P3, k = 1): P3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];

/** Quads over the parallelogram from `o` along u and v, nu × nv of them. */
export function sheet(m: Model, o: P3, u: P3, v: P3, nu: number, nv: number, mat: number, t: number, keep: (c: P3) => boolean = () => true): Cell[] {
  const at = (i: number, j: number) => add(add(o, u, i / nu), v, j / nv);
  const id = (p: P3) => m.node(...p);
  const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / (nu * nv);
  const cells: Cell[] = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const ps = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    const c = ps.reduce((s, p) => add(s, p, 0.25), [0, 0, 0] as P3);
    if (!keep(c)) continue;
    const nodes = ps.map(id);
    cells.push({ id: m.quad(nodes as [number, number, number, number], mat, t), c, tri: false, area, nodes });
  }
  return cells;
}

/** Springs under the cells' nodes: the subgrade modulus times each node's share of their area, a share of it sideways. */
export function ground(m: Model, cells: Cell[], ks: number, sideways: number) {
  const share = new Map<number, number>();
  for (const c of cells) for (const n of c.nodes) share.set(n, (share.get(n) ?? 0) + c.area / c.nodes.length);
  for (const [n, a] of share) m.spring(n, { kz: ks * a, kx: sideways * ks * a, ky: sideways * ks * a });
}

const load = (m: Model, cells: Cell[], caseId: number, q: (c: P3) => number, dir?: [number, number, number]) => {
  for (const c of cells) { const v = q(c.c); if (Math.abs(v) > 1e-9) m.surface(c.id, caseId, v, dir, c.tri); }
};

export function pileGroup(): Model {
  const m = new Model('Grupo de pilotes con cargas horizontales', [
    'An 8 m concrete pier, 1.2 m square, on a 1.5 m cap over six piles 60 cm square and 18 m long, 2.4 m apart, carrying',
    '3000 kN dead, 1000 kN live and 300 kN of wind at its head. The soil holds each pile sideways with springs of a',
    'horizontal subgrade modulus of 10 000 kN/m3 (an example value) every metre; the piles bear at their tips.',
  ]);
  const hc = m.material('Hormigón H-30', concrete(30));
  const D = m.case('D', 'Cargas permanentes'), L = m.case('L', 'Sobrecarga de uso'), W = m.case('W', 'Viento X');
  sheet(m, [-3.6, -2.4, 0], [7.2, 0, 0], [0, 4.8, 0], 12, 8, hc, 1.5);
  const top = m.node(0, 0, 8);
  m.member(m.node(0, 0, 0), top, m.rect('C 120×120', 1.2, 1.2), hc);
  m.nodal(top, D, { fz: -3000 }); m.nodal(top, L, { fz: -1000 }); m.nodal(top, W, { fx: 300 });
  const pile = m.rect('C 60×60', 0.6, 0.6);
  for (const x of [-2.4, 0, 2.4]) for (const y of [-1.2, 1.2]) {
    for (let z = 0; z > -18; z--) m.member(m.node(x, y, z), m.node(x, y, z - 1), pile, hc);
    for (let z = -1; z > -18; z--) m.spring(m.node(x, y, z), { kx: 10000 * 0.6, ky: 10000 * 0.6 });
    m.support(m.node(x, y, -18), 'pinned3d');
  }
  m.setting('analysis', { selfWeight: [GRAVITY(D)] });
  return m;
}

/** An octagon 18 m across on a 1 m grid, its chamfers through the grid's corners, so the cells they cut are triangles. */
export function windTurbine(): Model {
  const m = new Model('Fundación de aerogenerador', [
    'An octagonal footing 18 m across and 2 m thick under a wind turbine tower, on soil springs of a subgrade modulus of',
    '50 000 kN/m3 (an example value). The tower\'s base loads are a manufacturer\'s, as example values: 3500 kN down, 800 kN',
    'across and 60 000 kN·m overturning, on the anchor cage\'s 16 points. 1.5 m of backfill over the footing outside the',
    'pedestal. IEC 61400-1 partial factors: 1.35 on the turbine loads, gravity at 1.1 against them and 0.9 for them.',
  ]);
  const hc = m.material('Hormigón H-35', concrete(35));
  const D = m.case('D', 'Cargas permanentes'), T = m.case('W', 'Cargas de la turbina');
  const inside = (x: number, y: number) => Math.abs(x) <= 9 + 1e-9 && Math.abs(y) <= 9 + 1e-9 && Math.abs(x) + Math.abs(y) <= 13 + 1e-9;
  const cells: Cell[] = [];
  for (let x = -9; x < 9; x++) for (let y = -9; y < 9; y++) {
    const ps: Array<[number, number]> = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]];
    const inn = ps.filter(([a, b]) => inside(a, b));
    if (inn.length < 3) continue;
    const nodes = inn.map(([a, b]) => m.node(a, b, 0));
    const c = inn.reduce((s, [a, b]) => add(s, [a, b, 0], 1 / inn.length), [0, 0, 0] as P3);
    const tri = inn.length === 3;
    cells.push({ id: tri ? m.tri(nodes as [number, number, number], hc, 2) : m.quad(nodes as [number, number, number, number], hc, 2), c, tri, area: tri ? 0.5 : 1, nodes });
  }
  ground(m, cells, 50000, 0.5);
  load(m, cells, D, ([x, y]) => (Math.abs(x) > 2 || Math.abs(y) > 2 ? 1.5 * 18 : 0));
  const ring: Array<[number, number]> = [];
  for (let k = -2; k <= 2; k++) ring.push([k, -2], [k, 2]);
  for (let k = -1; k <= 1; k++) ring.push([-2, k], [2, k]);
  const sx2 = ring.reduce((s, [x]) => s + x * x, 0);
  for (const [x, y] of ring) m.nodal(m.node(x, y, 0), T, { fz: -3500 / ring.length + (60000 * x) / sx2, fx: 800 / ring.length });
  m.combination('1.10 D + 1.35 T', [[D, 1.1], [T, 1.35]]);
  m.combination('0.90 D + 1.35 T', [[D, 0.9], [T, 1.35]]);
  m.combination('D + T', [[D, 1], [T, 1]]);
  m.setting('analysis', { selfWeight: [GRAVITY(D)] });
  return m;
}

export function machineBlock(): Model {
  const m = new Model('Base de máquina con aislación', [
    'A 6 x 3 m concrete block 1.5 m thick carrying a 200 kN machine, on six steel spring isolators of 5400 kN/m', 'vertically and 2700 kN/m sideways, which put its vertical frequency near 4 Hz, well below a 1500 rpm (25 Hz) machine.',
    'The machine\'s unbalanced force, 20 kN down and across, is a static case; the frequencies come from a modal analysis.',
  ]);
  const hc = m.material('Hormigón H-30', concrete(30));
  const D = m.case('D', 'Cargas permanentes'), M = m.case('L', 'Fuerza dinámica de la máquina');
  sheet(m, [0, 0, 0], [6, 0, 0], [0, 3, 0], 12, 6, hc, 1.5);
  for (const x of [0, 3, 6]) for (const y of [0, 3]) m.spring(m.node(x, y, 0), { kz: 5400, kx: 2700, ky: 2700 });
  for (const [x, y] of [[2.5, 1], [3.5, 1], [2.5, 2], [3.5, 2]] as const) m.nodal(m.node(x, y, 0), D, { fz: -50 });
  m.nodal(m.node(3, 1.5, 0), M, { fz: -20, fy: 20 });
  m.combination('1.20 D + 1.60 M', [[D, 1.2], [M, 1.6]]);
  m.combination('D + M', [[D, 1], [M, 1]]);
  m.setting('analysis', { selfWeight: [GRAVITY(D)] });
  return m;
}

export function slabOnGrade(): Model {
  const m = new Model('Losa sobre terreno de depósito', [
    'A 24 x 24 m warehouse floor slab 20 cm thick on soil springs of a subgrade modulus of 30 000 kN/m3 (an example', 'value), loaded by three double rows of racks, 50 kN on each leg every 2 m, and a forklift\'s 70 kN axle in an aisle.',
  ]);
  const hc = m.material('Hormigón H-30', concrete(30));
  const D = m.case('D', 'Cargas permanentes'), R = m.case('L', 'Estanterías'), F = m.case('L', 'Autoelevador');
  const cells = sheet(m, [0, 0, 0], [24, 0, 0], [0, 24, 0], 24, 24, hc, 0.2);
  ground(m, cells, 30000, 0.3);
  for (const y of [4, 5, 11, 12, 18, 19]) for (let x = 2; x <= 22; x += 2) m.nodal(m.node(x, y, 0), R, { fz: -50 });
  for (const y of [8, 9]) m.nodal(m.node(12, y, 0), F, { fz: -35 });
  m.setting('analysis', { selfWeight: [GRAVITY(D)] });
  return m;
}

const RANKINE = { ka: 1 / 3, gamma: 18, surcharge: 10 };

/**
 * A retaining wall's cases and combinations (ASCE 7 2.3.1: 1.6 H, 0.9 D when it resists): its weight and
 * the fill's, the earth pressure with the surcharge's share of it, and the surcharge standing on the heel.
 */
function retainingCases(m: Model, heel = true) {
  const D = m.case('D', 'Cargas permanentes'), H = m.case('H', 'Empuje del suelo');
  const L = heel ? m.case('L', 'Sobrecarga en el relleno') : 0;
  const live: Array<[number, number]> = heel ? [[L, 1.6]] : [];
  const tag = heel ? ' + 1.60 L' : '';
  m.combination(`1.20 D + 1.60 H${tag}`, [[D, 1.2], [H, 1.6], ...live]);
  m.combination(`0.90 D + 1.60 H${tag}`, [[D, 0.9], [H, 1.6], ...live]);
  m.combination(heel ? 'D + H + L' : 'D + H', [[D, 1], [H, 1], ...(heel ? [[L, 1]] as Array<[number, number]> : [])]);
  m.setting('analysis', { selfWeight: [GRAVITY(D)] });
  return { D, H, L };
}

export function cantileverWall(): Model {
  const m = new Model('Muro en voladizo', [
    'A 10 m long cantilever retaining wall, 4 m high and 30 cm thick, on a 3 m base 50 cm thick: 1 m of toe, the heel', 'under the fill. Rankine active pressure with Ka = 1/3, a fill of 18 kN/m3 and 10 kPa on it; the base on soil springs',
    'of 30 000 kN/m3, sideways 0.3 of that for the friction. Soil values are examples.',
  ]);
  const hc = m.material('Hormigón H-25', concrete(25));
  const { D, H, L } = retainingCases(m);
  const h = 4, { ka, gamma, surcharge } = RANKINE;
  const wall = sheet(m, [0, 0, 0], [0, 10, 0], [0, 0, h], 10, 8, hc, 0.3);
  const base = sheet(m, [-1, 0, 0], [3, 0, 0], [0, 10, 0], 6, 10, hc, 0.5);
  ground(m, base, 30000, 0.3);
  load(m, wall, H, ([, , z]) => ka * gamma * (h - z), [-1, 0, 0]);
  load(m, wall, H, () => ka * surcharge, [-1, 0, 0]);
  const heel = base.filter((c) => c.c[0] > 0.2);
  load(m, heel, D, () => gamma * h);
  load(m, heel, L, () => surcharge);
  return m;
}

export function counterfortWall(): Model {
  const m = new Model('Muro con contrafuertes', [
    'A 12 m long retaining wall 7 m high and 25 cm thick, held every 3 m by counterforts 30 cm thick on the fill side,', 'on a base 4.5 m wide and 60 cm thick. Rankine active pressure, Ka = 1/3, fill 18 kN/m3 with 10 kPa on it, the base on',
    'soil springs of 30 000 kN/m3, sideways 0.3 of that. Soil values are examples.',
  ]);
  const hc = m.material('Hormigón H-25', concrete(25));
  const { D, H, L } = retainingCases(m);
  const h = 7, heelTo = 3.5, { ka, gamma, surcharge } = RANKINE;
  const wall = sheet(m, [0, 0, 0], [0, 12, 0], [0, 0, h], 12, 7, hc, 0.25);
  const base = sheet(m, [-1, 0, 0], [heelTo + 1, 0, 0], [0, 12, 0], 9, 12, hc, 0.6);
  ground(m, base, 30000, 0.3);
  for (const y of [3, 6, 9]) {
    for (let i = 0; i < 7; i++) for (let k = 0; k < 7; k++) {
      const x0 = i * 0.5, z0 = k, under = (x: number, z: number) => z <= 2 * (heelTo - x) + 1e-9;
      const ps: P3[] = [[x0, y, z0], [x0 + 0.5, y, z0], [x0 + 0.5, y, z0 + 1], [x0, y, z0 + 1]];
      const inn = ps.filter(([x, , z]) => under(x, z));
      if (inn.length < 3) continue;
      const nodes = inn.map((p) => m.node(...p));
      if (inn.length === 3) m.tri(nodes as [number, number, number], hc, 0.3); else m.quad(nodes as [number, number, number, number], hc, 0.3);
    }
  }
  load(m, wall, H, ([, , z]) => ka * gamma * (h - z), [-1, 0, 0]);
  load(m, wall, H, () => ka * surcharge, [-1, 0, 0]);
  const heel = base.filter((c) => c.c[0] > 0.2);
  load(m, heel, D, () => gamma * h);
  load(m, heel, L, () => surcharge);
  return m;
}

/** A one-metre strip of a wall retaining an excavation: the pressure behind it as member loads, the ground in front below the dig as springs. */
function stripWall(m: Model, o: { depth: number; dig: number; section: number; mat: number; k0: number; kh: number }) {
  const { D, H } = retainingCases(m, false);
  const step = 0.5, zs = Array.from({ length: Math.round(o.depth / step) + 1 }, (_, i) => -i * step);
  const els = zs.slice(1).map((z, i) => m.member(m.node(0, 0, zs[i]!), m.node(0, 0, z), o.section, o.mat));
  els.forEach((el, i) => {
    const [z0, z1] = [-zs[i]!, -zs[i + 1]!];
    m.global(el, H, { x: -o.k0 * (18 * z0 + 10) }, { x: -o.k0 * (18 * z1 + 10) });
  });
  for (const z of zs) if (-z > o.dig + 1e-9 && z > -o.depth + 1e-9) m.spring(m.node(0, 0, z), { kx: o.kh * step, ky: o.kh * step });
  m.bearing(m.node(0, 0, -o.depth), { tx: true, ty: true, rz: true });
  return { D, H };
}

export function anchoredSheetPile(): Model {
  const m = new Model('Tablestaca anclada', [
    'A 1 m strip of a steel sheet pile wall 12 m long retaining a 6 m excavation, held by tiebacks at 1.5 m every 2.5 m,', 'inclined 30° and pretensioned to 150 kN per metre of wall. Rankine active pressure behind (Ka = 1/3, 18 kN/m3, 10 kPa', 'on the fill); in front, below the dig, horizontal springs of 15 000 kN/m3. Soil values are examples.',
  ]);
  const steel = m.material('Acero S355', { e: 210000, nu: 0.3, rho: 78.5, alpha: 1.2e-5, fy: 355, fu: 510 });
  const pile = m.declared('AZ 18 / m', { a: 0.015, iy: 0.000342, iz: 0.000342, j: 1e-6 });
  const { D } = stripWall(m, { depth: 12, dig: 6, section: pile, mat: steel, k0: 1 / 3, kh: 15000 });
  const tie = m.declared('Ø40 / 2.5 m', { a: 0.00126 / 2.5, iy: 1e-9, iz: 1e-9, j: 2e-9 });
  const len = 12, a = (30 * Math.PI) / 180, end = m.node(len * Math.cos(a), 0, -1.5 - len * Math.sin(a));
  const el = m.member(m.node(0, 0, -1.5), end, tie, steel, {}, 'truss');
  m.strain(el, D, -150 / (210e6 * (0.00126 / 2.5)));
  m.support(end, 'pinned3d');
  return m;
}

export function strutDiaphragmWall(): Model {
  const m = new Model('Excavación de subsuelos con muro colado y puntales', [
    'A 1 m strip of a 60 cm diaphragm wall 18 m deep around a 20 m wide, 9 m deep excavation for two basements, held by', 'steel struts at 2 m and 6 m every 5 m, which meet their twins from the far wall at the middle. At-rest pressure behind',
    '(K0 = 0.5, 18 kN/m3, 10 kPa on the ground); in front, below the dig, springs of 20 000 kN/m3. Soil values are examples.',
  ]);
  const hc = m.material('Hormigón H-30', concrete(30));
  const wall = m.declared('60 cm / m', { a: 0.6, iy: 0.018, iz: 0.018, j: 0.0432 });
  stripWall(m, { depth: 18, dig: 9, section: wall, mat: hc, k0: 0.5, kh: 20000 });
  const steel = m.material('Acero F-24', { e: 200000, nu: 0.3, rho: 77, alpha: 1.2e-5, fy: 240, fu: 370, gradeId: 'iram-f24' });
  const strut = m.declared('CHS 508 × 12.7 / 5 m', { a: 0.0198 / 5, iy: 0.00061 / 5, iz: 0.00061 / 5, j: 0.00122 / 5 });
  for (const z of [-2, -6]) {
    const mid = m.node(-10, 0, z);
    m.member(m.node(0, 0, z), mid, strut, steel, {}, 'truss');
    m.bearing(mid, { tx: true, ty: true, rz: true });
  }
  return m;
}

export function buriedTank(): Model {
  const m = new Model('Cisterna enterrada', [
    'A buried concrete tank 8 x 6 m and 4 m high, walls 25 cm, floor 30 cm and roof 20 cm under 50 cm of soil. Water inside', 'to 3.6 m, at-rest soil pressure outside (K0 = 0.5, 18 kN/m3); the floor on springs of 30 000 kN/m3 (an example value).',
    'Full with no soil around it is the leak test; empty, the soil alone pushes. 1.4 on the water (CIRSOC 201, as F), 1.6 on the soil.',
  ]);
  const hc = m.material('Hormigón H-30', concrete(30));
  const D = m.case('D', 'Cargas permanentes'), F = m.case('F', 'Agua'), H = m.case('H', 'Empuje del suelo');
  const [X, Y, Z] = [8, 6, 4];
  const floor = sheet(m, [0, 0, 0], [X, 0, 0], [0, Y, 0], 8, 6, hc, 0.3);
  const roof = sheet(m, [0, 0, Z], [X, 0, 0], [0, Y, 0], 8, 6, hc, 0.2);
  const walls = [
    { c: sheet(m, [0, 0, 0], [X, 0, 0], [0, 0, Z], 8, 8, hc, 0.25), out: [0, -1, 0] as [number, number, number] },
    { c: sheet(m, [0, Y, 0], [X, 0, 0], [0, 0, Z], 8, 8, hc, 0.25), out: [0, 1, 0] as [number, number, number] },
    { c: sheet(m, [0, 0, 0], [0, Y, 0], [0, 0, Z], 6, 8, hc, 0.25), out: [-1, 0, 0] as [number, number, number] },
    { c: sheet(m, [X, 0, 0], [0, Y, 0], [0, 0, Z], 6, 8, hc, 0.25), out: [1, 0, 0] as [number, number, number] },
  ];
  ground(m, floor, 30000, 0.3);
  load(m, roof, D, () => 0.5 * 18);
  load(m, floor, F, () => 10 * 3.6);
  for (const w of walls) {
    load(m, w.c, F, ([, , z]) => Math.max(0, 10 * (3.6 - z)), w.out);
    load(m, w.c, H, ([, , z]) => 0.5 * 18 * (Z + 0.5 - z), w.out.map((v) => -v) as [number, number, number]);
  }
  m.combination('1.40 D + 1.40 F', [[D, 1.4], [F, 1.4]]);
  m.combination('1.20 D + 1.60 H', [[D, 1.2], [H, 1.6]]);
  m.combination('1.20 D + 1.20 F + 1.60 H', [[D, 1.2], [F, 1.2], [H, 1.6]]);
  m.combination('D + F', [[D, 1], [F, 1]]);
  m.combination('D + H', [[D, 1], [H, 1]]);
  m.setting('analysis', { selfWeight: [GRAVITY(D)] });
  return m;
}

export function abutment(): Model {
  const m = new Model('Estribo de puente', [
    'A bridge abutment: a 10 m wide front wall 6 m high and 1 m thick with two 3.5 m wing walls 50 cm thick, on a 5 m footing', '1 m thick on soil springs of 40 000 kN/m3 (an example value). The deck rests on four bearings on the wall\'s top:',
    '600 kN dead and 300 kN live each. At-rest pressure from the fill (K0 = 0.5, 19 kN/m3) and the live surcharge as 0.6 m of',
    'soil (AASHTO LRFD 3.11.6.4). AASHTO Strength I: 1.25 DC, 1.35 EV, 1.50 EH, 1.75 LL, and 0.90 DC when it resists.',
  ]);
  const hc = m.material('Hormigón H-30', concrete(30));
  const DC = m.case('D', 'Cargas permanentes (DC)'), EV = m.case('D', 'Peso del relleno (EV)'), EH = m.case('H', 'Empuje del suelo (EH)'), LL = m.case('L', 'Carga viva y sobrecarga (LL)');
  const h = 6, g = 19, k0 = 0.5, ls = 0.6 * g;
  const front = sheet(m, [0, 0, 0], [0, 10, 0], [0, 0, h], 10, 6, hc, 1);
  const wings = [0, 10].map((y) => ({ c: sheet(m, [0, y, 0], [3.5, 0, 0], [0, 0, h], 7, 6, hc, 0.5), out: [0, y === 0 ? -1 : 1, 0] as [number, number, number] }));
  const base = sheet(m, [-1.5, 0, 0], [5, 0, 0], [0, 10, 0], 10, 10, hc, 1);
  ground(m, base, 40000, 0.3);
  load(m, front, EH, ([, , z]) => k0 * g * (h - z), [-1, 0, 0]);
  load(m, front, LL, () => k0 * ls, [-1, 0, 0]);
  for (const w of wings) { load(m, w.c, EH, ([, , z]) => k0 * g * (h - z), w.out); load(m, w.c, LL, () => k0 * ls, w.out); }
  const heel = base.filter((c) => c.c[0] > 0.5);
  load(m, heel, EV, () => g * h);
  load(m, heel, LL, () => ls);
  for (const y of [2, 4, 6, 8]) { m.nodal(m.node(0, y, h), DC, { fz: -600 }); m.nodal(m.node(0, y, h), LL, { fz: -300 }); }
  m.combination('1.25 DC + 1.35 EV + 1.50 EH + 1.75 LL', [[DC, 1.25], [EV, 1.35], [EH, 1.5], [LL, 1.75]]);
  m.combination('0.90 DC + 1.00 EV + 1.50 EH + 1.75 LL', [[DC, 0.9], [EV, 1], [EH, 1.5], [LL, 1.75]]);
  m.combination('DC + EV + EH + LL', [[DC, 1], [EV, 1], [EH, 1], [LL, 1]]);
  m.setting('analysis', { selfWeight: [GRAVITY(DC)] });
  return m;
}

export const FOUNDATION_SHELLS: Record<string, () => string> = {
  'pro-pile-group-lateral': () => pileGroup().text(),
  'pro-wind-turbine-footing': () => windTurbine().text(),
  'pro-machine-foundation': () => machineBlock().text(),
  'pro-slab-on-grade': () => slabOnGrade().text(),
  'pro-cantilever-wall': () => cantileverWall().text(),
  'pro-counterfort-wall': () => counterfortWall().text(),
  'pro-anchored-sheet-pile': () => anchoredSheetPile().text(),
  'pro-strutted-diaphragm-wall': () => strutDiaphragmWall().text(),
  'pro-buried-tank': () => buriedTank().text(),
  'pro-bridge-abutment': () => abutment().text(),
};
