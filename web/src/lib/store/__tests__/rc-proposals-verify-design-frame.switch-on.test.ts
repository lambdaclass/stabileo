/**
 * The same for a larger frame. Its beams verify under CIRSOC 201 and ACI 318 with chapter 18 too;
 * its interior joints do not.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { codesWith, refusalsUnder, solveExample } from './rc-proposals-verify';
import { buildSheetRows } from '../rc-sheets.svelte';
import type { SheetCode } from '../../rc-sheets/types';

type Refusals = Record<string, string[]>;
const lines = (...n: number[]) => n.map((k) => `line V${k}`);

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

describe('the proposals of a larger frame verify, or declare their alternatives', () => {
  const cases = [false, true].flatMap((seismic) => codesWith(seismic).map((code) => ({ code, seismic })));
  it.each(cases)('rc-design-frame, $code, seismic $seismic', async ({ code, seismic }) => {
    await solveExample('rc-design-frame');
    const refused = await refusalsUnder(code, seismic);
    expect(refused).toEqual({ ...FRAME[code]?.(), ...(seismic ? FRAME_SEISMIC[code] : {}) });
  }, 600_000);
});
