/** Solved buildings of the gallery to E.060 with chapter 21 on, under each lateral system. */
import { beforeAll, describe, expect, it } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { E060_SYSTEMS } from '../../rc-sheets/e060-seismic/rules';
import { patchSeismic } from '../seismic-design.svelte';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import type { SheetCode } from '../../rc-sheets/types';
import { refusalsUnder, solveExample } from './rc-proposals-verify';

beforeAll(async () => { await wasmSolver.initSolver(); });

const failing = async (code: SheetCode, seismic = false) => Object.values(await refusalsUnder(code, seismic)).flat();
type Rows = ReturnType<typeof buildSheetRows>;
const members = (rows: Rows) => [...rows.beam, ...rows.line, ...rows.column, ...rows.wall];
const labels = (rows: Rows) => new Set(members(rows).flatMap((r) => r.verifications.map((v) => v.label)));

describe('E.060 chapter 21 on solved buildings', () => {
  for (const id of ['3d-building', 'pro-rc-frame-area-loads', 'pro-concrete-wall-storehouse']) it(`${id}: every beam, line and wall verifies under the four systems, and every column a 6 % lap lets, citing E.060 alone`, async () => {
    await solveExample(id);
    for (const system of E060_SYSTEMS) {
      patchSeismic({ e060System: system });
      const special = system === 'frames' || system === 'dual2';
      expect([...new Set(await failing('e060-2009', true))], system).toEqual(id === '3d-building' && special ? ['column C2', 'column C8'] : []);
      const rows = buildSheetRows(), least = [...rows.beam, ...rows.line].flatMap((r) => r.verifications.filter((v) => v.label === 'rcSheets.e060.v.continuous'));
      if (id !== 'pro-concrete-wall-storehouse') expect(least.length).toBeGreaterThan(0);
      for (const r of rows.column.filter((x) => x.status === 'fail')) expect(r.verifications.filter((v) => !v.ok).map((v) => v.label), r.name).toEqual(['rcSheets.aci08.v.rhoSplice']);
      const clauses = members(buildSheetRows()).flatMap((r) => r.verifications.map((v) => v.clause ?? ''));
      expect(clauses.filter((x) => x.includes('§18.')), system).toEqual([]);
    }
  }, 300000);

  it('checks the joints of special frames alone (21.7), and leaves the other codes as they were', async () => {
    await solveExample('3d-building');
    const strip = (rows: Rows) => JSON.stringify(members(rows).map((r) => [r.name, r.proposed, r.verifications]));
    const other = async () => { setSheetCode('nsr10-c-2010'); await failing('nsr10-c-2010', true); return strip(buildSheetRows()); };
    patchSeismic({ e060System: 'frames' });
    const before = await other();
    const joints: Record<string, boolean> = {};
    for (const system of E060_SYSTEMS) {
      patchSeismic({ e060System: system });
      await failing('e060-2009', true);
      joints[system] = labels(buildSheetRows()).has('rcSheets.v.seisJoint');
    }
    expect(joints).toEqual({ frames: true, dual2: true, dual1: false, walls: false });
    expect(await other()).toBe(before);
  }, 300000);

  it('what fails is what fails without the chapter: spans of two depths in one line', async () => {
    await solveExample('rc-qa-diagnostic');
    const plain = (await failing('e060-2009')).filter((x) => x.startsWith('line'));
    for (const system of E060_SYSTEMS) {
      patchSeismic({ e060System: system });
      const bad = await failing('e060-2009', true), rows = buildSheetRows();
      expect(bad.filter((x) => x.startsWith('line')), system).toEqual(plain);
      const failed = [...rows.line, ...rows.column].flatMap((r) => r.verifications.filter((v) => !v.ok).map((v) => v.label));
      expect([...new Set(failed)].sort(), system).toEqual(['rcSheets.v.lineFit']);
    }
  }, 300000);
});
