import { roofLiveLoad } from '../../src/lib/codes/cirsoc101/roof-live';
import { archedRoofCp, freeRoofCnByDistance, G_RIGID, velocityPressure } from '../../src/lib/codes/cirsoc102/wind';
import { Model, STEEL, GRAVITY, concrete, range } from './model';
import { CROWD, STRAND, classSelfStress, profileArea, strand } from './cable-roofs';

/** Buenos Aires, V = 45 m/s, exposure B: the city wind the generated buildings use. */
const CITY = { basicSpeed: 45, exposure: 'B', siteAltitudeM: 0, kzt: 1, kztSurveyed: true, structureKind: 'building', rigid: true, roofSlopeDeg: 0 } as const;
export const qAt = (z: number, open: boolean, L: number, B: number) => velocityPressure(z, { ...CITY, enclosure: open ? 'open' : 'enclosed', meanRoofHeight: z, L, B }) / 1000;
/** EN 14080 GL28h: E0,mean 12 600 MPa, mean density 460 kg/m³. */
export const GL28H = { e: 12600, nu: 0.3, rho: 4.6, alpha: 5e-6, gradeId: 'en14080-gl28h' };

export type Combo = [string, Array<[number, number]>, ('service')?];

/** `pdelta`: every combination by P-Delta, which the steel sheets need of a frame that sways (steel bracing in a timber roof included); pass false where second-order equilibrium is not reached. */
export function combinations(m: Model, list: Combo[], D: number, pdelta = true) {
  for (const [name, terms, kind] of list) m.combination(name, terms, kind === 'service');
  m.setting('analysis', { selfWeight: [GRAVITY(D)], ...(pdelta ? { perCombination: 'pdelta' } : {}) });
}

export function roofCombos(D: number, Lr: number, winds: Array<[number, string]>, L?: number): Combo[] {
  const crowd = (f: number): Array<[number, number]> => (L ? [[L, f]] : []);
  const list: Combo[] = [['1.4 D', [[D, 1.4]]]];
  if (L) list.push(['1.2 D + 1.6 L + 0.5 Lr', [[D, 1.2], [L, 1.6], [Lr, 0.5]]]);
  list.push([L ? '1.2 D + 1.6 Lr + 1.0 L' : '1.2 D + 1.6 Lr', [[D, 1.2], [Lr, 1.6], ...crowd(1)]]);
  for (const [w, tag] of winds) {
    list.push([`1.2 D + 1.0 ${tag}${L ? ' + 1.0 L' : ''} + 0.5 Lr`, [[D, 1.2], [w, 1], ...crowd(1), [Lr, 0.5]]]);
    list.push([`0.9 D + 1.0 ${tag}`, [[D, 0.9], [w, 1]]]);
  }
  list.push([L ? 'D + L + Lr' : 'D + Lr', [[D, 1], ...crowd(1), [Lr, 1]], 'service']);
  return list;
}

/** Free-roof wind both ways across a roof whose windward edges are at `front` and `back` on x, cases A and B, the space under it blocked. */
function freeRoofWinds(m: Model, h: number, front: number, back: number) {
  return (['frente', 'atrás'] as const).flatMap((from) => (['A', 'B'] as const).map((k) => ({
    id: m.case('W', `Viento desde ${from === 'frente' ? 'el frente' : 'atrás'} ${k}`),
    tag: `W${from === 'frente' ? 'f' : 'a'}${k}`,
    cn: (x: number) => freeRoofCnByDistance(from === 'frente' ? front - x : x - back, h, k, true).cn,
  })));
}

export const GRANDSTAND = { frames: 9, bay: 8, reach: 25, tail: 6, height: 20, root: 4, tip: 1, panel: 2.5, cladding: 0.3 };

