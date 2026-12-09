/**
 * The report of a joint read against the joint it reports: the drawing of each piece measures what
 * the piece is, the bill of materials counts what the joint is made of, each check's working
 * arrives at the capacity the engine compared against, the figures draw every part, and the
 * document carries what was chosen and leaves out what was not.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { buildJoint } from '../../build';
import { templateStudy } from '../../scratch';
import { analyzeJointFe, buckleJointFe, gridConvergenceFe } from '../../../connection/fe/kernel';
import { partLabel } from '../../../connection/fe/labels';
import type { FeCaseResult, FeJointGeometry, FeJointInput } from '../../../connection/fe/types';
import type { JointStudy } from '../../study';
import { bomOf, boltLength, costOf, DEFAULT_RATES } from '../bom';
import { pieceDrawing, piecesDxf, pieceSvg, piecesOf } from '../drawing';
import { modelFigure, resultFigure, VIEW_FROM, weldDiagram } from '../figures';
import { DEFAULT_REPORT, renderJointReport, type JointReportInput } from '../render';
import { rowOf, rowsAt } from '../working';
import { curveSvg, modeResult } from '../stability';
import { stiffnessCandidates, stiffnessInput, stiffnessOf } from '../../stiffness';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };
const tr = (key: string, params?: Record<string, string | number>) => (params ? `${key}(${Object.entries(params).map(([k, v]) => `${k}=${v}`).join(',')})` : key);
const fmt = (v: number, d: number) => v.toFixed(d);
const ctx = { tr, msg: () => '', fmt };
const steel = (id: string) => id;

interface Joint { study: JointStudy; input: FeJointInput; geometry: FeJointGeometry; result: FeCaseResult }
const joints = new Map<string, Joint>();
function joint(template: 'beamColumn' | 'baseBlock' | 'trussNode'): Joint {
  const at = joints.get(template);
  if (at) return at;
  const study = { ...templateStudy(template, 1, template, names, 'C1'), quality: 'fast' as const, findLimit: false };
  const built = buildJoint(study);
  if (!('input' in built)) throw new Error(`${template}: ${built.blockedKey}`);
  const result = analyzeJointFe(built.input).cases[0]!;
  const made = { study, input: built.input, geometry: built.geometry, result };
  joints.set(template, made);
  return made;
}

beforeAll(() => { joint('beamColumn'); }, 300_000);

describe('the pieces of a joint', () => {
  it('are drawn at the size they are, with every hole the bolts drill through them', () => {
    const { input, geometry } = joint('beamColumn');
    const pieces = piecesOf(geometry, input, steel, [0, 0, 0]);
    const plate = pieces.find((p) => p.kind === 'plate')!;
    const spec = input.plates!.find((p) => p.id === plate.id)!;
    const xs = spec.outline.map((p) => p[0]), ys = spec.outline.map((p) => p[1]);
    const sides = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)].map((v) => Math.round(v * 1000)).sort((a, b) => a - b);
    expect([plate.width, plate.height].map(Math.round).sort((a, b) => a - b)).toEqual(sides);
    const through = geometry.bolts.filter((b) => b.plates.includes(plate.id));
    expect(plate.holes).toHaveLength(through.length);
    for (const h of plate.holes) {
      expect(h.x).toBeGreaterThan(0); expect(h.x).toBeLessThan(plate.width);
      expect(h.y).toBeGreaterThan(0); expect(h.y).toBeLessThan(plate.height);
    }
    expect(plate.mass).toBeCloseTo((plate.width * plate.height * 1e-6 - plate.holes.reduce((a, h) => a + Math.PI * (h.diameter / 2) ** 2 * 1e-6, 0)) * plate.thickness * 1e-3 * 7850, 6);
  });

  it('carry chains of dimensions that add up to the overall sizes, as DIMENSION entities in the DXF', () => {
    const { input, geometry } = joint('beamColumn');
    const plate = piecesOf(geometry, input, steel, [0, 0, 0]).find((p) => p.kind === 'plate')!;
    const prims = pieceDrawing(plate, { title: 'PL', holes: (n, d) => `${n}×Ø${d}`, corners: 'corners', node: 'node' });
    const dims = prims.filter((p): p is Extract<typeof p, { kind: 'dimension' }> => p.kind === 'dimension');
    const across = dims.filter((d) => Math.abs(d.a.y - d.b.y) < 1e-9 && d.a.y === 0);
    const overall = across.find((d) => d.text === String(Math.round(plate.width)))!;
    expect(overall).toBeTruthy();
    const chain = across.filter((d) => d !== overall).reduce((s, d) => s + Number(d.text), 0);
    if (across.length > 1) expect(chain).toBeCloseTo(plate.width, 0);
    expect(prims.filter((p) => p.kind === 'circle')).toHaveLength(plate.holes.length);
    const dxf = piecesDxf([prims]);
    expect(dxf.match(/\nDIMENSION\n/g)?.length).toBe(dims.length);
    expect(dxf).toContain('J-HOLE');
    expect(pieceSvg(prims)).toContain('<circle');
  });

  it('lists a gusset’s corners when its outline is not a rectangle', () => {
    const { input, geometry } = joint('trussNode');
    const gusset = piecesOf(geometry, input, steel, [0, 0, 0]).find((p) => p.kind === 'plate' && !p.rectangular);
    expect(gusset, 'the truss node’s gusset is cut to its bars').toBeTruthy();
    const prims = pieceDrawing(gusset!, { title: 'PL', holes: (n, d) => `${n}×Ø${d}`, corners: 'corners', node: 'node' });
    expect(prims.some((p) => p.kind === 'text' && p.text === 'corners')).toBe(true);
    expect(prims.filter((p) => p.kind === 'text' && /^\d+: \(/.test(p.text))).toHaveLength(gusset!.outline.length);
  });
});

describe('the bill of materials', () => {
  it('counts every bolt once, at a length to order that takes its grip, a washer and the nut', () => {
    const { input, geometry } = joint('beamColumn');
    const bom = bomOf(geometry, input, steel, [0, 0, 0]);
    expect(bom.bolts.reduce((s, b) => s + b.count, 0) + bom.anchors.reduce((s, a) => s + a.count, 0)).toBe(geometry.bolts.length);
    for (const b of bom.bolts) {
      expect(b.length % 5).toBe(0);
      expect(b.length).toBeGreaterThan(b.grip + 0.9 * b.diameter);
    }
    expect(boltLength(0.03, 0.02)).toBe(60);
  });

  it('weighs the welds by the metal they put down and prices the joint at the rates given', () => {
    const { input, geometry } = joint('beamColumn');
    const bom = bomOf(geometry, input, steel, [0, 0, 0]);
    expect(bom.welds.length).toBeGreaterThan(0);
    for (const w of bom.welds) expect(w.deposit).toBeGreaterThan(0);
    const cost = costOf(bom, DEFAULT_RATES);
    expect(cost.total).toBeCloseTo(cost.lines.reduce((s, l) => s + l.quantity * l.rate, 0), 9);
    const double = costOf(bom, { ...DEFAULT_RATES, steel: DEFAULT_RATES.steel * 2 });
    expect(double.total - cost.total).toBeCloseTo(bom.totals.steel * DEFAULT_RATES.steel, 6);
  });

  it('counts the anchors of a base on a block apart from the bolts, with their embedment', () => {
    const { input, geometry } = joint('baseBlock');
    const bom = bomOf(geometry, input, steel, [0, 0, 0]);
    expect(bom.anchors.reduce((s, a) => s + a.count, 0)).toBe(4);
    for (const a of bom.anchors) expect(a.embedment).toBeGreaterThan(0);
  }, 300_000);
});

describe('the working of each check', () => {
  it('arrives at the capacity the engine compared against, for every bolt, its bearing and every plate', () => {
    const { study, input, geometry, result } = joint('beamColumn');
    const label = (p: string) => partLabel(p, (k) => k, (id) => study.members.find((m) => m.id === id)?.name);
    for (const check of result.checks) {
      const row = rowOf(check, { input, geometry, label, tr, fmt });
      expect(row.derivation?.length, check.kind).toBeGreaterThan(0);
      if (check.kind === 'boltShear' || check.kind === 'boltTension' || check.kind === 'bearing') {
        expect(row.capacity).toBeCloseTo(check.capacity, 6);
        const last = row.derivation!.find((l) => l.startsWith('φRn'))!;
        expect(Number(last.split('=').at(-1)!.replace(/[^\d.]/g, ''))).toBeCloseTo(check.capacity, 1);
      }
      expect(row.ratio).toBeCloseTo(check.ratio, 9);
    }
  });

  it('keeps the worst check of each kind when only the extremes are asked for', () => {
    const { study, input, geometry, result } = joint('beamColumn');
    const label = (p: string) => partLabel(p, (k) => k, (id) => study.members.find((m) => m.id === id)?.name);
    const rows = result.checks.map((c) => rowOf(c, { input, geometry, label, tr, fmt }));
    const kept = rowsAt(rows, 'extremes');
    expect(new Set(kept.map((r) => r.titleKey)).size).toBe(kept.length);
    for (const r of kept) expect(r.ratio).toBe(Math.max(...rows.filter((x) => x.titleKey === r.titleKey).map((x) => x.ratio ?? 0)));
    expect(rowsAt(rows, 'none')).toEqual([]);
    expect(rowsAt(rows, 'all')).toHaveLength(rows.length);
  });
});

describe('the figures', () => {
  it('draw every plate as a slab and every bolt, from each view, far to near', () => {
    const { geometry } = joint('beamColumn');
    for (const from of Object.values(VIEW_FROM)) {
      const svg = modelFigure(geometry, from, { width: 400, height: 300 });
      const polygons = svg.match(/<polygon /g)?.length ?? 0;
      const slabFaces = geometry.plates.reduce((s, p) => s + 2 + p.outline.length, 0);
      expect(polygons).toBeGreaterThanOrEqual(slabFaces + geometry.bolts.length * 8);
      expect(svg).not.toMatch(/NaN|Infinity/);
    }
  });

  it('paint the plates’ mesh with a field and its scale, and in grey when asked for black and white', () => {
    const { geometry, result } = joint('beamColumn');
    const quads = result.analysis.plates.reduce((s, p) => s + p.quads.length, 0);
    const colour = resultFigure(geometry, result, VIEW_FROM.iso, { width: 500, height: 360 }, { field: 'stress', title: 'σ' });
    expect(colour.match(/<polygon /g)!.length).toBeGreaterThanOrEqual(quads);
    expect(colour).toContain('[MPa]');
    const mono = resultFigure(geometry, result, VIEW_FROM.iso, { width: 500, height: 360, mono: true }, { field: 'status' });
    expect(mono).not.toMatch(/#7cc47f|#d9534f/);
    expect(mono).not.toMatch(/NaN/);
  });

  it('draw the plates of a result with depth: shaded as each face turns, their rims with their thickness', () => {
    const { geometry, result } = joint('beamColumn');
    const svg = resultFigure(geometry, result, VIEW_FROM.iso, { width: 500, height: 360 }, { field: 'status' });
    const fills = new Set([...svg.matchAll(/<polygon points="[^"]+" fill="(rgb\([^)]+\))"/g)].map((m) => m[1]));
    expect(fills.size, 'faces of one colour turned apart are shaded apart').toBeGreaterThan(3);
    const rims = svg.match(/fill="none" stroke="#1d2731"/g)?.length ?? 0;
    expect(rims, 'the free edges are outlined on both faces').toBeGreaterThan(2 * geometry.plates.length);
    expect(svg).not.toMatch(/NaN|Infinity/);
  });

  it('plot a weld’s stresses along its seam against its strength', () => {
    const { input, result } = joint('beamColumn');
    const weld = [...result.analysis.welds].sort((a, b) => b.utilization - a.utilization)[0]!;
    const svg = weldDiagram(weld, input.welds.strength, { width: 340, height: 190 }, { perpendicular: 'σ⊥', shearAcross: 'τ⊥', shearAlong: 'τ∥', equivalent: 'eq', strength: 'fw', along: 'along' });
    expect(svg.match(/<polyline /g)).toHaveLength(4);
    expect(svg).not.toMatch(/NaN/);
  });
});

describe('the report', () => {
  const input = (): JointReportInput => {
    const j = joint('beamColumn');
    return { project: { name: 'Shed', date: '2026-12-08' }, studies: [{ study: j.study, input: j.input, geometry: j.geometry, cases: [j.result] }], rates: DEFAULT_RATES, program: { version: 'test' } };
  };

  it('carries the chapters, figures and working chosen, and leaves out the rest', () => {
    const full = renderJointReport(input(), { ...DEFAULT_REPORT, theory: true, formulas: 'all', glossary: 'single' }, ctx);
    for (const key of ['jointReport.materials', 'jointReport.design', 'jointReport.summaryOfChecks', 'jointReport.bom', 'jointReport.cost', 'jointReport.code', 'jointReport.theory', 'jointReport.glossary', 'jointReport.program']) expect(full, key).toContain(key);
    expect(full).toContain('<details open>');
    const bare = renderJointReport(input(), { ...DEFAULT_REPORT, materials: false, code: false, theory: false, program: false, views: [], sections: false, status: false, stress: false, strain: false, welds: false, formulas: 'none', bom: 'none', cost: false }, ctx);
    for (const key of ['jointReport.materials', 'jointReport.code', 'jointReport.theory', 'jointReport.program', 'jointReport.bom', 'jointReport.cost']) expect(bare, key).not.toContain(`${key}</h`);
    expect(bare).not.toContain('<details open>');
    expect(bare.length).toBeLessThan(full.length / 3);
  });

  it('says a joint not analysed is not analysed, and still lists what it is made of', () => {
    const data = input();
    data.studies[0]!.cases = [null];
    const doc = renderJointReport(data, DEFAULT_REPORT, ctx);
    expect(doc).toContain('jointReport.verdict.notAnalysed');
    expect(doc).toContain('jointReport.bom.bolts');
  });

  it('prints a table of every joint in a summary, with its state', () => {
    const doc = renderJointReport(input(), { ...DEFAULT_REPORT, kind: 'summary' }, ctx);
    expect(doc).toContain('jointReport.overview');
    expect(doc).toMatch(/jointReport\.state\.(ok|fails)/);
  });
});

describe('the chapter on stability and stiffness', () => {
  const found = () => {
    const j = joint('beamColumn');
    const buckling = buckleJointFe(j.input, 3);
    const member = stiffnessCandidates(j.study, j.input)[0]!;
    const setting = { member, axis: 'y' as const, span: 6, braced: false };
    const made = stiffnessInput(j.input, setting)!;
    const stiffness = stiffnessOf(j.input, setting, analyzeJointFe(made.input).cases[0]!, made.applied)!;
    return { j, buckling, stiffness };
  };
  let at: ReturnType<typeof found> | null = null;
  const data = () => (at ??= found());
  const input = (withStability: boolean): JointReportInput => {
    const { j, buckling, stiffness } = data();
    return { project: { name: 'Shed', date: '2026-12-08' }, studies: [{ study: j.study, input: j.input, geometry: j.geometry, cases: [j.result], ...(withStability ? { stability: { buckling, stiffness } } : {}) }], rates: DEFAULT_RATES, program: { version: 'test' } };
  };

  it('prints the modes with their multiples, draws the first, and plots and classifies the stiffness', () => {
    const { buckling, stiffness } = data();
    const doc = renderJointReport(input(true), DEFAULT_REPORT, ctx);
    expect(doc).toContain('jointReport.stability');
    expect(doc).toContain('jointReport.buckling.title');
    for (const m of buckling.cases[0]!.modes) expect(doc).toContain(m.factor.toFixed(2));
    expect(doc).toMatch(/jointStudy\.buckling\.(none|gmna|below)\(factor=/);
    expect(doc).toContain('jointReport.buckling.fig(');
    expect(doc).toContain(`jointReport.stiffness.title(member=${data().j.study.members.find((m) => m.id === stiffness.member)!.name},axis=y)`);
    expect(doc).toContain(`jointStudy.class.${stiffness.ec3}`);
    expect(doc).toContain('EN 1993-1-8 5.2.2.5');
    expect(doc).toContain(`${stiffness.initial.toFixed(0)} kN·m/rad`);
    expect(doc).toContain('<polyline');
  }, 300_000);

  it('is left out when not asked for or not found, and is one line each in a summary', () => {
    expect(renderJointReport(input(true), { ...DEFAULT_REPORT, stability: false }, ctx)).not.toContain('jointReport.stability');
    expect(renderJointReport(input(false), DEFAULT_REPORT, ctx)).not.toContain('jointReport.stability');
    const summary = renderJointReport(input(true), { ...DEFAULT_REPORT, kind: 'summary' }, ctx);
    expect(summary).toContain('jointReport.stiffness.summary(');
    expect(summary).toMatch(/jointStudy\.buckling\.(none|gmna|below)/);
    expect(summary).not.toContain('jointReport.buckling.title');
  }, 300_000);

  it('plots the curve inside its axes, the limit as a line at its moment', () => {
    const { stiffness } = data();
    const svg = curveSvg(stiffness, ctx);
    const points = svg.match(/<polyline points="([^"]+)"/)![1]!.split(' ').map((p) => p.split(',').map(Number));
    expect(points).toHaveLength(stiffness.curve.length);
    expect(points.every(([x, y]) => x! >= 60 - 1e-9 && x! <= 460 - 16 + 1e-9 && y! >= 16 - 1e-9 && y! <= 280 - 40 + 1e-9)).toBe(true);
    expect(svg).toContain(`Mj,Rd = ${stiffness.limit!.toFixed(1)}`);
  }, 300_000);

  it('draws a mode as the plates’ motion, its largest translation a thousandth', () => {
    const { buckling } = data();
    const r = modeResult(buckling, 0, 0)!;
    const largest = Math.max(...r.analysis.plates.flatMap((p) => p.displacement.flatMap((d) => d.map(Math.abs))));
    expect(largest).toBeLessThanOrEqual(1e-3 * (1 + 1e-9));
    expect(largest).toBeGreaterThan(0.5e-3);
    expect(modeResult(buckling, 0, 99)).toBeNull();
    const svg = resultFigure(buckling.geometry, r, VIEW_FROM.iso, { width: 400, height: 300 }, { field: 'displacement', deformed: true, title: 'φ', unit: '' });
    expect(svg).toContain('<svg');
    expect(svg).not.toContain('mm');
  }, 300_000);
});

describe('the verification of each combination in the report', () => {
  it('states the balance, the convergence and the load carried, says it is a diagnostic without a mesh study, and prints the study when there is one', () => {
    const j = joint('beamColumn');
    const base = { project: { name: 'Shed', date: '2026-12-08' }, rates: DEFAULT_RATES, program: { version: 'test' } };
    const plain = renderJointReport({ ...base, studies: [{ study: j.study, input: j.input, geometry: j.geometry, cases: [j.result] }] }, DEFAULT_REPORT, ctx);
    expect(plain).toContain('jointReport.evidence');
    expect(plain).toContain('jointStudy.evidence.balanceValue(');
    expect(plain).toContain('jointStudy.evidence.residualValue(');
    expect(plain).toContain('jointStudy.evidence.state.diagnostic');
    expect(plain).toContain('jointStudy.evidence.reason.meshNotStudied');
    expect(renderJointReport({ ...base, studies: [{ study: j.study, input: j.input, geometry: j.geometry, cases: [j.result] }] }, { ...DEFAULT_REPORT, evidence: false }, ctx)).not.toContain('jointReport.evidence');
    const sizes = [0.02, 0.0135, 0.0092, 0.0063];
    const quantities = (['utilization', 'bolts', 'platePeak'] as const).map((key, k) => {
      const grids = sizes.map((size, i) => ({ size, value: key === 'platePeak' ? 0.05 * (1 + i) : 0.31 + 0.001 * k + 1e-4 * i }));
      const study = gridConvergenceFe({ grids });
      return { key, grids, study, inUseError: study.verdict === 'bounded' ? study.spread : null };
    });
    const mesh = { caseId: j.result.id, meshes: sizes.map((size, i) => ({ size, elements: 1000 * 2 ** i })), quantities };
    const studied = renderJointReport({ ...base, studies: [{ study: j.study, input: j.input, geometry: j.geometry, cases: [j.result], mesh }] }, DEFAULT_REPORT, ctx);
    expect(studied).toContain('jointStudy.evidence.meshes(');
    expect(studied).toContain('jointReport.evidence.method');
    for (const q of quantities) expect(studied).toContain(`jointStudy.evidence.q.${q.key}`);
    expect(studied).toContain('jointStudy.evidence.singular');
    expect(studied).not.toContain('jointStudy.evidence.reason.meshNotStudied');
  }, 600_000);
});
