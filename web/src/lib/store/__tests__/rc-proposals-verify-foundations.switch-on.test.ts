/**
 * The same for a larger frame and a ribbed mat on soil springs. The frame's beams verify under
 * CIRSOC 201 and ACI 318 with chapter 18 too; its interior joints do not. The mat verifies whole
 * under CIRSOC 201 and ACI 318. Under the Eurocodes its ribs end 5 cm past the last spring, where
 * a hook has 11 to 14 cm to develop of the 28 to 54 its bar needs, so no section or concrete helps
 * most of them. Under TS 500 four ribs under the heaviest columns need more section or concrete.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { codesWith, refusalsUnder, solveExample } from './rc-proposals-verify';
import { buildSheetRows } from '../rc-sheets.svelte';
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

const JOINTS: Refusals = { 'rcSheets.v.seisJoint': [2, 3, 4, 2, 3, 4].map((k) => `column C${k}`) };
const FRAME_SEISMIC: Partial<Record<SheetCode, Refusals>> = { 'cirsoc201-2025': JOINTS, 'aci318-19': JOINTS };
const FRAME: Partial<Record<SheetCode, () => Refusals>> = {
  // Every beam is 65 cm deep, and the sheets do not carry the side bars TS 500 asks past 60 (#2745).
  'ts500-2000': () => ({ 'rcSheets.ts500.v.skin: no alternative': buildSheetRows().line.map((l) => `line ${l.name}`) }),
  'nbr6118-2023': () => ({ 'rcSheets.v.everyCombo': lines(12, 13, 19, 20) }),
  'ntc2018-concrete': () => ({
    'rcSheets.ec2.v.xd + rcSheets.v.flexNeg.end + rcSheets.v.flexNeg.start': lines(1, 2),
    'rcSheets.ec2.v.xd + rcSheets.v.flexNeg.end + rcSheets.v.flexNeg.span + rcSheets.v.flexNeg.start': lines(10, 11, 12),
  }),
};

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('the proposals of a frame and a mat verify, or declare their alternatives', () => {
  it.each([false, true])('rc-design-frame, seismic %s', async (seismic) => {
    await solveExample('rc-design-frame');
    for (const code of codesWith(seismic)) {
      const refused = await refusalsUnder(code, seismic);
      expect(refused, code).toEqual({ ...FRAME[code]?.(), ...(seismic ? FRAME_SEISMIC[code] : {}) });
    }
  }, 600_000);

  it('mat-foundation', async () => {
    await solveExample('mat-foundation');
    for (const [code, expected] of Object.entries(MAT)) expect(await refusalsUnder(code as SheetCode), code).toEqual(expected);
  }, 600_000);
});