function grandstandTrussRoof(): Model {
  const o = GRANDSTAND;
  const m = new Model('Techo de tribuna en voladizo reticulado', [
    `${o.frames} cantilever trusses ${o.bay} m apart reaching ${o.reach} m over the stand from columns ${o.height} m high, each held down`,
    `at its ${o.tail} m back tail by a tie to an anchor behind the stand. Free-roof wind (CIRSOC 102-2025, Figura 2.4-7) with the stand under it.`,
  ]);
  const steel = m.material('Acero F-24', STEEL);
  const top = m.profile('CHS 273x11.1'), bottom = m.profile('CHS 323.8x11.1'), web = m.profile('CHS 168.3x7.1');
  const col = m.profile('CHS 609.6x15.87'), tie = m.profile('CHS 219.1x12.7'), purlin = m.profile('IPE 240'), brace = m.profile('CHS 76.2x3.2');
  const D = m.case('D', 'Peso propio y cubierta');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const winds = freeRoofWinds(m, o.height, o.reach, -o.tail);
  const xs = [-o.tail, -o.tail / 2, ...range(Math.round(o.reach / o.panel) + 1).map((k) => k * o.panel)];
  const depth = (x: number) => (x >= 0 ? o.root + ((o.tip - o.root) * x) / o.reach : o.root - ((o.root - 2) * -x) / o.tail);
  const lr = roofLiveLoad({ weight: 'light', atM2: o.bay * o.panel, slopePercent: 0 }).lr;
  const qh = qAt(o.height, true, o.reach + o.tail, o.frames * o.bay);
  for (let j = 0; j < o.frames; j++) {
    const y = j * o.bay;
    const T = (x: number) => m.node(x, y, o.height), B = (x: number) => m.node(x, y, o.height - depth(x));
    xs.slice(1).forEach((x, k) => {
      const x0 = xs[k]!;
      m.member(T(x0), T(x), top, steel);
      m.member(B(x0), B(x), bottom, steel);
      m.member(k % 2 ? T(x0) : B(x0), k % 2 ? B(x) : T(x), web, steel, {}, 'truss');
    });
    for (const x of xs) m.member(T(x), B(x), web, steel);
    const base = m.node(0, y, 0);
    m.support(base, 'fixed3d');
    m.member(base, B(0), col, steel);
    const anchor = m.node(-o.tail - 2, y, 0);
    m.support(anchor, 'pinned3d');
    m.member(B(-o.tail), anchor, tie, steel, {}, 'truss');
    if (j + 1 === o.frames) continue;
    xs.forEach((x, k) => {
      const trib = ((xs[k + 1] ?? x) - (xs[k - 1] ?? x)) / 2;
      const el = m.member(T(x), m.node(x, y + o.bay, o.height), purlin, steel);
      m.global(el, D, { z: -o.cladding * trib });
      m.global(el, Lr, { z: -lr * trib });
      for (const w of winds) m.global(el, w.id, { z: -qh * G_RIGID * w.cn(x) * trib });
      if ((j === 0 || j === o.frames - 2) && k + 1 < xs.length) {
        m.member(T(x), m.node(xs[k + 1]!, y + o.bay, o.height), brace, steel, {}, 'truss');
        m.member(m.node(x, y + o.bay, o.height), T(xs[k + 1]!), brace, steel, {}, 'truss');
      }
    });
  }
  combinations(m, roofCombos(D, Lr, winds.map((w) => [w.id, w.tag])), D);
  return m;
}

export const RACECOURSE = { frames: 9, bay: 6, reach: 20, back: 6, height: 16, slab: 0.12, roofing: 1, terraces: 4 };

function racecourseStand(): Model {
  const o = RACECOURSE;
  const m = new Model('Tribuna de hipódromo en voladizo', [
    `A concrete stand of ${o.frames} frames ${o.bay} m apart under a roof that cantilevers ${o.reach} m from the rear columns, tapering from 3 m`,
    `to 80 cm, balanced by a ${o.back} m back span tied down by a rear column; a ${o.slab * 100} cm roof slab spans between the cantilevers.`,
  ]);
  const conc = m.material('Hormigón H-30', concrete(30));
  const col = m.rect('C 50×80', 0.5, 0.8), back = m.rect('C 40×60', 0.4, 0.6), raker = m.rect('V 40×90', 0.4, 0.9);
  const edge = m.rect('V 30×60', 0.3, 0.6), spine = m.rect('V 40×100', 0.4, 1);
  const D = m.case('D', 'Peso propio y cubierta');
  const L = m.case('L', 'Público en las tribunas');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const winds = freeRoofWinds(m, o.height, o.reach, -o.back);
  const lr = roofLiveLoad({ weight: 'heavy', atM2: o.bay * 2, slopePercent: 0 }).lr;
  const qh = qAt(o.height, true, o.reach + o.back, (o.frames - 1) * o.bay);
  const xs = range((o.reach + o.back) / 2 + 1).map((k) => -o.back + 2 * k);
  const ys = range(((o.frames - 1) * o.bay) / 3 + 1).map((k) => 3 * k);
  const R = (x: number, y: number) => m.node(x, y, o.height);
  const depthAt = (x: number) => Math.round((3 - (2.2 * Math.max(0, x)) / o.reach) * 10) / 10;
  const cantilever = (x: number) => m.rect(`V 50×${Math.round(depthAt(x) * 100)}`, 0.5, depthAt(x));
  for (let f = 0; f < o.frames; f++) {
    const y = f * o.bay;
    xs.slice(1).forEach((x, k) => m.member(R(xs[k]!, y), R(x, y), cantilever(xs[k]! < 0 ? 0 : xs[k]! + 1), conc));
    for (const [x, sec] of [[0, col], [-o.back, back]] as const) {
      const base = m.node(x, y, 0);
      m.support(base, 'fixed3d');
      m.member(base, m.node(x, y, 9), sec, conc);
      m.member(m.node(x, y, 9), R(x, y), sec, conc);
    }
    const rows = [0, 7, 14, 21];
    const zr = (x: number) => 9 - (8 * x) / 21;
    rows.slice(1).forEach((x, k) => {
      const el = m.member(m.node(rows[k]!, y, zr(rows[k]!)), m.node(x, y, zr(x)), raker, conc);
      const dx = x - rows[k]!, len = Math.hypot(dx, zr(x) - zr(rows[k]!)), w = (f === 0 || f === o.frames - 1 ? o.bay / 2 : o.bay) * (dx / len);
      m.global(el, D, { z: -o.terraces * w });
      m.global(el, L, { z: -CROWD * w });
      const base = m.node(x, y, 0);
      m.support(base, 'fixed3d');
      m.member(base, m.node(x, y, zr(x)), col, conc);
    });
  }
  for (const x of [-o.back, 0, o.reach]) ys.slice(1).forEach((y, k) => m.member(R(x, ys[k]!), R(x, y), x === 0 ? spine : edge, conc));
  xs.slice(1).forEach((x, i) => ys.slice(1).forEach((y, k) => {
    const q = m.quad([R(xs[i]!, ys[k]!), R(x, ys[k]!), R(x, y), R(xs[i]!, y)], conc, o.slab);
    m.surface(q, D, o.roofing);
    m.surface(q, Lr, lr);
    for (const w of winds) m.surface(q, w.id, qh * G_RIGID * w.cn((x + xs[i]!) / 2));
  }));
  combinations(m, roofCombos(D, Lr, winds.map((w) => [w.id, w.tag]), L), D);
  return m;
}

