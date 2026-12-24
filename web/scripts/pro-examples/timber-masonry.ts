import { roofLiveLoad } from '../../src/lib/codes/cirsoc101/roof-live';
import { CP_WINDWARD_WALL, cpLeewardWall, G_RIGID, roofCp } from '../../src/lib/codes/cirsoc102/wind';
import { Model, STEEL, concrete, range } from './model';
import { GL28H, combinations, glulamArchHall, qAt, roofCombos, type Combo } from './stadium-examples';

/** EN 338 C24, the catalogue's grade: E0,mean 11 000 MPa, mean density 420 kg/m³. */
const C24 = { e: 11000, nu: 0.3, rho: 4.1, alpha: 5e-6, fy: 24, gradeId: 'en338-c24' };
/** EN 12369-1 OSB/3: in-plane E 3 800 MPa, 550 kg/m³. */
const OSB3 = { e: 3800, nu: 0.3, rho: 5.4, alpha: 5e-6 };
/** Cross-laminated timber as an isotropic plate: example values. */
const CLT = { e: 6000, nu: 0.3, rho: 4.2, alpha: 5e-6, gradeId: 'en338-c24' };
/** Masonry stiffness and weight: example values, the catalogue has no masonry. */
const BRICK = { e: 1800, nu: 0.25, rho: 17, alpha: 6e-6 };
const BLOCK = { e: 4000, nu: 0.25, rho: 15, alpha: 9e-6 };
const TILE = { e: 3000, nu: 0.2, rho: 16, alpha: 6e-6 };
/** The seismic coefficient of the static method in the masonry examples: an example value. */
export const SEISMIC_C = 0.15;

type P = [number, number, number];

/** Wind across a gable roof, CIRSOC 102-2025 Figura 2.4-1, with internal pressure of each sign: one case for each. */
function gableWind(m: Model, h: number, L: number, slope: number, B: number) {
  const qh = qAt(h, false, L, B), cp = roofCp(h / L, slope);
  const windward = Math.min(...cp.windward), leeward = cp.leeward[0]!;
  return ([0.18, -0.18] as const).map((gcpi) => ({
    id: m.case('W', `Viento transversal, presión interior ${gcpi > 0 ? '+' : '−'}`),
    tag: `W${gcpi > 0 ? '+' : '−'}`,
    roof: (side: -1 | 1) => qh * (G_RIGID * (side < 0 ? windward : leeward) - gcpi),
    wall: (side: -1 | 1) => qh * (G_RIGID * (side < 0 ? CP_WINDWARD_WALL : cpLeewardWall(L / B)) - gcpi),
  }));
}

export const TRUSS = { span: 8, pitch: 30, spacing: 0.6, count: 9, eave: 3, tiles: 0.6, ceiling: 0.25 };

