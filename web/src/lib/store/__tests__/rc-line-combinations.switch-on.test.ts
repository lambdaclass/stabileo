import { beforeAll, expect, it } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { publishCombinations3D } from '../active-results';
import { recognizePhysicalElements } from '../physical';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';

beforeAll(async () => { await wasmSolver.initSolver(); });

it('a line carries the combination that bends a span less than another but pulls it more', async () => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  await modelStore.loadExample('3d-building');
  recognizePhysicalElements();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  setSheetCode('nbr6118-2023');
  const rows = buildSheetRows(), line = rows.line.find((l) => l.name === 'V2')!;
  const spans = rows.beam.filter((b) => b.demand.line?.group === line.group), first = spans[0]!;
  const by = (combo: string) => first.demand.combos.find((k) => k.combo === combo)!;
  const wind = by('1.2D + L + 1.6W'), quake = by('1.2D + L + E');
  expect(quake.mPos).toBeLessThan(wind.mPos);
  expect(quake.nSpan).toBeLessThan(wind.nSpan - 5);
  for (const row of first.combos.rows) expect(row.ratio, row.combo).toBeLessThanOrEqual(1);
  expect(spans.flatMap((s) => s.verifications.filter((v) => !v.ok).map((v) => v.label))).toEqual([]);
  expect(line.status).not.toBe('fail');
}, 300_000);
