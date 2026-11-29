import { describe, expect, it } from 'vitest';
import { footingDemands, type FootingDemandInput, type FootingPier } from '../footing-demands';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { SheetCode } from '../types';
import type { FootingContext, FootingDemand } from '../footing-types';

const fmt = makeFmt('.');
const CODES: SheetCode[] = ['cirsoc201-2025', 'aci318-19'];
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], columnBars: { count: 4, dia: 16, tension: false } };
const reaction = (nodeId: number, fz: number) => ({ nodeId, fx: 0, fy: 0, fz, mx: 0, my: 0, mz: 0 });
const both = (fz: number) => [reaction(1, fz), reaction(2, fz)];

function input(over: Partial<FootingDemandInput> = {}): FootingDemandInput {
  return {
    supportNodes: [1, 2],
    nodes: new Map([[1, { x: 0, y: 0, z: 0 }], [2, { x: 5, y: 0, z: 0 }]]),
    footings: [],
    columnAt: (n) => ({ b: 0.4, h: 0.4, name: `C${n}` }),
    soilOf: () => ({ name: 'S', allowable: 200 }),
    sets: [{ name: 'U1', result: { reactions: both(900) } }, { name: 'U2', result: { reactions: both(800) } }],
    cases: [{ type: 'D', result: { reactions: both(400) } }, { type: 'L', result: { reactions: both(200) } }],
    ...over,
  };
}
const pier: FootingPier = { key: 'P1', name: 'M1', nodes: [1, 2], box: { x0: 0, y0: -0.1, x1: 5, y1: 0.1 }, area: 1, walls: ['w1'] };
const pierInput = (over: Partial<FootingDemandInput> = {}) => input({ supportNodes: [1, 2], columnAt: () => null, piers: [pier], ...over });
const byKey = (D: FootingDemand[], key: string) => D.find((d) => d.key === key)!;

const missing = (d: FootingDemand, code: SheetCode, demand: string) => {
  const r = rulesFor(code).footingRow(d, ctx, undefined, fmt);
  expect(r.status).toBe('fail');
  expect(r.verifications.find((v) => v.label === 'rcSheets.v.forcesMissing')).toMatchObject({ ok: false, demand });
};

describe.each(CODES)('a %s footing whose support lacks a reaction', (code) => {
  it.skip('known wrong result: #2670 under a column, a combination with no reaction at its node is named missing', () => {
    const d = byKey(footingDemands(input({ sets: [{ name: 'U1', result: { reactions: both(900) } }, { name: 'U2', result: { reactions: [reaction(2, 800)] } }] })), 'footing:n1');
    missing(d, code, 'U2');
  });
  it.skip('known wrong result: #2670 under a pier, a combination read at only one of its base nodes is named missing, not summed short', () => {
    const d = byKey(footingDemands(pierInput({ sets: [{ name: 'U1', result: { reactions: both(900) } }, { name: 'U2', result: { reactions: [reaction(1, 800)] } }] })), 'footing:P1');
    expect(d.combos.map((k) => k.combo)).toEqual(['U1']);
    missing(d, code, 'U2');
  });
  it('with every reaction present is read whole', () => {
    const D = footingDemands(input());
    const r = rulesFor(code).footingRow(byKey(D, 'footing:n1'), ctx, undefined, fmt);
    expect(r.verifications.filter((v) => v.label === 'rcSheets.v.forcesMissing' || v.label === 'rcSheets.v.noForceCombos')).toEqual([]);
    const p = byKey(footingDemands(pierInput()), 'footing:P1');
    expect(p.combos.map((k) => [k.combo, k.N])).toEqual([['U1', 1800], ['U2', 1600]]);
    expect(p.service!.N).toBe(1200);
  });
});

describe('the service load of a footing whose support lacks a gravity reaction', () => {
  it.skip('known wrong result: #2670 under a column is unavailable, not the live load alone', () => {
    const d = byKey(footingDemands(input({ cases: [{ type: 'D', result: { reactions: [reaction(2, 400)] } }, { type: 'L', result: { reactions: both(200) } }] })), 'footing:n1');
    expect(d.service).toBeNull();
    expect(d.permanent).toBeUndefined();
    expect(rulesFor('cirsoc201-2025').footingRow(d, ctx, undefined, fmt).verifications.find((v) => v.label === 'rcSheets.v.footNoService')).toMatchObject({ ok: false });
  });
  it.skip('known wrong result: #2670 under a pier is unavailable when one base node lacks a gravity case', () => {
    const d = byKey(footingDemands(pierInput({ cases: [{ type: 'D', result: { reactions: [reaction(1, 400)] } }, { type: 'L', result: { reactions: both(200) } }] })), 'footing:P1');
    expect(d.service).toBeNull();
    expect(d.permanent).toBeUndefined();
  });
  it('with every gravity case at every node is their sum', () => {
    expect(byKey(footingDemands(input()), 'footing:n1')).toMatchObject({ service: { N: 600 }, permanent: 400 });
  });
});