function timberRoofTruss(): Model {
  const o = TRUSS;
  const m = new Model('Cabriada de madera de techo', [
    `${o.count} Fink trusses of C24 timber ${o.spacing} m apart over an ${o.span} m span at ${o.pitch}°, chords of 45 × 145 mm with nailed webs, on the walls`,
    `of a house: one end pinned, the other free to slide. Battens tie them together and brace the end bays.`,
  ]);
  const wood = m.material('Madera C24', C24);
  const chord = m.rect('45×145', 0.045, 0.145), web = m.rect('45×95', 0.045, 0.095), batten = m.rect('50×75', 0.05, 0.075);
  const D = m.case('D', 'Peso propio, tejas y cielorraso');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const t = Math.tan((o.pitch * Math.PI) / 180), rise = (o.span / 2) * t;
  const winds = gableWind(m, o.eave + rise / 2, o.span, o.pitch, (o.count - 1) * o.spacing);
  const lr = roofLiveLoad({ weight: 'heavy', atM2: o.spacing * o.span / 2, slopePercent: t * 100 }).lr;
  const top = (x: number, y: number) => m.node(x, y, o.eave + (x <= o.span / 2 ? x : o.span - x) * t);
  const bot = (x: number, y: number) => m.node(x, y, o.eave);
  const xsTop = [0, o.span / 4, o.span / 2, (3 * o.span) / 4, o.span], xsBot = [0, o.span / 3, (2 * o.span) / 3, o.span];
  for (let k = 0; k < o.count; k++) {
    const y = k * o.spacing, s = k === 0 || k === o.count - 1 ? o.spacing / 2 : o.spacing;
    xsTop.slice(1).forEach((x, i) => {
      const x0 = xsTop[i]!, el = m.member(i === 0 ? bot(0, y) : top(x0, y), i === 3 ? bot(o.span, y) : top(x, y), chord, wood);
      const len = Math.hypot(x - x0, (x - x0) * t), side: -1 | 1 = x <= o.span / 2 ? -1 : 1;
      m.global(el, D, { z: -o.tiles * s });
      m.global(el, Lr, { z: -lr * s * ((x - x0) / len) });
      const n = [side * Math.sin((o.pitch * Math.PI) / 180), Math.cos((o.pitch * Math.PI) / 180)];
      for (const w of winds) m.global(el, w.id, { x: -w.roof(side) * s * n[0]!, z: -w.roof(side) * s * n[1]! });
    });
    xsBot.slice(1).forEach((x, i) => m.global(m.member(bot(xsBot[i]!, y), bot(x, y), chord, wood), D, { z: -o.ceiling * s }));
    for (const [a, b] of [[top(o.span / 4, y), bot(o.span / 3, y)], [bot(o.span / 3, y), top(o.span / 2, y)], [top(o.span / 2, y), bot((2 * o.span) / 3, y)], [bot((2 * o.span) / 3, y), top((3 * o.span) / 4, y)]]) m.member(a!, b!, web, wood, {}, 'truss');
    m.restrain(bot(0, y), { tx: true, ty: true, tz: true });
    m.restrain(bot(o.span, y), { ty: true, tz: true });
    if (k + 1 === o.count) continue;
    for (const x of xsTop.slice(1, -1)) m.member(top(x, y), top(x, y + o.spacing), batten, wood);
    if (k === 0 || k === o.count - 2) xsTop.slice(1).forEach((x, i) => {
      const a = i === 0 ? bot(0, y) : top(xsTop[i]!, y), b = i === 3 ? bot(o.span, y + o.spacing) : top(x, y + o.spacing);
      m.member(a, b, batten, wood, {}, 'truss');
    });
  }
  combinations(m, roofCombos(D, Lr, winds.map((w) => [w.id, w.tag])), D, false);
  return m;
}

export const PORTAL = { span: 24, eave: 5, pitch: 15, frames: 6, bay: 5, segments: 5, deck: 0.4 };

function glulamPortal(): Model {
  const o = PORTAL;
  const m = new Model('Pórtico de madera laminada', [
    `${o.frames} three-hinged portal frames of GL28h glulam ${o.bay} m apart, ${o.span} m span, ${o.eave} m to the eaves and ${o.pitch}° roofs, pinned at the`,
    `feet and hinged at the ridge; glulam purlins and steel bracing in the end bays of the roof and the walls.`,
  ]);
  const wood = m.material('Madera laminada GL28h', GL28H);
  const steel = m.material('Acero F-24', STEEL);
  const frame = m.rect('GL 200×900', 0.2, 0.9), purlin = m.rect('GL 120×360', 0.12, 0.36), brace = m.profile('CHS 63.5x4');
  const D = m.case('D', 'Peso propio y cubierta');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const t = Math.tan((o.pitch * Math.PI) / 180), rise = (o.span / 2) * t, length = (o.frames - 1) * o.bay;
  const winds = gableWind(m, o.eave + rise / 2, o.span, o.pitch, length);
  const lr = roofLiveLoad({ weight: 'light', atM2: o.bay * (o.span / 2 / o.segments), slopePercent: t * 100 }).lr;
  const roof = (k: number, y: number): P => { const x = (o.span * k) / (2 * o.segments); return [x, y, o.eave + (x <= o.span / 2 ? x : o.span - x) * t]; };
  const at = (p: P) => m.node(...p);
  for (let f = 0; f < o.frames; f++) {
    const y = f * o.bay, s = f === 0 || f === o.frames - 1 ? o.bay / 2 : o.bay;
    for (const [x, side] of [[0, -1], [o.span, 1]] as const) {
      const base = m.node(x, y, 0), mid = m.node(x, y, o.eave / 2), eave = m.node(x, y, o.eave);
      m.support(base, 'pinned3d');
      for (const [a, b] of [[base, mid], [mid, eave]]) {
        const el = m.member(a!, b!, frame, wood);
        for (const w of winds) m.global(el, w.id, { x: -side * w.wall(side) * s });
      }
    }
    for (let k = 0; k < 2 * o.segments; k++) {
      const a = roof(k, y), b = roof(k + 1, y), side: -1 | 1 = k < o.segments ? -1 : 1;
      const el = m.member(at(a), at(b), frame, wood, k === o.segments - 1 ? { releaseJ: { my: true, mz: true } } : {});
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
      m.global(el, D, { z: -o.deck * s });
      m.global(el, Lr, { z: -lr * s * (Math.abs(b[0] - a[0]) / len) });
      const n = [side * Math.sin((o.pitch * Math.PI) / 180), Math.cos((o.pitch * Math.PI) / 180)];
      for (const w of winds) m.global(el, w.id, { x: -w.roof(side) * s * n[0]!, z: -w.roof(side) * s * n[1]! });
    }
    if (f + 1 === o.frames) continue;
    for (let k = 0; k <= 2 * o.segments; k++) m.member(at(roof(k, y)), at(roof(k, y + o.bay)), purlin, wood);
    if (f === 0 || f === o.frames - 2) {
      for (let k = 0; k < 2 * o.segments; k++) {
        m.member(at(roof(k, y)), at(roof(k + 1, y + o.bay)), brace, steel, {}, 'truss');
        m.member(at(roof(k + 1, y)), at(roof(k, y + o.bay)), brace, steel, {}, 'truss');
      }
      for (const x of [0, o.span]) {
        m.member(m.node(x, y, 0), m.node(x, y + o.bay, o.eave), brace, steel, {}, 'truss');
        m.member(m.node(x, y + o.bay, 0), m.node(x, y, o.eave), brace, steel, {}, 'truss');
      }
    }
  }
  combinations(m, roofCombos(D, Lr, winds.map((w) => [w.id, w.tag])), D);
  return m;
}

