import { Model, concrete } from './model';
import { archBridge, sectionByName, type ArchSpec } from './arches';
import { girderBridge, iSection, slabOnPiles } from './girders';
import { spineBridge, type Box } from './spine';
import { cableStayed, type StayedSpec } from './cables';
import { suspensionBridge } from './suspension';
import { pratt, kTruss, baltimore, warrenDeck, continuousPratt, raised, STEEL36, trussBridge, roadLoads, bridgeSettings, onPlate, wheelLoad, TWO_LANES, type Plane, type TrussSections } from './bridges';

const BARRIER = 5;

function roadTruss(name: string, header: string[], plane: Plane, o: { p: number; n: number; width: number; kind: 'through' | 'deck'; secs: TrussSections }): Model {
  const m = new Model(name, header);
  const length = o.n * o.p, dx = o.p / 4;
  const { panels, zDeck } = trussBridge(m, plane, { width: o.width, kind: o.kind, secs: o.secs, dx, length });
  const { DC } = roadLoads(m, panels, { z: zDeck, dx, length, lanes: TWO_LANES, barrier: BARRIER });
  bridgeSettings(m, DC);
  return m;
}

const roadLines = (shear: string) => [
  'Two 3.6 m lanes between barriers. DC: self-weight and 5 kN/m barriers; DW: 1.1 kN/m² of wearing surface.',
  'HL-93 (AASHTO LRFD 3.6.1.2): the design truck with IM = 33 % and the 9.3 kN/m lane load, placed for',
  `moment at midspan in both lanes and in one (m = 1.2), and for shear ${shear}. Strength I and Service I.`,
];
const LOADS = roadLines('by the bearing');

const HEAVY: TrussSections = { post: 'CHS 508x15.87', top: 'HEB 600', bottom: 'HEB 600', vertical: 'HEB 300', diagonal: 'HEB 340', floorBeam: 'HEB 600', stringer: 'IPE 450', strut: 'HEB 240', brace: 'CHS 168.3x7.1' };

/** EN 1991-2 Table 6.2 case 5.1: LΦ = 1.3 × the mean span for three continuous spans; Φ2 for carefully maintained track (6.4.5.2). */
const phi2 = (meanSpan: number) => Math.min(1.67, Math.max(1, 1.44 / (Math.sqrt(1.3 * meanSpan) - 0.2) + 0.82));

/**
 * A single-track railway truss continuous over three spans, on a ballasted concrete trough. LM71
 * (EN 1991-2 6.3.2) with α = 1: 80 kN/m over the loaded spans and four 250 kN axles 1.6 m apart, as
 * the 80 kN/m everywhere plus what each axle adds to it, all times Φ2. EN 1990 A2 Table A2.4(B).
 */
function railTruss(): Model {
  const m = new Model('Puente ferroviario reticulado continuo', [
    'A single-track railway Pratt continuous over three 48 m spans, 8 m deep, on a ballasted concrete trough.',
    'LM71 (EN 1991-2 6.3.2, alpha = 1) times the dynamic factor Phi2, on one span, on the two end spans and on',
    'two adjacent spans. 1.35 G + 1.45 LM71 (EN 1990 A2, Table A2.4(B)) and the characteristic combinations.',
  ]);
  const spans = 3, n = 8, p = 6, length = spans * n * p, dx = p / 4, span = n * p;
  const ys = [-2.5, -2.2, -1.5, -0.75, 0.75, 1.5, 2.2, 2.5];
  const { panels, zDeck } = trussBridge(m, continuousPratt(spans, n, p, 8), {
    width: 6, kind: 'through', dx, length, deck: { ys, stringers: [-1.5, -0.75, 0.75, 1.5], slab: 0.3 },
    secs: { ...HEAVY, post: 'CHS 609.6x15.87', vertical: 'HEB 500', floorBeam: 'HEB 500', stringer: 'HEB 400' },
  });
  const G = m.case('D', 'Cargas permanentes (G)');
  const ballast = m.case('D', 'Balasto y vía');
  for (const q of panels) {
    if (Math.abs(q.y) > 2.2) onPlate(m, q, G, 4 / q.w, 'G');
    else onPlate(m, q, ballast, 12, 'G');
  }
  const phi = phi2(span);
  const lm71 = (name: string, loaded: number[], axlesAt: number, label: string) => {
    const c = m.case('L', name);
    for (const q of panels) if (Math.abs(q.y) < 1.5 && loaded.some((s) => q.x > s * span && q.x < (s + 1) * span)) onPlate(m, q, c, (80 / 3) * phi, label);
    for (let k = 0; k < 4; k++) for (const y of [-0.75, 0.75]) wheelLoad(m, { z: zDeck, dx, length }, c, axlesAt + (k - 1.5) * 1.6, y, ((250 - 80 * 1.6) / 2) * phi);
    return c;
  };
  const live = [
    lm71('LM71 en el vano central', [1], 1.5 * span, 'LM71 1'),
    lm71('LM71 en los vanos extremos', [0, 2], 0.5 * span, 'LM71 2'),
    lm71('LM71 en dos vanos contiguos', [0, 1], span, 'LM71 3'),
  ];
  live.forEach((L, k) => m.combination(`1.35 G + 1.45 LM71 ${k + 1}`, [[G, 1.35], [ballast, 1.35], [L, 1.45]]));
  live.forEach((L, k) => m.combination(`G + LM71 ${k + 1}`, [[G, 1], [ballast, 1], [L, 1]]));
  bridgeSettings(m, G);
  return m;
}

