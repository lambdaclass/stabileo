/**
 * Every proposal of the reinforcement sheets verifies, or says that with its section and concrete
 * it has no reinforcement and offers what it would verify with: small framed examples of the
 * gallery, in the five codes, with and without chapter 18.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { CODES, failingUnder, solveExample } from './rc-proposals-verify';
import { buildSheetRows } from '../rc-sheets.svelte';
import type { SheetCode } from '../../rc-sheets/types';

const PILE_CAPS_DESIGNED: SheetCode[] = ['cirsoc201-2025', 'aci318-19'];
const CAP_TIE_ONLY = ['footing M1', 'footing M2'];
/** Their 35 × 35 cm carry chapter 21's strong column only with more steel than E.060 10.9.1 leaves room for at the laps. */
const SPLICE_SHORT = ['column C2', 'column C8', 'column C2', 'column C8'];
/** 24 m of wall 20 cm thick: past the 70 thicknesses of the NTC's table 6.5.3.1. */
const TOO_LONG_FOR_NTC = ['wall M1', 'wall M2'];

function failingLabels(name: string): string[] {
  const row = buildSheetRows().footing.find((r) => r.name === name)!;
  return row.verifications.filter((v) => !v.ok).map((v) => v.label);
}

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('the proposals of framed examples verify in every code', () => {
  for (const id of ['rc-qa-diagnostic', '3d-building', 'pro-rc-frame-area-loads', 'pro-concrete-wall-storehouse']) {
    it(id, async () => {
      await solveExample(id);
      for (const code of CODES) {
        const capTie = id === 'pro-concrete-wall-storehouse' && PILE_CAPS_DESIGNED.includes(code);
        expect(failingUnder(code), code).toEqual(capTie ? CAP_TIE_ONLY : id === 'pro-concrete-wall-storehouse' && code === 'ntc-concreto-2023' ? TOO_LONG_FOR_NTC : []);
        if (capTie) for (const name of ['M1', 'M2']) expect(failingLabels(name), `${code} ${name}`).toEqual(['rcSheets.u.capTie']);
      }
      if (id !== 'pro-concrete-wall-storehouse') for (const code of CODES) {
        const short = id === '3d-building' && code === 'e060-2009';
        expect(failingUnder(code, true), `${code} seismic`).toEqual(short ? SPLICE_SHORT : []);
        if (short) for (const c of buildSheetRows().column.filter((r) => r.status === 'fail')) expect(c.verifications.filter((v) => !v.ok).map((v) => v.label), c.name).toEqual(['rcSheets.aci08.v.rhoSplice']);
      }
    }, 300000);
  }
});