function glulamArches(): Model {
  return glulamArchHall({ length: 48, width: 50, rise: 0.24, spacing: 6, segments: 10, springing: 1, deck: 0.5, oval: false, arch: [0.24, 1.4], purlin: [0.14, 0.48] }, 'Arcos laminados de gran luz', [
    'A sports hall 48 m long roofed by two-hinged GL28h glulam arches every 6 m spanning 50 m with a 12 m rise, pinned on concrete',
    'footings; glulam purlins between them and steel bracing in the end bays.',
  ]);
}

export const HOUSE = { x: 9.6, y: 7.2, storey: 2.7, stud: 0.6, joist: 0.6, finish: 1, roofing: 0.6, live: 2 };

function timberFrameHouse(): Model {
  const o = HOUSE;
  const m = new Model('Vivienda de entramado de madera', [
    `A two-storey ${o.x} × ${o.y} m house of C24 timber frame: studs of 45 × 145 mm every ${o.stud} m sheathed with 15 mm OSB, a bearing wall`,
    `down the middle, floor and roof joists of 45 × 220 mm under 18 mm OSB. The sheathing is what braces the house against wind.`,
  ]);
  const wood = m.material('Madera C24', C24);
  const osb = m.material('OSB/3', OSB3);
  const stud = m.rect('45×145', 0.045, 0.145), joist = m.rect('45×220', 0.045, 0.22);
  const D = m.case('D', 'Peso propio y terminaciones');
  const L = m.case('L', 'Sobrecarga de uso');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const qh = qAt(2 * o.storey, false, o.x, o.y);
  const Wx = m.case('W', 'Viento X'), Wy = m.case('W', 'Viento Y');
  const lr = roofLiveLoad({ weight: 'heavy', atM2: o.stud * o.y / 2, slopePercent: 0 }).lr;
  const xs = range(Math.round(o.x / o.stud) + 1).map((k) => k * o.stud), ysStud = range(Math.round(o.y / o.stud) + 1).map((k) => k * o.stud);
  const ysJoist = range(Math.round(o.y / o.joist) + 1).map((k) => k * o.joist);
  const levels = [0, o.storey, 2 * o.storey];
  const wall = (pts: Array<[number, number]>, z0: number, wind?: { id: number; q: number; dir: P }) => {
    const zs = [z0, z0 + o.storey / 2, z0 + o.storey];
    pts.forEach(([x, y], k) => {
      for (let r = 1; r < zs.length; r++) m.member(m.node(x, y, zs[r - 1]!), m.node(x, y, zs[r]!), stud, wood);
      if (k === 0) return;
      const [px, py] = pts[k - 1]!;
      for (const z of [z0, z0 + o.storey]) m.member(m.node(px, py, z), m.node(x, y, z), stud, wood);
      for (let r = 1; r < zs.length; r++) {
        const q = m.quad([m.node(px, py, zs[r - 1]!), m.node(x, y, zs[r - 1]!), m.node(x, y, zs[r]!), m.node(px, py, zs[r]!)], osb, 0.015);
        if (wind) m.surface(q, wind.id, wind.q, wind.dir);
      }
    });
  };
  const lee = (a: number, b: number) => qh * G_RIGID * cpLeewardWall(a / b);
  for (const z0 of levels.slice(0, -1)) {
    wall(xs.map((x) => [x, 0]), z0, { id: Wy, q: qh * G_RIGID * CP_WINDWARD_WALL, dir: [0, 1, 0] });
    wall(xs.map((x) => [x, o.y]), z0, { id: Wy, q: -lee(o.y, o.x), dir: [0, 1, 0] });
    wall(xs.map((x) => [x, o.y / 2]), z0);
    wall(ysStud.map((y) => [0, y]), z0, { id: Wx, q: qh * G_RIGID * CP_WINDWARD_WALL, dir: [1, 0, 0] });
    wall(ysStud.map((y) => [o.x, y]), z0, { id: Wx, q: -lee(o.x, o.y), dir: [1, 0, 0] });
  }
  for (const x of xs) for (const y of [0, o.y / 2, o.y]) m.support(m.node(x, y, 0), 'pinned3d');
  for (const y of ysStud) for (const x of [0, o.x]) m.support(m.node(x, y, 0), 'pinned3d');
  for (const z of levels.slice(1)) {
    const roofLevel = z === levels[levels.length - 1];
    for (const x of xs) ysJoist.slice(1).forEach((y, k) => m.member(m.node(x, ysJoist[k]!, z), m.node(x, y, z), joist, wood));
    xs.slice(1).forEach((x, i) => ysJoist.slice(1).forEach((y, k) => {
      const q = m.quad([m.node(xs[i]!, ysJoist[k]!, z), m.node(x, ysJoist[k]!, z), m.node(x, y, z), m.node(xs[i]!, y, z)], osb, 0.018);
      m.surface(q, D, roofLevel ? o.roofing : o.finish);
      m.surface(q, roofLevel ? Lr : L, roofLevel ? lr : o.live);
    }));
  }
  combinations(m, roofCombos(D, Lr, [[Wx, 'Wx'], [Wy, 'Wy']], L), D, false);
  return m;
}

