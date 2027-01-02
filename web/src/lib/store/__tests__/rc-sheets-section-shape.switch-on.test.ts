import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';
import { historyStore } from '../history.svelte';
import '../index';
import { readFileSync } from 'node:fs';
import { deserializeProject } from '../file';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { recognizePhysicalElements } from '../physical';
import { adoptAll, buildSheetRows, rcSheetsData, setSheetCode } from '../rc-sheets.svelte';
import { SHEET_CODE_LIST } from '../../rc-sheets/types';
import { sectionForShape } from '../column-stack-store';
import { collectSlabColumns } from '../detailing-footing-inputs';
import { sheetsRun } from '../rc-sheets-view.svelte';
import { headChecks, setHead } from '../special-floors';
import { computeSectionProperties } from '../../data/section-shapes';
import { patchDesignData } from '../design-data';
import { placeFoundationBeams } from '../../model/foundation/generate';

const D = 0.5;
const RECT = sectionForShape({ kind: 'rect', b: D, h: D });
const ROUND = sectionForShape({ kind: 'circle', D });
const TUBE = { ...ROUND, name: 'tube', t: 0.06, a: Math.PI * 0.06 * (D - 0.06) };
const TEE = { ...computeSectionProperties('concrete-T', { bw: 0.25, hw: 0.48, bf: 0.8, hf: 0.12 })!, name: 'T' };
const INV_L = { ...computeSectionProperties('concrete-invL', { bw: 0.25, hw: 0.48, bf: 0.8, hf: 0.12 })!, name: 'L' };
const WEB = sectionForShape({ kind: 'rect', b: 0.25, h: 0.6 });

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
  setSheetCode('cirsoc201-2025');
});
afterEach(() => { uiStore.analysisMode = '3d'; });

function solve() {
  syncDefinedLoadsForAnalysis();
  recognizePhysicalElements();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
}

function portal(column: object, beam: object, roll = 0) {
  const m = modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  const col = modelStore.addSection(column as never), bm = modelStore.addSection(beam as never);
  const [a, b, c, d] = [[0, 0], [6, 0], [0, 3], [6, 3]].map(([x, z]) => modelStore.addNode(x!, 0, z!));
  for (const n of [a!, b!]) modelStore.addSupport(n, 'fixed3d');
  const set = (e: number, s: number) => { modelStore.updateElementSection(e, s); modelStore.updateElementMaterial(e, m); return e; };
  set(modelStore.addElement(a!, c!, 'frame'), col); set(modelStore.addElement(b!, d!, 'frame'), col);
  const dead = modelStore.model.loadCases.find((x) => x.type === 'D')!.id;
  const e = set(modelStore.addElement(c!, d!, 'frame'), bm);
  if (roll) modelStore.elements.get(e)!.rollAngle = roll;
  modelStore.addDistributedLoad3D(e, 0, 0, -30, -30, undefined, undefined, dead, { frame: 'global' });
  modelStore.addCombination('1.4D', [{ caseId: dead, factor: 1.4 }]);
  solve();
}
const leftFor = (rows: ReturnType<typeof buildSheetRows>, kind: string) => rows.left!.filter((x) => x.reason === 'section' && x.kind === kind);

