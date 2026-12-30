import { beforeAll, describe, expect, it } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import type { SheetCode } from '../../rc-sheets/types';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { solveExample } from './rc-proposals-verify';

const CODES: SheetCode[] = ['en1992-1-1', 'nbr6118-2023', 'is456-2000'];

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('the beams proposed for the gallery keep their cracks within the limit of each code', () => {
  it.each([['rc-design-frame', 200], ['mat-foundation', 100]] as const)('%s', async (example, least) => {
    await solveExample(example);
    for (const code of CODES) {
      setSheetCode(code);
      const beams = buildSheetRows().beam;
      expect(beams.length, code).toBeGreaterThan(least);
      expect(beams.filter((b) => b.wide?.length).map((b) => b.name), `${example} ${code}: cracks`).toEqual([]);
      if (code === 'en1992-1-1') expect(beams.filter((b) => b.status === 'fail').map((b) => b.name), `${example} ${code}`).toEqual([]);
    }
  }, 240_000);
});
