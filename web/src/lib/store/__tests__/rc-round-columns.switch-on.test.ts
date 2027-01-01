import { beforeAll, describe, expect, it } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { publishCombinations3D } from '../active-results';
import { designData, patchDesignData } from '../design-data';
import { recognizePhysicalElements } from '../physical';
import { modelFrames, pieceOptions, sheetBars3d } from '../rc-rebar-3d.svelte';
import { applyAlternative } from '../rc-sheets-apply';
import { sheetsIfcBars } from '../rc-sheets-ifc';
import { alternatives } from '../rc-sheets-resize';
import { buildSheetRows, setAdopted, setSheetCode, type SheetRows } from '../rc-sheets.svelte';
import { setFoundationSystem } from '../rc-sheets-footings';
import { structurePlansOf } from '../rc-structure-plan';
import { SHEET_CODE_LIST } from '../../rc-sheets/types';
import { bentPoints, local, mismatches, pieceLengths, solvedExample } from './rc-rebar-3d-fixture';

beforeAll(async () => { await wasmSolver.initSolver(); });

const disc = (D: number) => ({ shape: 'CHS' as const, b: D, h: D, a: (Math.PI * D ** 2) / 4, iy: (Math.PI * D ** 4) / 64, iz: (Math.PI * D ** 4) / 64, j: (Math.PI * D ** 4) / 32 });
const spirals = (on: boolean) => patchDesignData({ designOptions: on ? { spiral: true } : {} });

function solve(): void {
  recognizePhysicalElements();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
}

/** Four columns and four beams, the columns round. */
async function frame(D: number): Promise<void> {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  await modelStore.loadExample('rc-design-qa-8');
  modelStore.updateSection(modelStore.elements.get(1)!.sectionId, { name: `Col ${D * 100}`, ...disc(D) });
  solve();
  setFoundationSystem(null);
  patchDesignData({ covers: { ...designData().covers, column: 0.04 } });
}

function coherent(rows: SheetRows): void {
  const { schedule, view } = pieceLengths(rows, sheetBars3d(rows), pieceOptions(rows));
  expect(schedule.size).toBeGreaterThan(0);
  expect(mismatches(schedule, view, 1, 5e-4)).toEqual([]);
}
const failing = (rows: SheetRows) => rows.column.filter((r) => !r.checks.ok).map((r) => `${r.name}: ${r.verifications.filter((v) => !v.ok).map((v) => v.label).join()}`);

describe('a frame on round columns', () => {
  beforeAll(async () => { await frame(0.45); });

  it.each(SHEET_CODE_LIST)('is designed whole by %s, in hoops and in spirals', (code) => {
    setSheetCode(code);
    for (const spiral of [false, true]) {
      spirals(spiral);
      const rows = buildSheetRows();
      expect(rows.column).toHaveLength(4);
      expect(rows.left!.filter((l) => l.reason === 'section')).toEqual([]);
      expect(failing(rows)).toEqual([]);
      for (const r of rows.column) {
        expect(r.demand.round).toBe(true);
        expect(r.adopted.ring! % 2).toBe(0);
        expect(!!r.adopted.spiral).toBe(spiral);
      }
      coherent(rows);
    }
    spirals(false);
  });

  it('keeps a ring adopted by hand', () => {
    setSheetCode('cirsoc201-2025');
    const r = buildSheetRows().column[0]!;
    setAdopted(r.key, { ...r.proposed, ring: r.proposed.ring! + 2 });
    const kept = buildSheetRows().column.find((x) => x.key === r.key)!;
    expect(kept.isAdopted).toBe(true);
    expect(kept.adopted.ring).toBe(r.proposed.ring! + 2);
    expect(kept.checks.area).toBeGreaterThan(r.checks.area);
    setAdopted(r.key, null);
  });
});

describe('a round column too slender for its loads', () => {
  it('is offered a larger diameter, a section of its own the storey takes, and verifies with it', async () => {
    setSheetCode('cirsoc201-2025');
    await frame(0.2);
    const row = buildSheetRows().column.find((r) => !r.checks.ok)!;
    const alt = alternatives(row).find((a) => a.kind === 'section')!;
    if (alt?.kind !== 'section') throw new Error('no section');
    const [D] = alt.to;
    expect(alt.to[1]).toBe(D);
    expect(D!).toBeGreaterThan(0.2);
    const done = applyAlternative(row, alt)!;
    expect(done.name).toBe(`${row.name} ⌀${Math.round(D! * 100)}`);
    const made = [...modelStore.sections.values()].find((s) => s.name === done.name)!;
    expect(made).toMatchObject({ shape: 'CHS', b: D, h: D });
    expect(made.a).toBeCloseTo((Math.PI * D! ** 2) / 4, 9);
    solve();
    const again = buildSheetRows().column.find((r) => r.key === row.key)!;
    expect(again.b).toBeCloseTo(D!, 9);
    expect(again.checks.ok).toBe(true);
    historyStore.undo();
    expect([...modelStore.sections.values()].some((s) => s.name === done.name)).toBe(false);
  });
});

describe('a house on round columns, with its slabs and footings', () => {
  it('draws the same bars in the schedule, the 3D view, the plans and the IFC, inside the cover', async () => {
    setSheetCode('cirsoc201-2025');
    await solvedExample('pro-rc-house');
    const ids = new Set([...modelStore.elements.values()].filter((e) => {
      const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
      return Math.hypot(a.x - b.x, a.y - b.y) < 1e-6;
    }).map((e) => e.sectionId));
    for (const id of ids) modelStore.updateSection(id, { name: `Col ${id}`, ...disc(0.4) });
    solve();
    setFoundationSystem('footings');
    patchDesignData({ covers: { ...designData().covers, column: 0.04 } });
    spirals(true);
    const rows = buildSheetRows(), frames = modelFrames(rows), bars = sheetBars3d(rows);
    expect(rows.column.length).toBeGreaterThan(8);
    expect(failing(rows)).toEqual([]);
    expect(rows.footing.length).toBeGreaterThan(3);
    coherent(rows);
    let checked = 0;
    for (const c of rows.column) for (const b of bars.filter((x) => x.element === c.key)) for (const p of bentPoints(b).map((q) => local(frames.column(c)!, q))) {
      expect(Math.hypot(p[0], p[1]) + b.dia / 2000, `${c.name} ${b.kind}`).toBeLessThanOrEqual(c.b / 2 - c.cover - (b.tone === 'tie' ? 0 : c.adopted.tieDia / 1000) + 2e-3);
      checked++;
    }
    expect(checked).toBeGreaterThan(1000);
    const names = new Set(rows.column.map((r) => r.name)), ifc = sheetsIfcBars(rows);
    expect(ifc.some((b) => names.has(b.assembly) && b.role === 'ligature' && b.length > 30)).toBe(true);
    expect(structurePlansOf(rows).filter((p) => p.family === 'vertical').length).toBeGreaterThan(0);
    spirals(false);
  }, 300_000);
});
