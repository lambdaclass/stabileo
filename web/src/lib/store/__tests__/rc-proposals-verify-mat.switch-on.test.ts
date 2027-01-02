/**
 * The same for a ribbed mat on soil springs, which verifies whole under CIRSOC 201 and ACI 318.
 * Under the Eurocodes the rib under the heaviest columns needs more section or concrete. Under
 * TS 500 four ribs under the heaviest columns need more section or concrete.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { lines, refusalsUnder, solveExample, type Refusals } from './rc-proposals-verify';
import type { SheetCode } from '../../rc-sheets/types';

const DEEPER = 'rcSheets.ec2.v.xd + rcSheets.v.flexPos.end + rcSheets.v.flexPos.span + rcSheets.v.flexPos.start + rcSheets.v.lineEnvelope';
const MAT: Partial<Record<SheetCode, Refusals>> = {
  'cirsoc201-2025': {},
  'aci318-19': {},
  'en1992-1-1': { [DEEPER]: lines(13) },
  'bs-en1992-1-1': { 'rcSheets.v.lineEnvelope': lines(13) },
  'ts500-2000': {
    'rcSheets.ts500.u.al + rcSheets.ts500.v.rhoBal + rcSheets.ts500.v.rhoMax + rcSheets.v.everyCombo': lines(3),
    'rcSheets.v.lineEnvelope': lines(4, 13),
    'rcSheets.ts500.v.rhoBal + rcSheets.ts500.v.rhoMax': lines(6),
  },
};

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('the proposals of a mat verify, or declare their alternatives', () => {
  it.each(Object.entries(MAT))('mat-foundation, %s', async (code, expected) => {
    await solveExample('mat-foundation');
    expect(await refusalsUnder(code as SheetCode)).toEqual(expected);
  }, 600_000);
});