export const RETRACTABLE = { span: 120, park: 54, panel: 6, depth: 12, chord: 36, trussY: 25, edgeY: 60, secondary: 12, panelLoad: 1.5, fixed: 0.5 };

function retractableRoof(): Model {
  const o = RETRACTABLE;
  const m = new Model('Estadio con techo retráctil', [
    `Two main trusses ${o.depth} m deep, ${o.trussY * 2} m apart, continuous over a ${o.span} m central span and two ${o.park} m end spans where the`,
    `two moving panels park when the roof is open. Fixed roof trusses from the main trusses to the perimeter columns over the stands.`,
  ]);
  const steel = m.material('Acero F-24', STEEL);
  const chord = m.profile('CHS 914.4x19.05'), diag = m.profile('CHS 457.2x12.7'), post = m.profile('CHS 406.4x12.7');
  const tower = m.profile('CHS 1219.2x19.05'), col = m.profile('CHS 609.6x15.87');
  const sTop = m.profile('CHS 273x11.1'), sWeb = m.profile('CHS 168.3x7.1'), purlin = m.profile('IPE 300'), tie = m.profile('CHS 219.1x7.95'), brace = m.profile('CHS 457.2x12.7');
  const D = m.case('D', 'Peso propio y cubierta');
  const Pc = m.case('D', 'Paños cerrados');
  const Po = m.case('D', 'Paños abiertos');
  const Lc = m.case('Lr', 'Sobrecarga con los paños cerrados');
  const Lo = m.case('Lr', 'Sobrecarga con los paños abiertos');
  const x0 = -o.park, x1 = o.span + o.park;
  const xs = range((x1 - x0) / o.panel + 1).map((k) => x0 + k * o.panel);
  const zt = o.chord + o.depth;
  const lrFixed = roofLiveLoad({ weight: 'light', atM2: o.secondary * 5, slopePercent: 0 }).lr;
  const lrPanel = roofLiveLoad({ weight: 'heavy', atM2: 100, slopePercent: 0 }).lr;
  for (const side of [-1, 1]) {
    const y = side * o.trussY;
    const T = (x: number) => m.node(x, y, zt), B = (x: number) => m.node(x, y, o.chord);
    xs.slice(1).forEach((x, k) => {
      const a = xs[k]!;
      m.member(T(a), T(x), chord, steel);
      m.member(B(a), B(x), chord, steel);
      const toward = (a + x) / 2 < o.span / 2 === (a + x) / 2 > 0;
      m.member(toward ? T(a) : B(a), toward ? B(x) : T(x), diag, steel, {}, 'truss');
    });
    for (const x of xs) m.member(T(x), B(x), post, steel);
    for (const x of [x0, 0, o.span, x1]) {
      const base = m.node(x, y, 0);
      m.support(base, 'fixed3d');
      const seat = x >= 0 && x <= o.span ? [m.node(x, y, o.chord - 3)] : [];
      [base, ...seat, B(x)].slice(1).forEach((top, k, tops) => m.member(k ? tops[k - 1]! : base, top, tower, steel));
    }
    const bogies = (from: number, to: number) => xs.filter((x) => x >= from - 1e-9 && x <= to + 1e-9);
    const load = (caseId: number, spans: Array<[number, number]>, q: number) => {
      for (const [a, b] of spans) {
        const pts = bogies(a, b), each = (q * (b - a) * o.trussY) / (pts.length - 1);
        pts.forEach((x, k) => m.nodal(T(x), caseId, { fz: -(k === 0 || k === pts.length - 1 ? each / 2 : each) }));
      }
    };
    const closed: Array<[number, number]> = [[6, o.span / 2], [o.span / 2, o.span - 6]];
    const open: Array<[number, number]> = [[x0, 0], [o.span, x1]];
    load(Pc, closed, o.panelLoad);
    load(Po, open, o.panelLoad);
    load(Lc, closed, lrPanel);
    load(Lo, open, lrPanel);
    for (const x of range(o.span / o.secondary + 1).map((k) => k * o.secondary)) {
      const ys = range(8).map((k) => y + side * 5 * k);
      const ST = (yy: number) => m.node(x, yy, o.chord), SB = (yy: number) => m.node(x, yy, o.chord - 3 + (3 * Math.abs(yy - y)) / (o.edgeY - o.trussY));
      ys.slice(1).forEach((yy, k) => {
        m.member(ST(ys[k]!), ST(yy), sTop, steel);
        if (k + 1 < ys.length - 1) {
          m.member(SB(ys[k]!), SB(yy), sTop, steel);
          m.member(k % 2 ? ST(ys[k]!) : SB(ys[k]!), k % 2 ? SB(yy) : ST(yy), sWeb, steel, {}, 'truss');
        } else m.member(SB(ys[k]!), ST(yy), sWeb, steel, {}, 'truss');
      });
      for (const yy of ys.slice(0, -1)) m.member(ST(yy), SB(yy), sWeb, steel);
      const base = m.node(x, side * o.edgeY, 0);
      m.support(base, 'fixed3d');
      m.member(base, ST(side * o.edgeY), col, steel);
      const along = x === 0 || x === o.span ? o.secondary / 2 : o.secondary;
      m.nodal(ST(y), D, { fz: -o.fixed * 2.5 * along });
      for (const c of [Lc, Lo]) m.nodal(ST(y), c, { fz: -lrFixed * 2.5 * along });
      if (x + o.secondary > o.span + 1e-9) continue;
      for (const yy of ys.slice(1)) {
        const trib = yy === side * o.edgeY ? 2.5 : 5;
        const el = m.member(ST(yy), m.node(x + o.secondary, yy, o.chord), purlin, steel);
        m.global(el, D, { z: -o.fixed * trib });
        m.global(el, Lc, { z: -lrFixed * trib });
        m.global(el, Lo, { z: -lrFixed * trib });
      }
      m.member(ST(side * o.edgeY), m.node(x + o.secondary, side * o.edgeY - side * 5, o.chord), tie, steel, {}, 'truss');
    }
  }
  for (const x of xs) {
    m.member(m.node(x, -o.trussY, o.chord), m.node(x, o.trussY, o.chord), tie, steel, {}, 'truss');
    if (x % o.secondary) continue;
    m.member(m.node(x, -o.trussY, zt), m.node(x, o.trussY, zt), brace, steel);
    if (x + o.secondary <= x1 + 1e-9) {
      m.member(m.node(x, -o.trussY, zt), m.node(x + o.secondary, o.trussY, zt), tie, steel, {}, 'truss');
      m.member(m.node(x, o.trussY, zt), m.node(x + o.secondary, -o.trussY, zt), tie, steel, {}, 'truss');
    }
  }
  combinations(m, [
    ['1.4 (D + P cerrados)', [[D, 1.4], [Pc, 1.4]]],
    ['1.2 (D + P cerrados) + 1.6 Lr', [[D, 1.2], [Pc, 1.2], [Lc, 1.6]]],
    ['1.4 (D + P abiertos)', [[D, 1.4], [Po, 1.4]]],
    ['1.2 (D + P abiertos) + 1.6 Lr', [[D, 1.2], [Po, 1.2], [Lo, 1.6]]],
    ['D + P cerrados + Lr', [[D, 1], [Pc, 1], [Lc, 1]]],
    ['D + P abiertos + Lr', [[D, 1], [Po, 1], [Lo, 1]]],
  ], D);
  return m;
}

