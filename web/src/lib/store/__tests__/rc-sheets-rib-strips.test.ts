import { beforeAll, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { draftBuilding } from '../../pro/ai-building/draft';
import { parsePlanBuildingSpec } from '../../pro/ai-building/plan-spec';
import { seatSlabSystem, type Ribs } from '../../model/building/slab-systems';
import { preparePlatesForAnalysis } from '../physical-plates';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { physicalGroups, recognizePhysicalElements } from '../physical';
import { publishCombinations3D } from '../active-results';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { ribPieces } from '../../rc-sheets/schedule/pieces';
import { rulesFor } from '../../rc-sheets/codes';
import * as wasmSolver from '../../engine/wasm-solver';
import RcSlabRibs from '../../../components/pro/rc-sheets/RcSlabRibs.svelte';

beforeAll(async () => { await wasmSolver.initSolver(); });

const X = 6, BAY = 5, B = 0.3, SIDE = 0.3, EDGE = B / 2 + SIDE, DEAD = 1, LIVE = 3;
const RIBS: Ribs = { h: 0.3, c: 0.05, spacing: 0.6, rib: 0.12 };
const at: Array<[number, number]> = [0, BAY, 2 * BAY].flatMap((y): Array<[number, number]> => [[0, y], [X, y]]);

/** Two bays of ribs over a beam, on beams stiff enough to be its supports. */
function slabOf(type: 'joist' | 'waffle', solid: number | undefined, code: Parameters<typeof setSheetCode>[0] = 'cirsoc201-2025', sides = true) {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  const beam = (from: [number, number], to: [number, number]) => ({ level: 'L1', from, to, b: B, h: 1 });
  draftBuilding(parsePlanBuildingSpec({
    levels: [{ name: 'F', elevation: 0 }, { name: 'L1', elevation: 3 }],
    columns: at.map((p) => ({ at: p, b: 0.4, h: 0.4, from: 'F', to: 'L1' })),
    beams: [...[0, BAY, 2 * BAY].map((y) => beam([0, y], [X, y])), ...(sides ? [0, X] : []).flatMap((x) => [beam([x, 0], [x, BAY]), beam([x, BAY], [x, 2 * BAY])])],
    slabs: [{ level: 'L1', outline: [[0, 0], [X, 0], [X, 2 * BAY], [0, 2 * BAY]], thickness: RIBS.h, type, direction: 90 }],
    dead_load: DEAD, live_load: LIVE,
  } as never));
  const g = physicalGroups().find((x) => x.physical.kind === 'slab')!;
  seatSlabSystem(g.id, type, { ...RIBS, ...(solid !== undefined ? { solid } : {}) }, 90);
  expect(preparePlatesForAnalysis().ok).toBe(true);
  syncDefinedLoadsForAnalysis();
  recognizePhysicalElements();
  for (const id of [...modelStore.combinations.map((c) => c.id)]) modelStore.removeCombination(id);
  modelStore.addCombination('U', modelStore.model.loadCases.map((c) => ({ caseId: c.id, factor: c.type === 'L' ? 1.6 : 1.2 })));
  const r = modelStore.solve3D(true, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults3D(r as never);
  publishCombinations3D(modelStore.solveCombinations3D(true, false, true) as never);
  setSheetCode(code);
  return buildSheetRows().slab.find((s) => s.ribs?.length)!;
}

describe('a ribbed slab solid over its beams in the sheets', () => {
  it('reads each rib from beam to beam, over the one between, and not as pieces that stop free at the strips', () => {
    const rib = slabOf('joist', SIDE).ribs![0]!, d = rib.demand;
    expect(d.lines.length).toBeGreaterThan(5);
    for (const l of d.lines) {
      expect(l.length).toBeCloseTo(2 * BAY, 3);
      expect(l.supports).toEqual([0, BAY, 2 * BAY].map((y) => expect.closeTo(y, 3)));
      expect(l.solid).toEqual([[0, EDGE], [BAY - EDGE, BAY + EDGE], [2 * BAY - EDGE, 2 * BAY]].map(([a, b]) => [expect.closeTo(a!, 3), expect.closeTo(b!, 3)]));
      expect(l.hog.some(([a, b]) => a < BAY && b > BAY), 'its top bars cross the beam between').toBe(true);
    }
    expect(d.span).toMatchObject({ length: expect.closeTo(BAY, 3), ends: 'oneEnd' });
  });

  it('hogs over the beam what the statics of the bay ask, on beams that leave the ribs the whole load', () => {
    const d = slabOf('joist', SIDE, 'cirsoc201-2025', false).ribs![0]!.demand;
    const w = (1.2 * (25 * (RIBS.c + (RIBS.rib * (RIBS.h - RIBS.c)) / RIBS.spacing) + DEAD) + 1.6 * LIVE) * RIBS.spacing;
    const simple = (w * BAY * BAY) / 8, over = d.mSolid!.value;
    const x = d.mPos.source!.x!, t = Math.min(x, 2 * BAY - x) / BAY;
    expect(over).toBeGreaterThan(d.mNeg.value);
    expect((d.mPos.value + over * t) / (4 * t * (1 - t) * simple), 'the sagging there and its share of the hogging make up the moment of the bay on its own').toBeGreaterThan(0.97);
    expect((d.mPos.value + over * t) / (4 * t * (1 - t) * simple)).toBeLessThan(1.1);
  });

  it('bars the strips and the hogging over the beam, and keeps the topping to its own moment', () => {
    const slab = slabOf('joist', SIDE), rib = slab.ribs![0]!, z = rib.demand.zones!;
    const line = (k: string) => rib.verifications.find((v) => v.label === k);
    expect(line('rcSheets.v.ribFlexSolid')).toMatchObject({ ok: true });
    expect(line('rcSheets.v.ribStrips')).toMatchObject({ ok: true });
    expect(line('rcSheets.v.ribHeads')).toBeUndefined();
    expect(z.topping).toBeLessThan(z.strips);
    const shells = z.across[0]! * RIBS.spacing, over = rib.demand.mSolid!.value;
    expect(over, 'no less than the shells over the beam read').toBeGreaterThanOrEqual(shells);
    expect(shells / over).toBeGreaterThan(0.9);
    expect(z.strips, 'the mesh leaves the hogging over the beam to the bars that cross it').toBeLessThan(z.across[0]!);
    expect(slab.verifications.some((v) => v.label === 'rcSheets.v.ribStrips')).toBe(true);
    expect(slab.status).toBe('ok');
    expect(rib.adopted.strips!.dia).toBeGreaterThan(0);
    expect(render(RcSlabRibs, { props: { ribs: slab.ribs! } }).body).toContain(`Ø${rib.adopted.strips!.dia}`);
  });

  it('a mesh or top bars too light for it do not verify', async () => {
    const { ribRow } = await import('../../rc-sheets/rib-row'), { makeFmt } = await import('../../rc-sheets/format');
    const rib = slabOf('joist', SIDE).ribs![0]!, c = { fc: 25, fy: 420, cover: 0.02, diameters: [8, 10, 12, 16, 20], meshDiameters: [6, 8, 10, 12], stirrupDia: 6, topping: { m: 0 } };
    const fails = (a: object) => ribRow(rib.demand, c, { ...rib.adopted, ...a }, makeFmt('.'), 'cirsoc201-2025').verifications.filter((v) => !v.ok).map((v) => v.label);
    expect(fails({})).toEqual([]);
    expect(fails({ strips: { dia: 6, spacing: 0.25 } })).toEqual(['rcSheets.v.ribStrips']);
    expect(fails({ strips: undefined })).toEqual(['rcSheets.v.ribStrips']);
    const heavy = { ...rib.demand, mSolid: { value: 200 } };
    expect(ribRow(heavy, c, rib.adopted, makeFmt('.'), 'cirsoc201-2025').verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual(['rcSheets.v.ribFlexSolid']);
  });

  it('cuts its bars from beam to beam and its stirrups only where there is rib', () => {
    const slab = slabOf('joist', SIDE), rib = slab.ribs![0]!, n = rib.demand.lines.length;
    const pieces = (r: typeof rib) => ribPieces({ ...slab, ribs: [r] }, rulesFor('cirsoc201-2025').bends).pieces;
    const held = { ...rib, adopted: { ...rib.adopted, stirrups: { dia: 6, spacing: 0.15, legs: 2 as const } } };
    const clear = BAY - 2 * EDGE;
    expect(pieces(held).filter((p) => p.kind === 'stirrup').reduce((t, p) => t + p.count, 0)).toBe(n * 2 * (Math.floor(clear / 0.15 + 1e-9) + 1));
    expect(pieces(rib).filter((p) => p.kind === 'ribBottom').reduce((t, p) => t + p.count, 0)).toBe(n * rib.adopted.bottom.count);
  });

  it('leaves a slab without strips as it was', () => {
    const plain = slabOf('joist', undefined), zero = slabOf('joist', 0);
    expect(JSON.stringify(zero)).toBe(JSON.stringify(plain));
    expect(plain.ribs![0]!.demand.mSolid).toBeUndefined();
    expect(plain.ribs![0]!.verifications.some((v) => /ribFlexSolid|ribStrips/.test(v.label))).toBe(false);
  });

  it('designs a waffle with strips and heads both ways, under every kind of code', () => {
    for (const code of ['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'ts500-2000', 'is456-2000', 'nbr6118-2023', 'nsr10-c-2010'] as const) {
      const slab = slabOf('waffle', SIDE, code);
      expect(slab.ribs, code).toHaveLength(2);
      for (const label of ['rcSheets.v.ribStrips', 'rcSheets.v.ribHeads']) expect(slab.verifications.filter((v) => v.label === label), `${code}: ${label} once`).toHaveLength(1);
      for (const r of slab.ribs!) expect(r.demand.lines.every((l) => l.supports.length >= 2), `${code}: ${r.name} rests at its ends`).toBe(true);
    }
    setSheetCode('cirsoc201-2025');
  }, 120_000);
});
