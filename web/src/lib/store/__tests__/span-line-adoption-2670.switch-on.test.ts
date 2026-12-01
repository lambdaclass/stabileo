import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { initSolver } from '../../engine/wasm-solver';
import en from '../../i18n/locales/en';
import { publishCombinations3D } from '../active-results';
import type { ModelSnapshot } from '../history.svelte';
import { projectIfcInput } from '../ifc-export';
import { modelStore, resultsStore, uiStore } from '../index';
import { sheetsForDocuments } from '../rc-sheets-reinforcement';
import type { BeamAdopted } from '../../rc-sheets/types';
import saved from './fixtures/adopted-frame.json';

const LABEL = 'rcSheets.v.spanLineUnchecked';

beforeAll(async () => { await initSolver(); });
afterEach(() => {
  modelStore.clear();
  resultsStore.clear();
  uiStore.analysisMode = '3d';
});

function snapshot(): ModelSnapshot {
  return structuredClone(saved) as unknown as ModelSnapshot;
}

function reopen(project: ModelSnapshot) {
  modelStore.clear();
  resultsStore.clear();
  uiStore.analysisMode = 'pro';
  uiStore.includeSelfWeight = false;
  modelStore.restore(project);
  const solved = modelStore.solveCombinations3D(false, false, true);
  if (!solved || typeof solved === 'string') throw Error(String(solved));
  publishCombinations3D(solved);
  const sheets = sheetsForDocuments();
  if (!sheets) throw Error('no sheets');
  return sheets;
}

const spans = ['beam:1:0', 'beam:1:1'];
const adopted = (p: ModelSnapshot) => p.designData!.rcSheets!.adopted as Record<string, BeamAdopted>;

describe.skipIf(!__PUBLIC_FEATURES__.proRcSheets)('a beam span adopted on its own, apart from its line', () => {
  it.skip('known wrong result: #2670 fails the span row whose bars the line\'s checks never saw', () => {
    const sheets = reopen(snapshot());
    const line = sheets.line.find((l) => l.spanAdopted.length === 2)!;
    expect(line.verifications.find((v) => v.label === 'rcSheets.v.lineIntegrity')?.ok).toBe(true);
    for (const key of spans) {
      const row = sheets.beam.find((r) => r.key === key)!;
      expect(row.isAdopted).toBe(true);
      expect(row.status).toBe('fail');
      expect(row.verifications.filter((v) => v.label === LABEL)).toEqual([expect.objectContaining({ ok: false })]);
    }
  });

  it.skip('known wrong result: #2670 writes the span member to IFC as failing, not satisfying', () => {
    reopen(snapshot());
    const ifc = projectIfcInput((k) => en[k] ?? k, 'en', 'adopted-frame');
    const beams = ifc.members.filter((m) => m.kind === 'beam' && m.props?.ReinforcementSheet);
    expect(beams).toHaveLength(2);
    for (const b of beams) expect(b.props?.DesignState).toBe('fails');
  });

  it('keeps the span row verified when its own adoption is the bars its line draws', () => {
    const first = reopen(snapshot());
    const line = first.line.find((l) => l.spanAdopted.length === 2)!;
    const project = snapshot();
    spans.forEach((key, k) => { adopted(project)[key] = structuredClone(line.spanAdopted[k]!); });
    const sheets = reopen(project);
    for (const key of spans) {
      const row = sheets.beam.find((r) => r.key === key)!;
      expect(row.isAdopted).toBe(true);
      expect(row.verifications.some((v) => v.label === LABEL)).toBe(false);
    }
  });

  it('leaves a span with no adoption of its own on the line\'s bars, unflagged', () => {
    const project = snapshot();
    for (const key of spans) delete adopted(project)[key];
    const sheets = reopen(project);
    for (const key of spans) {
      const row = sheets.beam.find((r) => r.key === key)!;
      expect(row.verifications.some((v) => v.label === LABEL)).toBe(false);
    }
  });
});
