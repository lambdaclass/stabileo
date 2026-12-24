/**
 * The PRO examples that are written as model code, built from their dimensions.
 *
 *     npx vite-node scripts/build-pro-examples.ts
 *
 * writes `src/lib/templates/examples/<id>.stabileo.txt` (only the ids given, when some are). Each model is a function of a few
 * numbers (spans, heights, sections, loads), so changing one of them regenerates the model
 * whole instead of editing hundreds of lines. Sections come from the app's own catalogue, as a
 * user picking them would get them; the buildings' loads are written by the app's own load
 * generator (`pro-examples/buildings.ts`).
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Model, STEEL, GRAVITY, concrete, range } from './pro-examples/model';
import { computeWindPressures, flatRoofCp } from '../src/lib/codes/cirsoc102/wind';
import { roofLiveLoad, roofWeightClass } from '../src/lib/codes/cirsoc101/roof-live';
import { BUILDINGS } from './pro-examples/buildings';
import { LIBRARY_BUILDINGS } from './pro-examples/buildings-library';
import { BRIDGES } from './pro-examples/bridge-examples';
import { FOUNDATIONS } from './pro-examples/foundations';
import { FOUNDATION_SHELLS } from './pro-examples/foundations-shells';
import { BENCH_EXAMPLES } from './pro-examples/bench-examples';
import { CABLE_EXAMPLES } from './pro-examples/cable-roofs';
import { STADIUM_EXAMPLES } from './pro-examples/stadium-examples';
import { TIMBER_MASONRY_EXAMPLES } from './pro-examples/timber-masonry';
import { MISC_EXAMPLES } from './pro-examples/misc-examples';

const OUT = fileURLToPath(new URL('../src/lib/templates/examples/', import.meta.url));

// ─── 1. A plane steel frame under equivalent lateral forces ───────────────────────────────────
function planeFrameSeismic(): Model {
  const m = new Model('Pórtico plano con sismo estático', [
    'A three-bay, four-storey steel plane frame under the static equivalent lateral forces of an',
    'earthquake: the base shear is 0.15 of the seismic weight (D + 0.25 L), shared by height.',
  ]);
  const xs = [0, 6, 13.5, 19.5];
  const zs = [0, 4.2, 7.7, 11.2, 14.7];
  const steel = m.material('Acero F-24', STEEL);
  const colLow = m.profile('HEB 300'), colUp = m.profile('HEB 240');
  const beam = m.profile('IPE 400'), roofBeam = m.profile('IPE 330');
  const D = m.case('D', 'Cargas permanentes');
  const L = m.case('L', 'Sobrecarga de uso');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const E = m.case('E', 'Sismo X');
  for (const x of xs) m.support(m.node(x, 0, 0), 'fixed3d');
  for (let f = 1; f < zs.length; f++) {
    for (const x of xs) m.member(m.node(x, 0, zs[f - 1]!), m.node(x, 0, zs[f]!), f <= 2 ? colLow : colUp, steel);
    const roof = f === zs.length - 1;
    for (let b = 0; b + 1 < xs.length; b++) {
      const el = m.member(m.node(xs[b]!, 0, zs[f]!), m.node(xs[b + 1]!, 0, zs[f]!), roof ? roofBeam : beam, steel);
      m.global(el, D, { z: roof ? -10 : -16 });
      m.global(el, roof ? Lr : L, { z: roof ? -3 : -9 });
    }
  }
  // Seismic weight per level: the line loads over the frame's length, D + 0.25 L (the roof live
  // load does not count), plus the steel of the members at that level; then the static method.
  const length = xs[xs.length - 1]!;
  const w = zs.slice(1).map((_, k) => {
    const roof = k === zs.length - 2;
    return length * ((roof ? 10 : 16) + (roof ? 0 : 0.25 * 9)) + 8; // + 8 kN for the steel
  });
  const V = 0.15 * w.reduce((s, v) => s + v, 0);
  const wz = w.reduce((s, v, k) => s + v * zs[k + 1]!, 0);
  for (let k = 0; k < w.length; k++) {
    const F = (V * w[k]! * zs[k + 1]!) / wz;
    for (const x of xs) m.nodal(m.node(x, 0, zs[k + 1]!), E, { fx: F / xs.length });
  }
  m.setting('analysis', { selfWeight: [GRAVITY(D)] });
  return m;
}

// ─── 4. A light shed: portal frames with pitched roof trusses ────────────────────────────────
function simpleShed(roofLive: number): Model {
  const m = new Model('Galpón simple', [
    'Four portal frames at 6 m: steel columns carrying pitched roof trusses of angles, cold-formed C',
    'purlins, girts and eave struts (Pentaka) with sag rods at midspan, crossed angle bracing in the',
    'end bays and between the trusses, solved by P-Delta in every combination. Loads to CIRSOC 101',
    'and 102-2025 (V = 45 m/s, exposure C, enclosed), combined by the gallery to CIRSOC 101-2025; the roof and',
    'wall components in the sheeting plane and the cladding weight reach the frames through the',
    'sheeting and the sag rods, at the purlin and girt ends.',
  ]);
  const span = 16, eave = 5, rise = 1.6, depth = 1.0, bays = 3, spacing = 6, panels = 8;
  const steel = m.material('Acero F-24', STEEL);
  const col = m.profile(SHED.column), chord = m.profile(SHED.chord), web = m.profile(SHED.web);
  const purlin = m.profile(SHED.purlin), girt = m.profile(SHED.girt), strut = m.profile(SHED.strut), brace = m.profile(SHED.brace);
  const D = m.case('D', 'Cargas permanentes');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const Wx = m.case('W', 'Viento X');
  const WxS = m.case('W', 'Viento X (succión interior)');
  const Wy = m.case('W', 'Viento Y');
  const alpha = Math.atan(rise / (span / 2));
  const top = (x: number) => eave + depth + (x <= span / 2 ? x : span - x) * (rise / (span / 2));
  const length = bays * spacing;

  // CIRSOC 102-2025 through the app's own wind module: V = 45 m/s, exposure C, flat site, enclosed,
  // rigid. Wind across the ridge with both internal pressures, and along it with the internal
  // pressure (the roof read by distance from the windward gable, §2.4 Fig. 2.4-1).
  const h = eave + depth + rise / 2;
  const site = { basicSpeed: 45, exposure: 'C', siteAltitudeM: 0, kzt: 1, kztSurveyed: true, structureKind: 'building', enclosure: 'enclosed', meanRoofHeight: h, rigid: true } as const;
  const across = computeWindPressures({ ...site, L: span, B: length, roofSlopeDeg: (alpha * 180) / Math.PI });
  const along = computeWindPressures({ ...site, L: length, B: span, roofSlopeDeg: 0 });
  const kPa = (r: typeof across, surface: string, sign: 1 | -1, z = h) => {
    const rows = r.pressures.filter((x) => x.surface === surface && x.gcpiSign === sign);
    const at = rows.find((x) => x.zM >= z - 1e-9) ?? rows[rows.length - 1]!;
    return Math.min(...rows.filter((x) => x.zM === at.zM).map((x) => x.pNm2)) / 1000;
  };
  const wall = (z: number, x: number, sign: 1 | -1) => (x === 0 ? kPa(across, 'windwardWall', sign, z) : -kPa(across, 'leewardWall', sign));
  const roofX = (x: number, sign: 1 | -1) => kPa(across, x < span / 2 ? 'windwardRoof' : 'leewardRoof', sign);
  const gcpi = along.factors.gcpi.value * along.qhNm2 / 1000;
  const roofY = (y: number) => (along.qhNm2 / 1000) * along.factors.G.value * flatRoofCp(h / length, y, h).cp[0] - gcpi;
  const side = (x: number) => (x === 0 ? 1 : -1) * kPa(along, 'sideWall', 1);

  const cladding = 0.1;
  const girtHeights = [1.7, 3.4];
  const wallStations = [...girtHeights, eave];
  const wallTrib = wallStations.map((z, i) => (z - (i ? wallStations[i - 1]! : 0)) / 2 + ((wallStations[i + 1] ?? eave + depth) - z) / (i + 1 < wallStations.length ? 2 : 1));

  for (let f = 0; f <= bays; f++) {
    const y = f * spacing;
    for (const x of [0, span]) {
      m.support(m.node(x, y, 0), 'pinned3d');
      const levels = [0, ...wallStations, eave + depth];
      for (let k = 0; k + 1 < levels.length; k++) m.member(m.node(x, y, levels[k]!), m.node(x, y, levels[k + 1]!), col, steel);
    }
    const xs = range(panels + 1).map((k) => (k * span) / panels);
    for (let k = 0; k < panels; k++) {
      const a = xs[k]!, b = xs[k + 1]!;
      m.member(m.node(a, y, top(a)), m.node(b, y, top(b)), chord, steel, { rollAngle: 90 });
      m.member(m.node(a, y, eave), m.node(b, y, eave), chord, steel, { rollAngle: 90 });
      if (k + 1 < panels) m.member(m.node(b, y, eave), m.node(b, y, top(b)), web, steel, {}, 'truss');
      const up = b <= span / 2;
      m.member(up ? m.node(a, y, eave) : m.node(b, y, eave), up ? m.node(b, y, top(b)) : m.node(a, y, top(a)), web, steel, {}, 'truss');
    }
    // Wind along the ridge on the gables, carried half to the ground and half to the roof by the
    // gable framing: at each top-chord node, over its width.
    if (f === 0 || f === bays) {
      const gable = f === 0 ? kPa(along, 'windwardWall', 1, eave) : -kPa(along, 'leewardWall', 1);
      for (const x of xs) {
        const width = x === 0 || x === span ? (span / panels) / 2 : span / panels;
        m.nodal(m.node(x, y, top(x)), Wy, { fy: gable * width * top(x) / 2 });
      }
    }
  }

  // Purlins, continuous over the four trusses, the top flange screwed to the sheeting and a sag rod
  // at midspan of the bottom one.
  const xs = range(panels + 1).map((k) => (k * span) / panels);
  const purlins: number[] = [];
  const declared = PURLIN_303;
  for (const x of xs) {
    const edge = x === 0 || x === span;
    const ridge = x === span / 2;
    const horizontal = (edge ? 0.5 : 1) * (span / panels);
    const slope = horizontal / Math.cos(alpha);
    for (let f = 0; f < bays; f++) {
      const y0 = f * spacing, y1 = y0 + spacing;
      const el = m.member(m.node(x, y0, top(x)), m.node(x, y1, top(x)), purlin, steel, { bracing: { top: 'continuous', bottom: [spacing / 2], Ly: spacing / 2 }, ...declared });
      purlins.push(el);
      m.global(el, D, { z: -cladding * slope });
      m.global(el, Lr, { z: -roofLive * horizontal });
      const ends = [m.node(x, y0, top(x)), m.node(x, y1, top(x))];
      const yMid = y0 + spacing / 2;
      for (const [caseId, n] of [[Wx, roofX(x, 1)], [WxS, roofX(x, -1)], [Wy, roofY(yMid)]] as const) {
        // Suction normal to each slope: the part normal to the purlin on it, the part along the slope
        // to the frames at its ends; at the ridge the two half slopes balance along it.
        m.global(el, caseId, { z: -n * slope * Math.cos(alpha) });
        if (!ridge) for (const node of ends) m.nodal(node, caseId, { fx: (x < span / 2 ? 1 : -1) * n * slope * Math.sin(alpha) * spacing / 2 });
      }
    }
  }
  m.group('selection', 'Correas', { elements: purlins }, undefined, 'user');

  // Girts on the long walls, web horizontal so the wind bends them about their strong axis; the wall
  // cladding hangs from the sag rods at midspan into the columns.
  const girts: number[] = [];
  for (const [i, z] of girtHeights.entries()) for (const x of [0, span]) for (let f = 0; f < bays; f++) {
    const y0 = f * spacing, y1 = y0 + spacing;
    const el = m.member(m.node(x, y0, z), m.node(x, y1, z), girt, steel, { rollAngle: 90, bracing: { top: [spacing / 2], bottom: [spacing / 2], Ly: spacing / 2 }, coldFormed: { torsionRestrained: true, connectionsChecked: true } });
    girts.push(el);
    const trib = wallTrib[i]!;
    m.global(el, Wx, { x: wall(z, x, 1) * trib });
    m.global(el, WxS, { x: wall(z, x, -1) * trib });
    m.global(el, Wy, { x: side(x) * trib });
    for (const y of [y0, y1]) m.nodal(m.node(x, y, z), D, { fz: -cladding * trib * spacing / 2 });
  }
  m.group('selection', 'Largueros', { elements: girts }, undefined, 'user');

  // Crossed bracing in both end bays, on the roof and on both walls: angles that take tension and
  // compression, bolted together where they cross, which halves their buckling length (K = 0.5).
  // Tension-only diagonals would make the analysis iterative and first-order, and hold every member
  // in compression on C.1; these let each combination be solved by P-Delta.
  const tie = CROSSED;
  for (const f of [0, bays - 1]) {
    const y0 = f * spacing, y1 = y0 + spacing;
    for (let k = 0; k < panels; k += 2) {
      const a = xs[k]!, b = xs[k + 2]!;
      m.member(m.node(a, y0, top(a)), m.node(b, y1, top(b)), brace, steel, tie, 'truss');
      m.member(m.node(b, y0, top(b)), m.node(a, y1, top(a)), brace, steel, tie, 'truss');
    }
    for (const x of [0, span]) {
      m.member(m.node(x, y0, 0), m.node(x, y1, eave), brace, steel, tie, 'truss');
      m.member(m.node(x, y1, 0), m.node(x, y0, eave), brace, steel, tie, 'truss');
    }
  }
  // Under wind suction the bottom chords compress: crossed bracing between the trusses, every 4 m,
  // holds each bottom chord from the braced top chord of the truss beside it.
  for (const x of [4, 8, 12]) for (let f = 0; f < bays; f++) {
    const y0 = f * spacing, y1 = y0 + spacing;
    m.member(m.node(x, y0, top(x)), m.node(x, y1, eave), brace, steel, tie, 'truss');
    m.member(m.node(x, y1, top(x)), m.node(x, y0, eave), brace, steel, tie, 'truss');
  }
  // Eave struts join the column heads along the building, carry the bracing's thrust and the wall
  // between the top girt and the roof: cold-formed C, web horizontal like the girts.
  const struts: number[] = [];
  for (const x of [0, span]) for (let f = 0; f < bays; f++) {
    const y0 = f * spacing, y1 = y0 + spacing;
    const el = m.member(m.node(x, y0, eave), m.node(x, y1, eave), strut, steel, { rollAngle: 90, bracing: { top: [spacing / 2], bottom: [spacing / 2], Ly: spacing / 2 }, coldFormed: { torsionRestrained: true, connectionsChecked: true } });
    struts.push(el);
    const trib = wallTrib[wallStations.length - 1]!;
    m.global(el, Wx, { x: wall(eave, x, 1) * trib });
    m.global(el, WxS, { x: wall(eave, x, -1) * trib });
    m.global(el, Wy, { x: side(x) * trib });
    for (const y of [y0, y1]) m.nodal(m.node(x, y, eave), D, { fz: -cladding * trib * spacing / 2 });
  }
  m.group('selection', 'Correas de alero', { elements: struts }, undefined, 'user');

  // Roof purlins, wall girts and eave struts are read on L/200 (CIRSOC 301, Table A-L.4.1, under light sheeting).
  m.setting('deflectionLimits', { rules: [1, 2, 3].map((g) => ({ id: g, scope: { kind: 'group', groupId: g }, n: 200, direction: 'resultant' })) });
  m.setting('designData', STEEL_SHEET_DATA);
  m.setting('analysis', { selfWeight: [GRAVITY(D)], perCombination: 'pdelta' });
  return m;
}

/**
 * The connections a tension member is checked through (D.3) and the end condition of angles in
 * compression (E.5(a)), as the steel sheet reads them for every member of a role.
 */