export const EYE = { radius: 60, hubZ: 70, rimDepth: 4, rimWidth: 6, nodes: 64, hubHalf: 15, hubRadius: 3, legY: 45, legX: 22, backLeg: 45, journal: 2, capsule: 100, riders: 20, spoke: 1.2e-3, prestress: 250, pressure: 0.9, cf: 1.2, capsuleArea: 30 };

function giantWheel(): Model {
  const o = EYE;
  const m = new Model('Rueda gigante de rayos de cables', [
    `A ${o.radius * 2} m wheel: a triangular rim truss held by ${o.nodes * 2} spoke cables from a ${o.hubHalf * 2} m spindle, dished front and back and`,
    `crossing at the hub so the rim cannot turn on it. The spindle runs ${o.journal} m past each hub plate to a bearing on a tripod. ${o.nodes / 2} capsules of ${o.capsule} kN on the rim.`,
  ]);
  const steel = m.material('Acero F-24', STEEL);
  const wire = m.material('Cable de acero', STRAND);
  const chord = m.profile('CHS 323.8x11.1'), rimWeb = m.profile('CHS 168.3x7.1'), spindle = m.profile('CHS 1524x19.05'), leg = m.profile('CHS 1066.8x19.05');
  const hubRing = m.profile('CHS 609.6x15.87');
  const spoke = strand(m, o.spoke, false);
  const D = m.case('D', 'Peso propio y cápsulas');
  const P = m.case('D', 'Pretensado de los cables');
  const L = m.case('L', 'Pasajeros');
  const W = m.case('W', 'Viento sobre la rueda');
  const n = o.nodes;
  const ang = (k: number) => (2 * Math.PI * k) / n;
  const rim = (k: number, part: 'front' | 'back' | 'inner') => {
    const r = part === 'inner' ? o.radius - o.rimDepth : o.radius, y = part === 'front' ? o.rimWidth / 2 : part === 'back' ? -o.rimWidth / 2 : 0;
    return m.node(r * Math.sin(ang(k)), y, o.hubZ - r * Math.cos(ang(k)));
  };
  const hub = (k: number, y: number) => m.node(o.hubRadius * Math.sin(ang(k)), y, o.hubZ - o.hubRadius * Math.cos(ang(k)));
  const bars: Array<[number, number]> = [];
  const ea = new Map<number, number>();
  const bar = (el: number, cls: number, e: number) => { bars.push([el, cls]); ea.set(el, e); return el; };
  const EAs = (name: string) => STEEL.e * 1000 * profileArea(name);
  const held = new Set<number>();
  const rimMembers: number[] = [];
  for (let k = 0; k < n; k++) {
    const next = (k + 1) % n;
    for (const [part, cls] of [['front', 4], ['back', 4], ['inner', 5]] as const) rimMembers.push(bar(m.member(rim(k, part), rim(next, part), chord, steel), cls, EAs('CHS 323.8x11.1')));
    rimMembers.push(bar(m.member(rim(k, 'front'), rim(k, 'back'), rimWeb, steel), 6, EAs('CHS 168.3x7.1')));
    for (const part of ['front', 'back'] as const) {
      rimMembers.push(bar(m.member(rim(k, part), rim(k, 'inner'), rimWeb, steel), 7, EAs('CHS 168.3x7.1')));
      rimMembers.push(bar(m.member(rim(k, part), rim(next, 'inner'), rimWeb, steel, {}, 'truss'), 8, EAs('CHS 168.3x7.1')));
    }
    rimMembers.push(bar(m.member(rim(k, 'front'), rim(next, 'back'), rimWeb, steel, {}, 'truss'), 9, EAs('CHS 168.3x7.1')));
    for (const [side, y, cls] of [[1, o.hubHalf, 0], [-1, -o.hubHalf, 1]] as const) {
      const lead = (k + side * (k % 2 ? 4 : -4) + n) % n;
      held.add(hub(lead, y));
      bar(m.member(hub(lead, y), rim(k, 'inner'), spoke, wire, {}, 'truss'), cls + 2 * (k % 2), STRAND.e * 1000 * o.spoke);
      m.member(hub(k, y), hub(next, y), hubRing, steel);
    }
    if (k % 2 === 0) {
      const c = rim(k, 'front'), p = m.nodes.get(c)!;
      const hang = m.node(p.x * 1.06, 0, o.hubZ + (p.z - o.hubZ) * 1.06);
      const prev = (k + n - 1) % n;
      for (const j of [prev, k, next]) for (const part of ['front', 'back'] as const) m.member(rim(j, part), hang, rimWeb, steel, {}, j === k ? 'frame' : 'truss');
      m.nodal(hang, D, { fz: -o.capsule });
      m.nodal(hang, L, { fz: -o.riders });
      m.nodal(hang, W, { fy: o.pressure * o.cf * o.capsuleArea });
    }
  }
  for (const el of rimMembers) m.global(el, W, { y: o.pressure * o.cf * 0.3 });
  const axis = (y: number) => m.node(0, y, o.hubZ);
  for (const y of [-o.hubHalf, o.hubHalf]) {
    for (let k = 0; k < n; k += 8) m.member(axis(y), hub(k, y), hubRing, steel);
    const bearing = y + Math.sign(y) * o.journal;
    m.member(axis(y), axis(bearing), spindle, steel);
    for (const base of [m.node(-o.legX, y + Math.sign(y) * (o.legY - o.hubHalf), 0), m.node(o.legX, y + Math.sign(y) * (o.legY - o.hubHalf), 0), m.node(o.backLeg, bearing, 0)]) {
      m.support(base, 'fixed3d');
      m.member(base, axis(bearing), leg, steel);
    }
  }
  m.member(axis(-o.hubHalf), axis(0), spindle, steel);
  m.member(axis(0), axis(o.hubHalf), spindle, steel);
  for (let k = 0; k < n; k += 8) m.member(hub(k, -o.hubHalf), hub(k, o.hubHalf), hubRing, steel);
  const t = classSelfStress(m, bars, 10, held, o.prestress, [1, 1, 1, 1, -1, -1, 0, 0, 0, 0]);
  for (const [el, k] of bars) {
    const isSpoke = k < 4;
    if (isSpoke && t[k]! <= 0) throw new Error(`giant wheel: spoke ${el} carries ${t[k]} kN in the state of self-stress`);
    m.strain(el, P, -t[k]! / ea.get(el)!);
  }
  combinations(m, [
    ['1.4 D + P', [[D, 1.4], [P, 1]]],
    ['1.2 D + 1.6 L + P', [[D, 1.2], [L, 1.6], [P, 1]]],
    ['1.2 D + 1.0 W + 1.0 L + P', [[D, 1.2], [W, 1], [L, 1], [P, 1]]],
    ['0.9 D + 1.0 W + P', [[D, 0.9], [W, 1], [P, 1]]],
    ['D + L + P', [[D, 1], [L, 1], [P, 1]]],
  ], D);
  return m;
}