describe('concrete members that are not rectangles', () => {
  it.each([['round', ROUND], ['tubular', TUBE], ['T', TEE], ['L', INV_L]])('no %s column is designed as the square round it, under any code, and the sheets say so', (_, section) => {
    portal(section, WEB);
    for (const code of SHEET_CODE_LIST) {
      setSheetCode(code);
      const rows = buildSheetRows();
      expect(rows.column, code).toEqual([]);
      expect(leftFor(rows, 'column').reduce((s, x) => s + x.members, 0), code).toBe(2);
    }
  });

  it('a rectangular column is still designed and nothing is left out', () => {
    portal(RECT, WEB);
    const rows = buildSheetRows();
    expect(rows.column).toHaveLength(2);
    expect(rows.column[0]).toMatchObject({ b: D, h: D });
    expect(rows.left!.filter((x) => x.reason === 'section')).toEqual([]);
  });

  it('an inverted L beam is designed with its web, as a T is', () => {
    const shear = [WEB, TEE, INV_L].map((s) => {
      modelStore.clear(); resultsStore.clear();
      portal(RECT, s);
      const row = buildSheetRows().beam[0]!;
      expect(row.b).toBeCloseTo(0.25, 9);
      expect(row.h).toBeCloseTo(0.6, 9);
      return row;
    });
    expect(shear).toHaveLength(3);
  });

  it('a T turned upside down has no compression flange above', () => {
    portal(RECT, TEE, 180);
    const row = buildSheetRows().beam[0]!;
    expect(row.b).toBeCloseTo(0.25, 9);
    expect(row.demand.flange).toBeUndefined();
  });

  it.each([['round', ROUND], ['box', { ...RECT, shape: 'RHS', t: 0.08, a: 4 * 0.08 * 0.42 }]])('a %s beam is left out', (_, section) => {
    portal(RECT, section);
    const rows = buildSheetRows();
    expect(rows.beam).toEqual([]);
    expect(leftFor(rows, 'beam')).toHaveLength(1);
  });

  it('a T beam a file gives a web wider than its flange is left out, and not designed with that web', () => {
    portal(RECT, TEE);
    expect(buildSheetRows().beam).toHaveLength(1);
    [...modelStore.sections.values()].find((x) => x.shape === 'T')!.tw = 0.9;
    solve();
    const rows = buildSheetRows();
    expect(rows.beam).toEqual([]);
    expect(leftFor(rows, 'beam')).toHaveLength(1);
  });

  it('a T beam lying on its side is left out', () => {
    portal(RECT, TEE, 90);
    const rows = buildSheetRows();
    expect(rows.beam).toEqual([]);
    expect(leftFor(rows, 'beam')).toHaveLength(1);
  });

  it('bars adopted for a column that is then made round stay in the project, and are neither shown as its design nor adopted again', () => {
    portal(RECT, WEB);
    const before = buildSheetRows();
    adoptAll(before.column);
    const kept = before.column.map((r) => [r.key, rcSheetsData().adopted[r.key]]);
    expect(kept.every(([, v]) => v)).toBe(true);
    const round = modelStore.addSection(ROUND as never);
    for (const e of modelStore.elements.values()) if (modelStore.nodes.get(e.nodeI)!.z !== modelStore.nodes.get(e.nodeJ)!.z) modelStore.updateElementSection(e.id, round);
    solve();
    const after = buildSheetRows();
    expect(after.column).toEqual([]);
    expect(leftFor(after, 'column').reduce((n, x) => n + x.members, 0)).toBe(2);
    adoptAll(after.column);
    expect(kept.map(([k]) => [k, rcSheetsData().adopted[k as string]])).toEqual(kept);
  });
});

const DESIGNS_FOOTINGS: readonly string[] = ['cirsoc201-2025', 'aci318-19'];

describe('footings under columns that are not rectangles', () => {
  const feet = (section: object, steel = false) => {
    modelStore.clear(); resultsStore.clear();
    expect(deserializeProject(readFileSync(new URL('../../export/__fixtures__/rc-footing-cad-poc.ded.json', import.meta.url), 'utf8'))).toBe(true);
    const posts = [...modelStore.elements.values()].filter((e) => modelStore.nodes.get(e.nodeI)!.z !== modelStore.nodes.get(e.nodeJ)!.z);
    const id = modelStore.addSection(section as never), mat = steel ? modelStore.addMaterial({ name: 'S355', e: 200000, nu: 0.3, rho: 78.5, fy: 355 }) : undefined;
    for (const e of posts) { modelStore.updateElementSection(e.id, id); if (mat !== undefined) modelStore.updateElementMaterial(e.id, mat); }
    solve();
  };
  it.each([['round', ROUND], ['T', TEE], ['L', INV_L]])('a %s one leaves its footing unverified with the reason, and nothing to adopt, under any code', (_, section) => {
    feet(section);
    for (const code of SHEET_CODE_LIST) {
      setSheetCode(code);
      const rows = buildSheetRows().footing;
      expect(rows, code).toHaveLength(4);
      expect(rows.every((r) => r.status === 'none'), code).toBe(true);
      if (!DESIGNS_FOOTINGS.includes(code)) continue;
      for (const r of rows) {
        expect(r.verifications, code).toHaveLength(1);
        expect(r.verifications[0], code).toMatchObject({ label: 'rcSheets.v.footColumnShape', ok: false });
      }
      adoptAll(rows);
      expect(rows.filter((r) => rcSheetsData().adopted[r.key]), code).toEqual([]);
    }
  });
  it.each([['a rectangular one', RECT, false], ['a steel tube', { ...ROUND, name: 'CHS 500×12', t: 0.012, a: Math.PI * 0.012 * 0.488 }, true]])('%s keeps its design', (_, section, steel) => {
    feet(section, steel);
    const rows = buildSheetRows().footing;
    expect(rows).toHaveLength(4);
    for (const r of rows) { expect(r.status).not.toBe('none'); expect(r.B).toBeGreaterThan(0); expect(r.demand.column).toMatchObject({ b: D, h: D }); }
  });
});

