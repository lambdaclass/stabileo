import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { CODES, solveExample } from './rc-proposals-verify';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { lineRowStatus } from '../../rc-sheets/beam-line';
import { barArea } from '../../rc-sheets/bars';

const MINIMA = ['rcSheets.v.minBottom', 'rcSheets.v.minTop'];

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('a beam line proposal meets the minimum steel its spans are checked against', () => {
  it('rc-qa-diagnostic: no line passes while one of its spans fails its minimum, in any code', async () => {
    await solveExample('rc-qa-diagnostic');
    for (const code of CODES) {
      setSheetCode(code);
      const rows = buildSheetRows();
      for (const l of rows.line) {
        const spans = rows.beam.filter((r) => r.demand.line?.group === l.group);
        const short = spans.flatMap((s) => s.verifications.filter((v) => MINIMA.includes(v.label) && !v.ok).map((v) => `${s.name} ${v.label} ${v.demand}/${v.capacity}`));
        expect(short, `${code} ${l.name}`).toEqual([]);
      }
    }
  }, 300000);

  it('rc-qa-diagnostic CIRSOC: V3 and V8 to V10 lay at least their spans\' minimum bottom steel and verify; V4 keeps its 2Ø16', async () => {
    await solveExample('rc-qa-diagnostic');
    setSheetCode('cirsoc201-2025');
    const rows = buildSheetRows();
    for (const name of ['V3', 'V8', 'V9', 'V10']) {
      const l = rows.line.find((x) => x.name === name)!, spans = rows.beam.filter((r) => r.demand.line?.group === l.group);
      expect(lineRowStatus(l, spans), name).toBe('ok');
      for (const s of spans) {
        const check = s.verifications.find((v) => v.label === 'rcSheets.v.minBottom')!;
        expect(check.ok, `${name} ${check.demand}/${check.capacity}`).toBe(true);
        expect(l.adopted.bottom.count * barArea(l.adopted.bottom.dia), name).toBeGreaterThanOrEqual(s.req.bySection.filter((x) => x.sign === 'pos').reduce((m, x) => Math.max(m, x.req), 0) - 1e-6);
      }
    }
    expect(rows.line.find((x) => x.name === 'V4')!.adopted.bottom).toEqual({ dia: 16, count: 2 });
  }, 300000);
});
