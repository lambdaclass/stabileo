/** The design codes read the model, never the axes it is named in: the bank of independent cases gives the same numbers and verdicts in any frame. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { runConcrete } from '../../code-differential/adapters/concrete';
import { runJourney } from '../../code-differential/adapters/journey';
import { runLoads } from '../../code-differential/adapters/loads';
import { runSteel } from '../../code-differential/adapters/steel';
import { byCode, loadBank } from '../../code-differential/bank';
import { compare, type BankCase, type Observed } from '../../code-differential/compare';
import { initSolver } from '../../engine/wasm-solver';
import { uiStore } from '../../store';
import { axesStore } from '../axes.svelte';
import { userVec } from '../display';
import { allChoices, makeFrame, type AxesChoice } from '../frame';

function named(choice: AxesChoice): void {
  vi.spyOn(axesStore, 'choice', 'get').mockReturnValue(choice);
  vi.spyOn(axesStore, 'frame', 'get').mockReturnValue(makeFrame(choice));
}
const frames = allChoices().filter((c) => !makeFrame(c).identity);
const frameAt = (k: number) => frames[(k * 7 + 3) % frames.length]!;
const read = (c: BankCase, o: Observed | undefined) => compare(c, o ?? { error: 'nothing' }).map((r) => [r.quantity, r.observed, r.outcome]);
const some = (list: BankCase[], every: number) => list.filter((_, i) => i % every === 0);

beforeAll(async () => { await initSolver(); }, 60_000);
afterEach(() => { vi.restoreAllMocks(); uiStore.analysisMode = '3d'; });

/** What `run` reads in the model's axes, and with the project's axes named otherwise. */
function both<T>(k: number, run: () => T): [T, T] {
  const plain = run();
  named(frameAt(k));
  expect(userVec(1, 2, 3)).not.toEqual([1, 2, 3]);
  return [plain, run()];
}

describe('the code bank in any axes', () => {
  it.each([...byCode(loadBank('steel'))].map(([code, cases], k) => [code, some(cases, 6), k] as const))('steel %s', (code, cases, k) => {
    const [plain, other] = both(k, () => { const o = runSteel(code, cases); return cases.flatMap((c) => read(c, o.get(c.id))); });
    expect(plain.length).toBeGreaterThan(0);
    expect(other).toEqual(plain);
  }, 120_000);
  it.each([...byCode(loadBank('concrete'))].map(([code, cases], k) => [code, some(cases, 6), k] as const))('concrete %s', (code, cases, k) => {
    const [plain, other] = both(k, () => cases.flatMap((c) => read(c, runConcrete(code, c))));
    expect(plain.length).toBeGreaterThan(0);
    expect(other).toEqual(plain);
  }, 120_000);
  it.each(loadBank('loads').map((c, k) => [c.id, c, k] as const))('loads %s', (_id, c, k) => {
    const [plain, other] = both(k, () => read(c, runLoads(c)));
    expect(other).toEqual(plain);
  }, 120_000);
  it.each(loadBank('journeys').map((c, k) => [c.id, c, k] as const))('journey %s', (_id, c, k) => {
    const [plain, other] = both(k, () => read(c, runJourney(c)));
    expect(other).toEqual(plain);
  }, 120_000);
});
