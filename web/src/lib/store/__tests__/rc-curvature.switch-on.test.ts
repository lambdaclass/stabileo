import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import RcCurvaturePlot from '../../../components/pro/rc-sheets/RcCurvaturePlot.svelte';
import { publishCombinations3D } from '../active-results';
import { designData, patchDesignData } from '../design-data';
import { recognizePhysicalElements } from '../physical';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { curveAssumptions, cylinderStrengthOf, resetCurveAssumptions, setCurveAssumptions } from '../rc-curvature.svelte';
import { makeFmt } from '../../rc-sheets/format';
import { curveInput } from '../../rc-sheets/moment-curvature/input';
import { columnAxial, columnDemands, columnToBend, DIRECTION, lineToBend, type BendingPlane, type NamedSection } from '../../rc-sheets/moment-curvature/sections';
import { eventsOf, readingOf } from '../../rc-sheets/moment-curvature/view';
import { SHEET_CODE_LIST } from '../../rc-sheets/types';

beforeAll(async () => { await wasmSolver.initSolver(); });
const fmt = makeFmt('.');
const bend = (s: NamedSection, n: number, plane: BendingPlane) => wasmSolver.sectionMomentCurvature(curveInput(s.section, curveAssumptions(), n, DIRECTION[plane]).input);

async function frame(D?: number): Promise<void> {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  await modelStore.loadExample('rc-design-qa-8');
  const column = modelStore.elements.get(1)!.sectionId, i = D ? (Math.PI * D ** 4) / 64 : 0;
  if (D) modelStore.updateSection(column, { name: 'Col', shape: 'CHS', b: D, h: D, a: (Math.PI * D ** 2) / 4, iy: i, iz: i, j: 2 * i });
  recognizePhysicalElements();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
}

describe('the curve of what the sheets adopt', () => {
  beforeEach(() => { resetCurveAssumptions(); });
  afterEach(() => { patchDesignData({ designOptions: {} }); });

  describe.each([['rectangular', undefined], ['round', 0.45]] as const)('a verified frame on %s columns', (_, D) => {
    beforeAll(async () => { await frame(D); }, 60_000);

    it.each(SHEET_CODE_LIST)('bends under %s past what its combinations ask', (code) => {
      const fy = designData().rebarFy;
      setSheetCode(code);
      const rows = buildSheetRows();
      expect(rows.column, code).toHaveLength(4);
      for (const r of rows.column) {
        const [s] = columnToBend(r, rows.column, { fc: cylinderStrengthOf([r.key]), fy }, { code, endZones: false });
        expect(s!.section.drawing.round, code).toBe(D ? 'hoops' : undefined);
        const governing = r.demand.cases.find((c) => c.combo === r.req.governing)!;
        expect(columnAxial(r, undefined), code).toBe(governing.pu);
        const acting = r.combos.rows.find((c) => c.combo === governing.combo)?.state ?? { n: governing.pu, mx: Math.max(Math.abs(governing.mxTop), Math.abs(governing.mxBot)), my: Math.max(Math.abs(governing.myTop), Math.abs(governing.myBot)) };
        const [plane, asked] = (Object.entries(columnDemands(r, acting)!) as Array<[BendingPlane, number]>).sort((p, q) => q[1] - p[1])[0]!;
        const c = bend(s!, columnAxial(r, acting), plane);
        expect(c.status, `${code} ${r.name}`).toBe('complete');
        expect(c.peak!.moment, `${code} ${r.name} ${plane}`).toBeGreaterThan(asked);
        expect(readingOf(c).ductility!, `${code} ${r.name} ${plane}`).toBeGreaterThan(1);
      }
      if (D) return;
      const l = rows.line[0]!, spans = rows.beam.filter((b) => (b.demand.line?.group ?? -1) === l.group);
      const cuts = lineToBend(l, spans, { fc: cylinderStrengthOf(spans.map((b) => b.key))!, fy }, fmt);
      expect(cuts.length, code).toBeGreaterThan(0);
      for (const s of cuts) for (const plane of ['sagging', 'hogging'] as const) {
        const c = bend(s, 0, plane);
        expect(c.status, `${code} ${l.key} ${plane}`).toBe('complete');
        expect(eventsOf(c).at(-1)!.event).toBe('ultimate');
        expect(readingOf(c).ductility!, `${code} ${l.key} ${plane}`).toBeGreaterThan(3);
      }
    }, 60_000);
  });

  it('reads the cylinder strength of the weakest concrete behind the rows', async () => {
    await frame();
    const rows = buildSheetRows(), key = rows.column[0]!.key, id = [...modelStore.model.groups.get(Number(key.split(':')[1]))!.members.elements!][0]!;
    const weak = modelStore.addMaterial({ name: 'weak', e: 25000, nu: 0.2, rho: 25, fy: 21, fc: 21 } as never);
    expect(cylinderStrengthOf([key])).toBe(rows.column[0]!.mat!.fc);
    modelStore.updateElementMaterial(id, weak);
    expect(cylinderStrengthOf(rows.column.map((r) => r.key))).toBe(21);
    expect(cylinderStrengthOf(['column:999:0'])).toBeUndefined();
  });

  it('keeps the assumptions inside their ranges, and gives them back', () => {
    setCurveAssumptions({ fcFactor: 1.3, epsSu: 9 });
    expect(curveAssumptions()).toMatchObject({ fcFactor: 1.3, epsSu: 0.15, confined: true });
    setCurveAssumptions({ confined: false });
    expect(curveAssumptions()).toMatchObject({ fcFactor: 1.3, confined: false });
    resetCurveAssumptions();
    expect(curveAssumptions()).toMatchObject({ fcFactor: 1, confined: true });
  });

  it('is drawn whole: its line, its bilinear, each event numbered and the moment asked', async () => {
    await frame(0.45);
    const rows = buildSheetRows(), r = rows.column[0]!, c = bend(columnToBend(r, rows.column, { fc: undefined, fy: 420 }, { code: 'cirsoc201-2025', endZones: false })[0]!, 300, 'x');
    const html = render(RcCurvaturePlot, { props: { curve: c, demand: 40, title: 'C1' } }).body;
    expect(html.split('data-testid="rc-curvature-event"').length - 1).toBe(eventsOf(c).length);
    for (const id of ['rc-curvature-curve', 'rc-curvature-ideal', 'rc-curvature-demand']) expect(html).toContain(`data-testid="${id}"`);
    expect(html).not.toMatch(/NaN|Infinity/);
  });
});
