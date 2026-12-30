/**
 * The stresses of a member of variable section, solved by the engine and read by every surface, against
 * statics and section moduli worked by hand. The members are cantilevers, so their forces need no stiffness.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { modelStore, resultsStore, uiStore } from '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { memberStationStresses } from '../../engine/member-stresses';
import { currentWorkbookSheets, memberStressModels } from '../../store/project-workbook';
import { toSectionFields } from '../../section/section-choice';
import { computeSectionProperties, type ShapeType } from '../../data/section-shapes';
import { sampleMemberMap } from '../member-map-samples';
import { syncColorMap3D, type ResultsSyncContext } from '../results-sync';
import type { DrawnPart } from '../../section/drawn';

const L = 4;
beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; });
afterEach(() => { resultsStore.clear(); modelStore.clear(); });

const template = (type: ShapeType, params: Record<string, number>, rotationDeg = 0) =>
  modelStore.addSection(toSectionFields({ kind: 'built', name: `${type} ${JSON.stringify(params)} ${rotationDeg}`, shapeType: type, params, props: computeSectionProperties(type, params)!, rotationDeg }, 0) as never);
const rect = (h: number, b = 0.2, rotationDeg = 0) => template('rect', { b, h }, rotationDeg);

interface Tip { fx?: number; fy?: number; fz?: number; my?: number; mz?: number; within?: { a: number; my: number } }
/** A cantilever fixed at x = 0 and loaded at x = L, drawn from its fixed end or from its tip. */
function solved(fixed: number, tip: number | undefined, load: Tip, drawn: 'fromFixed' | 'fromTip' = 'fromFixed', extra: object = {}) {
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(L, 0, 0);
  const forward = drawn === 'fromFixed';
  const id = modelStore.addElement(forward ? a : b, forward ? b : a, 'frame');
  const [own, other] = forward || tip === undefined ? [fixed, tip] : [tip, fixed];
  modelStore.updateElement(id, { sectionId: own, ...(other === undefined ? {} : { variableSection: { sectionJ: other } }), ...extra } as never);
  modelStore.addSupport(a, 'fixed3d');
  modelStore.addNodalLoad3D(b, load.fx ?? 0, load.fy ?? 0, load.fz ?? 0, 0, load.my ?? 0, load.mz ?? 0);
  if (load.within) modelStore.addPointLoadOnElement3D(id, load.within.a, 0, 0, 1, { my: load.within.my } as never);
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults3D(r);
  return { id, ef: r.elementForces.find((f) => f.elementId === id)! };
}

/** σ at the 17 stations of the map and at five of the workbook's and of the screen's table, MPa. */
function read({ id, ef }: ReturnType<typeof solved>, kind: Parameters<typeof sampleMemberMap>[2] = 'sigmaMax') {
  const map = sampleMemberMap([id], new Map([[id, ef]]), kind);
  const sheet = currentWorkbookSheets(5, { design: false }).find((x) => x.name === 'Stresses')!;
  const at = (name: string) => sheet.rows[0]!.indexOf(name);
  const own = sheet.rows.slice(1).filter((r) => r[at('member')] === id);
  const share = kind === 'stressRatio' ? 1 : 1000;
  return {
    map: map.samples.get(id)?.map((v) => v / share) ?? [], peak: (map.peaks.get(id) ?? NaN) / share, counts: map,
    workbook: own.map((r) => ({ max: r[at('sigmaMax [MPa]')] as number, min: r[at('sigmaMin [MPa]')] as number, basis: r[at('basis')] })),
    table: memberStationStresses(ef, memberStressModels()(id)!, 5).map((r) => ({ max: r.sigmaMax, min: r.sigmaMin, basis: r.basis })),
  };
}
const near = (got: number | undefined, want: number, share = 1e-6) => expect(Math.abs(got! / want - 1), `${got} for ${want}`).toBeLessThan(share);

/** Every surface against σmax and σmin worked by hand at x from end I. */
function everywhere(s: ReturnType<typeof read>, want: (x: number) => { max: number; min: number }, share = 1e-6) {
  expect(s.map).toHaveLength(17);
  s.map.forEach((v, i) => { const w = want((i / 16) * L); near(v, Math.max(w.max, -w.min), share); });
  for (const rows of [s.table, s.workbook]) {
    expect(rows).toHaveLength(5);
    rows.forEach((r, i) => { const w = want((i / 4) * L); near(r.max, w.max, share); near(r.min, w.min, share); });
  }
}

