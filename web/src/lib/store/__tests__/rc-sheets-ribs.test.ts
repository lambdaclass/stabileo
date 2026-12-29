import { describe, it, expect, beforeAll } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { draftBuilding } from '../../pro/ai-building/draft';
import { parsePlanBuildingSpec } from '../../pro/ai-building/plan-spec';
import { preparePlatesForAnalysis } from '../physical-plates';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { physicalGroups, recognizePhysicalElements } from '../physical';
import { publishCombinations3D } from '../active-results';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { ribPieces } from '../../rc-sheets/schedule/pieces';
import { rulesFor } from '../../rc-sheets/codes';
import { RIB_GROUP_KIND } from '../../model/building/slab-ribs';
import * as wasmSolver from '../../engine/wasm-solver';
import { render } from 'svelte/server';
import RcSlabRibs from '../../../components/pro/rc-sheets/RcSlabRibs.svelte';

beforeAll(async () => { await wasmSolver.initSolver(); });

const corners: Array<[number, number]> = [[0, 0], [6, 0], [6, 4], [0, 4]];

function ribbed(type: 'joist' | 'waffle', code?: Parameters<typeof setSheetCode>[0]) {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  draftBuilding(parsePlanBuildingSpec({
    levels: [{ name: 'F', elevation: 0 }, { name: 'L1', elevation: 3 }],
    columns: corners.map((at) => ({ at, b: 0.3, h: 0.3, from: 'F', to: 'L1' })),
    beams: corners.map((a, i) => ({ level: 'L1', from: a, to: corners[(i + 1) % 4]!, b: 0.2, h: 0.5 })),
    slabs: [{ level: 'L1', at: [3, 2], thickness: 0.25, type, direction: 90 }],
    dead_load: 1, live_load: 3,
  }));
  expect(preparePlatesForAnalysis().ok).toBe(true);
  syncDefinedLoadsForAnalysis();
  recognizePhysicalElements();
  if (!modelStore.combinations.length) {
    const cases = modelStore.model.loadCases;
    modelStore.addCombination('U', cases.map((c) => ({ caseId: c.id, factor: c.type === 'L' ? 1.6 : 1.2 })));
  }
  const r = modelStore.solve3D(true, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults3D(r as never);
  publishCombinations3D(modelStore.solveCombinations3D(true, false, true) as never);
  if (code) setSheetCode(code);
  return buildSheetRows();
}

const ribMembers = () => [...modelStore.model.groups.values()].filter((g) => g.kind === RIB_GROUP_KIND).flatMap((g) => g.members.elements ?? []);

describe('a ribbed slab in the sheets', () => {
  it('designs its joists as the T they make with the topping, and the topping as the mesh between them', () => {
    const rows = ribbed('joist');
    const slab = rows.slab.find((r) => r.ribs?.length)!;
    expect(slab, 'the joist slab takes its ribs').toBeDefined();
    expect(slab.ribs!.length, 'one way').toBe(1);
    const rib = slab.ribs![0]!;
    expect(rib.demand.lines.length).toBeGreaterThan(3);
    for (const l of rib.demand.lines) expect(l.hog.length, 'one hogging zone per support at most, not one per mesh station').toBeLessThanOrEqual(Math.max(1, l.supports.length));
    expect(rib.demand.span.length, 'they span the 4 m between the long beams').toBeCloseTo(4, 0);
    expect(rib.demand.mPos.value).toBeGreaterThan(0);
    expect(rib.verifications.map((v) => v.label)).toEqual(expect.arrayContaining(['rcSheets.v.ribWidth', 'rcSheets.v.ribDepth', 'rcSheets.v.ribClear', 'rcSheets.v.ribTopping', 'rcSheets.v.ribFlexPos', 'rcSheets.v.ribMin', 'rcSheets.v.ribShear', 'rcSheets.v.ribDepthSpan', 'rcSheets.v.ribToppingMesh']));
    expect(slab.verifications.every((v) => ['rcSheets.v.ribs', 'rcSheets.v.ribToppingMesh', 'rcSheets.v.ribHeads'].includes(v.label)), 'a solid slab’s checks of the topping against the span do not apply').toBe(true);
    expect(slab.adopted.bottomX).toEqual(rib.adopted.topping);
    expect(slab.status).toBe(rib.status);
    expect((rows.left ?? []).filter((l) => l.name === slab.name)).toEqual([]);
    const el = ribPieces(slab, rulesFor('cirsoc201-2025').bends);
    const bottoms = el.pieces.filter((p) => p.kind === 'ribBottom');
    expect(bottoms.reduce((s, p) => s + p.count, 0)).toBe(rib.demand.lines.length * rib.adopted.bottom.count);
    const html = render(RcSlabRibs, { props: { ribs: slab.ribs! } }).body;
    expect(html.match(/data-testid="rc-rib"/g)?.length).toBe(1);
  });

  it('leaves the rib members out of the physical elements that recognition reads, so no rib is designed again as a beam', () => {
    ribbed('joist');
    const ids = new Set(ribMembers());
    expect(ids.size).toBeGreaterThan(0);
    expect(physicalGroups().filter((g) => (g.members.elements ?? []).some((id) => ids.has(id))).map((g) => g.name)).toEqual([]);
  });

  it("takes the topping's share of the T in through the ribs' axial force", () => {
    ribbed('joist');
    const forces = resultsStore.perCombo3D.values().next().value!.elementForces;
    const ids = new Set(ribMembers());
    const own = Math.max(...forces.filter((f) => ids.has(f.elementId)).flatMap((f) => [Math.abs(f.myStart), Math.abs(f.myEnd)]));
    const rows = buildSheetRows();
    const rib = rows.slab.find((r) => r.ribs?.length)!.ribs![0]!;
    expect(rib.demand.mPos.value, 'the T carries more than the web by itself').toBeGreaterThan(own);
  });

  it('designs a waffle both ways, under every code', () => {
    for (const code of ['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'bs-en1992-1-1', 'ts500-2000'] as const) {
      const slab = ribbed('waffle', code).slab.find((r) => r.ribs?.length)!;
      expect(slab.ribs!.map((r) => r.name), code).toEqual([`${slab.name}-X`, `${slab.name}-Y`]);
      expect(slab.ribs!.filter((r) => r.adopted.topping).length, `${code}: one topping`).toBe(1);
      for (const r of slab.ribs!) expect(r.verifications.some((v) => v.label === 'rcSheets.v.ribFlexPos'), code).toBe(true);
      expect(slab.ribs![0]!.verifications.find((v) => v.label === 'rcSheets.v.ribFlexPos')!.clause, code).toBe({ 'cirsoc201-2025': '§22.2', 'aci318-19': '§22.2', 'en1992-1-1': '§6.1', 'bs-en1992-1-1': '§6.1', 'ts500-2000': '§7.1' }[code]);
      expect(slab.ribs!.map((r) => Math.round(r.demand.span.length)), `${code}: X spans the 6 m, Y the 4 m`).toEqual([6, 4]);
      expect(slab.verifications.some((v) => v.label === 'rcSheets.v.ribHeads'), `${code}: its solid heads take their top mesh`).toBe(true);
      expect(slab.adopted.topX.dia, code).toBeGreaterThan(0);
      if (code === 'aci318-19') expect(slab.ribs!.flatMap((r) => r.verifications.filter((v) => v.label === 'rcSheets.v.ribDepthSpan')).map((v) => v.clause), 'two-way depth once, on the longer span').toEqual(['Tabla 8.3.1.1']);
      if (code === 'en1992-1-1') expect(slab.ribs!.filter((r) => r.verifications.some((v) => v.label === 'rcSheets.v.ribDepthSpan')).map((r) => r.name), 'on the shorter span').toEqual([`${slab.name}-Y`]);
    }
    setSheetCode('cirsoc201-2025');
  }, 60_000);
});
