/** The same for a ribbed mat on soil springs. */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { MAT, refusalsUnder, solveExample } from './rc-proposals-verify';

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('the proposals of a mat verify, or declare their alternatives', () => {
  it.each(['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'bs-en1992-1-1', 'ce2021-concrete', 'ntc2018-concrete', 'ts500-2000', 'nbr6118-2023'] as const)('mat-foundation, %s', async (code) => {
    await solveExample('mat-foundation');
    expect(await refusalsUnder(code)).toEqual(MAT[code] ?? {});
  }, 600_000);
});
