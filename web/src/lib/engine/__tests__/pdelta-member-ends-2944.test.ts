/**
 * #2944: a member's diagram rebuilds the moment from its start, its start shear and its loads, which
 * under P-Delta stops short of the second-order end moment the analysis gives. The gallery's pipe
 * rack is solved with P-Delta per combination; every member's envelope must reach the governing
 * value its end forces give.
 */
import { beforeAll, expect, it } from 'vitest';
import { initSolver } from '../wasm-solver';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { PRO_EXAMPLES } from '../../data/pro-examples';
import { runGlobalSolve } from '../live-calc';

beforeAll(async () => { await initSolver(); });

it.fails('known wrong result: #2944 a P-Delta member\'s envelope reaches its second-order end moment', async () => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  await PRO_EXAMPLES.find((e) => e.id === 'pipe-rack')!.load();
  expect(modelStore.analysis?.perCombination).toBe('pdelta');
  expect((await runGlobalSolve()).ok).toBe(true);
  const envelope = resultsStore.envelope3D as unknown as { momentY: { elements: Array<{ elementId: number; posValues: number[]; negValues: number[] }> } };
  const short: string[] = [];
  for (const [id, g] of resultsStore.governing3D) {
    const governing = (g as { momentY?: { value: number } }).momentY?.value;
    const row = envelope.momentY.elements.find((e) => e.elementId === id);
    if (governing === undefined || !row) continue;
    const peak = Math.max(...row.posValues.map(Math.abs), ...row.negValues.map(Math.abs));
    if (governing > peak * (1 + 1e-6)) short.push(`e${id}: ${governing} > ${peak}`);
  }
  expect(short).toEqual([]);
}, 300_000);