export const CLT_TOWER = { floors: 8, storey: 3.1, xs: [0, 3, 6, 9, 12, 15, 18], ys: [0, 2, 4, 7, 10, 12, 14], core: [6, 12, 4, 10], slab: 0.2, wall: 0.2, finish: 2.5, live: 2 };

function cltTower(): Model {
  const o = CLT_TOWER;
  const m = new Model('Torre de madera en altura (CLT)', [
    `Eight storeys of ${o.storey} m on an 18 × 14 m plan: a core of 200 mm CLT walls, 200 mm CLT floor plates on GL28h beams of 240 × 600 mm,`,
    'and GL28h columns of 400 × 400 mm on the grid. The CLT is an isotropic plate of 6 000 MPa, an example value.',
  ]);
  const wood = m.material('Madera laminada GL28h', GL28H);
  const clt = m.material('CLT', CLT);
  const col = m.rect('GL 400×400', 0.4, 0.4), beam = m.rect('GL 240×600', 0.24, 0.6);
  const D = m.case('D', 'Peso propio y terminaciones');
  const L = m.case('L', 'Sobrecarga de uso');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const Wx = m.case('W', 'Viento X'), Wy = m.case('W', 'Viento Y');
  const H = o.floors * o.storey, Lx = 18, Ly = 14;
  const lr = roofLiveLoad({ weight: 'heavy', atM2: 100, slopePercent: 0 }).lr;
  const [cx0, cx1, cy0, cy1] = o.core;
  const gx = [0, 6, 12, 18], gy = [0, 4, 10, 14];
  const inCore = (x: number, y: number) => (x === cx0 || x === cx1) && (y === cy0 || y === cy1);
  const levels = range(o.floors + 1).map((k) => k * o.storey);
  for (const x of gx) for (const y of gy) {
    if (inCore(x, y)) continue;
    m.support(m.node(x, y, 0), 'fixed3d');
    levels.slice(1).forEach((z, k) => m.member(m.node(x, y, levels[k]!), m.node(x, y, z), col, wood));
  }
  const wallLines: Array<[P, P]> = [[[cx0, cy0, 0], [cx0, cy1, 0]], [[cx1, cy0, 0], [cx1, cy1, 0]], [[cx0, cy0, 0], [cx1, cy0, 0]], [[cx0, cy1, 0], [cx1, cy1, 0]]];
  for (const [a, b] of wallLines) {
    const pts = (a[0] === b[0] ? o.ys.filter((y) => y >= a[1] && y <= b[1]).map((y): [number, number] => [a[0], y]) : o.xs.filter((x) => x >= a[0] && x <= b[0]).map((x): [number, number] => [x, a[1]]));
    for (const [x, y] of pts) m.support(m.node(x, y, 0), 'fixed3d');
    levels.slice(1).forEach((z, k) => pts.slice(1).forEach(([x, y], i) => {
      const [px, py] = pts[i]!;
      m.quad([m.node(px, py, levels[k]!), m.node(x, y, levels[k]!), m.node(x, y, z), m.node(px, py, z)], clt, o.wall);
    }));
  }
  for (const [k, z] of levels.slice(1).entries()) {
    const roof = k === o.floors - 1;
    for (const y of gy) o.xs.slice(1).forEach((x, i) => { if (!(y === cy0 || y === cy1) || x <= cx0 || o.xs[i]! >= cx1) m.member(m.node(o.xs[i]!, y, z), m.node(x, y, z), beam, wood); });
    for (const x of gx) o.ys.slice(1).forEach((y, i) => { if (!(x === cx0 || x === cx1) || y <= cy0 || o.ys[i]! >= cy1) m.member(m.node(x, o.ys[i]!, z), m.node(x, y, z), beam, wood); });
    o.xs.slice(1).forEach((x, i) => o.ys.slice(1).forEach((y, j) => {
      const q = m.quad([m.node(o.xs[i]!, o.ys[j]!, z), m.node(x, o.ys[j]!, z), m.node(x, y, z), m.node(o.xs[i]!, y, z)], clt, o.slab);
      m.surface(q, D, o.finish);
      m.surface(q, roof ? Lr : L, roof ? lr : o.live);
    }));
    const zMid = z - o.storey / 2, trib = roof ? o.storey / 2 : o.storey;
    for (const [id, along, across, faceLen] of [[Wx, 'y', 'x', Ly], [Wy, 'x', 'y', Lx]] as const) {
      const pw = qAt(Math.max(zMid, 4.6), false, across === 'x' ? Lx : Ly, faceLen) * G_RIGID * CP_WINDWARD_WALL;
      const pl = qAt(H, false, across === 'x' ? Lx : Ly, faceLen) * G_RIGID * -cpLeewardWall((across === 'x' ? Lx : Ly) / faceLen);
      const face = along === 'y' ? o.ys : o.xs;
      const F = (pw + pl) * faceLen * trib;
      face.forEach((v, i) => {
        const w = ((face[i + 1] ?? v) - (face[i - 1] ?? v)) / 2 / faceLen;
        m.nodal(along === 'y' ? m.node(0, v, z) : m.node(v, 0, z), id, along === 'y' ? { fx: F * w } : { fy: F * w });
      });
    }
  }
  combinations(m, roofCombos(D, Lr, [[Wx, 'Wx'], [Wy, 'Wy']], L), D, false);
  return m;
}

