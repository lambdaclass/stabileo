import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { modelStore, resultsStore } from '..';
import { buildSheetRows } from '../rc-sheets.svelte';
import { solvedExample } from './rc-rebar-3d-fixture';
import { currentFootingDemands, setFootingSizing, writableFooting, writeFootingToModel } from '../rc-sheets-footings';

beforeAll(async () => { await wasmSolver.initSolver(); });
const rows = () => buildSheetRows().footing;
const footing = () => [...modelStore.model.footings.values()][0]!;

describe('a pile cap the model holds', () => {
  beforeEach(async () => { await solvedExample('pro-pile-cap-four'); });

  it('is designed on its own piles and its own soil, and verifies', () => {
    const [r, ...rest] = rows();
    expect(rest).toEqual([]);
    expect(r!.status).toBe('ok');
    expect(r!.verifications.filter((v) => !v.ok)).toEqual([]);
    expect([r!.B, r!.L, r!.h]).toEqual([3.6, 3.6, 1.3]);
    expect(r!.adopted.piles!.at).toEqual([[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]]);
    const D = 0.6, shaft = Math.PI * D * (5.8 * 30 + 9.2 * 60), tip = (Math.PI * D * D) / 4 * 3000;
    expect(r!.cap!.capacity).toBeCloseTo(shaft + tip, 6);
    const column = 0.36 * 6 * modelStore.materials.values().next().value!.rho, weight = 25 * 3.6 * 3.6 * 1.3;
    expect(r!.cap!.group.service).toBeCloseTo(1800 + 900 + column + weight, 2);
  });

  it('keeps the model\'s size exactly when only its bars are asked for, and says so when they do not anchor', () => {
    modelStore.updateFooting(footing().id, { B: 3, L: 3 });
    setFootingSizing('reinforce');
    const r = rows()[0]!;
    expect([r.B, r.L, r.h]).toEqual([3, 3, 1.3]);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual(['rcSheets.v.footAnchorX', 'rcSheets.v.footAnchorY']);
    setFootingSizing('minimum');
    const grown = rows()[0]!;
    expect(grown.status).toBe('ok');
    expect(grown.B).toBeGreaterThan(3);
    expect(grown.h).toBeGreaterThanOrEqual(1.3);
  });

  it('never goes under the piles the model holds, and adds some where they do not carry the load', () => {
    modelStore.updateFooting(footing().id, { piles: { count: 4, diameter: 0.4, length: 8, spacing: 1.2 } });
    const r = rows()[0]!;
    expect(r.adopted.piles!.at.length).toBeGreaterThan(4);
    expect(r.adopted.piles).toMatchObject({ diameter: 0.4, length: 8 });
    expect(r.B).toBeGreaterThanOrEqual(3.6);
  });

  it('names the pile\'s missing capacity where neither the soil nor the project states it', () => {
    const geo = modelStore.model.geotechnical!;
    modelStore.model.geotechnical = { ...geo, profiles: geo.profiles.map((p) => ({ ...p, strata: [] })) };
    const r = rows()[0]!;
    expect(r.status).toBe('none');
    expect(r.verifications.map((v) => v.label)).toEqual(['rcSheets.v.pileInput']);
  });

  it('is written back and read again as the same cap', () => {
    const r = rows()[0]!;
    expect(writableFooting(r)).toBe(true);
    writeFootingToModel(r);
    expect(footing()).toMatchObject({ kind: 'pileCap', B: 3.6, L: 3.6, thickness: 1.3, piles: { count: 4, diameter: 0.6, length: 15 } });
    expect(footing().piles!.spacing).toBeCloseTo(1.8, 9);
    expect(rows()[0]!.adopted.piles!.at).toEqual(r.adopted.piles!.at);
  });

  it('is the only foundation just while no other support stands beside it, with a column on it or without', () => {
    expect(currentFootingDemands([]).map((d) => d.lone)).toEqual([true]);
    const wall = modelStore.addNode(6, 0, 0);
    modelStore.addSupport(wall, 'fixed3d');
    const after = currentFootingDemands([]);
    expect(after).toHaveLength(1);
    expect(after[0]!.lone).toBeUndefined();
  });

  it('is not written to the model with piles the model would lay elsewhere', () => {
    const r = rows()[0]!, before = JSON.stringify(footing());
    const odd = { ...r, adopted: { ...r.adopted, piles: { ...r.adopted.piles!, at: [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.2, 0.9]] as Array<[number, number]> } } };
    expect(writableFooting(odd)).toBe(false);
    expect(() => writeFootingToModel(odd)).toThrow();
    expect(JSON.stringify(footing())).toBe(before);
  });
});

describe.each(['pro-footings-isolated', 'pro-footings-strap-combined'])('%s', (id) => {
  it('verifies every footing the model holds', async () => {
    await solvedExample(id);
    const list = rows();
    expect(list.length).toBeGreaterThan(0);
    expect(list.filter((r) => r.status !== 'ok').map((r) => r.name)).toEqual([]);
    const held = new Set(list.flatMap((r) => [r.demand, ...(r.demand.carried ? [r.demand.carried] : [])]).flatMap((d) => (d.footing ? [d.footing.id] : [])));
    expect(held.size).toBe(modelStore.model.footings.size);
    expect(resultsStore.results3D).not.toBeNull();
  });
});
