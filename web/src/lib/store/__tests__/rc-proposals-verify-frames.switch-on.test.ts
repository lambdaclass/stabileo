/**
 * Every proposal of the reinforcement sheets verifies, or says exactly why not: small framed
 * examples of the gallery, in every code, with and without its seismic detailing. A row that does
 * not verify needs an input the model lacks, or has no reinforcement with its section and concrete
 * and offers what it would verify with; the few with nothing to offer are named as such.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { CODES, lines, refusalsUnder, solveExample, steppedRefusals, type Refusals } from './rc-proposals-verify';
import { buildSheetRows, setAdopted, setSheetCode } from '../rc-sheets.svelte';
import { lineResizeHint } from '../rc-sheets-resize';
import { concreteFacts, concreteReviewSteps } from '../../review/concrete-review';
import { reviewFacts } from '../../ai/flow/next-step';
import type { SheetCode } from '../../rc-sheets/types';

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

/** Its 35 × 35 cm columns carry chapter 21's strong column only with more steel than E.060 10.9.1 leaves room for at the laps. */
const STRONG_COLUMN: Refusals = { 'rcSheets.aci08.v.rhoSplice': ['column C2', 'column C8', 'column C2', 'column C8'] };

const stepped = (code: SheetCode, seismic: boolean): Refusals => ({
  ...steppedRefusals(code),
  // The joints of these columns hold less than their beams' overstrength asks (§18.8.4).
  ...(seismic && ['cirsoc201-2025', 'aci318-19'].includes(code) ? { 'rcSheets.v.seisJoint': ['column C2', 'column C3', 'column C2', 'column C5'] } : {}),
});

const EXPECTED: Record<string, (code: SheetCode, seismic: boolean) => Refusals> = {
  'rc-qa-diagnostic': stepped,
  '3d-building': (code, seismic) => (seismic && code === 'e060-2009' ? STRONG_COLUMN : {}),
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
      for (const code of CODES) expect(await refusalsUnder(code, seismic), code).toEqual(expected(code, seismic));
    }, 600_000);
  }
});

it('the review of a frame with beams left unread does not say its concrete verifies', async () => {
  await solveExample('pro-rc-frame-area-loads');
  setSheetCode('en1992-1-1');
  const rows = buildSheetRows();
  expect(concreteFacts(rows)).toMatchObject({ verify: 47, fail: 0, notVerified: 40 });
  const steps = concreteReviewSteps(rows);
  let step = steps.next();
  while (!step.done) step = steps.next();
  const items = step.value, keys = items.map((i) => i.key);
  expect(keys).toContain('concrete-unread-needsRoofService');
  expect(keys).toContain('concrete-coverage');
  expect(keys).not.toContain('concrete-ok');
  expect(reviewFacts({ items, steelKg: null, planAreaM2: null }).partial).toBe(true);
  for (const l of rows.line) expect(lineResizeHint(rows.beam.filter((r) => r.demand.line?.group === l.group)), l.name).toBeNull();

  const base = rows.footing.find((r) => r.name === 'C5')!;
  setAdopted(base.key, { ...base.adopted, B: 1, L: 1 });
  const small = buildSheetRows(), again = concreteReviewSteps(small);
  expect(small.footing.find((r) => r.name === 'C5')).toMatchObject({ status: 'none', verifications: expect.arrayContaining([expect.objectContaining({ label: 'rcSheets.v.footBearing', ok: false })]) });
  expect(concreteFacts(small)).toMatchObject({ verify: 47, fail: 1, notVerified: 39 });
  for (step = again.next(); !step.done;) step = again.next();
  expect(reviewFacts({ items: step.value, steelKg: null, planAreaM2: null })).toMatchObject({ toFix: 1, fails: true, partial: true });
}, 600_000);
