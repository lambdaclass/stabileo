/**
 * The same for a larger frame and a ribbed mat on soil springs: the frame's proposals verify in
 * every code, its beams under chapter 18 too (its columns there are another round's). The mat's two
 * central ribs, under its heaviest column, are 50 × 60: under CIRSOC 201 and ACI 318 every line
 * verifies; under the Eurocodes one of them, V13, needs more than that section and concrete give,
 * and says so with the section or concrete that would. Under TS 500 three more ribs, whose soil bends
 * them the other way, are laid out by their line with more steel than the code's 2 % allows: they
 * too say so, and are what is left to the lines over interior supports.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { CODES, failingUnder, solveExample } from './rc-proposals-verify';

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('the proposals of a frame and a mat verify, or declare their alternatives', () => {
  it('rc-design-frame', async () => {
    await solveExample('rc-design-frame');
    for (const code of CODES) expect(failingUnder(code), code).toEqual([]);
    for (const code of CODES) expect(failingUnder(code, true).filter((r) => !r.startsWith('column')), `${code} seismic`).toEqual([]);
  }, 300000);

  it('mat-foundation', async () => {
    await solveExample('mat-foundation');
    for (const code of ['cirsoc201-2025', 'aci318-19'] as const) expect(failingUnder(code), code).toEqual([]);
    for (const code of ['en1992-1-1', 'bs-en1992-1-1'] as const) expect(failingUnder(code), code).toEqual(['line V13']);
    expect(failingUnder('ts500-2000')).toEqual(['line V3', 'line V4', 'line V6', 'line V13', 'line V14']);
  }, 600000);
});
