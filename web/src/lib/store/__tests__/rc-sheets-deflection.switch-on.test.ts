/**
 * The deflection the sheets check on the CIRSOC 201 flexure post's beam: 20×40, 5 m simply
 * supported, D = 12 kN/m plus 2 kN/m of self-weight and L = 8 kN/m. Its service response by load
 * group is the textbook one, 5wL⁴/384 and wL²/8; the design data say what it carries.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore, resultsStore } from '..';
import { ensurePhysicalModel } from '../plates-from-shells';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { publishCombinations3D } from '../active-results';
import { recognizePhysicalElements } from '../physical';
import { buildSheetRows, redesignerOf, setDeflectionSettings, setSheetCode } from '../rc-sheets.svelte';
import { resizeHints } from '../rc-sheets-resize';
import { designData } from '../design-data';
import type { Serviceable } from '../../rc-sheets/deflection';
import { rulesFor } from '../../rc-sheets/codes';
import { localizeCriterion } from '../../rc-sheets/criteria';

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('deflections in the sheets', () => {
  it('reads each load group from the analysis, spares the beam by Table 9.3.1.1, and calculates it when it carries brittle partitions', async () => {
    modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
    await modelStore.loadExample('rc-beam-flexure');
    ensurePhysicalModel(); syncDefinedLoadsForAnalysis(); recognizePhysicalElements();
    resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
    publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
    let rows = buildSheetRows();
    const span = rows.beam[0]!;
    const sv = (span.demand as typeof span.demand & Serviceable).service!;
    const L = span.length, wD = 14, wL = 8;
    expect(L).toBeCloseTo(5, 6);
    expect(sv.dead.k).toBeCloseTo((5 * wD * L ** 4) / 384, 0);
    expect(sv.dead.m).toBeCloseTo((wD * L * L) / 8, 1);
    expect(sv.live.k).toBeCloseTo((5 * wL * L ** 4) / 384, 0);
    expect(sv.live.m).toBeCloseTo((wL * L * L) / 8, 1);
    const spared = span.verifications.find((v) => v.label === 'rcSheets.v.deflectionDepth')!;
    expect(spared.ok).toBe(true);
    expect(spared.ratio).toBeCloseTo(5 / 16 / 0.4, 6);

    setDeflectionSettings({ supports: 'fragile', months: 12 });
    expect(designData().designOptions?.deflection).toEqual({ supports: 'fragile', months: 12 });
    rows = buildSheetRows();
    const r = rows.beam[0]!;
    const line = r.verifications.find((v) => v.label === 'rcSheets.v.deflection')!;
    expect(line).toBeDefined();
    expect(line.capacity).toContain('ℓ/480');
    const group = r.steps.find((g) => g.title === 'rcSheets.g.deflection')!;
    expect(group.steps.find((s) => s.label === 'rcSheets.s.defl.longTerm')!.formula).toContain('ξ = 1,4');
    expect(line.ok).toBe(r.status !== 'fail' || r.verifications.some((v) => !v.ok && v.label !== 'rcSheets.v.deflection'));
    setDeflectionSettings({ supports: undefined, months: undefined });
    expect(designData().designOptions?.deflection).toBeUndefined();
  }, 300000);

  it('offers a beam shallower only as far as it still verifies its deflection, deeper when brittle partitions ask more of it', () => {
    const shallowest = () => {
      const r = buildSheetRows().beam[0]!;
      const h = resizeHints(r).find((x) => x.what === 'beamH' && x.direction === 'shrink');
      return { r, to: h?.to?.[0] ?? r.h };
    };
    const loose = shallowest();
    expect(loose.to).toBeLessThan(loose.r.h);
    const at = redesignerOf(loose.r.key)!({ ...loose.r.demand, h: loose.to } as never);
    expect(at.status).not.toBe('fail');
    expect(at.verifications.some((v) => v.label.startsWith('rcSheets.v.deflection'))).toBe(true);
    const below = redesignerOf(loose.r.key)!({ ...loose.r.demand, h: Math.round((loose.to - 0.05) * 1000) / 1000 } as never);
    expect(below.status).toBe('fail');
    setDeflectionSettings({ supports: 'fragile' });
    const strict = shallowest();
    expect(strict.to).toBeGreaterThanOrEqual(loose.to);
    setDeflectionSettings({ supports: undefined });
  }, 300000);
});

it('checks the smaller beam but stops before designing steel below the depth table with an uncovered roof load', async () => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  await modelStore.loadExample('rc-beam-flexure');
  ensurePhysicalModel(); syncDefinedLoadsForAnalysis(); recognizePhysicalElements();
  const snow = modelStore.addLoadCase('Snow', 'S');
  for (const id of modelStore.elements.keys()) modelStore.addDistributedLoad3D(id, 0, 0, -7, -7, undefined, undefined, snow);
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  setSheetCode('cirsoc201-2025');
  const span = buildSheetRows().beam[0]!;
  const below = redesignerOf(span.key)!({ ...span.demand, h: 0.3 } as never);
  expect(below.status).toBe('fail');
  expect(below.verifications).toContainEqual(expect.objectContaining({ label: 'rcSheets.v.deflectionRoofService', ok: false }));

  const check = vi.spyOn(rulesFor('cirsoc201-2025'), 'beamRow');
  try {
    expect(resizeHints(span)).toEqual([{ what: 'beamH', direction: 'shrink', from: [0.4], to: [0.35] }]);
    expect(check.mock.calls.map(([d]) => d.h)).toEqual([0.35]);
  } finally {
    check.mockRestore();
  }
});

it('known wrong result: #2670 retains alternative roof actions and the sustained snow factor from solved service combinations', async () => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  await modelStore.loadExample('rc-beam-flexure');
  ensurePhysicalModel(); syncDefinedLoadsForAnalysis(); recognizePhysicalElements();
  const D = modelStore.loadCases.find(c => c.type === 'D')!.id, L = modelStore.loadCases.find(c => c.type === 'L')!.id;
  const S = modelStore.addLoadCase('Snow', 'S'), R = modelStore.addLoadCase('Rain', 'R');
  for (const id of modelStore.elements.keys()) {
    modelStore.addDistributedLoad3D(id, 0, 0, -12, -12, undefined, undefined, S);
    modelStore.addDistributedLoad3D(id, 0, 0, -7, -7, undefined, undefined, R);
  }
  const add = (rule: string, name: string, caseId: number, factor: number) => modelStore.addCombination(name, [{caseId: D, factor: 1}, {caseId: L, factor: 0.3}, {caseId, factor}], { code: 'en1990', family: 'eurocode', edition: '2002', rule, purpose: 'service' });
  add('6.14b-snow-1', 'Characteristic snow', S, 1);
  add('6.14b-rain-1', 'Characteristic rain', R, 1);
  add('6.16b-1', 'Quasi-permanent snow', S, 0.4);
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  setSheetCode('en1992-1-1');
  setDeflectionSettings({always: true});
  const row = buildSheetRows().beam[0]!;
  const sv = (row.demand as typeof row.demand & Serviceable).service;
  const cases = sv?.alternatives ?? [];
  for (const [name, w] of [['Characteristic snow', 12], ['Characteristic rain', 7]] as const) {
    const variant = cases.find(c => c.names.roof === name);
    expect(variant?.states?.total.m).toBeCloseTo((14 + 0.3 * 8 + w) * 25 / 8, 1);
    expect(variant?.states?.sustained.m).toBeCloseTo((14 + 0.3 * 8 + 0.4 * 12) * 25 / 8, 1);
  }
  expect(row.steps.find(g => g.title.endsWith('.deflection'))?.steps.some(step => localizeCriterion(step.formula, (k) => k).includes('S = Quasi-permanent snow;'))).toBe(true);
});