/**
 * A pedestrian Pratt over a highway on two concrete piers, hinged on their heads, with a stair down
 * each end. AASHTO Guide Specifications for the LRFD Design of Pedestrian Bridges: 4.3 kN/m² on the
 * deck and the stairs (3.1), and an H5 maintenance vehicle, without the pedestrians nor an impact
 * allowance (3.2), for a clear width of 3 m.
 */
function pedestrianBridge(): Model {
  const m = new Model('Pasarela peatonal reticulada sobre autopista', [
    'A 36 m pedestrian Pratt, 3.2 m deep and 3 m clear, 6 m over a highway on two concrete piers, with a stair',
    'and a landing down each end. 4.3 kN/m2 of pedestrians on the deck and the stairs, or the H5 maintenance',
    'vehicle at midspan (AASHTO Guide Specifications for Pedestrian Bridges 3.1, 3.2). Strength I and Service I.',
  ]);
  const p = 3, n = 12, L = p * n, H = 6, dx = 1, sy = 0.9;
  const { panels } = trussBridge(m, raised(pratt(n, p, () => 3.2), H), {
    width: 3.2, kind: 'through', dx, length: L, onPiers: true, deck: { ys: [-1.5, -sy, sy, 1.5], stringers: [-sy, sy], slab: 0.12 },
    secs: { post: 'SHS 200x200x10', top: 'SHS 200x200x10', bottom: 'SHS 200x200x10', vertical: 'SHS 120x120x6', diagonal: 'SHS 120x120x6', floorBeam: 'IPE 240', stringer: 'IPE 160', strut: 'SHS 120x120x6', brace: 'CHS 88.9x4' },
  });
  const steel = m.material('Acero F-36', STEEL36), hc = m.material('Hormigón H-30', concrete(30));
  const pier = m.rect('C 50×50', 0.5, 0.5);
  const [stringer, cross, post] = [m.profile('UPN 260'), m.profile('UPN 160'), m.profile('SHS 150x150x6')];
  for (const x of [0, L]) for (const y of [-1.6, 1.6]) {
    m.support(m.node(x, y, 0), 'fixed3d');
    m.member(m.node(x, y, 0), m.node(x, y, H), pier, hc, { releaseJ: { my: true, mz: true, t: false } });
  }
  const DC = m.case('D', 'Cargas permanentes (DC)');
  const PL = m.case('L', 'Peatones');
  const H5 = m.case('L', 'Vehículo de mantenimiento H5');
  for (const q of panels) { onPlate(m, q, DC, 1 / 3, 'DC'); onPlate(m, q, PL, 4.3, 'PL'); }
  const flights: number[] = [];
  for (const [x0, dir] of [[0, -1], [L, 1]] as const) {
    const X = (d: number) => x0 + dir * d;
    const pts: Array<[number, number]> = [[0, H], [2, H], [7, H / 2], [9, H / 2], [14, 0]];
    for (const y of [-sy, sy]) for (let k = 1; k < pts.length; k++) {
      const [a, za] = pts[k - 1]!, [b, zb] = pts[k]!;
      flights.push(m.member(m.node(X(a), y, za), m.node(X(b), y, zb), stringer, steel));
    }
    for (const [d, z] of pts.slice(1)) m.member(m.node(X(d), -sy, z), m.node(X(d), sy, z), cross, steel);
    for (const y of [-sy, sy]) {
      for (const [d, z] of pts.slice(1, 4)) { m.support(m.node(X(d), y, 0), 'fixed3d'); m.member(m.node(X(d), y, 0), m.node(X(d), y, z), post, steel); }
      m.support(m.node(X(14), y, 0), 'pinned3d');
    }
  }
  for (const el of flights) {
    const mm = m.members.get(el)!, a = m.nodes.get(mm.i)!, b = m.nodes.get(mm.j)!;
    const cos = Math.hypot(b.x - a.x, b.y - a.y) / Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    m.global(el, DC, { z: -0.5 * sy * cos });
    m.global(el, PL, { z: -4.3 * sy * cos });
  }
  for (const [at, kN] of [[L / 2 - 2.135, 35.6], [L / 2 + 2.135, 8.9]] as const) for (const y of [-sy, sy]) wheelLoad(m, { z: H, dx, length: L }, H5, at, y, kN / 2);
  m.combination('1.25 DC + 1.75 PL', [[DC, 1.25], [PL, 1.75]]);
  m.combination('1.25 DC + 1.75 H5', [[DC, 1.25], [H5, 1.75]]);
  m.combination('DC + PL', [[DC, 1], [PL, 1]]);
  m.combination('DC + H5', [[DC, 1], [H5, 1]]);
  bridgeSettings(m, DC);
  return m;
}