describe('a rectangle 200 mm wide, 600 mm deep at the fixed end and 200 at the tip, bent by 10 kN·m all along', () => {
  const bending = (x: number) => { const h = 0.6 - 0.4 * (x / L), v = (6 * 10) / (0.2 * h * h) / 1000; return { max: v, min: -v }; };

  it('6M/bh² of the section at each station: 0.833 MPa at one end, 7.5 at the other', () => {
    near(bending(0).max, 0.8333333); near(bending(L).max, 7.5);
    const s = read(solved(rect(0.6), rect(0.2), { my: 10 }));
    everywhere(s, bending);
    near(s.peak, 7.5);
  });

  it('drawn from the tip: the same stresses at the same places', () => {
    const s = read(solved(rect(0.6), rect(0.2), { my: 10 }, 'fromTip'));
    everywhere(s, (x) => bending(L - x));
    near(s.peak, 7.5);
  });

  it('the legend tops at 7.5 MPa and counts the member as read at points', () => {
    solved(rect(0.6), rect(0.2), { my: 10 });
    resultsStore.diagramType = 'colorMap'; resultsStore.colorMapKind = 'sigmaMax';
    const ids = [...modelStore.elements.keys()];
    syncColorMap3D({
      initialized: true, resultsParent: new THREE.Group(), scene: new THREE.Scene(), elementGroups: new Map(), shellGroups: new Map(), shellOverlayGroup: null,
      elementsBatched: { ids: () => ids, setBaseColor: () => {}, flush: () => {} },
    } as unknown as ResultsSyncContext);
    near(resultsStore.colourScale!.max, 7.5);
    expect(resultsStore.colourScale).toMatchObject({ sampled: 1 });
  });

  it('a section edited at end J is read again on the same results', () => {
    const own = rect(0.6), other = rect(0.2), member = solved(own, other, { my: 10 });
    near(read(member).peak, 7.5);
    const deeper = { ...computeSectionProperties('rect', { b: 0.2, h: 0.3 })! };
    modelStore.updateElement(member.id, { variableSection: { sectionJ: template('rect', { b: 0.2, h: 0.3 }) } } as never);
    near(read(member).peak, 10 / (deeper.iy / 0.15) / 1000);
  });
});

describe('where the largest stress stands', () => {
  it('inside the span, where no diagram peaks: 200 → 700 mm under a tip load, 3 MPa at the 400 mm section', () => {
    // From the tip, h = 0.2 + 0.5 x/L; 6Px/bh² is largest where h is twice the tip's, at x = 0.4 L.
    const P = 10, want = (6 * P * 0.4 * L) / (0.2 * 0.4 ** 2) / 1000;
    near(want, 3);
    for (const drawn of ['fromFixed', 'fromTip'] as const) {
      const s = read(solved(rect(0.7), rect(0.2), { fz: -P }, drawn));
      near(s.peak, want, 2e-5);
      expect(s.peak).toBeLessThanOrEqual(want * (1 + 1e-9));
      expect(Math.max(...s.map)).toBeLessThan(want * 0.9995);
      resultsStore.clear(); modelStore.clear();
    }
  });

  it('beside a couple applied within it, on the section there', () => {
    // 1.3 m from the fixed end the depth is 470 mm; the moment is 10 up to there and none beyond.
    const s = read(solved(rect(0.6), rect(0.2), { within: { a: 1.3, my: 10 } }));
    near(s.peak, (6 * 10) / (0.2 * 0.47 ** 2) / 1000, 2e-5);
  });
});