export const GRIDSHELL = { x: 36, y: 24, step: 2, height: 7, lath: [0.12, 0.12] as [number, number], cover: 0.25 };

function timberGridshell(): Model {
  const o = GRIDSHELL;
  const m = new Model('Gridshell de madera laminada', [
    `A ${o.x} × ${o.y} m timber gridshell of double laths bolted at every crossing on a ${o.step} m grid, pinned all round the edge. Its shape is the`,
    `inverted hanging net of uniform force densities under a uniform load, scaled to ${o.height} m: a funicular shape for its own weight.`,
  ]);
  const wood = m.material('Madera C24', C24);
  const lath = m.rect('Listones 2 × 60×120', ...o.lath);
  const D = m.case('D', 'Peso propio y cubierta');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const nx = o.x / o.step, ny = o.y / o.step;
  const id = (i: number, j: number) => (i - 1) * (ny - 1) + (j - 1);
  const free = (nx - 1) * (ny - 1);
  const A = Array.from({ length: free }, () => Array<number>(free).fill(0)), rhs = Array<number>(free).fill(1);
  for (let i = 1; i < nx; i++) for (let j = 1; j < ny; j++) {
    const r = id(i, j);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di!, b = j + dj!;
      A[r]![r]! += 1;
      if (a > 0 && a < nx && b > 0 && b < ny) A[r]![id(a, b)]! -= 1;
    }
  }
  const z0 = solveDenseLocal(A, rhs);
  const peak = Math.max(...z0);
  const z = (i: number, j: number) => (i === 0 || j === 0 || i === nx || j === ny ? 0 : (o.height * z0[id(i, j)]!) / peak);
  const at = (i: number, j: number) => m.node(i * o.step, j * o.step, z(i, j));
  const lr = roofLiveLoad({ weight: 'light', atM2: o.step * o.step, slopePercent: 20 }).lr;
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
    if (i < nx && !((j === 0 || j === ny))) m.member(at(i, j), at(i + 1, j), lath, wood);
    if (j < ny && !((i === 0 || i === nx))) m.member(at(i, j), at(i, j + 1), lath, wood);
    if (i === 0 || j === 0 || i === nx || j === ny) { m.support(at(i, j), 'pinned3d'); continue; }
    m.nodal(at(i, j), D, { fz: -o.cover * o.step * o.step });
    m.nodal(at(i, j), Lr, { fz: -lr * o.step * o.step });
  }
  combinations(m, roofCombos(D, Lr, []), D);
  return m;
}

