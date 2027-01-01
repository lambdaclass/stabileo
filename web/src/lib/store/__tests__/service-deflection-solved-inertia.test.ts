/**
 * The deflection between a member's nodes is read on the inertia the solve used: the section's
 * times the member's stiffness factor, or a composite section's referred to the member's own
 * material. Closed forms of one unsplit member with E·I·k, on every support condition.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../index';
import { initSolver } from '../../engine/wasm-solver';
import { serviceDeflections, serviceSets } from '../service-deflection';
import { deflectionChecks } from '../serviceability';
import { analyzeDrawn } from '../../section/drawn-properties';
import { starterParts } from '../../section/drawn-starters';
import { catalogueOutline } from '../../section/canonical';
import { toSectionFields } from '../../section/section-choice';
import type { DrawnSection } from '../../section/drawn';

const L = 6, Q = 25, E = 23_500, I = 0.0054, EI = E * 1000 * I;
const FIXED = { tx: true, ty: true, tz: true, rx: true, ry: true, rz: true };
const PINNED = { ...FIXED, ry: false, rz: false };
const ROLLER = { ...PINNED, tx: false };
const SPANS = {
  'simply supported': { ends: [PINNED, ROLLER], of: 5 / 384 },
  'fixed at both ends': { ends: [FIXED, FIXED], of: 1 / 384 },
  cantilever: { ends: [FIXED, null], of: 1 / 8 },
} as const;
type Span = keyof typeof SPANS;

beforeAll(async () => { await initSolver(); });
let selfWeight = true;
beforeEach(() => { historyStore.clear(); resultsStore.clear(); modelStore.clear(); uiStore.analysisMode = 'pro'; selfWeight = uiStore.includeSelfWeight; uiStore.includeSelfWeight = false; });
afterEach(() => { uiStore.includeSelfWeight = selfWeight; uiStore.analysisMode = '3d'; });

function beam(span: Span, factors: { iy: number; iz: number } | undefined, pieces = 1, bars = false): number[] {
  const material = modelStore.addMaterial({ name: 'H-25', e: E, nu: 0.2, rho: 0, fy: 25, fc: 25 });
  const section = modelStore.addSection({ name: '30×60', a: 0.18, iy: I, iz: 0.00135, j: 0.0037, b: 0.3, h: 0.6, shape: 'rect' } as never);
  const nodes = Array.from({ length: pieces + 1 }, (_, i) => modelStore.addNode((L * i) / pieces, 0, 3));
  const [start, end] = SPANS[span].ends;
  modelStore.addSupport(nodes[0]!, 'custom3d', undefined, { dofRestraints: start });
  if (end) modelStore.addSupport(nodes[pieces]!, 'custom3d', undefined, { dofRestraints: end });
  const ids = Array.from({ length: pieces }, (_, i) => modelStore.addElement(nodes[i]!, nodes[i + 1]!, 'frame'));
  for (const id of ids) {
    modelStore.updateElementMaterial(id, material);
    modelStore.updateElementSection(id, section);
    if (factors) modelStore.updateElement(id, { stiffness: factors } as never);
    modelStore.addDistributedLoad3D(id, 0, 0, -Q, -Q, undefined, undefined, 1);
    if (bars) modelStore.reinforcementTransaction((api) => api.setReinforcement(id, { regions: { bottomSpanLayers: [{ count: 4, diameter: 20, row: 0 }] } } as never));
  }
  modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 250, direction: 'resultant' }] });
  const run = modelStore.solveCombinations3D(false, false, true);
  if (!run || typeof run === 'string') throw new Error(String(run));
  resultsStore.setCombinationResults3D(run.perCase, run.perCombo, run.envelope);
  return ids;
}
const deflection = (id: number) => serviceDeflections([id], serviceSets().sets).get(id)!.max;
const spans = Object.keys(SPANS) as Span[];

describe('the deflection of an unsplit member with stiffness factors', () => {
  it.each(spans.flatMap((span) => [1, 0.7, 0.35].map((k) => [span, k] as const)))('%s, inertia × %f: the closed form on E·I·k', (span, k) => {
    const [id] = beam(span, { iy: k, iz: 1 });
    expect(deflection(id!) / ((SPANS[span].of * Q * L ** 4) / (EI * k))).toBeCloseTo(1, 6);
  });

  it('takes the factor of the axis that bends, not the other', () => {
    const [id] = beam('fixed at both ends', { iy: 1, iz: 0.35 });
    expect(deflection(id!) / ((Q * L ** 4) / (384 * EI))).toBeCloseTo(1, 6);
  });

  it('does not depend on how many pieces the member is drawn in', () => {
    const whole = deflection(beam('fixed at both ends', { iy: 0.35, iz: 0.35 })[0]!);
    modelStore.clear(); resultsStore.clear();
    const [half] = beam('fixed at both ends', { iy: 0.35, iz: 0.35 }, 2);
    expect(deflection(half!) / whole).toBeCloseTo(1, 6);
  });
});

it.each(['steel', 'concrete'] as const)('a composite section referred to %s, on a member of the other material: the closed form on E_ref·I', (reference) => {
  const steel = modelStore.addMaterial({ name: 'S', e: 200_000, nu: 0.3, rho: 0, fy: 235 });
  const concrete = modelStore.addMaterial({ name: 'C', e: 25_000, nu: 0.2, rho: 0, fy: 25, fc: 25 });
  const [ref, member, other] = reference === 'steel' ? [steel, concrete, 2] : [concrete, steel, 1];
  const material = (id: number) => modelStore.materials.get(id)!, g = (id: number) => material(id).e / (2 * (1 + material(id).nu));
  const ratio = { e: material(member).e / material(ref).e, g: g(member) / g(ref) };
  const parts = starterParts('filledTube', catalogueOutline).map((part) => (part.id === other ? { ...part, materialId: member, ratio } : part));
  const drawn: DrawnSection = { version: 1, parts, refMaterialId: ref };
  const of = analyzeDrawn(drawn, catalogueOutline).properties!;
  const section = modelStore.addSection(toSectionFields({ kind: 'drawn', name: 'filled', drawn, props: { a: of.a, iy: of.iy, iz: of.iz, j: of.j, b: 0.2191, h: 0.2191 } }, 0) as never);
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(L, 0, 0), id = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(id, member);
  modelStore.updateElementSection(id, section);
  modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(b, 'fixed3d');
  modelStore.addDistributedLoad3D(id, 0, 0, -Q, -Q);
  modelStore.setAnalysis({ shearDeformation: 'none' });
  const run = modelStore.solve3D(false, false, true);
  if (!run || typeof run === 'string') throw new Error(String(run));
  resultsStore.setResults3D(run);
  expect(deflection(id) / ((Q * L ** 4) / (384 * material(ref).e * 1000 * of.iy))).toBeCloseTo(1, 4);
});

it('every curve drawn or read between nodes is given the factors of the solve', () => {
  const root = join(import.meta.dirname, '../..');
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts') && !f.includes('__tests__'));
  const calls = files.flatMap((f) => {
    const text = readFileSync(join(root, f), 'utf8');
    return /import \{[^}]*\beiOf\b[^}]*\} from '[^']*member-deflection'/.test(text) ? [...text.matchAll(/\beiOf\((?!\s*$).*$/gm)].map((m) => `${f}: ${m[0]}`) : [];
  });
  expect(calls.length).toBeGreaterThanOrEqual(6);
  expect(calls.filter((c) => !c.includes('solveStiffnessFactors('))).toEqual([]);
});

describe('a reinforced concrete beam checked on its effective inertia', () => {
  it.each(spans.flatMap((span) => [1, 2].map((pieces) => [span, pieces] as const)))('%s in %i piece(s): the factor of the analysis does not enter δ = k·qL⁴/(E·Ie)', (span, pieces) => {
    for (const k of [1, 0.35]) {
      modelStore.clear(); resultsStore.clear();
      const ids = beam(span, { iy: k, iz: k }, pieces, true);
      const row = [...deflectionChecks(ids).rows.values()].reduce((a, b) => (b.check.deltaImm > a.check.deltaImm ? b : a));
      expect(row.cracked!.Ie).toBeLessThan(I);
      expect(row.check.deltaImm / ((SPANS[span].of * Q * L ** 4) / (E * 1000 * row.cracked!.Ie))).toBeCloseTo(1, 6);
    }
  });
});
