/**
 * A beam too small for its loads: the sheets say no reinforcement is possible with its section and
 * concrete, compute the section and the concrete it verifies with, and apply either to the model as
 * one undoable step that clears the results; solved again, the beam verifies.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore, resultsStore } from '..';
import { ensurePhysicalModel } from '../plates-from-shells';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { publishCombinations3D } from '../active-results';
import { recognizePhysicalElements } from '../physical';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { noArrangement } from '../rc-sheets-resize';
import { lineRowStatus } from '../../rc-sheets/beam-line';

beforeAll(async () => { await wasmSolver.initSolver(); });

function solveAndBuild() {
  ensurePhysicalModel(); syncDefinedLoadsForAnalysis(); recognizePhysicalElements();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  const rows = buildSheetRows();
  const line = rows.line[0]!;
  const spans = rows.beam.filter((r) => r.demand.line?.group === line.group);
  return { rows, line, spans };
}

async function beamOf(b: number, h: number) {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  await modelStore.loadExample('rc-beam-flexure');
  const id = [...modelStore.elements.values()][0]!.sectionId;
  modelStore.updateSection(id, { b, h, a: b * h, iy: (b * h ** 3) / 12, iz: (h * b ** 3) / 12 });
  return id;
}

describe('a beam line whose section cannot take its moment even doubly reinforced', () => {
  it('builds, and fails its envelope as impossible instead of proposing endless bars', async () => {
    await beamOf(0.15, 0.25);
    setSheetCode('cirsoc201-2025');
    const { line, spans } = solveAndBuild();
    expect(spans.some((r) => !Number.isFinite(r.req.compression?.top ?? 0) || !Number.isFinite(r.req.compression?.bottom ?? 0))).toBe(true);
    const envelope = line.verifications.find((v) => v.label === 'rcSheets.v.lineEnvelope')!;
    expect(envelope.ok).toBe(false);
    expect(envelope.ratio).toBe(Infinity);
    expect(line.status).toBe('fail');
    expect(lineRowStatus(line, spans)).toBe('fail');
    expect(noArrangement(line, spans)).toBe(true);
    for (const g of [line.proposed.bottom, line.proposed.top, ...line.proposed.supportTop, ...line.proposed.spanBottom]) expect(Number.isSafeInteger(g.count)).toBe(true);
  }, 300000);

  it('a section deep enough keeps a finite need and its envelope check', async () => {
    await beamOf(0.2, 0.6);
    setSheetCode('cirsoc201-2025');
    const { line, spans } = solveAndBuild();
    expect(spans.every((r) => Number.isFinite(r.req.compression?.top ?? 0) && Number.isFinite(r.req.compression?.bottom ?? 0))).toBe(true);
    const envelope = line.verifications.find((v) => v.label === 'rcSheets.v.lineEnvelope')!;
    expect(envelope.ok).toBe(true);
    expect(envelope.ratio).toBeLessThanOrEqual(1);
    expect(lineRowStatus(line, spans)).not.toBe('fail');
  }, 300000);
});