export const COASTER = { stations: 96, gauge: 1.2, spine: 0.9, bent: 3, legSpread: 3.5, car: 11, cars: 5, carLength: 2.4 };

function rollerCoaster(): Model {
  const o = COASTER;
  const m = new Model('Montaña rusa', [
    `A closed steel track ${o.gauge} m gauge: two tubular rails and a spine tube braced into a triangle every station, on bents of two`,
    `tubes every ${o.bent} stations. A ${o.cars}-car train (${o.car} kN a car) in three places, its weight and the ride's acceleration as two cases each: a valley at 3 g, a crest at -0.5 g and a curve at 1.5 g sideways.`,
  ]);
  const steel = m.material('Acero F-24', STEEL);
  const rail = m.profile('CHS 168.3x7.1'), spineSec = m.profile('CHS 406.4x11.1'), tie = m.profile('CHS 88.9x5.5'), legSec = m.profile('CHS 323.8x11.1');
  const D = m.case('D', 'Peso propio');
  const places = [['valle', 'el valle', '+2 g'], ['loma', 'la loma', '−1,5 g'], ['curva', 'la curva', '1,5 g lateral']].map(([place, at, g]) => ({
    weight: m.case('L', `Peso del tren en ${at}`),
    ride: m.case('L', `Aceleración del tren en ${at} (${g})`, { category: 'other' }),
    place,
  }));
  const [valley, crest, curve] = places;
  const path = (s: number): [number, number, number] => {
    const t = (2 * Math.PI * s) / o.stations;
    return [55 * Math.cos(t), 22 * Math.sin(t), 14 + 9 * Math.sin(2 * t + 0.6) + 3 * Math.cos(3 * t)];
  };
  const frame = (s: number) => {
    const p = path(s), q = path(s + 0.01);
    const tx = q[0] - p[0], ty = q[1] - p[1], th = Math.hypot(tx, ty);
    const nx = -ty / th, ny = tx / th;
    return { p, n: [nx, ny] as [number, number] };
  };
  const node = (s: number, part: -1 | 0 | 1) => {
    const { p, n } = frame(((s % o.stations) + o.stations) % o.stations);
    return part === 0 ? m.node(p[0], p[1], p[2] - o.spine) : m.node(p[0] + (part * o.gauge * n[0]) / 2, p[1] + (part * o.gauge * n[1]) / 2, p[2]);
  };
  for (let s = 0; s < o.stations; s++) {
    for (const part of [-1, 0, 1] as const) m.member(node(s, part), node(s + 1, part), part === 0 ? spineSec : rail, steel);
    m.member(node(s, -1), node(s, 1), tie, steel);
    m.member(node(s, -1), node(s, 0), tie, steel);
    m.member(node(s, 1), node(s, 0), tie, steel);
    m.member(node(s, s % 2 ? -1 : 1), node(s + 1, 0), tie, steel, {}, 'truss');
    if (s % o.bent) continue;
    const { p, n } = frame(s);
    const feet = [-1, 1].map((side) => m.node(p[0] + side * o.legSpread * n[0], p[1] + side * o.legSpread * n[1], 0));
    for (const f of feet) { m.support(f, 'fixed3d'); m.member(f, node(s, 0), legSec, steel); }
  }
  const train = (caseId: number, at: number, f: (s: number) => { fz?: number; lateral?: number }) => {
    for (let c = 0; c < o.cars; c++) {
      const s = at + c * (o.carLength / (2 * Math.PI * 40 / o.stations));
      const k = Math.round(s) % o.stations, load = f(k), { n } = frame(k);
      for (const part of [-1, 1] as const) {
        const fl = ((load.lateral ?? 0) * o.car) / 2;
        m.nodal(node(k, part), caseId, { fz: ((load.fz ?? 0) * o.car) / 2, fx: fl * n[0], fy: fl * n[1] });
      }
    }
  };
  const lowest = range(o.stations).reduce((a, s) => (path(s)[2] < path(a)[2] ? s : a), 0);
  const highest = range(o.stations).reduce((a, s) => (path(s)[2] > path(a)[2] ? s : a), 0);
  for (const [p, at] of [[valley!, lowest - 2], [crest!, highest - 2], [curve!, o.stations / 2 - 2]] as const) train(p.weight, at, () => ({ fz: -1 }));
  train(valley!.ride, lowest - 2, () => ({ fz: -2 }));
  train(crest!.ride, highest - 2, () => ({ fz: 1.5 }));
  train(curve!.ride, o.stations / 2 - 2, () => ({ lateral: -1.5 }));
  combinations(m, [
    ['1.4 D', [[D, 1.4]]],
    ...places.map((p): Combo => [`1.2 D + 1.6 tren en ${p.place}`, [[D, 1.2], [p.weight, 1.6], [p.ride, 1.6]]]),
    ['0.9 D + 1.6 tren en la loma', [[D, 0.9], [crest!.weight, 1.6], [crest!.ride, 1.6]]],
  ], D);
  return m;
}

