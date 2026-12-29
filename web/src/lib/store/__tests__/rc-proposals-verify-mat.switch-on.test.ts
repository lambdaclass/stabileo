/**
 * The same for a ribbed mat on soil springs, which verifies whole under CIRSOC 201 and ACI 318.
 * Under the Eurocodes its ribs end 5 cm past the last spring, where a hook has 11 to 14 cm to
 * develop of the 28 to 54 its bar needs, so no section or concrete helps most of them. Under
 * TS 500 four ribs under the heaviest columns need more section or concrete.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { refusalsUnder, solveExample } from './rc-proposals-verify';
import type { SheetCode } from '../../rc-sheets/types';

type Refusals = Record<string, string[]>;
const lines = (...n: number[]) => n.map((k) => `line V${k}`);

const HOOKS = 'rcSheets.v.lineEnvelope + rcSheets.v.lineHooks', SHORT = `${HOOKS} + rcSheets.v.lineMinimum`;
const MAT: Partial<Record<SheetCode, Refusals>> = {
  'cirsoc201-2025': {},
  'aci318-19': {},
  'en1992-1-1': { [`${SHORT}: no alternative`]: lines(1, 2, 5, 8, 12, 14, 17), [`${HOOKS}: no alternative`]: lines(4, 9), [SHORT]: lines(11, 15), [HOOKS]: lines(13) },
  'bs-en1992-1-1': { [`${SHORT}: no alternative`]: lines(1, 2, 5, 8, 9, 12, 14, 17), [`${HOOKS}: no alternative`]: lines(4), [SHORT]: lines(11, 15), [HOOKS]: lines(13) },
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
