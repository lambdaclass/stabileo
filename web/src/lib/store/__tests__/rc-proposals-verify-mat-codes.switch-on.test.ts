/** The same mat under IS 456, TCVN 5574 and the codes on ACI 318-08. */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { MAT, refusalsUnder, solveExample } from './rc-proposals-verify';

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('the proposals of a mat verify, or declare their alternatives', () => {
  it.each(['is456-2000', 'nsr10-c-2010', 'ds60-2011', 'e060-2009', 'ntc-concreto-2023', 'bnbc2020-concrete', 'sni2847-2019', 'tcvn5574-2018'] as const)('mat-foundation, %s', async (code) => {
    await solveExample('mat-foundation');
    expect(await refusalsUnder(code)).toEqual(MAT[code] ?? {});
  }, 600_000);
});