/**
 * A footbridge curved in plan, hung by one edge from an arch that springs beside it and leans the
 * other way. The deck's edge strays up to 6 m from the arch's plane, so the hangers bend the arch
 * sideways whatever its lean: a box rib takes that, and a box spine the deck's torsion. AASHTO pedestrian guide: 4.3 kN/m² over the span and over half of
 * it, and, for 4 m clear, the H10 vehicle alone (3.2).
 */
function inclinedArch(): Model {
  const m = new Model('Arco inclinado peatonal', [
    'A 48 m footbridge curved in plan (radius 60 m, 5 m out of line), 4 m wide on a box spine, hung by one edge from a 12 m box arch',
    'springing 3 m beside it and leaning 0.4 to 1 away. 4.3 kN/m2 of pedestrians over the span and over half',
    'of it, or the H10 maintenance vehicle (AASHTO Guide Specifications for Pedestrian Bridges 3.1, 3.2).',
  ]);
  const L = 48, R = 60, n = 20, w = 2, rise = 12;
  const steel = m.material('Acero F-36', STEEL36);
  const [rib, edge, cross, hanger, spine] = ['□ 1200×1200×30', 'HEB 300', 'HEB 400', 'CHS 101.6x6.35', '□ 900×1800×25'].map((s) => sectionByName(m, s));
  const yDeck = (x: number) => -(Math.sqrt(R * R - (x - L / 2) ** 2) - Math.sqrt(R * R - (L / 2) ** 2));
  const h = (x: number) => rise * (1 - (2 * x / L - 1) ** 2);
  const xs = Array.from({ length: n + 1 }, (_, i) => (i * L) / n);
  const DC = m.case('D', 'Cargas permanentes (DC)');
  const PL = m.case('L', 'Peatones');
  const half = m.case('L', 'Peatones en media luz');
  const H10 = m.case('L', 'Vehículo de mantenimiento H10');
  const edges = [-w, w].map((off) => xs.slice(1).map((x, k) => m.member(m.node(xs[k]!, yDeck(xs[k]!) + off, 0), m.node(x, yDeck(x) + off, 0), edge, steel)));
  xs.slice(1).forEach((x, k) => m.member(m.node(xs[k]!, yDeck(xs[k]!), 0), m.node(x, yDeck(x), 0), spine, steel));
  for (const x of xs) for (const off of [-w, w]) m.member(m.node(x, yDeck(x), 0), m.node(x, yDeck(x) + off, 0), x === 0 || x === L ? spine : cross, steel);
  for (let i = 1; i <= n; i++) m.member(m.node(xs[i - 1]!, 3 + 0.4 * h(xs[i - 1]!), h(xs[i - 1]!)), m.node(xs[i]!, 3 + 0.4 * h(xs[i]!), h(xs[i]!)), rib, steel);
  for (const x of xs.slice(1, -1)) m.member(m.node(x, 3 + 0.4 * h(x), h(x)), m.node(x, yDeck(x) + w, 0), hanger, steel, {}, 'truss');
  for (const x of [0, L]) {
    m.support(m.node(x, 3, 0), 'fixed3d');
    m.support(m.node(x, yDeck(x), 0), 'pinned3d');
    for (const off of [-w, w]) m.bearing(m.node(x, yDeck(x) + off, 0), { tx: false, ty: false });
  }
  for (const run of edges) run.forEach((el, k) => {
    m.global(el, DC, { z: -1.5 * w });
    m.global(el, PL, { z: -4.3 * w });
    if (xs[k + 1]! <= L / 2) m.global(el, half, { z: -4.3 * w });
  });
  for (const [at, kN] of [[L / 2 - 2.135, 71.2], [L / 2 + 2.135, 17.8]] as const) {
    const k = Math.round(at / (L / n)), x = xs[k]!;
    for (const off of [-0.9, 0.9]) {
      const near = off < 0 ? -w : w;
      m.nodal(m.node(x, yDeck(x) + near, 0), H10, { fz: -kN / 2 });
    }
  }
  m.combination('1.25 DC + 1.75 PL', [[DC, 1.25], [PL, 1.75]]);
  m.combination('1.25 DC + 1.75 PL/2', [[DC, 1.25], [half, 1.75]]);
  m.combination('1.25 DC + 1.75 H10', [[DC, 1.25], [H10, 1.75]]);
  m.combination('DC + PL', [[DC, 1], [PL, 1]]);
  m.combination('DC + PL/2', [[DC, 1], [half, 1]]);
  m.combination('DC + H10', [[DC, 1], [H10, 1]]);
  bridgeSettings(m, DC);
  return m;
}

