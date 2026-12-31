/**
 * The seven-storey example under chapter 18: a twisted beam whose runs are raised for torsion keeps
 * no bar over its supports that the runs made spare, so its probable moments do not fail the
 * columns' joints and capacity shear.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { publishCombinations3D } from '../active-results';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { setSeismicBasis } from '../inpres103-settings';
import { meshBeforeAnalysis } from '../mesh-policy.svelte';
import { recognizePhysicalElements } from '../physical';
import { preparePlatesForAnalysis } from '../physical-plates';
import { ensurePhysicalModel } from '../plates-from-shells';
import { applyTableCovers } from '../rc-sheets-covers';
import { buildSheetRows, setRcOption, setSheetCode } from '../rc-sheets.svelte';
import { groupsArea } from '../../rc-sheets/bars';
import { torsionOnFace } from '../../rc-sheets/side-bars';

describe('twisted beams of the seven-storey example with the seismic provisions', () => {
  let rows: ReturnType<typeof buildSheetRows>;
  beforeAll(async () => {
    await wasmSolver.initSolver();
    modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
    await modelStore.loadExample('pro-edificio-7p');
    meshBeforeAnalysis.value = true;
    ensurePhysicalModel(); preparePlatesForAnalysis(); syncDefinedLoadsForAnalysis(); recognizePhysicalElements();
    resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
    publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
    setSheetCode('cirsoc201-2025'); await applyTableCovers(); setRcOption('seismic', true); setSeismicBasis('aci');
    rows = buildSheetRows();
  }, 300_000);
  afterAll(() => { uiStore.analysisMode = '3d'; });

  it('fails no beam and no column', () => {
    expect([...rows.beam, ...rows.line, ...rows.column].filter((r) => r.status === 'fail').map((r) => r.key)).toEqual([]);
  });

  it('keeps the bars over the supports of a twisted line only where its run does not hold them', () => {
    const twisted = rows.line.filter((l) => rows.beam.some((b) => b.demand.line?.group === l.group && torsionOnFace(b.adopted.torsionLong) > 0));
    expect(twisted.length).toBeGreaterThan(20);
    const v36 = rows.line.find((l) => l.key === 'line:106')!;
    expect(v36.adopted.top).toEqual({ dia: 16, count: 4 });
    expect(groupsArea(v36.adopted.supportTop)).toBe(0);
  });
});
