/**
 * The library's foundations: footings as the app's own entities (`model/footing.ts`) under the
 * supports of a frame, on a soil profile stated as an example value, so their sheets open with
 * the reactions; and the walls, slabs and blocks that rest on the ground as shells on springs.
 */
import { Model, GRAVITY, concrete } from './model';

/** A soil profile marked as assumed, an example value that a site's geotechnical study replaces, and the footings' bottom bars. */
export function soil(m: Model, o: { allowable: number; ks: number; bar?: number; strata?: Array<{ name: string; thickness: number; shaftFrictionKPa: number; tipResistanceKPa: number }> }) {
  m.setting('footingMatPreferences', { bottomMatDiameterXmm: o.bar ?? 12, bottomMatDiameterYmm: o.bar ?? 12, bottomMatSpacingPolicy: 'AUTO_CODE_COMPLIANT', bottomMatLayerOrder: 'AUTO' });
  m.setting('geotechnical', {
    version: 1, defaultProfileId: 1,
    profiles: [{
      id: 1, name: 'Suelo de ejemplo', bearing: { kind: 'allowablePressure', allowableBearingKPa: o.allowable },
      unitWeightKNm3: 18, subgradeModulusKNm3: o.ks, groundwaterDepthM: null, ...(o.strata ? { strata: o.strata } : {}),
      provenance: { source: 'assumed', reference: 'Valor de ejemplo: lo da el estudio de suelos del sitio.' },
    }],
  });
}

interface Frame { xs: number[]; ys: number[]; zs: number[]; column: string; beam: string; dead: number[]; live: number[] }

/** A concrete frame on its footings, hinged at the column bases, the floors' loads spread onto its beams. */
export function frame(m: Model, f: Frame) {
  const hc = m.material('Hormigón H-25', concrete(25));
  const rect = (name: string) => { const [b, h] = name.slice(2).split('×').map((v) => Number(v) / 100) as [number, number]; return m.rect(name, b, h); };
  const col = rect(f.column), beam = rect(f.beam);
  const D = m.case('D', 'Cargas permanentes'), L = m.case('L', 'Sobrecarga de uso');
  const base = new Map<string, number>(), columns = new Map<string, number>();
  for (const x of f.xs) for (const y of f.ys) {
    const n0 = m.node(x, y, 0);
    m.support(n0, 'pinned3d');
    base.set(`${x},${y}`, n0);
    for (let k = 1; k < f.zs.length; k++) {
      const el = m.member(m.node(x, y, f.zs[k - 1]!), m.node(x, y, f.zs[k]!), col, hc);
      if (k === 1) columns.set(`${x},${y}`, el);
    }
  }
  f.zs.slice(1).forEach((z, k) => {
    for (const y of f.ys) for (let i = 1; i < f.xs.length; i++) m.member(m.node(f.xs[i - 1]!, y, z), m.node(f.xs[i]!, y, z), beam, hc);
    for (const x of f.xs) for (let j = 1; j < f.ys.length; j++) m.member(m.node(x, f.ys[j - 1]!, z), m.node(x, f.ys[j]!, z), beam, hc);
    m.floor(z, f.dead[k]!, D);
    m.floor(z, f.live[k]!, L);
  });
  m.setting('analysis', { selfWeight: [GRAVITY(D)] });
  return { hc, D, L, base: (x: number, y: number) => base.get(`${x},${y}`)!, column: (x: number, y: number) => columns.get(`${x},${y}`)! };
}

const PEDESTAL = { B: 0.4, L: 0.4, height: 1 };

export function isolatedFootings(): Model {
  const m = new Model('Bases aisladas con planilla', [
    'A two-storey concrete frame of 2 x 2 bays of 5 m on nine isolated footings, each under its column on a 1 m pedestal,',
    'the column bases hinged, as is usual over small footings,',
    'founded 1.5 m down on a soil assumed at 200 kPa allowable: 1.7 m square, 2 m in the middle, with 10 mm bottom bars',
    'long enough to anchor straight from the column face.',
  ]);
  const xs = [0, 5, 10], ys = [0, 5, 10];
  const f = frame(m, { xs, ys, zs: [0, 3, 6], column: 'C 30×30', beam: 'V 20×50', dead: [4.5, 4], live: [2, 1] });
  soil(m, { allowable: 200, ks: 30000, bar: 10 });
  let k = 0;
  for (const x of xs) for (const y of ys) {
    const edges = [x === 0 || x === 10, y === 0 || y === 10].filter(Boolean).length;
    const B = edges === 0 ? 2 : 1.7;
    m.footing({ name: `Z${++k}`, nodeId: f.base(x, y), columnElementId: f.column(x, y), kind: 'isolated', B, L: B, thickness: 0.5, pedestal: PEDESTAL, foundingElevation: -1.5, soilProfileId: 1 });
  }
  return m;
}