const GIRDER_LOADS = roadLines('by the bearing, and over an interior support when continuous');
const girders = (name: string, header: string[], spec: Parameters<typeof girderBridge>[1]) => () => { const m = new Model(name, [...header, ...GIRDER_LOADS]); girderBridge(m, spec); return m.text(); };

/**
 * A continuous tendon: in each span a parabola from its ends, at the centroid over an abutment and
 * 0.3 m under the top over a pier, down to 0.3 m over the bottom at the middle.
 */
const tendonPath = (spans: number[]) => {
  const ends = spans.reduce<number[]>((xs, sp) => [...xs, xs[xs.length - 1]! + sp], [0]);
  return (s: number, depth: number, below: number) => {
    const next = ends.findIndex((x) => x > s + 1e-9), k = next < 0 ? spans.length - 1 : Math.max(0, next - 1);
    const [a, b] = [ends[k]!, ends[k + 1]!], u = (s - a) / (b - a);
    const atPier = -(below - 0.3), low = depth - below - 0.3;
    const eL = k === 0 ? 0 : atPier, eR = k === spans.length - 1 ? 0 : atPier;
    return (1 - u) * eL + u * eR + 4 * u * (1 - u) * (low - (eL + eR) / 2);
  };
};
const spine = (name: string, header: string[], spec: Parameters<typeof spineBridge>[1]) => () => { const m = new Model(name, [...header, ...GIRDER_LOADS]); spineBridge(m, spec); return m.text(); };
const BOX: Box = { top: 8, bottom: 4.5, depth: 2.5, tTop: 0.25, tBottom: 0.22, tWeb: 0.45 };
/** The balanced cantilever's depth: 6 m at the piers down to 2.5 m 50 m out, on a parabola. */
const haunched = (piers: number[]) => (s: number): Box => {
  const d = Math.min(...piers.map((x) => Math.abs(s - x))), f = Math.max(0, 1 - d / 50) ** 2;
  return { top: 8, bottom: 5, depth: 2.5 + 3.5 * f, tTop: 0.25, tBottom: 0.25 + 0.45 * f, tWeb: 0.5 };
};

