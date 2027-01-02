import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { foundationRowsSteps, type FoundationInput } from '../rc-sheets-footings';
import { deeperFounding, nextFounding } from '../../rc-sheets/founding-level';
import { rulesFor } from '../../rc-sheets/codes';
import { makeFmt } from '../../rc-sheets/format';
import type { FootingDemand, FootingRow } from '../../rc-sheets/footing-types';

const fmt = makeFmt('.');
type Thickness = (key: string, founding: number | undefined) => number;

const foot = (name: string, x: number, o: Partial<FootingDemand> = {}): FootingDemand => ({
  key: `footing:${name}`, name, nodeId: Number(name.slice(1)), at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 }, level: 'N0',
  service: { combo: 'D', N: 900, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0, combos: [{ combo: 'U', N: 1300, Mx: 0, My: 0, Vx: 0, Vy: 0 }],
  soil: { name: 'S', allowable: 200 }, ...o,
} as FootingDemand);

function run(feet: FootingDemand[], over: Partial<FoundationInput> = {}): FootingRow[] {
  const it = foundationRowsSteps(feet, { rules: rulesFor('cirsoc201-2025'), adopted: {}, sizing: 'full', columns: [], fmt, redo() {}, system: 'footings', solutions: {}, matShare: 1, ...over });
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

/** The real footing far from the others, with the thickness a rule gives it from the level it stands at. */
function rulesWith(thickness: Thickness, seen: Array<number | undefined> = []): FoundationInput['rules'] {
  const own = rulesFor('cirsoc201-2025'), base = new Map<string, FootingRow>();
  return { ...own, footingRow: (d, c, a, f, cap) => {
    const row = base.get(d.key) ?? own.footingRow({ ...d, founding: undefined }, c, a, f, cap);
    base.set(d.key, row); seen.push(d.founding);
    const h = thickness(d.key, d.founding), founding = d.founding ?? d.at.z - h;
    return { ...row, demand: d, h, founding, pedestal: Math.max(0, d.at.z - founding - h) };
  } };
}

const fits = (rows: readonly FootingRow[]) => {
  expect(new Set(rows.map((r) => `${r.demand.level}: ${Math.round(r.founding * 1e6)}`)).size).toBe(new Set(rows.map((r) => r.demand.level)).size);
  for (const r of rows) {
    expect(r.demand.at.z - r.founding, r.name).toBeGreaterThanOrEqual(r.h - 1e-6);
    expect(r.pedestal, r.name).toBeCloseTo(r.demand.at.z - r.founding - r.h, 9);
  }
};

describe('the level a foundation stands at', () => {
  it('is the one that holds its thickest footing when each of two levels asks for the other', () => {
    const at = (z: number | undefined, a: number, b: number) => (z !== undefined && z < -1.1 ? a : b);
    const rows = run([foot('C1', 0), foot('C2', 30)], { rules: rulesWith((key, z) => (key === 'footing:C2' ? 0.6 : z === undefined ? 1 : at(z, 1, 1.2))) });
    fits(rows);
    expect(rows.map((r) => [r.name, r.h, r.founding])).toEqual([['C1', 1, -1.2], ['C2', 0.6, -1.2]]);
    expect(rows[0]!.pedestal).toBeCloseTo(0.2, 9);
  });

  it('comes back up where a shallower one still holds them all', () => {
    const rows = run([foot('C1', 0), foot('C2', 30)], { rules: rulesWith((key, z) => (key === 'footing:C2' ? 0.5 : z === undefined ? 1.4 : 0.8)) });
    fits(rows);
    expect(rows[0]!.founding).toBeCloseTo(-0.8, 9);
  });

  it('goes on down past the third pass while a footing is thicker than its depth', () => {
    const seen: Array<number | undefined> = [];
    const rows = run([foot('C1', 0), foot('C2', 30)], { rules: rulesWith((key, z) => (key === 'footing:C2' ? 0.5 : z === undefined ? 0.6 : Math.min(1.5, Math.round((0.1 - z) * 100) / 100)), seen) });
    fits(rows);
    expect(rows[0]!.founding).toBeCloseTo(-1.5, 9);
    expect(new Set(seen).size).toBeGreaterThan(5);
  });

  it('stands still on the first pass with footings of one thickness, and where the project states it', () => {
    const seen: Array<number | undefined> = [];
    fits(run([foot('C1', 0), foot('C2', 30)], { rules: rulesWith(() => 0.5, seen) }));
    expect(new Set(seen)).toEqual(new Set([undefined]));
    const stated = run([foot('C1', 0), foot('C2', 30)], { rules: rulesWith(() => 0.5), founding: -2 });
    expect(stated.map((r) => [r.founding, r.pedestal])).toEqual([[-2, 1.5], [-2, 1.5]]);
  });

  it('holds every footing, one level to a storey, whatever thickness each level asks for', () => {
    const steps = fc.array(fc.integer({ min: 6, max: 30 }), { minLength: 31, maxLength: 31 });
    fc.assert(fc.property(steps, steps, steps, (a, b, c) => {
      const table: Record<string, number[]> = { 'footing:C1': a, 'footing:C2': b, 'footing:C3': c };
      fits(run([foot('C1', 0), foot('C2', 30), foot('C3', 60, { level: 'N1' }), foot('C4', 90, { level: 'N1' })], {
        rules: rulesWith((key, z) => (table[key] ? table[key]![z === undefined ? 0 : Math.min(30, Math.round(-z / 0.05))]! * 0.05 : 0.4)),
      }));
    }), { numRuns: 60, seed: 20270102 });
  });

  it('is set again where what a strap hands its partner, after the level is set, makes a footing thicker', () => {
    let calls = 0;
    const edge = foot('C1', 0, { edge: { anchor: [-1, 0], source: 'lines', balance: 'strap', partners: [{ axis: 'x', key: 'footing:C2', nodeId: 2, name: 'C2', L: 6, column: { b: 0.4, h: 0.4 }, permanent: 900 }] } });
    const rules = rulesFor('cirsoc201-2025'), lighter = (d: FootingDemand) => d.key === 'footing:C2' && d.service!.N < 900 - 1e-6;
    const rows = run([edge, foot('C2', 6)], { rules: { ...rules, footingRow: (d, c, a, f, cap) => {
      const r = rules.footingRow(d, c, a, f, cap);
      if (!lighter(d)) return r;
      calls++;
      const h = 1.3, founding = d.founding ?? -h;
      return { ...r, h, founding, pedestal: Math.max(0, -founding - h) };
    } } });
    expect(calls).toBeGreaterThan(1);
    fits(rows);
    expect(Math.max(...rows.map((r) => r.h))).toBe(1.3);
  });
});

/** Five columns of the seven-storey building, with a property line on three sides of them, under the combination that sizes their footings. */
const CORNER: Array<[name: string, x: number, y: number, permanent: number, service: number[], factored: number[], anchor: [number, number], partners: Array<['x' | 'y', string, number]>]> = [
  ['C4', 16, 0, 819.65, [1064.93, 11.17, 4.43, 2.72, -9.78], [1367.69, 14.73, 5.58, 3.38, -12.87], [1, -1], [['x', 'C3', 910.98], ['y', 'C8', 1337.34]]],
  ['C7', 11, 5, 1465.32, [1845.34, -1.75, 3.62, 1.91, 1.19], [2342.39, -2.5, 4.63, 2.43, 1.76], [0, 0], []],
  ['C8', 16, 5, 1337.34, [1749.25, -1.04, 4.74, 2.87, 0.68], [2249.34, -1.44, 5.83, 3.45, 0.99], [1, 0], [['x', 'C7', 1465.32]]],
  ['C11', 11, 10, 950.02, [1124.91, -11.6, 4.03, 2.15, 9.63], [1405.03, -14.84, 5.18, 2.75, 12.33], [0, 1], [['y', 'C7', 1465.32]]],
  ['C12', 16, 10, 844.84, [1055.7, -11.35, 4.66, 2.68, 9.53], [1342.1, -14.69, 5.73, 3.22, 12.35], [1, 1], [['x', 'C11', 950.02], ['y', 'C8', 1337.34]]],
];
const corner = (): FootingDemand[] => CORNER.map(([name, x, y, permanent, s, u, anchor, partners]) => {
  const act = (combo: string, [N, Mx, My, Vx, Vy]: number[]) => ({ combo, N: N!, Mx: Mx!, My: My!, Vx: Vx!, Vy: Vy! });
  return foot(name, x, {
    at: { x, y, z: 0 }, column: { b: 0.4, h: 0.4, storey: 3.5 }, permanent, service: act('D + L', s), combos: [{ ...act('U2', u), dead: { least: 1.2, most: 1.2 } }],
    soil: { name: '', allowable: 150, presumed: true }, propertyLimits: { x: [-0.2, 16.2], y: [-0.2, 10.2] },
    ...(partners.length ? { edge: { anchor, source: 'lines', balance: 'strap', partners: partners.map(([axis, to, p]) => ({ axis, key: `footing:${to}`, nodeId: Number(to.slice(1)), name: to, L: 5, column: { b: 0.4, h: 0.4 }, permanent: p })) } } : {}),
  } as Partial<FootingDemand>);
});

it('the corner of the seven-storey building, whose footings combine one way at 1.00 m and another at 1.20 m, stands at the level that holds them', () => {
  const seen = new Set<number>(), rules = rulesFor('cirsoc201-2025');
  const rows = run(corner(), { sizing: 'minimum', matShare: 0.5, rules: { ...rules, footingRow: (d, c, a, f, cap) => { if (d.founding !== undefined) seen.add(d.founding); return rules.footingRow(d, { ...c, fc: 30, fy: 420, cover: 0.055 }, a, f, cap); } } });
  fits(rows);
  expect(seen).toEqual(new Set([-1, -1.2]));
  expect(rows[0]!.founding).toBeCloseTo(-1.2, 9);
  expect(Math.max(...rows.map((r) => r.h))).toBeCloseTo(1, 9);
});

describe('the rule on its own', () => {
  const at = (h: number, founding: number, level = 'N0', B = 2) => ({ B, h, founding, demand: { level, at: { x: 0, y: 0, z: 0 } } });
  it('does not go back to a level that fell short, and keeps to the footings it designs', () => {
    const short = new Map<string, number>();
    expect(nextFounding([at(1.2, -1), at(0.4, -1)], new Map([['N0', -1]]), short, true)).toEqual(new Map([['N0', -1.2]]));
    expect(short).toEqual(new Map([['N0', -1]]));
    expect(nextFounding([at(1, -1.2), at(0.4, -1.2)], new Map([['N0', -1.2]]), short, true)).toBeNull();
    expect(nextFounding([at(1.1, -1.2), at(0.4, -1.2)], new Map([['N0', -1.2]]), short, true)).toEqual(new Map([['N0', -1.1]]));
    expect(nextFounding([at(1.1, -1.2), at(0.4, -1.2)], new Map([['N0', -1.2]]), short, false)).toBeNull();
    expect(nextFounding([{ ...at(2, -1), demand: { ...at(2, -1).demand, footing: {} } } as never, at(3, -1, 'N0', 0)], new Map(), short, true)).toBeNull();
  });
  it('asks for a deeper level only where one falls short', () => {
    expect(deeperFounding([at(1, -1.2), at(0.4, -1.2)])).toBeNull();
    expect(deeperFounding([at(1.3, -1.2), at(0.4, -1.2), at(0.5, -0.5, 'N1')])).toEqual(new Map([['N0', -1.3], ['N1', -0.5]]));
  });
});