/**
 * A frame against a property line at x = −0.15: the columns on it stand on footings held to the
 * line, two strapped to the next footing in, and the middle one sharing a combined footing with it.
 */
export function strapAndCombined(): Model {
  const m = new Model('Bases combinadas y viga de equilibrio', [
    'A two-storey concrete frame against a property line: the columns on the line cannot have a centred footing.',
    'Two stand on footings held to the line and strapped to the next footing in; the middle one shares a combined',
    'footing with its neighbour, 6 m long so that its centre falls under the two columns\' resultant. Column bases hinged;',
    'soil assumed at 200 kPa allowable, founded 1.5 m down.',
  ]);
  const xs = [0, 4.5, 9], ys = [0, 5, 10];
  const f = frame(m, { xs, ys, zs: [0, 3, 6], column: 'C 30×30', beam: 'V 20×50', dead: [4.5, 4], live: [2, 1] });
  soil(m, { allowable: 200, ks: 30000, bar: 12 });
  const strap = m.rect('V 30×70', 0.3, 0.7);
  let k = 0;
  const place = (x: number, y: number, o: Record<string, unknown> & { kind: string; B: number; L: number }) =>
    m.footing({ name: `Z${++k}`, nodeId: f.base(x, y), columnElementId: f.column(x, y), thickness: 0.5, pedestal: PEDESTAL, foundingElevation: -1.5, soilProfileId: 1, ...o });
  for (const y of ys) {
    if (y === 5) {
      place(0, y, { kind: 'combined', B: 6, L: 1.7, thickness: 0.6, eccentricityB: 2.85, supportedNodeIds: [f.base(4.5, y)] });
    } else {
      const inner = place(4.5, y, { kind: 'isolated', B: 1.9, L: 1.9 });
      place(0, y, { kind: 'isolated', B: 1.2, L: 1.5, eccentricityB: 1.2 / 2 - 0.15, straps: [{ toFootingId: inner, b: 0.3, h: 0.7 }] });
      m.member(f.base(0, y), f.base(4.5, y), strap, f.hc);
    }
    place(9, y, { kind: 'isolated', B: 1.9, L: 1.9 });
  }
  return m;
}

/** One heavy column on a cap over four bored piles, their capacity from the strata stated. */
export function pileCap(): Model {
  const m = new Model('Cabezal sobre cuatro pilotes', [
    'A 6 m concrete column carrying 1800 kN dead and 900 kN live, and 60 kN of wind at its head, on a 3.6 m square cap,',
    '1.3 m deep, over four bored piles 60 cm across and 15 m long at 1.8 m: soft clay over dense sand, both assumed.',
  ]);
  const hc = m.material('Hormigón H-30', concrete(30));
  const col = m.rect('C 60×60', 0.6, 0.6);
  const D = m.case('D', 'Cargas permanentes'), L = m.case('L', 'Sobrecarga de uso'), W = m.case('W', 'Viento X');
  const base = m.node(0, 0, 0), top = m.node(0, 0, 6);
  m.support(base, 'fixed3d');
  const el = m.member(base, top, col, hc);
  m.nodal(top, D, { fz: -1800 });
  m.nodal(top, L, { fz: -900 });
  m.nodal(top, W, { fx: 60 });
  soil(m, { allowable: 150, ks: 20000, bar: 20, strata: [
    { name: 'Arcilla blanda', thickness: 8, shaftFrictionKPa: 30, tipResistanceKPa: 0 },
    { name: 'Arena densa', thickness: 12, shaftFrictionKPa: 60, tipResistanceKPa: 3000 },
  ] });
  m.footing({ name: 'C1', nodeId: base, columnElementId: el, kind: 'pileCap', B: 3.6, L: 3.6, thickness: 1.3, foundingElevation: -2.2, soilProfileId: 1, piles: { count: 4, diameter: 0.6, length: 15, spacing: 1.8 } });
  m.setting('analysis', { selfWeight: [GRAVITY(D)] });
  return m;
}

export const FOUNDATIONS: Record<string, () => string> = {
  'pro-footings-isolated': () => isolatedFootings().text(),
  'pro-footings-strap-combined': () => strapAndCombined().text(),
  'pro-pile-cap-four': () => pileCap().text(),
};