const STAY_LOADS = [...GIRDER_LOADS, 'Each stay is given a lack of fit in the dead load case so that it carries the deck\'s weight at its anchor; linear analysis, no wind.'];
const stayed = (name: string, header: string, spec: Omit<StayedSpec, 'box' | 'leg' | 'crossBeam' | 'dx'> & Partial<StayedSpec>) => () => {
  const m = new Model(name, [header, ...STAY_LOADS]);
  cableStayed(m, { box: STAY_BOX, leg: 'C 300×400', crossBeam: 'V 300×300', dx: 5, ...spec });
  return m.text();
};
const STAY_BOX: Box = { top: 11, bottom: 6, depth: 2.5, tTop: 0.25, tBottom: 0.22, tWeb: 0.4 };
const SYM = (main: number, side: number) => ({ spans: [side, main, side], aux: [side / 2, side + main + side / 2], pylons: [{ s: side, sides: [-1, 1] as Array<-1 | 1> }, { s: side + main, sides: [-1, 1] as Array<-1 | 1> }] });

const ARCH_LOADS = LOADS.map((l, k) => (k === 2 ? `${l} HL-93 also on half the span, which bends an arch most.` : l));
const arch = (name: string, header: string, spec: ArchSpec) => () => { const m = new Model(name, [header, ...ARCH_LOADS]); archBridge(m, spec); return m.text(); };
const TIED = { rib: '□ 1200×900×30', post: 'CHS 127x6.35', girder: '□ 1600×700×30', floorBeam: 'HEB 600', stringer: 'IPE 500', strut: 'CHS 323.8x11.1', brace: 'CHS 219.1x7.95' };