export interface ArchHall { length: number; width: number; rise: number; spacing: number; segments: number; springing: number; deck: number; oval: boolean; arch: [number, number]; purlin: [number, number] }

export const VELODROME: ArchHall = { length: 132, width: 78, rise: 0.25, spacing: 6, segments: 10, springing: 3, deck: 0.5, oval: true, arch: [0.24, 1.6], purlin: [0.14, 0.48] };

export function glulamArchHall(o: ArchHall, title: string, header: string[]): Model {
  const m = new Model(title, header);
  const wood = m.material('Madera laminada GL28h', GL28H);
  const steel = m.material('Acero F-24', STEEL);
  const cm = (v: number) => Math.round(v * 100);
  const arch = m.rect(`GL ${cm(o.arch[0]) * 10}×${cm(o.arch[1]) * 10}`, ...o.arch), purlin = m.rect(`GL ${cm(o.purlin[0]) * 10}×${cm(o.purlin[1]) * 10}`, ...o.purlin), brace = m.profile('CHS 76.2x3.2');
  const D = m.case('D', 'Peso propio y cubierta');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const Wy = m.case('W', 'Viento normal a los arcos');
  const xs = range(o.length / o.spacing + 1).map((k) => k * o.spacing).filter((x) => !o.oval || (x > 0 && x < o.length));
  const half = (x: number) => (o.oval ? (o.width / 2) * Math.sqrt(Math.max(0, 1 - ((x - o.length / 2) / (o.length / 2)) ** 2)) : o.width / 2);
  const lr = roofLiveLoad({ weight: 'light', atM2: o.spacing * 8, slopePercent: 30 }).lr;
  const qh = qAt(o.springing + o.rise * o.width, false, o.width, o.length);
  const at = (x: number, k: number) => {
    const b = half(x), u = k / o.segments, y = -b + 2 * b * u;
    return m.node(x, y, o.springing + 4 * o.rise * 2 * b * u * (1 - u));
  };
  for (const x of xs) {
    const span = 2 * half(x), trib = !o.oval && (x === 0 || x === o.length) ? o.spacing / 2 : o.spacing;
    for (let k = 0; k < o.segments; k++) {
      const [a, b] = [at(x, k), at(x, k + 1)];
      const el = m.member(a, b, arch, wood);
      const pa = m.nodes.get(a)!, pb = m.nodes.get(b)!;
      const dy = pb.y - pa.y, dz = pb.z - pa.z, len = Math.hypot(dy, dz);
      m.global(el, D, { z: -o.deck * trib * (dy / len) });
      m.global(el, Lr, { z: -lr * trib * (dy / len) });
      const xm = (pa.y + pb.y) / 2 + span / 2, cp = archedRoofCp(o.rise * span, span, xm);
      const p = qh * G_RIGID * (cp.positive ?? cp.negative) * trib;
      m.global(el, Wy, { y: (p * dz) / len, z: (-p * dy) / len });
    }
    for (const k of [0, o.segments]) m.support(at(x, k), 'pinned3d');
  }
  xs.slice(1).forEach((x, i) => {
    for (let k = 1; k < o.segments; k++) m.member(at(xs[i]!, k), at(x, k), purlin, wood);
    if (i === 0 || i === xs.length - 2) for (let k = 0; k < o.segments; k++) {
      m.member(at(xs[i]!, k), at(x, k + 1), brace, steel, {}, 'truss');
      m.member(at(x, k), at(xs[i]!, k + 1), brace, steel, {}, 'truss');
    }
  });
  combinations(m, roofCombos(D, Lr, [[Wy, 'W']]), D);
  return m;
}

