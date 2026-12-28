import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { historyStore } from '../history.svelte';
import { uiStore } from '../ui.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { buildSheetRows } from '../rc-sheets.svelte';
import { placeWallOnPlan } from '../../model/building/wall-on-plan';
import type { Level } from '../../model/grid';
import { render } from 'svelte/server';
import RcWallOpenings from '../../../components/pro/rc-sheets/RcWallOpenings.svelte';
import { openingPieces, lintelPieces } from '../../rc-sheets/schedule/pieces';
import { rulesFor } from '../../rc-sheets/codes';
import { missingInput } from '../../rc-sheets/missing-input';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear(); modelStore.setGrid({ axes: [], levels }); });

function wallWithOpenings(door = 2.1) {
  const conc = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 25, fy: 25, fc: 25 });
  placeWallOnPlan({ a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, thickness: 0.2, levels, levelFrom: 'N0', levelTo: 'N1', materialId: conc, meshSize: 0.5, fixBase: true,
    openings: [{ offset: 1, width: 1, sill: 0, height: door }, { offset: 3.5, width: 1.2, sill: 0.9, height: 1.2 }] });
  const top = [...modelStore.nodes.values()].filter((n) => Math.abs((n.z ?? 0) - 3) < 1e-6);
  const caseId = modelStore.model.loadCases[0]!.id;
  for (const n of top) modelStore.addNodalLoad3D(n.id, 2, 0, -20, 0, 0, 0, caseId);
  modelStore.addCombination('1.4D', [{ caseId, factor: 1.4 }]);
  return { total: 1.4 * 20 * top.length };
}

function rows() {
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults3D(r as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  return buildSheetRows();
}

describe('a wall with a door and a window in the sheets', () => {
  it("is designed as the piers the openings leave, at its base and at the window's sill, and the base piers carry the whole load", () => {
    const { total } = wallWithOpenings();
    const walls = rows().wall;
    const base = walls.filter((w) => w.demand.segment?.cut === 0);
    expect(base.map((w) => +w.length.toFixed(3)), 'the door splits the base in two piers').toEqual([1, 4]);
    expect(walls.some((w) => !w.demand.segment), 'no row takes the storey whole across the door').toBe(false);
    const pu = base.reduce((s, w) => s + Math.max(...w.demand.combos.map((c) => c.pu)), 0);
    expect(pu).toBeCloseTo(total, 0);
    const sill = walls.filter((w) => w.demand.segment && Math.abs(w.demand.segment.cut - 0.9) < 1e-6);
    expect(sill.map((w) => +w.length.toFixed(3)), 'the window narrows the wall to three piers at its sill').toEqual([1, 1.5, 1.3]);
  });

  it('reads the lintel over each opening at its two edges', () => {
    wallWithOpenings();
    const walls = rows().wall;
    const lintels = walls.flatMap((w) => w.demand.lintels ?? []);
    expect(lintels.map((l) => [+l.span.toFixed(3), +l.depth.toFixed(3)])).toEqual([[1, 0.9], [1.2, 0.9]]);
    for (const l of lintels) {
      expect(l.combos.length).toBe(walls[0]!.demand.combos.length);
      expect(l.combos.every((c) => Number.isFinite(c.vStart) && Number.isFinite(c.mEnd))).toBe(true);
    }
  });

  it('reads the lintel at mid-span across its depth once, as at its edges', () => {
    wallWithOpenings();
    const lintels = rows().wall.flatMap((w) => w.demand.lintels ?? []);
    for (const l of lintels) for (const c of l.combos) {
      if (c.nSpan === undefined) continue;
      const ends = Math.max(Math.abs(c.nStart), Math.abs(c.nEnd));
      expect(Math.abs(c.nSpan), `${l.name} ${c.combo}: the axial force at mid-span is of the ends' order, not twice it`).toBeLessThan(1.25 * ends + 0.5);
    }
  });

  it('a lintel with one shell over its depth asks for a finer mesh, and never verifies', () => {
    wallWithOpenings(2.6);
    const low = rows().wall.flatMap((w) => w.lintels ?? []).find((l) => l.demand.h < 0.5)!;
    expect(low.status).toBe('fail');
    expect(low.verifications).toContainEqual(expect.objectContaining({ label: 'rcSheets.v.lintelMesh', ok: false, demand: '1' }));
    expect(missingInput({ status: 'fail', verifications: [{ label: 'rcSheets.v.lintelMesh', ok: false }] })).toBe('rcSheets.status.needsMesh');
  });

  it('designs each lintel as a beam of the code, puts the bars round the openings, and leaves no part of the wall undesigned', () => {
    wallWithOpenings();
    const sheets = rows();
    const withOpenings = sheets.wall.filter((w) => w.openingBars);
    expect(withOpenings.length).toBeGreaterThan(0);
    for (const w of withOpenings) {
      expect(w.openingBars).toMatchObject({ dia: 16, clause: '§11.7.5.1' });
      expect(w.openingBars!.perSide).toBe(w.req.curtains === 2 ? 2 : 1);
      expect(w.openingBars!.extend).toBeGreaterThanOrEqual(0.6);
    }
    const lintels = sheets.wall.flatMap((w) => w.lintels ?? []);
    expect(lintels.map((l) => [l.name, +l.demand.length.toFixed(3), +l.demand.h.toFixed(3), l.demand.b])).toEqual([['M1-D1', 1, 0.9, 0.2], ['M1-D2', 1.2, 0.9, 0.2]]);
    for (const l of lintels) expect(l.verifications.length).toBeGreaterThan(0);
    expect((sheets.left ?? []).filter((x) => x.name === 'M1'), JSON.stringify(sheets.left)).toEqual([]);
  });

  it('draws the openings with their bars and lintels, and lists those bars in the bending schedule', () => {
    wallWithOpenings();
    const sheets = rows();
    const row = sheets.wall.find((w) => w.openingBars && w.lintels?.length)!;
    const html = render(RcWallOpenings, { props: { row } }).body;
    expect(html.match(/data-testid="rc-opening-trim"/g)?.length).toBe(2);
    expect(html.match(/data-testid="rc-lintel"/g)?.length).toBe(2);
    const R = rulesFor('cirsoc201-2025').bends;
    const trims = openingPieces(row, R);
    const bars = row.openingBars!;
    expect(trims.reduce((s, p) => s + p.count, 0), 'a door: over and both sides; a window: over, under and both sides').toBe(bars.perSide * (3 + 4));
    expect(trims.every((p) => p.shape.dia === bars.dia)).toBe(true);
    const lintel = lintelPieces(row, R);
    expect(lintel.some((p) => p.kind === 'stirrup' && p.count > 0)).toBe(true);
    expect(lintel.filter((p) => p.kind === 'continuous').reduce((s, p) => s + p.count, 0)).toBeGreaterThanOrEqual(2 * 2 * 2);
  });
});