export const BRIDGES: Record<string, () => string> = {
  'pro-bridge-pratt-through': () => roadTruss('Puente Pratt de paso inferior', ['A 48 m through Pratt road bridge, 7 m deep, in eight 6 m panels.', ...LOADS],
    pratt(8, 6, () => 7), { p: 6, n: 8, width: 9.2, kind: 'through', secs: { post: 'CHS 457.2x12.7', top: 'HEB 500', bottom: 'HEB 450', vertical: 'HEB 260', diagonal: 'HEB 300', floorBeam: 'HEB 600', stringer: 'IPE 450', strut: 'HEB 240', brace: 'CHS 168.3x7.1' } }).text(),
  'pro-bridge-warren-deck': () => roadTruss('Puente Warren de paso superior', ['A 40 m deck Warren road bridge, 5 m deep, the deck on the top chords.', ...LOADS],
    warrenDeck(8, 5, 5), { p: 5, n: 8, width: 8, kind: 'deck', secs: { post: 'CHS 457.2x12.7', top: 'HEB 600', bottom: 'HEB 500', vertical: 'HEB 300', diagonal: 'HEB 300', floorBeam: 'HEB 500', stringer: 'IPE 450', strut: 'HEB 200', brace: 'CHS 168.3x7.1' } }).text(),
  'pro-bridge-k-truss': () => roadTruss('Puente reticulado en K', ['A 72 m through K-truss road bridge, 12 m deep, in twelve 6 m panels.', ...LOADS],
    kTruss(12, 6, 12), { p: 6, n: 12, width: 9.2, kind: 'through', secs: HEAVY }).text(),
  'pro-bridge-baltimore': () => roadTruss('Puente Baltimore', ['A 72 m through Baltimore road bridge, 12 m deep: Pratt panels of 12 m subdivided.', ...LOADS],
    baltimore(12, 6, 12), { p: 6, n: 12, width: 9.2, kind: 'through', secs: HEAVY }).text(),
  'pro-bridge-parker': () => roadTruss('Puente Parker de cordón poligonal', ['A 60 m through Parker road bridge, its top chord rising from 7.5 m by the ends to 10 m at midspan.', ...LOADS],
    pratt(10, 6, (i) => 7.5 + 2.5 * (1 - (2 * i / 10 - 1) ** 2)), { p: 6, n: 10, width: 9.2, kind: 'through', secs: { ...HEAVY, bottom: 'HEB 550' } }).text(),
  'pro-bridge-rail-continuous': () => railTruss().text(),
  'pro-pedestrian-truss-bridge': () => pedestrianBridge().text(),
  'pro-arch-inclined-footbridge': () => inclinedArch().text(),
  'pro-box-post-tensioned': spine('Viga cajón postesada', ['A post-tensioned concrete box girder 2.5 m deep, continuous over 40, 50 and 40 m on bearings, as a spine offset to its centroid.', 'One continuous tendon of 24 000 kN after losses, draped in each span; the box is held against twist at every support.'],
    { spans: [40, 50, 40], dx: 2.5, box: () => BOX, tendon: { force: 24000, e: tendonPath([40, 50, 40]) } }),
  'pro-box-curved': spine('Puente curvo en planta', ['A post-tensioned concrete box girder curved in plan on a 100 m radius, continuous over 35, 45 and 35 m, as a spine.', 'The lanes stand off its axis, so every live load twists it; one tendon of 20 000 kN after losses.'],
    { spans: [35, 45, 35], dx: 2.5, radius: 100, box: () => ({ ...BOX, depth: 2.2 }), tendon: { force: 20000, e: tendonPath([35, 45, 35]) } }),
  'pro-balanced-cantilever': spine('Viaducto por voladizos sucesivos', ['A concrete box viaduct over 60, 100 and 60 m, built by balanced cantilevers from two 25 m piers it is cast into:', 'its depth falls from 6 m at the piers to 2.5 m. The completed bridge only, with one tendon of 55 000 kN after losses.'],
    { spans: [60, 100, 60], dx: 2.5, box: haunched([60, 160]), piers: { height: 25, b: 6, h: 3 }, tendon: { force: 55000, e: tendonPath([60, 100, 60]) } }),
  'pro-slab-on-piles': () => { const m = new Model('Puente losa sobre pilotes', ['A 60 cm solid slab continuous over four 12 m spans, on bents of three 70 cm piles it is cast into, fixed 8 m', 'below the slab: the depth of fixity a pile in the ground is taken to have.', ...GIRDER_LOADS]); slabOnPiles(m, { spans: [12, 12, 12, 12], dx: 1.5, slab: 0.6, piles: [-3, 0, 3], fixity: 8, pile: 'C 70×70' }); return m.text(); },
  'pro-integral-bridge': spine('Puente integral sin juntas', ['A 36 m span of four AASHTO Type IV girders and a 20 cm slab, as one composite spine, cast into both abutments', 'with no joints or bearings: each abutment a cap on six HEB 300 piles 10 m long, hinged at their heads, in soil springs of 8000 kN/m per metre.', 'The girders\' pretension, 4 × 4500 kN after losses, as one draped tendon in the spine.', 'A uniform temperature of ±25 °C (AASHTO TU, 0.50 in Strength I, 1.20 in Service I) moves the abutments.'],
    { spans: [36], dx: 1.5, box: () => BOX, section: { name: '4 × AASHTO IV + 200', a: 3.636, iy: 1.094, iz: 19.2, j: 0.044, below: 0.477, depth: 1.572 },
      tendon: { force: 18000, e: (x) => 0.4 + 0.44 * 4 * (x / 36) * (1 - x / 36), pretensioned: true },
      integral: { piles: [-3.75, -2.25, -0.75, 0.75, 2.25, 3.75], pile: 'HEB 300', length: 10, k: 8000, cap: 'V 120×150', temperature: 25 } }),
  'pro-stayed-semifan-h': stayed('Puente atirantado de semiabanico con pilonos en H', 'A 240 m main span and two 100 m side spans hung from two H pylons 70 m over the deck, stays in a semi-fan every 10 m in two planes.',
    { ...SYM(240, 100), pylon: 'H', layout: 'semifan', height: 70, below: 30, spacing: 10, first: 15, planes: 2, strands: 55 }),
  'pro-stayed-single-pylon': stayed('Atirantado de un pilono asimétrico', 'A 160 m main span and a 90 m back span from one central mast 75 m over the deck, cast into it, stays in two planes to the deck edges.',
    { spans: [90, 160], aux: [30, 60], pylons: [{ s: 90, sides: [-1, 1] }], pylon: 'mast', layout: 'semifan', height: 75, below: 30, spacing: 10, first: 10, planes: 2, strands: 61, leg: 'C 400×400' }),
  'pro-stayed-harp': stayed('Atirantado en arpa', 'A 220 m main span and two 100 m side spans from two H pylons 70 m over the deck, the stays parallel in a harp.',
    { ...SYM(220, 100), pylon: 'H', layout: 'harp', height: 70, below: 30, spacing: 10, first: 15, planes: 2, strands: 61 }),
  'pro-stayed-fan': stayed('Atirantado en abanico', 'A 220 m main span and two 100 m side spans from two H pylons 70 m over the deck, every stay anchored at the pylon top in a fan.',
    { ...SYM(220, 100), pylon: 'H', layout: 'fan', height: 70, below: 30, spacing: 10, first: 15, planes: 2, strands: 55 }),
  'pro-stayed-a-pylon': stayed('Atirantado con pilono en A', 'A 220 m main span and two 100 m side spans from two A pylons whose legs meet 75 m over the deck, stays in two inclined planes.',
    { ...SYM(220, 100), pylon: 'A', layout: 'semifan', height: 75, below: 30, spacing: 10, first: 15, planes: 2, strands: 55 }),
  'pro-stayed-y-pylon': stayed('Atirantado con pilono en Y invertida', 'A 220 m main span and two 100 m side spans from two inverted Y pylons: two legs joined 25 m over the deck into one mast to 75 m.',
    { ...SYM(220, 100), pylon: 'Y', layout: 'semifan', height: 75, below: 30, spacing: 10, first: 15, planes: 2, strands: 55 }),
  'pro-stayed-inclined-pylon': stayed('Atirantado con pilono inclinado sin retenidas', 'A 200 m span hung in one central plane from a pylon leaning back 25° with no back stays: its own weight, 5.5 × 7 m of concrete, balances the stays.',
    { spans: [200], pylons: [{ s: 0, sides: [1] }], pylon: 'inclined', lean: 25, layout: 'harp', height: 120, below: 10, spacing: 10, first: 20, planes: 1, strands: 91, leg: 'C 550×700', box: { ...STAY_BOX, tBottom: 0.3, tWeb: 0.45 } }),
  'pro-extradosed': stayed('Puente extradosado', 'A 130 m main span and two 70 m side spans of a 3.5 m deep box, with short stays from low pylons 14 m over the deck carrying 40 % of its weight.',
    { ...SYM(130, 70), pylon: 'H', layout: 'fan', height: 14, below: 25, spacing: 6, first: 18, planes: 2, strands: 37, share: 0.4, box: { ...STAY_BOX, depth: 3.5 } }),
  'pro-suspension-three-span': () => { const m = new Model('Puente colgante de tres vanos', ['A 300 m main span and two 100 m side spans hung every 10 m from two main cables with a 30 m sag over 60 m', 'concrete towers, anchored in blocks behind the abutments. The cables and hangers get the lack of fit of their dead', 'load forces; every combination is solved by P-Delta.', ...GIRDER_LOADS]); suspensionBridge(m, { side: 100, main: 300, height: 60, below: 30, sag: 30, selfAnchored: false, spacing: 10, dx: 5, box: STAY_BOX, leg: 'C 400×600', crossBeam: 'V 300×300', cable: 0.06, hanger: 0.002 }); return m.text(); },
  'pro-suspension-self-anchored': () => { const m = new Model('Puente colgante autoanclado', ['A 200 m main span and two 70 m side spans hung from two main cables with a 25 m sag, anchored in the deck\'s own', 'ends, which carry their pull in compression. Every combination is solved by P-Delta.', ...GIRDER_LOADS]); suspensionBridge(m, { side: 70, main: 200, height: 45, below: 25, sag: 25, selfAnchored: true, spacing: 10, dx: 5, box: { ...STAY_BOX, tBottom: 0.3, tWeb: 0.45 }, leg: 'C 350×500', crossBeam: 'V 300×300', cable: 0.035, hanger: 0.002 }); return m.text(); },
  'pro-girder-pretensioned': girders('Puente de vigas pretensadas simplemente apoyadas', ['A 30 m span on four precast pretensioned AASHTO Type IV girders under a 20 cm composite slab, with diaphragms', 'at the ends and quarters. Each girder carries a draped tendon of 4500 kN after losses, applied to the composite section.'],
    { spans: [30], girders: [-3, -1.2, 1.2, 3], dx: 1.5, below: 0.852, steel: false, diaphragm: 'V 30×120', tendon: { force: 4500, end: 0.25, mid: 0.52 },
      section: (m) => m.declared('AASHTO IV', { a: 0.509, iy: 0.1095, iz: 0.0101, j: 0.0057 }) }),
  'pro-girder-continuous': girders('Puente continuo de tres vanos', ['A steel girder bridge continuous over 30, 40 and 30 m: four welded I girders 1.8 m deep under a 20 cm composite slab,', 'with diaphragms at the supports and quarters.'],
    { spans: [30, 40, 30], girders: [-3, -1.2, 1.2, 3], dx: 2.5, below: 1.05, steel: true, diaphragm: 'HEB 300', section: (m) => iSection(m, 'I 1800×500×16×40', 1800, 500, 16, 40) }),
  'pro-arch-rc-deck': arch('Arco de tablero superior de H.A.', 'An 80 m reinforced concrete arch, 16 m rise, fixed at its springings, the deck on columns every 5 m.',
    { span: 80, rise: 16, n: 16, deck: 'top', zDeck: 18, ribY: 3, concrete: true, springing: 'fixed', secs: { rib: 'V 100×140', post: 'C 60×60', girder: 'V 50×120', floorBeam: 'V 40×100', stringer: 'V 40×100', strut: 'V 40×80', brace: 'CHS 168.3x7.1' } }),
  'pro-arch-bowstring': arch('Arco atirantado de tablero inferior (bowstring)', 'An 80 m steel tied arch, 16 m rise, the deck hung from vertical hangers every 5 m and its edge girders the ties.',
    { span: 80, rise: 16, n: 16, deck: 'through', zDeck: 0, ribY: 4.6, springing: 'pinned', secs: TIED }),
  'pro-arch-network': arch('Arco Nielsen con péndolas en red (network arch)', 'An 80 m steel tied arch, 16 m rise, its inclined hangers crossing in a network.',
    { span: 80, rise: 16, n: 16, deck: 'through', zDeck: 0, ribY: 4.6, network: true, springing: 'pinned', secs: { ...TIED, rib: '□ 900×700×25', girder: '□ 1200×700×25', post: 'CHS 101.6x6.35' } }),
  'pro-arch-steel-deck': arch('Arco metálico de tablero superior', 'An 80 m two-hinged steel arch, 14 m rise, the deck on steel columns every 5 m.',
    { span: 80, rise: 14, n: 16, deck: 'top', zDeck: 16, ribY: 3, springing: 'pinned', secs: { rib: '□ 1400×900×30', post: 'HEB 300', girder: 'HEB 600', floorBeam: 'HEB 500', stringer: 'IPE 450', strut: 'HEB 260', brace: 'CHS 219.1x7.95' } }),
  'pro-arch-mid-deck': arch('Arco de tablero intermedio', 'A 90 m fixed steel arch, 24 m rise, the deck 8 m up: on columns near the springings, hung in the middle.',
    { span: 90, rise: 24, n: 18, deck: 'mid', zDeck: 8, ribY: 5.2, springing: 'fixed', secs: { ...TIED, rib: '□ 1600×1000×35', post: 'HEB 300' } }),
  'pro-arch-basket-handle': arch('Doble arco en asa de canasta', 'An 80 m steel tied arch whose two ribs lean in until they meet at the crown, 18 m up.',
    { span: 80, rise: 18, n: 16, deck: 'through', zDeck: 0, ribY: 4.6, lean: 4.6, springing: 'pinned', secs: TIED }),
  'pro-arch-one-side': arch('Arco asimétrico de un solo lado', 'A 60 m steel tied arch with one rib in the middle of the deck, its crown 14 m up at two fifths of the span, hung to a box spine that is its tie.',
    { span: 60, rise: 14, n: 12, deck: 'through', zDeck: 0, ribY: 0, oneSide: true, crown: 0.4, springing: 'pinned', secs: { ...TIED, rib: '□ 1500×1200×35', girder: '□ 2000×1600×35', post: 'CHS 168.3x7.1' } }),
};
