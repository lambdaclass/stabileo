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
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { SHEET_CODE_LIST } from '../../rc-sheets/types';
import { sectionForShape } from '../column-stack-store';
import { computeSectionProperties } from '../../data/section-shapes';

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
  it('a round column is designed as the disc it is, under every code, and nothing is left out', () => {
    portal(ROUND, WEB);
    for (const code of SHEET_CODE_LIST) {
      setSheetCode(code);
      const rows = buildSheetRows();
      expect(rows.column, code).toHaveLength(2);
      for (const r of rows.column) {
        expect(r.demand.round, code).toBe(true);
        expect(r.adopted.ring, code).toBeGreaterThanOrEqual(4);
        expect(r.adopted.nx + r.adopted.ny, code).toBe(0);
      }
      expect(leftFor(rows, 'column'), code).toEqual([]);
    }
  });

  it('no tubular column is designed as the square round it, under any code, and the sheets say so', () => {
    portal(TUBE, WEB);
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

  it('a footing under a round column takes a square of its girth, and its own area', () => {
    const column = (round: boolean) => {
      modelStore.clear(); resultsStore.clear();
      expect(deserializeProject(readFileSync(new URL('../../export/__fixtures__/rc-footing-cad-poc.ded.json', import.meta.url), 'utf8'))).toBe(true);
      const posts = [...modelStore.elements.values()].filter((e) => modelStore.nodes.get(e.nodeI)!.z !== modelStore.nodes.get(e.nodeJ)!.z);
      const id = modelStore.addSection((round ? ROUND : RECT) as never);
      for (const e of posts) modelStore.updateElementSection(e.id, id);
      solve();
      const feet = buildSheetRows().footing;
      expect(feet).toHaveLength(4);
      return feet.map((f) => f.demand.column!);
    };
    for (const c of column(true)) {
      expect(c.b).toBeCloseTo((Math.PI * D) / 4, 9);
      expect(c.h).toBeCloseTo((Math.PI * D) / 4, 9);
      expect(c.area).toBeCloseTo((Math.PI * D * D) / 4, 9);
    }
    for (const c of column(false)) expect(c).toMatchObject({ b: D, h: D });
  });
});
