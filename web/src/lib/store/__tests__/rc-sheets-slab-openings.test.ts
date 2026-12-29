import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { historyStore } from '../history.svelte';
import { uiStore } from '../ui.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { recognizePhysicalElements } from '../physical';
import { addPlateLoad, createPlate, preparePlatesForAnalysis } from '../physical-plates';
import { meshBeforeAnalysis } from '../mesh-policy.svelte';
import { buildSheetRows } from '../rc-sheets.svelte';
import { slabOpeningPieces } from '../../rc-sheets/schedule/pieces';
import { rulesFor } from '../../rc-sheets/codes';
import { render } from 'svelte/server';
import RcSlabOpenings from '../../../components/pro/rc-sheets/RcSlabOpenings.svelte';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear(); });

function flatSlabWithHole() {
  const conc = modelStore.addMaterial({ name: 'H-30', e: 26000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  const col = modelStore.addSection({ name: '40×40', a: 0.16, iy: 0.4 ** 4 / 12, iz: 0.4 ** 4 / 12, j: 0.1406 * 0.4 ** 4, b: 0.4, h: 0.4, shape: 'rect' } as never);
  for (const x of [0, 6, 12]) for (const y of [0, 6, 12]) {
    const a = modelStore.addNode(x, y, 0), b = modelStore.addNode(x, y, 3);
    const c = modelStore.addElement(a, b, 'frame'); modelStore.updateElementSection(c, col); modelStore.updateElementMaterial(c, conc); modelStore.addSupport(a, 'fixed3d');
  }
  const corner = (x: number, y: number) => modelStore.addNode(x, y, 3);
  const outline = [corner(-0.5, -0.5), corner(12.5, -0.5), corner(12.5, 12.5), corner(-0.5, 12.5)];
  const hole = [corner(6.5, 5.5), corner(7.5, 5.5), corner(7.5, 6.5), corner(6.5, 6.5)];
  const plate = createPlate({ outline, holes: [hole], materialId: conc, thickness: 0.22 }) as { id: number };
  addPlateLoad(plate.id, modelStore.model.loadCases[0]!.id, 12);
  modelStore.addCombination('1.4D', [{ caseId: modelStore.model.loadCases[0]!.id, factor: 1.4 }]);
}

function rows() {
  meshBeforeAnalysis.value = true;
  expect(preparePlatesForAnalysis().ok).toBe(true);
  recognizePhysicalElements();
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults3D(r as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  return buildSheetRows();
}

/** A 6 × 6 m flat slab, 20 cm, pinned all round, on one 40×40 column at its centre, 12 kPa D under 1.4D, with a 1 × 1 m opening 30 cm off the column's face when asked. */
function quadSlab(opening: boolean) {
  uiStore.includeSelfWeight = false;
  const conc = modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  const col = modelStore.addSection({ name: '40×40', a: 0.16, iy: 0.4 ** 4 / 12, iz: 0.4 ** 4 / 12, j: 0.1406 * 0.4 ** 4, b: 0.4, h: 0.4, shape: 'rect' } as never);
  const N = 12, id: number[][] = [];
  for (let i = 0; i <= N; i++) { id.push([]); for (let j = 0; j <= N; j++) id[i]!.push(modelStore.addNode(-3 + i / 2, -3 + j / 2, 3)); }
  const D = modelStore.model.loadCases.find((c) => c.type === 'D')!.id;
  const hole = (i: number, j: number) => opening && (i === 7 || i === 8) && (j === 5 || j === 6);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (!hole(i, j)) modelStore.addSurfaceLoad3D(modelStore.addQuad([id[i]![j]!, id[i + 1]![j]!, id[i + 1]![j + 1]!, id[i]![j + 1]!], conc, 0.2), 12, D);
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) if (i === 0 || j === 0 || i === N || j === N) modelStore.addSupport(id[i]![j]!, 'pinned3d');
  const base = modelStore.addNode(0, 0, 0);
  const below = modelStore.addElement(base, id[6]![6]!, 'frame');
  modelStore.updateElementSection(below, col); modelStore.updateElementMaterial(below, conc);
  modelStore.addSupport(base, 'fixed3d');
  modelStore.addCombination('1.4D', [{ caseId: D, factor: 1.4 }]);
}

function quadRows() {
  recognizePhysicalElements();
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults3D(r as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  return buildSheetRows();
}

describe('a flat slab with an opening near its column', () => {
  it("takes off the column's control perimeter the part the opening shadows, and checks the rest", () => {
    quadSlab(false);
    const whole = quadRows().punching[0]!;
    expect(whole.status).not.toBe('none');
    expect(whole.verifications.some((v) => v.label === 'rcSheets.v.punchingOpening')).toBe(false);
    modelStore.clear(); historyStore.clear(); resultsStore.clear();
    for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
    quadSlab(true);
    const cut = quadRows().punching[0]!;
    const line = cut.verifications.find((v) => v.label === 'rcSheets.v.punchingOpening')!;
    expect(line.clause).toBe('§22.6.4.3');
    const share = cut.figure!.opening!.share;
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.3);
    expect(cut.utilization).toBeGreaterThan(whole.utilization);
  });
});

describe('a flat slab with an opening in a panel', () => {
  it('places beside the opening the bars it cuts, half each side, and lists them in the schedule', () => {
    flatSlabWithHole();
    const slab = rows().slab.find((r) => r.openingBars?.length)!;
    expect(slab).toBeDefined();
    for (const b of slab.openingBars!) {
      const bars = slab.adopted[b.face];
      expect(b.perSide).toBe(Math.ceil(Math.ceil(1 / bars.spacing) / 2));
      expect(b.dia).toBe(bars.dia);
      expect(b.length).toBeGreaterThan(1);
    }
    const el = slabOpeningPieces(slab, rulesFor('cirsoc201-2025').bends);
    expect(el.pieces.reduce((s, p) => s + p.count, 0)).toBe(slab.openingBars!.reduce((s, b) => s + 2 * b.perSide, 0));
    const html = render(RcSlabOpenings, { props: { row: slab } }).body;
    expect(html.match(/data-testid="rc-slab-trim"/g)?.length, 'each bar set drawn on both sides of the opening').toBe(2 * slab.openingBars!.length);
  });
});
