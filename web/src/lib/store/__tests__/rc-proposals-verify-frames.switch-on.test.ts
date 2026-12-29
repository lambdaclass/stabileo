/**
 * Every proposal of the reinforcement sheets verifies, or says exactly why not: small framed
 * examples of the gallery, in every code, with and without its seismic detailing. A row that does
 * not verify needs an input the model lacks, or has no reinforcement with its section and concrete
 * and offers what it would verify with; the few with nothing to offer are named as such.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { codesWith, refusalsUnder, solveExample } from './rc-proposals-verify';
import { buildSheetRows } from '../rc-sheets.svelte';
import type { SheetCode } from '../../rc-sheets/types';

type Refusals = Record<string, string[]>;
const lines = (...n: number[]) => n.map((k) => `line V${k}`);

const CAP_TIE: Refusals = { 'rcSheets.u.capTie': ['footing M1', 'footing M2'] };
const STOREHOUSE: Partial<Record<SheetCode, Refusals>> = {
  'cirsoc201-2025': CAP_TIE,
  'aci318-19': CAP_TIE,
  // 24 m of wall 20 cm thick: past the 70 thicknesses of the NTC's table 6.5.3.1.
  'ntc-concreto-2023': { 'rcSheets.aci08.v.wallProportion': ['wall M1', 'wall M2'] },
};

const ALL = lines(...Array.from({ length: 28 }, (_, k) => k + 1));
const CRACK_UNREAD: Refusals = { 'rcSheets.ec2.v.crackNoService: rcSheets.status.needsRoofService': ALL };
/** Its roof live load is in no service combination: a code that has to read the service state cannot. */
const AREA_LOADS: Partial<Record<SheetCode, Refusals>> = {
  'en1992-1-1': CRACK_UNREAD,
  'bs-en1992-1-1': CRACK_UNREAD,
  'ce2021-concrete': CRACK_UNREAD,
  'ntc2018-concrete': CRACK_UNREAD,
  'ts500-2000': { 'rcSheets.ts500.u.deflectionRoofService: rcSheets.status.needsRoofService': ALL },
  'nbr6118-2023': { 'rcSheets.v.deflectionRoofService: rcSheets.status.needsRoofService': ALL },
};

const FIT = 'rcSheets.v.lineFit', CRACK_FIT = 'rcSheets.ec2.v.crack + rcSheets.v.lineFit';
const CUTOFF_FIT = 'rcSheets.ec2.v.crack + rcSheets.s.lineCutoff + rcSheets.v.lineFit';
const CENTRAL = { [FIT]: lines(1), [CRACK_FIT]: lines(2, 6, 7) };
const NATIONAL = { [FIT]: lines(1, 2), [CRACK_FIT]: lines(6), [CUTOFF_FIT]: lines(7) };
/**
 * Its lines of a 50 cm span and a 60 cm one: straight bars do not run through the step of the
 * soffit. One depth along the line verifies, except under TS 500, where 65 cm asks for the side
 * bars the sheets do not carry yet (#2745).
 */
const STEPPED: Partial<Record<SheetCode, Refusals>> = {
  'en1992-1-1': CENTRAL,
  'ce2021-concrete': CENTRAL,
  'bs-en1992-1-1': NATIONAL,
  'ntc2018-concrete': NATIONAL,
  'ts500-2000': { [`${FIT}: no alternative`]: lines(1, 2, 6, 7) },
};
const stepped = (code: SheetCode, seismic: boolean): Refusals => ({
  ...(STEPPED[code] ?? { [FIT]: lines(1, 2, 6, 7) }),
  // The joints of these columns hold less than their beams' overstrength asks (§18.8.4).
  ...(seismic && ['cirsoc201-2025', 'aci318-19'].includes(code) ? { 'rcSheets.v.seisJoint': ['column C2', 'column C3', 'column C2', 'column C5'] } : {}),
});

const EXPECTED: Record<string, (code: SheetCode, seismic: boolean) => Refusals> = {
  'rc-qa-diagnostic': stepped,
  '3d-building': () => ({}),
  'pro-rc-frame-area-loads': (code) => AREA_LOADS[code] ?? {},
  'pro-concrete-wall-storehouse': (code) => STOREHOUSE[code] ?? {},
};

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('the proposals of framed examples verify in every code, or say why not', () => {
  for (const [id, expected] of Object.entries(EXPECTED)) for (const seismic of [false, true]) {
    it(`${id}${seismic ? ', seismic' : ''}`, async () => {
      await solveExample(id);
      if (id === 'rc-qa-diagnostic') {
        const depths = new Map<string, Set<number>>();
        for (const r of buildSheetRows().beam) depths.set(r.demand.line!.lineName, (depths.get(r.demand.line!.lineName) ?? new Set()).add(r.demand.h));
        expect([...depths].filter(([, h]) => h.size > 1).map(([name]) => name).sort()).toEqual(['V1', 'V2', 'V6', 'V7']);
      }
      for (const code of codesWith(seismic)) expect(await refusalsUnder(code, seismic), code).toEqual(expected(code, seismic));
    }, 600_000);
  }
});