describe('footings held by a strap beam that is not a rectangle', () => {
  const footed = (section: object, roll = 0) => {
    modelStore.clear(); resultsStore.clear();
    expect(deserializeProject(readFileSync(new URL('../../export/__fixtures__/rc-footing-cad-poc.ded.json', import.meta.url), 'utf8'))).toBe(true);
    setSheetCode('cirsoc201-2025');
    patchDesignData({ propertyLines: { minX: true } });
    const base = [...modelStore.supports.values()].map((s) => modelStore.nodes.get(s.nodeId)!), least = Math.min(...base.map((n) => n.x));
    const edge = base.filter((n) => n.x - least < 1e-6).sort((p, q) => p.y - q.y)[0]!;
    const inward = base.filter((n) => n.x - least > 1e-6 && Math.abs(n.y - edge.y) < 1e-6).sort((p, q) => p.x - q.x)[0]!;
    const before = new Set(modelStore.elements.keys());
    placeFoundationBeams([{ a: edge.id, b: inward.id, kind: 'strap' }], { sectionId: modelStore.addSection(section as never), materialId: [...modelStore.elements.values()][0]!.materialId });
    for (const e of modelStore.elements.values()) if (!before.has(e.id) && roll) e.rollAngle = roll;
    solve();
    const held = buildSheetRows().footing.filter((r) => r.demand.edge);
    return { tied: held.find((r) => r.demand.nodeId === edge.id)!, other: held.filter((r) => r.demand.nodeId !== edge.id) };
  };
  const STRAP_TEE = { ...computeSectionProperties('concrete-T', { bw: 0.3, hw: 0.58, bf: 0.8, hf: 0.12 })!, name: 'strap T' };
  it.each([['round', sectionForShape({ kind: 'circle', D: 0.7 }), 0], ['T lying on its side', STRAP_TEE, 90]])('a %s one leaves its footing unverified with the reason, and the next footing as it was', (_, section, roll) => {
    const { tied, other } = footed(section, roll);
    expect(tied.status).toBe('none');
    expect(tied.verifications).toHaveLength(1);
    expect(tied.verifications[0]).toMatchObject({ label: 'rcSheets.v.footStrapShape', ok: false, demand: `${tied.name} – ${tied.demand.edge!.partners[0]!.name}` });
    expect(other.length).toBeGreaterThan(0);
    for (const r of other) { expect(r.status).not.toBe('none'); expect(r.B).toBeGreaterThan(0); }
  });
  it('under a code the sheets design no footings to, the pressure on the soil is still shown, beside the reason', () => {
    const held = footed(sectionForShape({ kind: 'circle', D: 0.7 })).tied.demand.nodeId;
    for (const code of ['nbr6118-2023', 'en1992-1-1', 'ts500-2000', 'is456-2000'] as const) {
      const rowsOf = (section: object) => { footed(section); setSheetCode(code); return buildSheetRows().footing.find((r) => r.demand.nodeId === held)!; };
      const round = rowsOf(sectionForShape({ kind: 'circle', D: 0.7 })), square = rowsOf(sectionForShape({ kind: 'rect', b: 0.7, h: 0.7 }));
      const labels = (r: typeof round) => r.verifications.map((v) => v.label), strapBeam = (r: typeof round) => r.verifications.find((v) => v.label === 'rcSheets.v.footStrapBeam');
      const designed = code === 'nbr6118-2023' || code === 'is456-2000';
      // The sheets design rectangular and T beams: the round strap gets no bars under any code, and its footing fails on it.
      expect(round.status, code).toBe('fail');
      expect(round.edge!.straps[0]!.beam, code).toBeUndefined();
      expect(strapBeam(round), code).toMatchObject({ ok: false });
      // The square one gets its bars: where they carry every combination, what is left unread is the footing's own code.
      expect(square.status, code).toBe(designed ? 'none' : 'fail');
      expect(square.edge!.straps[0]!.beam!.status, code).toBe(designed ? 'ok' : 'fail');
      expect(strapBeam(square), code).toMatchObject({ ok: designed });
      expect(round.bearing!.qMax, code).toBeGreaterThan(0);
      expect(labels(round), code).toContain('rcSheets.v.footBearing');
      expect(labels(round).filter((l) => l !== 'rcSheets.v.footStrapShape'), code).toEqual(labels(square));
      expect(labels(round)[labels(round).indexOf('rcSheets.v.footCodeOut') - 1], code).toBe('rcSheets.v.footStrapShape');
    }
  });
  it.each([['rectangle', sectionForShape({ kind: 'rect', b: 0.3, h: 0.7 })], ['T', STRAP_TEE]])('a %s keeps its design, with its own width', (_, section) => {
    const { tied } = footed(section);
    expect(tied.status).not.toBe('none');
    expect(tied.edge!.straps).toHaveLength(1);
    expect(tied.edge!.straps[0]!.b).toBeCloseTo(0.3, 9);
    expect(tied.edge!.straps[0]!.h).toBeCloseTo(0.7, 9);
    expect(tied.edge!.straps[0]!.beam).toBeDefined();
  });
});