function solveDenseLocal(a: number[][], rhs: number[]): number[] {
  const n = rhs.length, mm = a.map((row, i) => [...row, rhs[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(mm[r]![c]!) > Math.abs(mm[p]![c]!)) p = r;
    [mm[c], mm[p]] = [mm[p]!, mm[c]!];
    for (let r = c + 1; r < n; r++) {
      const f = mm[r]![c]! / mm[c]![c]!;
      if (f) for (let k = c; k <= n; k++) mm[r]![k]! -= f * mm[c]![k]!;
    }
  }
  const out = Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let v = mm[r]![n]!;
    for (let k = r + 1; k < n; k++) v -= mm[r]![k]! * out[k]!;
    out[r] = v / mm[r]![r]!;
  }
  return out;
}

/** Masonry walls on gridlines, as shells, each wall split into panels by the plan grid and into `rows` up a storey. */
/** The walls as shells, each wall line of each storey declared a masonry wall: the concrete sheets leave it to its own rules. */
function masonryWalls(m: Model, mat: number, t: number, walls: Array<Array<[number, number]>>, levels: number[], rows: number): number {
  let weight = 0;
  for (const [w, pts] of walls.entries()) for (const [k, z1] of levels.slice(1).entries()) {
    const z0 = levels[k]!, zs = range(rows + 1).map((r) => z0 + ((z1 - z0) * r) / rows);
    const quads: number[] = [];
    pts.slice(1).forEach(([x, y], i) => {
      const [px, py] = pts[i]!;
      for (let r = 1; r <= rows; r++) {
        quads.push(m.quad([m.node(px, py, zs[r - 1]!), m.node(x, y, zs[r - 1]!), m.node(x, y, zs[r]!), m.node(px, py, zs[r]!)], mat, t));
        weight += Math.hypot(x - px, y - py) * (zs[r]! - zs[r - 1]!) * t;
      }
    });
    m.group('physicalMember', `Muro ${w + 1} · piso ${k + 1}`, { quads }, { kind: 'wall', typology: 'masonry', provenance: 'declared' });
  }
  return weight;
}

function slab(m: Model, mat: number, t: number, xs: number[], ys: number[], z: number, loads: Array<[number, number]>): number {
  xs.slice(1).forEach((x, i) => ys.slice(1).forEach((y, j) => {
    const q = m.quad([m.node(xs[i]!, ys[j]!, z), m.node(x, ys[j]!, z), m.node(x, y, z), m.node(xs[i]!, y, z)], mat, t);
    for (const [c, v] of loads) m.surface(q, c, v);
  }));
  return (xs[xs.length - 1]! - xs[0]!) * (ys[ys.length - 1]! - ys[0]!);
}

/** The static seismic forces at each floor, V = C W shared by height (W h), spread over the floor's nodes; `weights` per floor, kN. */
function seismicFloors(m: Model, ids: [number, number], xs: number[], ys: number[], levels: number[], weights: number[]) {
  const V = SEISMIC_C * weights.reduce((a, b) => a + b, 0);
  const sum = weights.reduce((a, w, k) => a + w * levels[k + 1]!, 0);
  weights.forEach((w, k) => {
    const F = (V * w * levels[k + 1]!) / sum, each = F / (xs.length * ys.length);
    for (const x of xs) for (const y of ys) {
      m.nodal(m.node(x, y, levels[k + 1]!), ids[0], { fx: each });
      m.nodal(m.node(x, y, levels[k + 1]!), ids[1], { fy: each });
    }
  });
  return V;
}

