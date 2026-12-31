/** A solved building of the gallery to CIRSOC 201 with INPRES-CIRSOC 103 Parte II, under both editions and ductilities. */
import { beforeAll, describe, expect, it } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { DEFAULT_103, DUCTILITIES_103, EDITIONS_103 } from '../../codes/inpres103/basis';
import type { SheetCode } from '../../rc-sheets/types';
import { designData } from '../design-data';
import { historyStore } from '../history.svelte';
import { setSeismicBasis } from '../inpres103-settings';
import { patchSeismic, seismicSettings } from '../seismic-design.svelte';
import { buildSheetRows, setRcOption, setSheetCode } from '../rc-sheets.svelte';
import { alternatives } from '../rc-sheets-resize';
import { refusalsUnder, solveExample } from './rc-proposals-verify';

type Rows = ReturnType<typeof buildSheetRows>;
const members = (rows: Rows) => [...rows.beam, ...rows.line, ...rows.column];
const told = (rows: Rows) => JSON.stringify(members(rows).map((r) => [r.name, r.verifications]));
const fails = (r: { verifications: Rows['beam'][number]['verifications'] }) => r.verifications.filter((v) => !v.ok).map((v) => v.label);
const TOO_SMALL = ['rcSheets.inpres.v.columnMoment', 'rcSheets.inpres.v.leastHoops', 'rcSheets.inpres.v.middle'];

beforeAll(async () => {
  await wasmSolver.initSolver();
  await solveExample('3d-building');
}, 60000);

describe('INPRES-CIRSOC 103 Parte II on a solved building', () => {
  for (const edition of EDITIONS_103) for (const ductility of DUCTILITIES_103) it(`${edition}, ${ductility}: every beam verifies, and every 35 cm column too small for what its beams bring is offered one that is not`, async () => {
    patchSeismic({ inpres103: { ...DEFAULT_103, edition, ductility } });
    const refused = await refusalsUnder('cirsoc201-2025', true), rows = buildSheetRows();
    expect([...rows.beam, ...rows.line].flatMap(fails)).toEqual([]);
    expect(Object.keys(refused).filter((k) => /: /.test(k))).toEqual([]);
    const failing = rows.column.filter((r) => r.status === 'fail');
    expect(new Set(failing.map((r) => r.name))).toEqual(new Set(edition === '2021' ? ['C2', 'C5', 'C8'] : rows.column.map((r) => r.name)));
    for (const r of failing) {
      expect(fails(r).filter((x) => !TOO_SMALL.includes(x)), r.name).toEqual([]);
      // Under the roof, limited ductility takes no Rm off the moment of a column with little axial force (7.3.3.1.2).
      const to = ductility === 'limited' && r.level === 'N4' && ['C2', 'C5', 'C8'].includes(r.name) ? 0.45 : 0.4;
      expect(alternatives(r), r.name).toContainEqual({ kind: 'section', what: 'column', from: [0.35, 0.35], to: [to, to] });
    }
    expect(members(rows).flatMap((r) => r.verifications.map((v) => v.clause ?? '')).filter((x) => x.includes('§18.'))).toEqual([]);
    expect(rows.column.every((r) => r.verifications.some((v) => v.label.startsWith('rcSheets.inpres.v.')))).toBe(true);
    expect(told(buildSheetRows())).toBe(told(rows));
  }, 60000);

  it('leaves the rows of the other codes, and of chapter 18 where it is chosen, as they were', async () => {
    const under = async (code: SheetCode) => { await refusalsUnder(code, true); return told(buildSheetRows()); };
    setSeismicBasis('aci');
    const before = [await under('aci318-19'), await under('cirsoc201-2025')];
    expect(before[1]).toContain('§18.');
    setSeismicBasis('2021');
    expect(await under('aci318-19')).toBe(before[0]);
    expect(await under('cirsoc201-2025')).not.toBe(before[1]);
    setSeismicBasis('aci');
    expect(await under('cirsoc201-2025')).toBe(before[1]);
  }, 60000);

  it('starts a project under it in one step to undo', () => {
    setSheetCode('cirsoc201-2025');
    setRcOption('seismic', false); patchSeismic({ inpres103: undefined }); historyStore.clear();
    setRcOption('seismic', true);
    expect(seismicSettings().inpres103).toEqual(DEFAULT_103);
    historyStore.undo();
    expect([designData().designOptions?.seismic ?? false, seismicSettings().inpres103]).toEqual([false, undefined]);
  });
});