describe('sections by their own axes', () => {
  const tee = (h: number) => {
    const bf = 0.15, tw = 0.01, tf = 0.015, web = h - tf, a = bf * tf + web * tw;
    const top = (bf * tf * (tf / 2) + web * tw * (tf + web / 2)) / a;
    const i = (bf * tf ** 3) / 12 + bf * tf * (top - tf / 2) ** 2 + (tw * web ** 3) / 12 + tw * web * (tf + web / 2 - top) ** 2;
    return { a, i, top, bottom: h - top };
  };
  const N = 100, P = 5;
  const hogging = (x: number) => {
    const s = tee(0.4 - 0.2 * (x / L)), M = P * (L - x);
    const up = (N / s.a + (M * s.top) / s.i) / 1000, down = (N / s.a - (M * s.bottom) / s.i) / 1000;
    return { max: Math.max(up, down), min: Math.min(up, down) };
  };
  const T = (h: number) => template('T-custom', { h, bf: 0.15, tw: 0.01, tf: 0.015 });

  it('a tee 400 → 200 mm deep pulled and bent: flange and stem on their own sides, drawn either way', () => {
    everywhere(read(solved(T(0.4), T(0.2), { fx: N, fz: -P })), hogging);
    resultsStore.clear(); modelStore.clear();
    everywhere(read(solved(T(0.4), T(0.2), { fx: N, fz: -P }, 'fromTip')), (x) => hogging(L - x));
  });

  it('a welded I on its side, 600 → 300 mm deep: the weak modulus of the section there', () => {
    const I = (h: number) => template('I-custom', { h, b: 0.2, tw: 0.008, tf: 0.012 }, 90);
    everywhere(read(solved(I(0.6), I(0.3), { fz: -P, fx: N })), (x) => {
      const h = 0.6 - 0.3 * (x / L), a = 2 * 0.2 * 0.012 + (h - 0.024) * 0.008, iz = (2 * 0.012 * 0.2 ** 3 + (h - 0.024) * 0.008 ** 3) / 12;
      const n = N / a / 1000, m = (P * (L - x) * 0.1) / iz / 1000;
      return { max: n + m, min: n - m };
    });
  });

  it('IPE 600 → IPE 300: at mid-span, the outline halfway between the two, fillets included', () => {
    const ipe = (name: string, a: number, iy: number, iz: number) => modelStore.addSection({ name, a, iy, iz, j: 1e-7 } as never);
    const s = read(solved(ipe('IPE 600', 0.0156, 9.208e-4, 3.387e-5), ipe('IPE 300', 0.00538, 8.356e-5, 6.04e-6), { my: 50 }));
    const h = 0.45, b = 0.185, tw = 0.00955, tf = 0.01485, r = 0.0195;
    const fillet = (1 - Math.PI / 4) * r * r, arm = h / 2 - tf - 0.22334 * r;
    const i = (b * h ** 3 - (b - tw) * (h - 2 * tf) ** 3) / 12 + 4 * (0.00755 * r ** 4 + fillet * arm ** 2);
    near(s.table[2]!.max, (50 * h) / 2 / i / 1000, 2e-3);
    near(s.map[8], s.table[2]!.max, 1e-12);
    near(s.peak, s.table[4]!.max, 1e-12);
    expect(s.table.every((x) => x.basis === 'geometry')).toBe(true);
  });

  it('the shear stress, von Mises and the utilisation take the area and the yield there', () => {
    const I = (h: number) => template('I-custom', { h, b: 0.2, tw: 0.008, tf: 0.012 });
    const member = solved(I(0.6), I(0.3), { fz: -40 });
    const area = (x: number) => 2 * 0.2 * 0.012 + (0.6 - 0.3 * (x / L) - 0.024) * 0.008;
    const tau = (x: number) => (1.2 * 40) / area(x) / 1000;
    const shear = read(member, 'tauMax'), sigma = read(member), mises = read(member, 'vonMises'), ratio = read(member, 'stressRatio');
    const fy = modelStore.materials.get(modelStore.elements.get(member.id)!.materialId)!.fy!;
    for (let i = 0; i <= 16; i++) {
      const x = (i / 16) * L, all = Math.sqrt(sigma.map[i]! ** 2 + 3 * tau(x) ** 2);
      near(shear.map[i], tau(x)); near(mises.map[i], all); near(ratio.map[i], all / fy);
    }
    near(shear.peak, tau(L));
  });
});