function seismicCombos(D: number, L: number | undefined, Lr: number, E: [number, number]): Combo[] {
  const l = (f: number): Array<[number, number]> => (L ? [[L, f]] : []);
  const list: Combo[] = [['1.4 D', [[D, 1.4]]]];
  if (L) list.push(['1.2 D + 1.6 L + 0.5 Lr', [[D, 1.2], [L, 1.6], [Lr, 0.5]]]);
  list.push([L ? '1.2 D + 1.6 Lr + 0.5 L' : '1.2 D + 1.6 Lr', [[D, 1.2], [Lr, 1.6], ...l(0.5)]]);
  for (const [e, tag] of [[E[0], 'Ex'], [E[1], 'Ey']] as const) for (const sign of [1, -1]) {
    const s = sign > 0 ? '+' : '−';
    list.push([`1.2 D${L ? ' + 0.5 L' : ''} ${s} 1.0 ${tag}`, [[D, 1.2], ...l(0.5), [e, sign]]]);
    list.push([`0.9 D ${s} 1.0 ${tag}`, [[D, 0.9], [e, sign]]]);
  }
  list.push([L ? 'D + L + Lr' : 'D + Lr', [[D, 1], ...l(1), [Lr, 1]], 'service']);
  return list;
}

export const CONFINED = { xs: [0, 1.5, 3, 4.5, 6, 7.5, 9], ys: [0, 1.2, 2.4, 3.6, 4.8, 6, 7.2], storey: 2.7, wall: 0.18, slab: 0.12, finish: 1.5 };

function confinedMasonryHouse(): Model {
  const o = CONFINED;
  const m = new Model('Vivienda de mampostería encadenada', [
    'A one-storey 9 × 7.2 m house of 18 cm solid brick walls confined by reinforced concrete tie-columns at the corners, the wall',
    'crossings and every 4.5 m at most, and a tie-beam all round under a 12 cm concrete roof slab (INPRES-CIRSOC 103, Part III).',
  ]);
  const brick = m.material('Mampostería de ladrillo macizo', BRICK);
  const conc = m.material('Hormigón H-25', concrete(25));
  const col = m.rect('C 20×20', 0.2, 0.2), tie = m.rect('V 20×25', 0.2, 0.25);
  const D = m.case('D', 'Peso propio y terminaciones');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const E: [number, number] = [m.case('E', 'Sismo X'), m.case('E', 'Sismo Y')];
  const X = o.xs[o.xs.length - 1]!, Y = o.ys[o.ys.length - 1]!, levels = [0, o.storey];
  const walls: Array<Array<[number, number]>> = [o.xs.map((x) => [x, 0]), o.xs.map((x) => [x, Y]), o.ys.map((y) => [0, y]), o.ys.map((y) => [X, y]), o.ys.map((y) => [4.5, y])];
  const wallVolume = masonryWalls(m, brick, o.wall, walls, levels, 2);
  const columns: Array<[number, number]> = [[0, 0], [4.5, 0], [9, 0], [0, 3.6], [4.5, 3.6], [9, 3.6], [0, 7.2], [4.5, 7.2], [9, 7.2]];
  for (const [x, y] of columns) {
    m.member(m.node(x, y, 0), m.node(x, y, o.storey / 2), col, conc);
    m.member(m.node(x, y, o.storey / 2), m.node(x, y, o.storey), col, conc);
  }
  for (const pts of walls) pts.slice(1).forEach(([x, y], i) => m.member(m.node(pts[i]![0], pts[i]![1], o.storey), m.node(x, y, o.storey), tie, conc));
  for (const pts of walls) for (const [x, y] of pts) m.support(m.node(x, y, 0), 'fixed3d');
  const lr = roofLiveLoad({ weight: 'heavy', atM2: 20, slopePercent: 0 }).lr;
  const area = slab(m, conc, o.slab, o.xs, o.ys, o.storey, [[D, o.finish], [Lr, lr]]);
  const W = wallVolume * BRICK.rho / 2 + area * (o.slab * 25 + o.finish);
  seismicFloors(m, E, o.xs, o.ys, levels, [W]);
  combinations(m, seismicCombos(D, undefined, Lr, E), D, false);
  return m;
}

export const BEARING = { xs: [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5, 12], ys: [0, 1.5, 3, 4.5, 6, 7.5, 9], storeys: 3, storey: 2.8, wall: 0.19, slab: 0.12, finish: 1.5, live: 2 };

