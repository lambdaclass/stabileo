import { Model, concrete } from './model';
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

const LOADS = [
  'Two 3.6 m lanes between barriers. DC: self-weight and 5 kN/m barriers; DW: 1.1 kN/m² of wearing surface.',
  'HL-93 (AASHTO LRFD 3.6.1.2): the design truck with IM = 33 % and the 9.3 kN/m lane load, placed for',
  'moment at midspan in both lanes and in one (m = 1.2), and for shear by the bearing. Strength I and Service I.',
];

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
};