const STEEL_SHEET_DATA = { steelSheets: {
  connections: {
    column: { kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' },
    beam: { kind: 'welded', connected: 'auto', weld: 'longitudinal', lengthMm: 120 },
    brace: { kind: 'bolted', connected: 'auto', diameterMm: 16, holeKind: 'standard', boltsPerLine: 2, lines: 1, pitchMm: 50 },
  },
  angles: { endCondition: 'e5aLong' },
} };

/** Cold-formed purlins under through-fastened sheeting, twist held by it, connections checked apart. */
const PURLIN_303 = { coldFormed: { torsionRestrained: true, connectionsChecked: true, topFlange: { kind: 'throughFastened', panelConditions: true, continuous: true, spanRatio: 1 } } };
/** Crossed bracing bolted where the diagonals cross, which halves their buckling length. */
const CROSSED = { kStrong: 0.5, kWeak: 0.5 };

/** The shed's sections: what the steel sheet verifies for these loads. */
const SHED = {
  column: 'IPE 220', chord: 'L 102x102x9.5', web: 'L 102x102x9.5',
  purlin: 'Pentaka C 300x90x30x2.5', girt: 'Pentaka C 180x70x25x1.6', strut: 'Pentaka C 200x80x30x2', brace: 'L 102x102x9.5',
};

// ─── 5. A storehouse on concrete bearing walls ───────────────────────────────────────────────
function concreteWallStorehouse(roofLive: number): Model {
  const m = new Model('Depósito con muros de hormigón', [
    'Two 20 cm concrete bearing walls, 24 m long, meshed as shells and fixed along their whole base,',
    'carry five steel roof trusses, cold-formed purlins and crossed bracing. Wind to CIRSOC 102-2025',
    'on the walls and the roof, across and along; every combination is solved by P-Delta.',
  ]);
  const L = 24, span = 14, H = 4.5, t = 0.2, dx = 1, rows = 6, bays = 4, panels = 7, depth = 1.8;
  const spacing = L / bays;
  const steel = m.material('Acero F-24', STEEL);
  const hc = m.material('Hormigón H-25', concrete(25));
  const chord = m.profile(STOREHOUSE.chord), web = m.profile(STOREHOUSE.web), channel = m.profile('UPN 160');
  const purlin = m.profile(STOREHOUSE.purlin), brace = m.profile(STOREHOUSE.brace);
  const D = m.case('D', 'Cargas permanentes');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const Wx = m.case('W', 'Viento X');
  const WxS = m.case('W', 'Viento X (succión interior)');
  const Wy = m.case('W', 'Viento Y');
  const alpha = Math.atan(depth / (span / 2));
  const topZ = (x: number) => H + depth * (1 - Math.abs(x - span / 2) / (span / 2));
  const xs = range(panels * 2 + 1).map((k) => (k * span) / (panels * 2));

  // CIRSOC 102-2025 as the shed reads it: V = 45 m/s, exposure C, enclosed, rigid.
  const h = H + depth / 2;
  const site = { basicSpeed: 45, exposure: 'C', siteAltitudeM: 0, kzt: 1, kztSurveyed: true, structureKind: 'building', enclosure: 'enclosed', meanRoofHeight: h, rigid: true } as const;
  const across = computeWindPressures({ ...site, L: span, B: L, roofSlopeDeg: (alpha * 180) / Math.PI });
  const along = computeWindPressures({ ...site, L, B: span, roofSlopeDeg: 0 });
  const kPa = (r: typeof across, surface: string, sign: 1 | -1, z = h) => {
    const rows = r.pressures.filter((x) => x.surface === surface && x.gcpiSign === sign);
    const at = rows.find((x) => x.zM >= z - 1e-9) ?? rows[rows.length - 1]!;
    return Math.min(...rows.filter((x) => x.zM === at.zM).map((x) => x.pNm2)) / 1000;
  };
  const wall = (z: number, x: number, sign: 1 | -1) => (x === 0 ? kPa(across, 'windwardWall', sign, z) : -kPa(across, 'leewardWall', sign));
  const roofX = (x: number, sign: 1 | -1) => kPa(across, x < span / 2 ? 'windwardRoof' : 'leewardRoof', sign);
  const gcpi = along.factors.gcpi.value * along.qhNm2 / 1000;
  const roofY = (y: number) => (along.qhNm2 / 1000) * along.factors.G.value * flatRoofCp(h / L, y, h).cp[0] - gcpi;
  const side = (x: number) => (x === 0 ? 1 : -1) * kPa(along, 'sideWall', 1);
  const cladding = 0.3;

  for (const x of [0, span]) {
    for (let i = 0; i < L / dx; i++) for (let k = 0; k < rows; k++) {
      const y = i * dx, z0 = (k * H) / rows, z1 = ((k + 1) * H) / rows;
      const q = m.quad([m.node(x, y, z0), m.node(x, y + dx, z0), m.node(x, y + dx, z1), m.node(x, y, z1)], hc, t);
      const zc = (z0 + z1) / 2;
      m.surface(q, Wx, wall(zc, x, 1), [1, 0, 0]);
      m.surface(q, WxS, wall(zc, x, -1), [1, 0, 0]);
      m.surface(q, Wy, side(x), [1, 0, 0]);
    }
    // On a continuous footing, held along the whole base.
    for (let i = 0; i <= L / dx; i++) m.support(m.node(x, i * dx, 0), 'fixed3d');
    // The channel along the wall top ties the truss seats and takes the eave strip of the roof.
    const ties = m.line({ x, y: 0, z: H }, { x, y: L, z: H }, channel, steel, L / dx);
    const strip = (span / (panels * 2)) / 2;
    for (const el of ties) {
      m.global(el, D, { z: -cladding * strip / Math.cos(alpha) });
      m.global(el, Lr, { z: -roofLive * strip });
      for (const [caseId, n] of [[Wx, roofX(x, 1)], [WxS, roofX(x, -1)], [Wy, roofY(L / 2)]] as const) m.global(el, caseId, { z: -n * strip });
    }
  }
  for (let f = 0; f <= bays; f++) {
    const y = f * spacing;
    for (let k = 0; k + 1 < xs.length; k++) {
      const a = xs[k]!, b = xs[k + 1]!;
      // Top chord pinned where it sits on the wall; bottom chord ties the two seats.
      const release = k === 0 ? { releaseI: { my: true, mz: true, t: false } } : k === xs.length - 2 ? { releaseJ: { my: true, mz: true, t: false } } : {};
      m.member(m.node(a, y, topZ(a)), m.node(b, y, topZ(b)), chord, steel, release);
      m.member(m.node(a, y, H), m.node(b, y, H), chord, steel, release);
      if (k + 1 < xs.length - 1) m.member(m.node(b, y, H), m.node(b, y, topZ(b)), web, steel, {}, 'truss');
      const toward = b <= span / 2 ? [a, b] : [b, a];
      if (k > 0 && k < xs.length - 2) m.member(m.node(toward[0]!, y, H), m.node(toward[1]!, y, topZ(toward[1]!)), web, steel, {}, 'truss');
    }
    // Wind along the ridge on the gables, carried half to the ground and half to the roof.
    if (f === 0 || f === bays) {
      const gable = f === 0 ? kPa(along, 'windwardWall', 1, H) : -kPa(along, 'leewardWall', 1);
      for (const x of xs) {
        const width = x === 0 || x === span ? (span / (panels * 2)) / 2 : span / (panels * 2);
        m.nodal(m.node(x, y, topZ(x)), Wy, { fy: gable * width * topZ(x) / 2 });
      }
    }
  }
  // Purlins between the trusses at every top-chord node, the ridge one included, screwed to the
  // sheeting with a sag rod at midspan; the walls' channels take the eaves.
  const purlins: number[] = [];
  for (const x of xs.slice(1, -1)) {
    const ridge = Math.abs(x - span / 2) < 1e-9;
    const horizontal = span / (panels * 2);
    const slope = horizontal / Math.cos(alpha);
    for (let f = 0; f < bays; f++) {
      const y0 = f * spacing, y1 = y0 + spacing;
      const el = m.member(m.node(x, y0, topZ(x)), m.node(x, y1, topZ(x)), purlin, steel, { bracing: { top: 'continuous', bottom: [spacing / 2], Ly: spacing / 2 }, ...PURLIN_303 });
      purlins.push(el);
      m.global(el, D, { z: -cladding * slope });
      m.global(el, Lr, { z: -roofLive * horizontal });
      const ends = [m.node(x, y0, topZ(x)), m.node(x, y1, topZ(x))];
      for (const [caseId, n] of [[Wx, roofX(x, 1)], [WxS, roofX(x, -1)], [Wy, roofY(y0 + spacing / 2)]] as const) {
        m.global(el, caseId, { z: -n * slope * Math.cos(alpha) });
        if (!ridge) for (const node of ends) m.nodal(node, caseId, { fx: (x < span / 2 ? 1 : -1) * n * slope * Math.sin(alpha) * spacing / 2 });
      }
    }
  }
  m.group('selection', 'Correas', { elements: purlins }, undefined, 'user');
  // Crossed bracing in the roof's end bays, and between the trusses every 3 m to hold the bottom
  // chords under suction from the braced top chords.
  for (const f of [0, bays - 1]) {
    const y0 = f * spacing, y1 = y0 + spacing;
    for (let k = 0; k + 2 < xs.length; k += 2) {
      const a = xs[k]!, b = xs[k + 2]!;
      m.member(m.node(a, y0, topZ(a)), m.node(b, y1, topZ(b)), brace, steel, CROSSED, 'truss');
      m.member(m.node(b, y0, topZ(b)), m.node(a, y1, topZ(a)), brace, steel, CROSSED, 'truss');
    }
  }
  for (const x of [4, 7, 10]) for (let f = 0; f < bays; f++) {
    const y0 = f * spacing, y1 = y0 + spacing;
    m.member(m.node(x, y0, topZ(x)), m.node(x, y1, H), brace, steel, CROSSED, 'truss');
    m.member(m.node(x, y1, topZ(x)), m.node(x, y0, H), brace, steel, CROSSED, 'truss');
  }
  m.setting('deflectionLimits', { rules: [{ id: 1, scope: { kind: 'group', groupId: 1 }, n: 200, direction: 'resultant' }] });
  m.setting('designData', STEEL_SHEET_DATA);
  m.setting('analysis', { selfWeight: [GRAVITY(D)], perCombination: 'pdelta' });
  return m;
}

/** The storehouse roof's sections: what the steel sheet verifies for these loads. */
const STOREHOUSE = { chord: 'IPE 180', web: 'L 64x64x4.8', purlin: 'Pentaka C 200x100x30x2', brace: 'L 89x89x6.4' };

// ─── 6. A hangar with an overhead crane, to second order ─────────────────────────────────────
function craneHangar(): Model {
  const m = new Model('Hangar con puente grúa', [
    'Six portal frames at 7.5 m spanning 24 m, with roof trusses, purlins, bracing and runway beams',
    'on column brackets. The crane stands at three positions; each combination is solved with P-Delta.',
  ]);
  const span = 24, eave = 9, rail = 6.5, depth = 2, frames = 6, spacing = 7.5, panels = 12, bracket = 0.6;
  const steel = m.material('Acero F-24', STEEL);
  const col = m.profile('HEB 400'), chord = m.profile('HEB 160'), web = m.profile(HANGAR.web);
  const runway = m.profile('IPE 450'), purlin = m.profile(HANGAR.purlin), strut = m.profile(HANGAR.strut), brace = m.profile(HANGAR.brace);
  const bracketSec = m.profile('HEB 300');
  const D = m.case('D', 'Cargas permanentes');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const S = m.case('S', 'Nieve');
  const W = m.case('W', 'Viento X');
  const cranes = [2, 3, 4].map((k) => m.case('L', `Grúa en el pórtico ${k}`));
  const xs = range(panels + 1).map((k) => (k * span) / panels);
  const L = spacing * (frames - 1);
  for (let f = 0; f < frames; f++) {
    const y = f * spacing;
    for (const x of [0, span]) {
      m.support(m.node(x, y, 0), 'fixed3d');
      const lower = m.member(m.node(x, y, 0), m.node(x, y, rail), col, steel);
      const upper = m.member(m.node(x, y, rail), m.node(x, y, eave), col, steel);
      m.member(m.node(x, y, eave), m.node(x, y, eave + depth), col, steel);
      const inward = x === 0 ? bracket : span - bracket;
      m.member(m.node(x, y, rail), m.node(inward, y, rail), bracketSec, steel);
      const width = f === 0 || f === frames - 1 ? spacing / 2 : spacing;
      for (const c of [lower, upper]) m.global(c, W, { x: (x === 0 ? 0.8 : 0.4) * width });
    }
    for (let k = 0; k < panels; k++) {
      const a = xs[k]!, b = xs[k + 1]!;
      m.member(m.node(a, y, eave + depth), m.node(b, y, eave + depth), chord, steel);
      m.member(m.node(a, y, eave), m.node(b, y, eave), chord, steel);
      if (k + 1 < panels) m.member(m.node(b, y, eave), m.node(b, y, eave + depth), web, steel, {}, 'truss');
      const toward = b <= span / 2 ? [a, b] : [b, a];
      m.member(m.node(toward[0]!, y, eave), m.node(toward[1]!, y, eave + depth), web, steel, {}, 'truss');
    }
  }
  // Runway beams on the bracket tips, cut every quarter bay so the wheels sit on nodes.
  for (const x of [bracket, span - bracket]) m.line({ x, y: 0, z: rail }, { x, y: L, z: rail }, runway, steel, (frames - 1) * 4);
  // Cold-formed purlins and, along the eaves, struts that also carry the bracing's thrust, with the
  // roof actions per metre: 0.25 dead, 0.3 roof live, 0.5 snow, 0.4 suction.
  const purlins: number[] = [], struts: number[] = [];
  for (const x of xs) for (let f = 0; f + 1 < frames; f++) {
    const edge = x === 0 || x === span;
    const el = m.member(m.node(x, f * spacing, eave + depth), m.node(x, (f + 1) * spacing, eave + depth), edge ? strut : purlin, steel,
      { bracing: { top: 'continuous', bottom: [spacing / 2], Ly: spacing / 2 }, ...PURLIN_303 });
    (edge ? struts : purlins).push(el);
    const trib = (edge ? 0.5 : 1) * (span / panels);
    m.global(el, D, { z: -0.25 * trib });
    m.global(el, Lr, { z: -0.3 * trib });
    m.global(el, S, { z: -0.5 * trib });
    m.global(el, W, { z: 0.4 * trib });
  }
  // Bracing in the end bays: roof and walls.
  for (const f of [0, frames - 2]) {
    const y0 = f * spacing, y1 = y0 + spacing;
    for (let k = 0; k < panels; k += 2) {
      const a = xs[k]!, b = xs[k + 2]!;
      m.member(m.node(a, y0, eave + depth), m.node(b, y1, eave + depth), brace, steel, CROSSED, 'truss');
      m.member(m.node(b, y0, eave + depth), m.node(a, y1, eave + depth), brace, steel, CROSSED, 'truss');
    }
    for (const x of [0, span]) {
      m.member(m.node(x, y0, 0), m.node(x, y1, rail), brace, steel, CROSSED, 'truss');
      m.member(m.node(x, y1, 0), m.node(x, y0, rail), brace, steel, CROSSED, 'truss');
    }
  }
  // The crane: two wheels a side, 3.75 m apart, centred on a frame; 110 kN a wheel on the
  // loaded side with 8 kN of lateral surge, 45 kN on the other.
  cranes.forEach((c, k) => {
    const yc = (k + 1) * spacing;
    for (const y of [yc - spacing / 4, yc + spacing / 4]) {
      m.nodal(m.node(bracket, y, rail), c, { fz: -110, fx: 8 });
      m.nodal(m.node(span - bracket, y, rail), c, { fz: -45 });
    }
  });
  m.group('selection', 'Correas', { elements: purlins }, undefined, 'user');
  m.group('selection', 'Correas de alero', { elements: struts }, undefined, 'user');
  m.setting('deflectionLimits', { rules: [1, 2].map((g) => ({ id: g, scope: { kind: 'group', groupId: g }, n: 200, direction: 'resultant' })) });
  m.setting('designData', STEEL_SHEET_DATA);
  m.setting('analysis', { selfWeight: [GRAVITY(D)], perCombination: 'pdelta' });
  const lr = (terms: Array<[number, number]>) => terms;
  m.combination('1,4 D', lr([[D, 1.4]]));
  m.combination('1,2 D + 1,6 Lr', [[D, 1.2], [Lr, 1.6]]);
  m.combination('1,2 D + 1,6 S', [[D, 1.2], [S, 1.6]]);
  cranes.forEach((c, k) => m.combination(`1,2 D + 1,6 Grúa ${k + 2} + 0,5 S`, [[D, 1.2], [c, 1.6], [S, 0.5]]));
  m.combination('1,2 D + 1,0 W + 0,5 S', [[D, 1.2], [W, 1], [S, 0.5]]);
  cranes.forEach((c, k) => m.combination(`1,2 D + 1,0 W + 1,0 Grúa ${k + 2}`, [[D, 1.2], [W, 1], [c, 1]]));
  m.combination('0,9 D + 1,0 W', [[D, 0.9], [W, 1]]);
  return m;
}

interface SpanShed {
  name: string; header: string[]; spans: number[]; frames: number; spacing: number; eave: number;
  columns: { outer: string; inner: string }; cranes: boolean;
}

function spanShed(o: SpanShed, roofLive: number): Model {
  const m = new Model(o.name, o.header);
  const { spans, eave, frames, spacing } = o;
  const rail = eave - 2.5, depth = 2, panels = 12, bracket = 0.6;
  const width = spans[spans.length - 1]!, length = spacing * (frames - 1), roofZ = eave + depth;
  const steel = m.material('Acero F-24', STEEL);
  const outer = m.profile(o.columns.outer), inner = m.profile(o.columns.inner), chord = m.profile('HEB 160'), web = m.profile(HANGAR.web);
  const purlin = m.profile(HANGAR.purlin), strut = m.profile(HANGAR.strut), brace = m.profile(HANGAR.brace);
  const D = m.case('D', 'Cargas permanentes');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const Wx = m.case('W', 'Viento X');
  const WxS = m.case('W', 'Viento X (succión interior)');
  const Wy = m.case('W', 'Viento Y');

  const site = { basicSpeed: 45, exposure: 'C', siteAltitudeM: 0, kzt: 1, kztSurveyed: true, structureKind: 'building', enclosure: 'enclosed', meanRoofHeight: roofZ, rigid: true } as const;
  const across = computeWindPressures({ ...site, L: width, B: length, roofSlopeDeg: 0 });
  const along = computeWindPressures({ ...site, L: length, B: width, roofSlopeDeg: 0 });
  const kPa = (r: typeof across, surface: string, sign: 1 | -1, z = roofZ) => {
    const rows = r.pressures.filter((x) => x.surface === surface && x.gcpiSign === sign);
    const at = rows.find((x) => x.zM >= z - 1e-9) ?? rows[rows.length - 1]!;
    return Math.min(...rows.filter((x) => x.zM === at.zM).map((x) => x.pNm2)) / 1000;
  };
  const roof = (r: typeof across, along: number, sign: 1 | -1, plan: number) =>
    (r.qhNm2 / 1000) * r.factors.G.value * flatRoofCp(roofZ / plan, along, roofZ).cp[0] - sign * (r.factors.gcpi.value * r.qhNm2) / 1000;

  const xs = [...new Set(spans.slice(1).flatMap((end, s) => range(panels + 1).map((k) => spans[s]! + ((end - spans[s]!) * k) / panels)))];
  for (let f = 0; f < frames; f++) {
    const y = f * spacing, trib = f === 0 || f === frames - 1 ? spacing / 2 : spacing;
    for (const x of spans) {
      const edge = x === 0 || x === width;
      m.support(m.node(x, y, 0), 'fixed3d');
      const levels = o.cranes ? [0, rail, eave] : [0, eave];
      const pieces = levels.slice(1).map((z, k) => [m.member(m.node(x, y, levels[k]!), m.node(x, y, z), edge ? outer : inner, steel), levels[k]!, z] as const);
      m.member(m.node(x, y, eave), m.node(x, y, roofZ), edge ? outer : inner, steel);
      if (o.cranes) for (const dir of [-1, 1]) {
        const tip = x + dir * bracket;
        if (tip > 0 && tip < width) m.member(m.node(x, y, rail), m.node(tip, y, rail), m.profile('HEB 300'), steel);
      }
      if (edge) for (const [c, z0, z1] of pieces) {
        const z = (z0 + z1) / 2;
        m.global(c, Wx, { x: (x === 0 ? kPa(across, 'windwardWall', 1, z) : -kPa(across, 'leewardWall', 1)) * trib });
        m.global(c, WxS, { x: (x === 0 ? kPa(across, 'windwardWall', -1, z) : -kPa(across, 'leewardWall', -1)) * trib });
        m.global(c, Wy, { x: (x === 0 ? 1 : -1) * kPa(along, 'sideWall', 1) * trib });
      }
    }
    for (let s = 0; s + 1 < spans.length; s++) {
      const local = range(panels + 1).map((k) => spans[s]! + ((spans[s + 1]! - spans[s]!) * k) / panels);
      const mid = (spans[s]! + spans[s + 1]!) / 2;
      for (let k = 0; k < panels; k++) {
        const a = local[k]!, b = local[k + 1]!;
        m.member(m.node(a, y, roofZ), m.node(b, y, roofZ), chord, steel);
        m.member(m.node(a, y, eave), m.node(b, y, eave), chord, steel);
        if (k + 1 < panels) m.member(m.node(b, y, eave), m.node(b, y, roofZ), web, steel, {}, 'truss');
        const toward = b <= mid ? [a, b] : [b, a];
        m.member(m.node(toward[0]!, y, eave), m.node(toward[1]!, y, roofZ), web, steel, {}, 'truss');
      }
    }
    if (f === 0 || f === frames - 1) {
      const gable = f === 0 ? kPa(along, 'windwardWall', 1, eave) : -kPa(along, 'leewardWall', 1);
      for (const [i, x] of xs.entries()) m.nodal(m.node(x, y, roofZ), Wy, { fy: (gable * ((xs[i + 1] ?? x) - (xs[i - 1] ?? x)) / 2 * roofZ) / 2 });
    }
  }
  if (o.cranes) {
    const runway = m.profile('IPE 450');
    for (const x of spans.flatMap((c) => [c - bracket, c + bracket]).filter((x) => x > 0 && x < width)) m.line({ x, y: 0, z: rail }, { x, y: length, z: rail }, runway, steel, (frames - 1) * 4);
  }

  const purlins: number[] = [], struts: number[] = [];
  for (const [i, x] of xs.entries()) for (let f = 0; f + 1 < frames; f++) {
    const edge = x === 0 || x === width;
    const el = m.member(m.node(x, f * spacing, roofZ), m.node(x, (f + 1) * spacing, roofZ), edge ? strut : purlin, steel,
      { bracing: { top: 'continuous', bottom: [spacing / 2], Ly: spacing / 2 }, ...PURLIN_303 });
    (edge ? struts : purlins).push(el);
    const trib = ((xs[i + 1] ?? x) - (xs[i - 1] ?? x)) / 2;
    m.global(el, D, { z: -0.25 * trib });
    m.global(el, Lr, { z: -roofLive * trib });
    m.global(el, Wx, { z: -roof(across, x, 1, width) * trib });
    m.global(el, WxS, { z: -roof(across, x, -1, width) * trib });
    m.global(el, Wy, { z: -roof(along, (f + 0.5) * spacing, 1, length) * trib });
  }
  for (const [i, x] of xs.entries()) if (i % 2 === 0 && !spans.includes(x)) for (let f = 0; f + 1 < frames; f++) m.member(m.node(x, f * spacing, eave), m.node(x, (f + 1) * spacing, eave), strut, steel, {}, 'truss');
  for (const f of [0, frames - 2]) {
    const y0 = f * spacing, y1 = y0 + spacing;
    for (let k = 0; k + 2 < xs.length; k += 2) {
      const a = xs[k]!, b = xs[k + 2]!;
      for (const z of [roofZ, eave]) {
        m.member(m.node(a, y0, z), m.node(b, y1, z), brace, steel, CROSSED, 'truss');
        m.member(m.node(b, y0, z), m.node(a, y1, z), brace, steel, CROSSED, 'truss');
      }
    }
    for (const x of spans) {
      const top = o.cranes ? rail : eave;
      m.member(m.node(x, y0, 0), m.node(x, y1, top), brace, steel, CROSSED, 'truss');
      m.member(m.node(x, y1, 0), m.node(x, y0, top), brace, steel, CROSSED, 'truss');
    }
  }
  m.group('selection', 'Correas', { elements: purlins }, undefined, 'user');
  m.group('selection', 'Correas de alero', { elements: struts }, undefined, 'user');
  m.setting('deflectionLimits', { rules: [1, 2].map((g) => ({ id: g, scope: { kind: 'group', groupId: g }, n: 200, direction: 'resultant' })) });
  m.setting('designData', STEEL_SHEET_DATA);
  m.setting('analysis', { selfWeight: [GRAVITY(D)], perCombination: 'pdelta' });
  const winds = [['W', Wx], ['W (succión interior)', WxS], ['W Y', Wy]] as const;
  m.combination('1,4 D', [[D, 1.4]]);
  m.combination('1,2 D + 1,6 Lr', [[D, 1.2], [Lr, 1.6]]);
  if (o.cranes) {
    const crane = (name: string, near: number, far: number, frame: number) => {
      const c = m.case('L', name), yc = frame * spacing, toward = Math.sign(far - near);
      for (const y of [yc - spacing / 4, yc + spacing / 4]) {
        m.nodal(m.node(near, y, rail), c, { fz: -110, fx: 8 * toward });
        m.nodal(m.node(far, y, rail), c, { fz: -45 });
      }
      return c;
    };
    const middle = spans[1]!;
    const A3 = crane('Grúa A en el pórtico 3', middle - bracket, bracket, 2);
    const B3 = crane('Grúa B en el pórtico 3', middle + bracket, width - bracket, 2);
    const B5 = crane('Grúa B en el pórtico 5', middle + bracket, width - bracket, 4);
    m.combination('1,2 D + 1,6 Grúas A3 y B3 + 0,5 Lr', [[D, 1.2], [A3, 1.6], [B3, 1.6], [Lr, 0.5]]);
    m.combination('1,2 D + 1,6 Grúas A3 y B5 + 0,5 Lr', [[D, 1.2], [A3, 1.6], [B5, 1.6], [Lr, 0.5]]);
    for (const [n, w] of winds) m.combination(`1,2 D + 1,0 ${n} + Grúas A3 y B3 + 0,5 Lr`, [[D, 1.2], [w, 1], [A3, 1], [B3, 1], [Lr, 0.5]]);
  } else {
    for (const [n, w] of winds) m.combination(`1,2 D + 1,0 ${n} + 0,5 Lr`, [[D, 1.2], [w, 1], [Lr, 0.5]]);
  }
  m.combination('1,2 D + 1,6 Lr + 0,5 W', [[D, 1.2], [Lr, 1.6], [Wx, 0.5]]);
  for (const [n, w] of winds) m.combination(`0,9 D + 1,0 ${n}`, [[D, 0.9], [w, 1]]);
  return m;
}

function aircraftHangar(roofLive: number): Model {
  const m = new Model('Hangar de aviones de 60 m', [
    'A 60 m door spanned by a box girder: two Pratt trusses 6 m deep and 4 m apart, braced to each other',
    'top and bottom, on doubled door columns. It carries nine roof trusses 36 m long whose other end sits',
    'on the back wall. The door rolls on the floor and is guided at its head, so the girder takes half',
    'its wind. Wind to CIRSOC 102-2025 on the door and along it, the door closed; every combination',
    'solved with P-Delta.',
  ]);
  const door = 60, depth = 40, box = 4, head = 14, top = 20, truss = 3, bay = 7.5, panel = 3, gp = 3.75;
  const steel = m.material('Acero F-24', STEEL);
  const gChord = m.profile('HEB 400'), gDiag = m.profile('HEB 200'), gPost = m.profile('HEB 160'), doorCol = m.profile('HEB 500');
  const col = m.profile('HEB 300'), chord = m.profile('HEB 160'), web = m.profile('L 102x102x9.5');
  const purlin = m.profile(HANGAR.purlin), strut = m.profile(HANGAR.strut), brace = m.profile(HANGAR.brace);
  const D = m.case('D', 'Cargas permanentes');
  const Lr = m.case('Lr', 'Sobrecarga de cubierta');
  const Wy = m.case('W', 'Viento sobre el portón');
  const WyS = m.case('W', 'Viento sobre el portón (succión interior)');
  const Wx = m.case('W', 'Viento a lo largo del portón');

  const site = { basicSpeed: 45, exposure: 'C', siteAltitudeM: 0, kzt: 1, kztSurveyed: true, structureKind: 'building', enclosure: 'enclosed', meanRoofHeight: top, rigid: true } as const;
  const onDoor = computeWindPressures({ ...site, L: depth, B: door, roofSlopeDeg: 0 });
  const alongDoor = computeWindPressures({ ...site, L: door, B: depth, roofSlopeDeg: 0 });
  const kPa = (r: typeof onDoor, surface: string, sign: 1 | -1, z = top) => {
    const rows = r.pressures.filter((x) => x.surface === surface && x.gcpiSign === sign);
    const at = rows.find((x) => x.zM >= z - 1e-9) ?? rows[rows.length - 1]!;
    return Math.min(...rows.filter((x) => x.zM === at.zM).map((x) => x.pNm2)) / 1000;
  };
  const roof = (r: typeof onDoor, from: number, sign: 1 | -1, plan: number) =>
    (r.qhNm2 / 1000) * r.factors.G.value * flatRoofCp(top / plan, from, top).cp[0] - sign * (r.factors.gcpi.value * r.qhNm2) / 1000;

  const gx = range(door / gp + 1).map((k) => k * gp);
  const frontBottom: number[] = [];
  const girderTop: Array<[number, number, number]> = [];
  for (const y of [0, box]) {
    gx.slice(1).forEach((x, k) => {
      const el = m.member(m.node(gx[k]!, y, head), m.node(x, y, head), gChord, steel);
      if (y === 0) frontBottom.push(el);
      girderTop.push([m.member(m.node(gx[k]!, y, top), m.node(x, y, top), gChord, steel), y, (gx[k]! + x) / 2]);
    });
    gx.forEach((x, k) => {
      if (k > 0 && k < gx.length - 1) m.member(m.node(x, y, head), m.node(x, y, top), gPost, steel, {}, 'truss');
      if (k) { const up = x <= door / 2; m.member(m.node(up ? gx[k - 1]! : x, y, head), m.node(up ? x : gx[k - 1]!, y, top), gDiag, steel, {}, 'truss'); }
    });
    for (const x of [0, door]) {
      m.support(m.node(x, y, 0), 'fixed3d');
      const lower = m.member(m.node(x, y, 0), m.node(x, y, head), doorCol, steel);
      m.member(m.node(x, y, head), m.node(x, y, top), doorCol, steel);
      if (y === 0) m.global(lower, Wx, { x: x === 0 ? kPa(alongDoor, 'windwardWall', 1, head) * 2.5 : -kPa(alongDoor, 'leewardWall', 1) * 2.5 });
    }
  }
  gx.forEach((x, k) => {
    for (const z of [head, top]) m.member(m.node(x, 0, z), m.node(x, box, z), gPost, steel, {}, 'truss');
    if (k) for (const z of [head, top]) {
      m.member(m.node(gx[k - 1]!, 0, z), m.node(x, box, z), gDiag, steel, CROSSED, 'truss');
      m.member(m.node(gx[k - 1]!, box, z), m.node(x, 0, z), gDiag, steel, CROSSED, 'truss');
    }
  });
  for (const x of [0, door]) {
    m.member(m.node(x, 0, 0), m.node(x, box, head), brace, steel, CROSSED, 'truss');
    m.member(m.node(x, box, 0), m.node(x, 0, head), brace, steel, CROSSED, 'truss');
  }
  for (const el of frontBottom) {
    m.global(el, Wy, { y: kPa(onDoor, 'windwardWall', 1, head) * head / 2 });
    m.global(el, WyS, { y: kPa(onDoor, 'windwardWall', -1, head) * head / 2 });
    m.global(el, Wx, { y: -kPa(alongDoor, 'sideWall', 1) * head / 2 });
  }

  const tx = range(door / bay + 1).map((k) => k * bay);
  const ys = range((depth - box) / panel + 1).map((k) => box + k * panel);
  for (const x of tx) {
    ys.slice(1).forEach((y, k) => {
      m.member(m.node(x, ys[k]!, top), m.node(x, y, top), chord, steel);
      if (k > 0) m.member(m.node(x, ys[k]!, top - truss), m.node(x, y, top - truss), chord, steel);
      const up = y <= (box + depth) / 2;
      m.member(m.node(x, up ? ys[k]! : y, up ? top : top - truss), m.node(x, up ? y : ys[k]!, up ? top - truss : top), web, steel, {}, 'truss');
    });
    for (const y of ys.slice(1)) m.member(m.node(x, y, top - truss), m.node(x, y, top), web, steel, {}, 'truss');
    m.support(m.node(x, depth, 0), 'fixed3d');
    const back = m.member(m.node(x, depth, 0), m.node(x, depth, top - truss), col, steel);
    const trib = x === 0 || x === door ? bay / 2 : bay;
    m.global(back, Wy, { y: -kPa(onDoor, 'leewardWall', 1) * trib });
    m.global(back, WyS, { y: -kPa(onDoor, 'leewardWall', -1) * trib });
    m.global(back, Wx, { y: kPa(alongDoor, 'sideWall', 1) * trib });
  }
  for (const x of [0, door]) for (const y of [13, 22, 31]) {
    m.support(m.node(x, y, 0), 'fixed3d');
    const side = m.member(m.node(x, y, 0), m.node(x, y, top - truss), col, steel);
    m.global(side, Wy, { x: (x === 0 ? 1 : -1) * kPa(onDoor, 'sideWall', 1) * 9 });
    m.global(side, WyS, { x: (x === 0 ? 1 : -1) * kPa(onDoor, 'sideWall', -1) * 9 });
    m.global(side, Wx, { x: x === 0 ? kPa(alongDoor, 'windwardWall', 1, top - truss) * 9 : -kPa(alongDoor, 'leewardWall', 1) * 9 });
  }
  for (const y of ys.slice(1)) for (let k = 0; k + 1 < tx.length; k++) m.member(m.node(tx[k]!, y, top - truss), m.node(tx[k + 1]!, y, top - truss), strut, steel, {}, 'truss');

  const roofLoads = (el: number, y: number, x: number, trib: number) => {
    m.global(el, D, { z: -0.25 * trib });
    m.global(el, Lr, { z: -roofLive * trib });
    m.global(el, Wy, { z: -roof(onDoor, y, 1, depth) * trib });
    m.global(el, WyS, { z: -roof(onDoor, y, -1, depth) * trib });
    m.global(el, Wx, { z: -roof(alongDoor, x, 1, door) * trib });
  };
  for (const [el, y, x] of girderTop) roofLoads(el, y, x, y === 0 ? box / 2 : (box + panel) / 2);
  const purlins: number[] = [];
  const lines = [0, ...ys];
  for (const [i, y] of lines.entries()) for (let k = 0; k + 1 < tx.length; k++) {
    if (y <= box) continue;
    const el = m.member(m.node(tx[k]!, y, top), m.node(tx[k + 1]!, y, top), purlin, steel,
      { bracing: { top: 'continuous', bottom: [bay / 2], Ly: bay / 2 }, ...PURLIN_303 });
    purlins.push(el);
    roofLoads(el, y, (tx[k]! + tx[k + 1]!) / 2, ((lines[i + 1] ?? y) - (lines[i - 1] ?? y)) / 2);
  }
  for (const [x0, x1] of [[0, bay], [door - bay, door]] as const) {
    for (let k = 0; k + 2 < ys.length; k += 2) for (const z of [top, top - truss]) {
      if (z < top && k === 0) continue;
      m.member(m.node(x0, ys[k]!, z), m.node(x1, ys[k + 2]!, z), brace, steel, CROSSED, 'truss');
      m.member(m.node(x1, ys[k]!, z), m.node(x0, ys[k + 2]!, z), brace, steel, CROSSED, 'truss');
    }
    m.member(m.node(x0, depth, 0), m.node(x1, depth, top - truss), brace, steel, CROSSED, 'truss');
    m.member(m.node(x1, depth, 0), m.node(x0, depth, top - truss), brace, steel, CROSSED, 'truss');
  }
  for (const x of [0, door]) {
    m.member(m.node(x, 31, 0), m.node(x, depth, top - truss), brace, steel, CROSSED, 'truss');
    m.member(m.node(x, depth, 0), m.node(x, 31, top - truss), brace, steel, CROSSED, 'truss');
  }
  m.group('selection', 'Correas', { elements: purlins }, undefined, 'user');
  m.setting('deflectionLimits', { rules: [{ id: 1, scope: { kind: 'group', groupId: 1 }, n: 200, direction: 'resultant' }] });
  m.setting('designData', STEEL_SHEET_DATA);
  m.setting('analysis', { selfWeight: [GRAVITY(D)], perCombination: 'pdelta' });
  const winds = [['W portón', Wy], ['W portón (succión interior)', WyS], ['W a lo largo', Wx]] as const;
  m.combination('1,4 D', [[D, 1.4]]);
  m.combination('1,2 D + 1,6 Lr', [[D, 1.2], [Lr, 1.6]]);
  m.combination('1,2 D + 1,6 Lr + 0,5 W', [[D, 1.2], [Lr, 1.6], [Wy, 0.5]]);
  for (const [n, w] of winds) m.combination(`1,2 D + 1,0 ${n} + 0,5 Lr`, [[D, 1.2], [w, 1], [Lr, 0.5]]);
  for (const [n, w] of winds) m.combination(`0,9 D + 1,0 ${n}`, [[D, 0.9], [w, 1]]);
  return m;
}

const TWO_CRANES: SpanShed = {
  name: 'Nave con dos puentes grúa', spans: [0, 24, 48], frames: 7, spacing: 7.5, eave: 10, cranes: true, columns: { outer: 'HEB 400', inner: 'HEB 500' },
  header: [
    'Two 24 m spans side by side on seven frames at 7.5 m, the middle column line shared, with roof',
    'trusses, purlins, bracing and four runway beams on column brackets. Each span has its crane; the',
    'two can stand side by side at the middle column. Wind to CIRSOC 102-2025 across the building with',
    'both internal pressures and along it; every combination is solved with P-Delta.',
  ],
};
const FOUR_SPANS: SpanShed = {
  name: 'Nave multi-vano de 4 × 25 m', spans: [0, 25, 50, 75, 100], frames: 9, spacing: 7.5, eave: 8, cranes: false, columns: { outer: 'HEB 300', inner: 'HEB 340' },
  header: [
    'Four 25 m spans side by side on nine frames at 7.5 m, the inner column lines shared, with flat',
    'roof trusses, purlins and bracing in the end bays. Wind to CIRSOC 102-2025 across the building',
    'with both internal pressures and along it; every combination is solved with P-Delta.',
  ],
};

/** The hangar's sections: what the steel sheet verifies for these loads. */
const HANGAR = { web: 'L 127x127x9.5', purlin: 'Pentaka C 300x80x30x2', strut: 'Pentaka C 200x80x30x2', brace: 'L 152x152x9.5' };

// ─── 7. A guyed lattice mast ─────────────────────────────────────────────────────────────────
function guyedTower(): Model {
  const m = new Model('Torre arriostrada con tensores', [
    'A 42 m triangular lattice mast, 1.2 m a face, held at three levels by nine guys pretensioned to',
    '25 kN, which keeps every one taut in every combination. The wind blows along X; P-Delta throughout.',
  ]);
  const Ht = 42, face = 1.2, panel = 1.5, anchors = 24;
  const steel = m.material('Acero F-24', STEEL);
  const cable = m.material('Cable de acero', { e: 160000, nu: 0.3, rho: 78.5, alpha: 1.2e-5 });
  const leg = m.profile(GUYED.leg), diag = m.profile(GUYED.diagonal);
  const guy = m.declared('Cable Ø16', { a: 1.6e-4, iy: 1e-9, iz: 1e-9, j: 2e-9 });
  const D = m.case('D', 'Peso propio');
  const W = m.case('W', 'Viento X');
  const R = face / Math.sqrt(3);
  const corner = (k: number, z: number) => ({ x: R * Math.cos((2 * Math.PI * k) / 3), y: R * Math.sin((2 * Math.PI * k) / 3), z });
  const n = Math.round(Ht / panel);
  // The legs are bolted to their base plates: fixed. On pins, nothing would hold a leg's spin
  // about its own axis, since every member that reaches it is a truss.
  for (let k = 0; k < 3; k++) { const p = corner(k, 0); m.support(m.node(p.x, p.y, 0), 'fixed3d'); }
  const tower: number[] = [];
  for (let s = 0; s < n; s++) {
    const z0 = s * panel, z1 = z0 + panel;
    for (let k = 0; k < 3; k++) {
      const a = corner(k, z0), b = corner(k, z1), c = corner((k + 1) % 3, z1);
      tower.push(m.member(m.node(a.x, a.y, a.z), m.node(b.x, b.y, b.z), leg, steel));
      tower.push(m.member(m.node(b.x, b.y, b.z), m.node(c.x, c.y, c.z), diag, steel, {}, 'truss'));
      const d = s % 2 === 0 ? [a, c] : [corner((k + 1) % 3, z0), b];
      tower.push(m.member(m.node(d[0]!.x, d[0]!.y, d[0]!.z), m.node(d[1]!.x, d[1]!.y, d[1]!.z), diag, steel, {}, 'truss'));
    }
  }
  // Guys at three levels to three anchors at 120°, each anchored on the ground at 24 m and
  // pretensioned by a lack of fit: a guy that stays taut is a linear member, and the mast can be
  // solved by P-Delta. The sheet's tension check of each guy says none goes slack.
  const guys: number[] = [];
  for (const z of [15, 30, 42]) for (let k = 0; k < 3; k++) {
    const top = corner(k, z), th = (2 * Math.PI * k) / 3;
    const anchor = m.node(anchors * Math.cos(th), anchors * Math.sin(th), 0);
    const g = m.member(m.node(top.x, top.y, top.z), anchor, guy, cable, {}, 'truss');
    m.strain(g, D, -PRETENSION / (160e6 * 1.6e-4));
    guys.push(g);
  }
  for (let k = 0; k < 3; k++) { const th = (2 * Math.PI * k) / 3; m.support(m.node(anchors * Math.cos(th), anchors * Math.sin(th), 0), 'pinned3d'); }
  // Wind along X: 0.12 kN per metre of every tower member and 0.03 per metre of guy.
  for (const el of tower) m.global(el, W, { x: 0.12 });
  for (const el of guys) m.global(el, W, { x: 0.03 });
  m.group('selection', 'Tensores', { elements: guys }, undefined, 'user');
  m.setting('designData', STEEL_SHEET_DATA);
  m.setting('analysis', { selfWeight: [GRAVITY(D)], perCombination: 'pdelta' });
  return m;
}

/** The guys' pretension, kN: about a tenth of a 16 mm strand's breaking load. */
const PRETENSION = 25;
/** The mast's sections: what the steel sheet verifies for these loads. */
const GUYED = { leg: 'L 89x89x9.5', diagonal: 'L 51x51x3.2' };

function withRoofLive(build: (lr: number) => Model, o: { above: number; plan: number; cladding: number; atM2: number; slopePercent: number }): Model {
  const steel = build(0).weightAbove(o.above);
  const weight = roofWeightClass(steel / o.plan + o.cladding);
  const lr = roofLiveLoad({ weight, atM2: o.atM2, slopePercent: o.slopePercent }).lr;
  return build(lr);
}

const MODELS: Record<string, () => Model> = {
  'pro-plane-frame-seismic': planeFrameSeismic,
  'pro-simple-shed': () => withRoofLive(simpleShed, { above: 5, plan: 16 * 18, cladding: 0.1, atM2: 6 * 2, slopePercent: (100 * 1.6) / 8 }),
  'pro-concrete-wall-storehouse': () => withRoofLive(concreteWallStorehouse, { above: 4.5, plan: 14 * 24, cladding: 0.3, atM2: 6 * 1, slopePercent: (100 * 1.8) / 7 }),
  'pro-crane-hangar': craneHangar,
  'pro-two-crane-shed': () => withRoofLive((lr) => spanShed(TWO_CRANES, lr), { above: 10, plan: 48 * 45, cladding: 0.1, atM2: 7.5 * 2, slopePercent: 0 }),
  'pro-aircraft-hangar': () => withRoofLive(aircraftHangar, { above: 17, plan: 60 * 40, cladding: 0.1, atM2: 7.5 * 3, slopePercent: 0 }),
  'pro-four-span-shed': () => withRoofLive((lr) => spanShed(FOUR_SPANS, lr), { above: 8, plan: 100 * 60, cladding: 0.1, atM2: 7.5 * 25 / 12, slopePercent: 0 }),
  'pro-guyed-tower': guyedTower,
};

const only = new Set(process.argv.slice(2));
const texts: Array<[string, () => string]> = [
  ...Object.entries(MODELS).map(([id, build]) => [id, () => build().text()] as [string, () => string]),
  ...Object.entries(BUILDINGS),
  ...Object.entries(LIBRARY_BUILDINGS),
  ...Object.entries(BRIDGES),
  ...Object.entries(FOUNDATIONS),
  ...Object.entries(FOUNDATION_SHELLS),
  ...Object.entries(BENCH_EXAMPLES),
  ...Object.entries(CABLE_EXAMPLES),
  ...Object.entries(STADIUM_EXAMPLES),
  ...Object.entries(TIMBER_MASONRY_EXAMPLES),
  ...Object.entries(MISC_EXAMPLES),
];
const available = new Set(texts.map(([id]) => id));
const unknown = [...only].filter(id => !available.has(id));
if (unknown.length) throw new Error(`Unknown example IDs: ${unknown.join(', ')}`);
mkdirSync(OUT, { recursive: true });
for (const [id, text0] of texts) {
  if (only.size && !only.has(id)) continue;
  const text = text0();
  const fileId = id === 'pro-steel-building-slabs' ? `${id}-generated` : id;
  writeFileSync(`${OUT}${fileId}.stabileo.txt`, text);
  console.log(id, text.split('\n').length, 'lines');
}