describe('slab joints at columns that are not rectangles', () => {
  const plate = (section: object, steel = false) => {
    modelStore.clear(); resultsStore.clear();
    const m = modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 }), sec = modelStore.addSection(section as never);
    const shaft = steel ? modelStore.addMaterial({ name: 'A500', e: 200000, nu: 0.3, rho: 78.5, fy: 315 }) : m;
    const xs = [0, 2, 4, 6, 8], at = xs.map((x) => xs.map((y) => modelStore.addNode(x, y, 3)));
    const dead = modelStore.model.loadCases.find((x) => x.type === 'D')!.id;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const q = modelStore.addQuad([at[i]![j]!, at[i + 1]![j]!, at[i + 1]![j + 1]!, at[i]![j + 1]!], m, 0.25);
      modelStore.addSurfaceLoad3D(q, 6, dead);
    }
    for (const i of [0, 2, 4]) for (const j of [0, 2, 4]) {
      const foot = modelStore.addNode(xs[i]!, xs[j]!, 0), e = modelStore.addElement(foot, at[i]![j]!, 'frame');
      modelStore.addSupport(foot, 'fixed3d'); modelStore.updateElementSection(e, sec); modelStore.updateElementMaterial(e, shaft);
    }
    modelStore.addCombination('1.4D', [{ caseId: dead, factor: 1.4 }]);
    solve();
  };
  it.each([['round', ROUND], ['T', TEE], ['L', INV_L]])('a %s one leaves every joint unverified with the reason, under any code', (_, section) => {
    plate(section);
    for (const code of SHEET_CODE_LIST) {
      setSheetCode(code);
      const rows = buildSheetRows().punching;
      expect(rows, code).toHaveLength(9);
      for (const r of rows) {
        expect(r.status, code).toBe('none');
        expect(r.verifications[0], code).toMatchObject({ label: 'rcSheets.v.punchingShape', ok: false });
      }
    }
  });
  it('a rectangular one is checked as before', () => {
    plate(RECT);
    for (const code of SHEET_CODE_LIST.filter((c) => c !== 'nbr6118-2023')) {
      setSheetCode(code);
      const rows = buildSheetRows().punching;
      expect(rows.every((r) => r.status !== 'none'), code).toBe(true);
    }
  });
  it('a steel tube is not a concrete column of another shape: the sheets have no joint for it', () => {
    plate({ ...ROUND, name: 'CHS 500×12', t: 0.012, a: Math.PI * 0.012 * 0.488 }, true);
    expect(buildSheetRows().punching).toEqual([]);
  });

  it('the floor design outside the sheets leaves those joints unverified too, and only those', () => {
    const marks = (section: object) => { plate(section); return [...collectSlabColumns().values()].filter((j) => modelStore.nodes.get(j.nodeId)!.z === 3).map((j) => j.notRectangular ?? false); };
    for (const section of [ROUND, TEE, INV_L]) expect(marks(section)).toEqual(Array(9).fill(true));
    expect(marks(RECT)).toEqual(Array(9).fill(false));
  });

  it('a drop panel or a capital over a joint with no shear established is not verified, and never passes on a shear of zero', () => {
    const punchingOf = (section: object, capital?: number, lost?: object) => {
      plate(section);
      const rows = buildSheetRows(), node = [...modelStore.nodes.values()].find((n) => n.x === 4 && n.y === 4 && n.z === 3)!.id;
      sheetsRun.rows = lost ? { ...rows, punching: rows.punching.map((r) => ({ ...r, status: 'none' as const, ...lost })) } : rows;
      setHead(node, { drop: { bx: 1.6, by: 1.6, depth: 0.1 }, ...(capital && { capital }) });
      const [head] = headChecks();
      sheetsRun.rows = null;
      return { status: head!.status, rows: head!.rows.filter((r) => /unching/.test(r.title)).map((r) => [r.titleKey, r.status === 'notVerified', r.ratio !== null && r.ratio > 0]) };
    };
    for (const code of ['aci318-19', 'nbr6118-2023'] as const) for (const capital of [undefined, 0.9]) {
      setSheetCode(code);
      expect(punchingOf(ROUND, capital)).toMatchObject({ status: 'notVerified', rows: [['rcSheets.v.punchingShape', true, false]] });
      for (const lost of [{ position: '—', vu: 0 }, { position: 'interior', vu: 0 }, { position: 'interior', vu: 300 }]) {
        expect(punchingOf(RECT, capital, lost), `${code} ${JSON.stringify(lost)}`).toMatchObject({ status: 'notVerified', rows: [['rcSheets.v.punchingUnsupported', true, false]] });
      }
      expect(punchingOf(RECT, capital).rows).toEqual([['check.drop.inner', false, true], ['check.drop.outer', false, true]]);
    }
  });
});
