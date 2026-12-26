import { beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { runGlobalSolve } from '../../engine/live-calc';
import { initSolver } from '../../engine/wasm-solver';
import { setWorkingCountry } from '../../store/working-country';
import { buildSheet, steelLeftOut } from '../../steel-sheets/sheet';
import { compactSnapshotForAi } from '../build-model';
import { placeGenerated } from '../generated-place';
import { outcomeFromToolCall } from '../capabilities/build-model';
import { roofParts } from '../capabilities/changes/roofs';

beforeAll(async () => { await initSolver(); }, 60_000);

const now = () => ({ ...(compactSnapshotForAi(modelStore.snapshot() as never) as object), analysisMode: '3d' });
/** A shed whose trusses are replaced by one solid-web beam each, and what the steel sheet says of those beams. */
async function sheetOf(data: object) {
  uiStore.analysisMode = 'pro';
  setWorkingCountry('US');
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
  const shed = outcomeFromToolCall('create_shed', { span_m: 24, bay_m: 6, frames: 3, clear_height_m: 7, columns: { kind: 'solid' }, interpretation: 'x' }, undefined, true);
  if (shed?.kind !== 'generated') throw new Error('no shed');
  placeGenerated(shed.spec, '2026-12-25T00:00:00Z');
  const o = outcomeFromToolCall('edit_model', { changes: [{ do: 'replace', what: 'member', where: { part: 'truss' }, data }], interpretation: 'x' }, now() as never, true);
  if (o?.kind !== 'snapshot') throw new Error('no edit');
  modelStore.restore(o.snapshot as never);
  expect(await runGlobalSolve()).toMatchObject({ ok: true });
  const { rafters } = roofParts(now() as never, true), sheet = buildSheet('aisc360-22');
  const members = sheet.groups.flatMap((g) => g.members).filter((m) => rafters.has(m.elementId));
  return { rafters, members };
}
const I = { shape: 'I', h: 0.7, b: 0.25, tw: 0.01, tf: 0.016 };

describe('the steel sheet on the beams that took the trusses\' place', () => {
  it.each([
    ['one rolled profile', { section: 'IPE 500' }],
    ['three rolled profiles in steps', { stepped: ['IPE 500', 'IPE 400', 'IPE 300'] }],
    ['welded plates in four steps', { taper: { steps: 4, stations: [{ at: 0, section: I }, { at: 1, h: 0.4 }] } }],
  ])('checks every piece of %s, held out of plane at the purlins and in its plane over the whole slope', async (_n, data) => {
    const { rafters, members } = await sheetOf(data);
    expect(members).toHaveLength(rafters.size);
    expect(members.filter((m) => m.ratio === null).map((m) => m.reasonKeys)).toEqual([]);
    const slope = Math.hypot(12, 2.4);
    for (const id of rafters) expect(modelStore.elements.get(id)!.bracing!.Lx).toBeCloseTo(slope, 1);
  }, 90_000);

  it('leaves out those of variable section', async () => {
    const { rafters, members } = await sheetOf({ taper: { stations: [{ at: 0, section: I }, { at: 1, h: 0.4 }] } });
    expect(members).toEqual([]);
    expect(steelLeftOut().filter((m) => rafters.has(m.elementId)).map((m) => m.reason)).toEqual(Array(rafters.size).fill('variable'));
  }, 90_000);
});
