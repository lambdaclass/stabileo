import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { FootingAction, FootingContext, FootingDemand } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };

const gravity: FootingAction = { combo: '1.2D+1.6L', N: 700, Mx: 0, My: 0, Vx: 0, Vy: 0, dead: { least: 1.2, most: 1.2 } };
const pull = (N: number, least?: number): FootingAction => ({ combo: '0.6D+W', N, Mx: 0, My: 0, Vx: 0, Vy: 0, ...(least !== undefined ? { dead: { least, most: least } } : {}) });
const column = (name: string, x: number, up: FootingAction | null): FootingDemand => ({
  key: `footing:${name}`, name, nodeId: x + 1, at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 },
  service: { combo: 'D + L', N: 500, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: up ? [gravity, up] : [gravity], soil: { name: 'S', allowable: 200 },
});
const upliftLine = (r: { verifications: { label: string; ok: boolean; capacity?: string }[] }) => r.verifications.filter((v) => v.label === 'rcSheets.v.footUplift');

describe('a spread footing pulled up is held by its weight at the combination\'s own dead-load factor', () => {
  const adopted = footingRow(column('C1', 0, null), ctx, undefined, fmt)!.adopted;
  const row = (up: FootingAction) => footingRow(column('C1', 0, up), ctx, adopted, fmt)!;
  const G = Number(upliftLine(row(pull(-1)))[0]!.capacity!.split('= ')[1]!.split(' ')[0]) / 0.9;

  it.skip('known wrong result: #2670 a pull between 0,6 G and 0,9 G under 0,6D fails', () => {
    const r = row(pull(-0.75 * G, 0.6));
    expect(upliftLine(r)).toMatchObject([{ ok: false }]);
    expect(r.status).toBe('fail');
  });

  it.skip('known wrong result: #2670 just under 0,6 G under 0,6D holds, just over fails', () => {
    expect(upliftLine(row(pull(-0.6 * G + 1, 0.6)))).toMatchObject([{ ok: true }]);
    expect(upliftLine(row(pull(-0.6 * G - 1, 0.6)))).toMatchObject([{ ok: false }]);
  });

  it('the same pull under 0,9D holds, and a combination with no factors keeps 0,9', () => {
    expect(upliftLine(row(pull(-0.75 * G, 0.9)))).toMatchObject([{ ok: true }]);
    expect(upliftLine(row(pull(-0.75 * G)))).toMatchObject([{ ok: true }]);
  });
});

describe('a combined footing pulled up reads the same factor', () => {
  const pair = (up: FootingAction | null) => ({ ...column('C1', 0, up), carried: column('C2', 2, up ? { ...up, N: 0 } : null) });
  const adopted = footingRow(pair(null), ctx, undefined, fmt)!.adopted;
  const row = (up: FootingAction) => footingRow(pair(up), ctx, adopted, fmt)!;
  const G = Number(upliftLine(row(pull(-1)))[0]!.capacity!.split('= ')[1]!.split(' ')[0]) / 0.9;

  it.skip('known wrong result: #2670 a pull of 0,75 G fails under 0,6D and holds under 0,9D', () => {
    expect(upliftLine(row(pull(-0.75 * G, 0.6)))).toMatchObject([{ ok: false }]);
    expect(upliftLine(row(pull(-0.75 * G, 0.9)))).toMatchObject([{ ok: true }]);
  });
});
