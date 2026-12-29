import { beforeAll, expect, it } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { solveExample } from '../../store/__tests__/rc-proposals-verify';
import { buildSheetRows, setSheetCode } from '../../store/rc-sheets.svelte';
import { SHEET_CODE_LIST } from '../types';

beforeAll(async () => { await wasmSolver.initSolver(); });

it('no code cuts a span bar inside the support it reaches: it runs into it', async () => {
  await solveExample('3d-building');
  for (const code of SHEET_CODE_LIST) {
    setSheetCode(code);
    const lines = buildSheetRows().line;
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) {
      let x = 0;
      const faces = l.supportWidths.map((w, j) => { const at = x; x += l.spans[j]?.length ?? 0; return [at - w / 2, at + w / 2] as const; });
      const inside = l.cutoffs.filter((c) => c.face === 'bottom' && faces.some(([lo, hi]) => c.x > lo + 1e-6 && c.x < hi - 1e-6));
      expect(inside, `${code} ${l.name}`).toEqual([]);
      expect(l.cutoffs.filter((c) => c.legality === 'illegal'), `${code} ${l.name}`).toEqual([]);
    }
  }
}, 300_000);