function velodrome(): Model {
  const o = VELODROME;
  return glulamArchHall(o, 'Velódromo con cubierta de madera', [
    `An oval hall ${o.length} × ${o.width} m roofed by glued-laminated arches every ${o.spacing} m, each spanning the oval's width at its station with a rise of`,
    `a quarter of its span, pinned on a concrete ring. Purlins of glulam between the arches and steel bracing in the end bays.`,
  ]);
}

export const BOWL = { frames: 28, a: 62, b: 42, depth: 28, raise: 15, reach: 24, tail: 6, roofZ: 26, root: 3.5, tip: 1, panel: 3, terraces: 4, cladding: 0.3 };

function fullStadium(): Model {
  const o = BOWL;
  const m = new Model('Estadio completo con cubierta en voladizo', [
    `An oval bowl of ${o.frames} concrete raker frames around a ${o.a * 2} × ${o.b * 2} m field, stands ${o.depth} m deep rising ${o.raise} m, under a steel roof`,
    `that cantilevers ${o.reach} m inward from the back columns all the way round, each truss held down at its tail by a tie.`,
  ]);
  const conc = m.material('Hormigón H-30', concrete(30));
  const steel = m.material('Acero F-24', STEEL);
  const col = m.rect('C 50×80', 0.5, 0.8), raker = m.rect('V 40×90', 0.4, 0.9), ring = m.rect('V 30×70', 0.3, 0.7), back = m.rect('C 60×100', 0.6, 1);
  const top = m.profile('CHS 273x11.1'), bottom = m.profile('CHS 323.8x11.1'), web = m.profile('CHS 168.3x7.1'), tie = m.profile('CHS 219.1x12.7'), purlin = m.profile('IPE 300'), brace = m.profile('CHS 76.2x3.2');
  const D = m.case('D', 'Peso propio y cubierta');
  const L = m.case('L', 'Público en las tribunas');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const outer = o.depth, rs = [0, 7, 14, 21, outer];
  const winds = freeRoofWinds(m, o.roofZ, -(outer - o.reach), -(outer + o.tail));
  const lr = roofLiveLoad({ weight: 'light', atM2: 30, slopePercent: 0 }).lr;
  const qh = qAt(o.roofZ, true, 2 * (o.a + outer), 2 * (o.b + outer));
  const frame = (k: number) => {
    const t = (2 * Math.PI * k) / o.frames;
    const p = [o.a * Math.cos(t), o.b * Math.sin(t)], nx = Math.cos(t) / o.a, ny = Math.sin(t) / o.b, h = Math.hypot(nx, ny);
    return { p, u: [nx / h, ny / h] };
  };
  const at = (k: number, s: number, z: number) => { const f = frame(k); return m.node(f.p[0]! + s * f.u[0]!, f.p[1]! + s * f.u[1]!, z); };
  const zr = (s: number) => 1 + (o.raise * s) / outer;
  const xs = [outer + o.tail, outer + o.tail / 2, ...range(Math.round(o.reach / o.panel) + 1).map((i) => outer - i * o.panel)];
  const depth = (s: number) => (s <= outer ? o.root + ((o.tip - o.root) * (outer - s)) / o.reach : o.root - ((o.root - 2) * (s - outer)) / o.tail);
  const width = (s: number) => (2 * Math.PI * Math.hypot(o.a + s, o.b + s) / Math.SQRT2) / o.frames;
  for (let k = 0; k < o.frames; k++) {
    const next = (k + 1) % o.frames;
    rs.slice(1).forEach((s, i) => {
      const s0 = rs[i]!, el = m.member(at(k, s0, zr(s0)), at(k, s, zr(s)), raker, conc);
      const len = Math.hypot(s - s0, zr(s) - zr(s0)), w = width((s + s0) / 2) * ((s - s0) / len);
      m.global(el, D, { z: -o.terraces * w });
      m.global(el, L, { z: -CROWD * w });
    });
    for (const s of rs) {
      const base = at(k, s, 0);
      m.support(base, 'fixed3d');
      m.member(base, at(k, s, zr(s)), s === outer ? back : col, conc);
      m.member(at(k, s, zr(s)), at(next, s, zr(s)), ring, conc);
    }
    const T = (s: number) => at(k, s, o.roofZ), B = (s: number) => at(k, s, o.roofZ - depth(s));
    m.member(at(k, outer, zr(outer)), B(outer), back, conc);
    xs.slice(1).forEach((s, i) => {
      const s0 = xs[i]!;
      m.member(T(s0), T(s), top, steel);
      m.member(B(s0), B(s), bottom, steel);
      m.member(i % 2 ? T(s0) : B(s0), i % 2 ? B(s) : T(s), web, steel, {}, 'truss');
    });
    for (const s of xs) m.member(T(s), B(s), web, steel);
    const anchor = at(k, outer + o.tail + 2, 0);
    m.support(anchor, 'pinned3d');
    m.member(B(outer + o.tail), anchor, tie, steel, {}, 'truss');
    xs.forEach((s, i) => {
      const trib = Math.abs((xs[i + 1] ?? s) - (xs[i - 1] ?? s)) / 2, el = m.member(T(s), at(next, s, o.roofZ), purlin, steel);
      m.global(el, D, { z: -o.cladding * trib });
      m.global(el, Lr, { z: -lr * trib });
      for (const w of winds) m.global(el, w.id, { z: -qh * G_RIGID * w.cn(-s) * trib });
      if (k % 7 === 0 && i + 1 < xs.length) {
        m.member(T(s), at(next, xs[i + 1]!, o.roofZ), brace, steel, {}, 'truss');
        m.member(at(next, s, o.roofZ), T(xs[i + 1]!), brace, steel, {}, 'truss');
      }
    });
  }
  combinations(m, roofCombos(D, Lr, winds.map((w) => [w.id, w.tag]), L), D);
  return m;
}

export const STADIUM_EXAMPLES: Record<string, () => string> = {
  'pro-full-stadium': () => fullStadium().text(),
  'pro-grandstand-truss-roof': () => grandstandTrussRoof().text(),
  'pro-racecourse-stand': () => racecourseStand().text(),
  'pro-retractable-roof': () => retractableRoof().text(),
  'pro-giant-wheel': () => giantWheel().text(),
  'pro-roller-coaster': () => rollerCoaster().text(),
  'pro-velodrome': () => velodrome().text(),
};