describe('members it must not change', () => {
  it('the same section at both ends, under two names, reads as the prismatic member', () => {
    const load = { fx: 30, fy: 3, fz: -10 };
    const plain = read(solved(rect(0.4), undefined, load));
    resultsStore.clear(); modelStore.clear();
    const vary = read(solved(rect(0.4), rect(0.4), load));
    vary.map.forEach((v, i) => near(v, plain.map[i]!, 1e-9));
    for (const k of ['table', 'workbook'] as const) vary[k].forEach((r, i) => { near(r.max, plain[k][i]!.max, 1e-9); near(r.min, plain[k][i]!.min, 1e-9); });
    near(vary.peak, plain.peak, 1e-9);
    near(plain.peak, (30 / 0.08 + (10 * L * 6) / (0.2 * 0.16) + (3 * L * 6) / (0.4 * 0.04)) / 1000);
  });

  it('one solved prismatic, for two sections with none between them, reads end I\'s', () => {
    const i = template('I-custom', { h: 0.6, b: 0.2, tw: 0.008, tf: 0.012 });
    const s = read(solved(i, rect(0.2), { my: 10 }));
    const iy = (0.2 * 0.6 ** 3 - 0.192 * 0.576 ** 3) / 12, want = (10 * 0.3) / iy / 1000;
    everywhere(s, () => ({ max: want, min: -want }));
  });

  it('and neither is counted as read at points', () => {
    const i = template('I-custom', { h: 0.6, b: 0.2, tw: 0.008, tf: 0.012 });
    for (const [own, other, count] of [[rect(0.4), undefined, 0], [i, rect(0.2), 0], [rect(0.4), rect(0.4), 1]] as const) {
      expect(read(solved(own, other, { my: 10 })).counts.sampled).toBe(count);
      resultsStore.clear();
      for (const id of [...modelStore.elements.keys()]) modelStore.removeElement(id);
      for (const id of [...modelStore.nodes.keys()]) modelStore.removeNode(id);
    }
  });
});

describe('a station with no section', () => {
  // Two materials that trade places overlap halfway: the ends have an outline and the middle has none.
  const twoMaterials = (left: number) => {
    const bar = (id: number, y: number, materialId?: number): DrawnPart => ({ id, shape: { kind: 'rect', b: 0.1, h: 0.2 }, at: [y, 0], rotationDeg: 0, ...(materialId ? { materialId, ratio: { e: 2, g: 2 } } : {}) } as never);
    const drawn = { version: 1 as const, parts: [bar(1, left), bar(2, -left, 1)] };
    return modelStore.addSection(toSectionFields({ kind: 'drawn', name: `pair ${left}`, drawn, props: { a: 0.06, iy: 2e-4, iz: 2e-4, j: 1e-5, b: 0.2, h: 0.2 } }, 0) as never);
  };

  it('gives no stress there, and says so on every surface', () => {
    const s = read(solved(twoMaterials(-0.05), twoMaterials(0.05), { my: 10 }));
    expect(s.map).toEqual([]);
    expect(s.counts).toMatchObject({ unread: 1, sampled: 0, max: 0 });
    for (const rows of [s.table, s.workbook]) {
      expect(rows.map((r) => r.basis)).toEqual(['geometry', 'none', 'none', 'none', 'geometry']);
    }
    expect(s.table[2]!.max).toBeNaN();
    expect(s.workbook[2]).toMatchObject({ max: '', min: '' });
  });

  it('found while closing in on the largest, between two of the map\'s stations: the member is not read', () => {
    const bars = (y: number) => {
      const bar = (id: number, at: number, materialId?: number): DrawnPart => ({ id, shape: { kind: 'rect', b: 0.02, h: 0.2 }, at: [at, 0], rotationDeg: 0, ...(materialId ? { materialId, ratio: { e: 2, g: 2 } } : {}) } as never);
      return modelStore.addSection(toSectionFields({ kind: 'drawn', name: `bars ${y}`, drawn: { version: 1 as const, parts: [bar(1, y), bar(2, -y, 1)] }, props: { a: 0.012, iy: 4e-5, iz: 4e-5, j: 1e-6, b: 0.1, h: 0.2 } }, 0) as never);
    };
    // They cross at 1/32 of the length, next to the fixed end, where the moment is largest.
    for (const drawn of ['fromFixed', 'fromTip'] as const) {
      const s = read(solved(bars(-0.0208), bars(0.6448), { fz: -5 }, drawn));
      expect(s.table.map((r) => r.basis)).toEqual(Array(5).fill('geometry'));
      expect(s.counts, drawn).toMatchObject({ unread: 1, sampled: 0 });
      expect(s.map).toEqual([]);
      resultsStore.clear(); modelStore.clear();
    }
  });
});