function bearingMasonry(): Model {
  const o = BEARING;
  const m = new Model('Edificio de mampostería portante de tres pisos', [
    `Three storeys of ${o.storey} m on a 12 × 9 m plan: load-bearing walls of 19 cm concrete blocks on every gridline of the frame, a 12 cm`,
    'reinforced concrete slab on each floor and a concrete ring beam on every wall under it.',
  ]);
  const block = m.material('Mampostería de bloques de hormigón', BLOCK);
  const conc = m.material('Hormigón H-25', concrete(25));
  const ring = m.rect('V 19×25', 0.19, 0.25);
  const D = m.case('D', 'Peso propio y terminaciones');
  const L = m.case('L', 'Sobrecarga de uso');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const E: [number, number] = [m.case('E', 'Sismo X'), m.case('E', 'Sismo Y')];
  const X = 12, Y = 9, levels = range(o.storeys + 1).map((k) => k * o.storey);
  const walls: Array<Array<[number, number]>> = [o.xs.map((x) => [x, 0]), o.xs.map((x) => [x, Y]), o.xs.map((x) => [x, 4.5]), o.ys.map((y) => [0, y]), o.ys.map((y) => [X, y]), o.ys.map((y) => [6, y])];
  const volume = masonryWalls(m, block, o.wall, walls, levels, 2);
  for (const pts of walls) for (const [x, y] of pts) m.support(m.node(x, y, 0), 'fixed3d');
  const lr = roofLiveLoad({ weight: 'heavy', atM2: 20, slopePercent: 0 }).lr;
  const weights: number[] = [];
  for (const [k, z] of levels.slice(1).entries()) {
    const roof = k === o.storeys - 1;
    for (const pts of walls) pts.slice(1).forEach(([x, y], i) => m.member(m.node(pts[i]![0], pts[i]![1], z), m.node(x, y, z), ring, conc));
    const area = slab(m, conc, o.slab, o.xs, o.ys, z, [[D, o.finish], roof ? [Lr, lr] : [L, o.live]]);
    weights.push((volume / o.storeys) * BLOCK.rho * (roof ? 0.5 : 1) + area * (o.slab * 25 + o.finish + (roof ? 0 : 0.25 * o.live)));
  }
  seismicFloors(m, E, o.xs, o.ys, levels, weights);
  combinations(m, seismicCombos(D, L, Lr, E), D, false);
  return m;
}

export const VAULT = { span: 4, rise: 0.4, length: 6, thickness: 0.09, nx: 12, ny: 8, fill: 2, live: 2 };

function catalanVault(): Model {
  const o = VAULT;
  const m = new Model('Bóveda tabicada catalana', [
    `A Catalan vault of three layers of thin tiles, ${o.thickness * 100} cm in all, spanning ${o.span} m with a ${o.rise} m rise over ${o.length} m between two walls`,
    `that take its thrust: a floor of ${o.fill} kN/m² of fill and paving on top, and the live load of a house on all of it or on one half.`,
  ]);
  const tile = m.material('Ladrillo tabicado', TILE);
  const D = m.case('D', 'Peso propio, relleno y piso');
  const L1 = m.case('L', 'Sobrecarga de uso en una mitad');
  const L2 = m.case('L', 'Sobrecarga de uso en la otra mitad');
  const R = (o.span ** 2 / 4 + o.rise ** 2) / (2 * o.rise);
  const at = (i: number, j: number) => {
    const x = (o.span * i) / o.nx;
    return m.node(x, (o.length * j) / o.ny, o.rise - R + Math.sqrt(R * R - (x - o.span / 2) ** 2));
  };
  for (let i = 0; i < o.nx; i++) for (let j = 0; j < o.ny; j++) {
    const q = m.quad([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], tile, o.thickness);
    m.surface(q, D, o.fill);
    m.surface(q, i < o.nx / 2 ? L1 : L2, o.live);
  }
  for (let j = 0; j <= o.ny; j++) for (const i of [0, o.nx]) m.support(at(i, j), 'pinned3d');
  combinations(m, [
    ['1.4 D', [[D, 1.4]]],
    ['1.2 D + 1.6 L', [[D, 1.2], [L1, 1.6], [L2, 1.6]]],
    ['1.2 D + 1.6 L/2', [[D, 1.2], [L1, 1.6]]],
    ['D + L', [[D, 1], [L1, 1], [L2, 1]]],
  ], D, false);
  return m;
}

export const TIMBER_MASONRY_EXAMPLES: Record<string, () => string> = {
  'pro-timber-roof-truss': () => timberRoofTruss().text(),
  'pro-glulam-portal': () => glulamPortal().text(),
  'pro-glulam-arches': () => glulamArches().text(),
  'pro-timber-frame-house': () => timberFrameHouse().text(),
  'pro-clt-tower': () => cltTower().text(),
  'pro-timber-gridshell': () => timberGridshell().text(),
  'pro-confined-masonry-house': () => confinedMasonryHouse().text(),
  'pro-bearing-masonry': () => bearingMasonry().text(),
  'pro-catalan-vault': () => catalanVault().text(),
};
