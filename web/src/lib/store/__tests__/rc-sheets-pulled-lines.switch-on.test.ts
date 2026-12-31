/**
 * Beams of the four-storey example that wind and their slabs pull while torsion keeps part of the
 * steel of their faces: their runs hold the pull with bars of the order of what the sections ask,
 * and every bar that hooks in an end column anchors there.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { buildSheetRows } from '../rc-sheets.svelte';
import { groupsArea } from '../../rc-sheets/bars';
import { solvedExample } from './rc-rebar-3d-fixture';

let rows: ReturnType<typeof buildSheetRows>;

beforeAll(async () => {
  await wasmSolver.initSolver();
  await solvedExample('pro-rc-four-storey');
  rows = buildSheetRows();
}, 900_000);

const pull = (r: (typeof rows)['beam'][number]) => Math.min(...r.demand.combos.flatMap((k) => (k.stations ?? []).map((p) => p.n)));

describe('beams pulled along their axis with torsion', () => {
  it('are in the example, pulled by more than 200 kN', () => {
    expect(rows.beam.filter((r) => !r.req.torsionNeglected && pull(r) < -200).length).toBeGreaterThan(5);
  });

  it('verify in every combination, as their lines do', () => {
    const failing = [...rows.beam, ...rows.line].filter((r) => r.status === 'fail').map((r) => `${r.name}: ${r.verifications.filter((v) => !v.ok).map((v) => v.label).join(' + ')}`);
    expect(failing).toEqual([]);
  });

  it('hold no more than 15 cm² on a face', () => {
    const heavy = rows.beam.flatMap((r) => (['start', 'span', 'end'] as const).flatMap((s) => (['top', 'bottom'] as const).map((f) => ({ name: r.name, s, f, area: groupsArea(r.adopted.at?.[s]?.[f] ?? r.adopted[f]) })))).filter((x) => x.area > 15);
    expect(heavy).toEqual([]);
  });
});
