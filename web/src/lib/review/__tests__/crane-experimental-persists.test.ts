import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseShed } from '../../ai/capabilities/parametric';
import { placeGenerated } from '../../ai/generated-place';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { runGlobalSolve, runLiveCalc } from '../../engine/live-calc';
import { solveForDesign } from '../../store/design-resize';
import { resultsStore } from '../../store/results.svelte';
import { deserializeProject, serializeProject } from '../../store/file';
import { duplicateCase } from '../../store/load-ops';
import { seniorReview } from '../senior-review';
import { t } from '../../i18n';
import { parseWorkbook } from '../../excel-import/parse';
import { applyWorkbook } from '../../excel-import/apply';
import { currentWorkbookSheets } from '../../store/project-workbook';

const SHED = { span_m: 12, bay_m: 5, frames: 2, clear_height_m: 8, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 }, crane: { rail_height_m: 6.5, capacity_t: 10, wheel_load_kn: 80, trolley_t: 2 }, interpretation: 'x' };
const keys = async () => (await seniorReview()).items.map((i) => i.key);
const craneCase = () => modelStore.model.loadCases.find((c) => (c as { alternatives?: string }).alternatives === 'crane')!;

/** Opened as a .ded is: a new model for the app, its own load epoch. */
function reopen(ded: string) {
  modelStore.clear();
  expect(deserializeProject(ded)).toBeTruthy();
}
/** The review reads results: a reopened crane model solves only once accepted again. */
async function solvedKeys() {
  expect((await runGlobalSolve()).ok).toBe(false);
  expect((await runGlobalSolve({ acceptExperimental: true })).ok).toBe(true);
  return keys();
}

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear();
  placeGenerated(parseShed(SHED).spec, '2026-12-18T00:00:00Z');
});

describe('a crane model\'s experimental combination, wherever the model goes', () => {
  it('is said after saving and reopening, and the reopened model asks for its acceptance again', async () => {
    expect(await solvedKeys()).toContain('crane-combination');
    reopen(serializeProject());
    expect(await solvedKeys()).toContain('crane-combination');
  }, 120_000);

  it('is said when the generator\'s record is lost and only the crane\'s cases remain', async () => {
    const file = JSON.parse(serializeProject()) as { snapshot: { provenance?: unknown } };
    delete file.snapshot.provenance;
    reopen(JSON.stringify(file));
    expect(modelStore.model.provenance?.generatorParams).toBeUndefined();
    const k = await solvedKeys();
    expect(k).toContain('crane-combination');
    // What reads the generator's record has nothing to read: no guess at the crane's data.
    expect(k).not.toContain('crane-data');
  }, 120_000);

  it('is said after a crane case is duplicated or renamed, and on a second copy of the same file', async () => {
    const c = craneCase();
    expect(duplicateCase(c.id, 'crane copy')).not.toBeNull();
    modelStore.updateLoadCase(c.id, 'renamed crane case');
    expect(await solvedKeys()).toContain('crane-combination');
    const ded = serializeProject();
    reopen(ded);
    reopen(ded);
    expect(await solvedKeys()).toContain('crane-combination');
  }, 120_000);

  it('is said after the model goes out to a workbook and comes back: the crane\'s cases keep their alternatives', async () => {
    const book = Object.fromEntries(currentWorkbookSheets(5, { results: false }).map((x) => [x.name, x.rows]));
    const crane = (parseWorkbook(book).model.loadCases as Array<{ alternatives?: string }>).filter((c) => c.alternatives === 'crane');
    expect(crane.length).toBe(modelStore.model.loadCases.filter((c) => (c as { alternatives?: string }).alternatives === 'crane').length);
    applyWorkbook(book);
    expect(await solvedKeys()).toContain('crane-combination');
  }, 120_000);

  it('is not solved behind the person\'s back: the live calc and the design\'s solve refuse it until accepted, as the manual solve does', async () => {
    await runLiveCalc('pro', uiStore.axisConvention3D);
    expect(resultsStore.results3D).toBeNull();
    expect(uiStore.liveCalcError).toBe(t('solve.craneExperimental'));
    expect(solveForDesign()).toBe(false);
    expect(resultsStore.results3D).toBeNull();
    // Accepted once, every path may solve it.
    expect((await runGlobalSolve({ acceptExperimental: true })).ok).toBe(true);
    expect(solveForDesign()).toBe(true);
  }, 120_000);
});
