/** What a base takes from the superstructure that hinges over it (6.3): by hand, on bases of one or two earthquake cases. */
import { describe, expect, it } from 'vitest';
import type { Settings103 } from '../../../codes/inpres103/basis';
import type { ColumnRow } from '../../column-row';
import type { FootingAction, FootingDemand } from '../../footing-types';
import type { WallRow } from '../../wall-row';
import { capacityFeet103, columnBase103, foundationSteps103, wallBase103, type Base103 } from '../foundation';
import type { JointContext103 } from '../joint';

const S: Settings103 = { edition: '2021', ductility: 'full', mechanism: 'beams' };
const act = (combo: string, N: number, Mx: number, My: number, Vx: number, Vy: number, quake?: FootingAction[]): FootingAction => ({ combo, N, Mx, My, Vx, Vy, ...(quake ? { quake } : {}) });
const E = act('7', -50, 80, 10, 4, 30);
const foot = (combos: FootingAction[], more: Partial<FootingDemand> = {}): FootingDemand => ({ key: 'footing:1', name: 'B1', combos, ...more }) as unknown as FootingDemand;
const run = (d: FootingDemand, b: Base103 | null, s = S) => capacityFeet103([d], s, () => b)[0]!;

describe('the bases of a superstructure that hinges', () => {
  const D = act('0.9D+E', 350, 85, 12, 5, 33, [E]);

  it('takes the earthquake alone to φo, and leaves the gravity as it was', () => {
    const d = run(foot([D]), { of: () => 3 }), k = d.combos[0]!;
    expect([k.N, k.Mx, k.My, k.Vx, k.Vy]).toEqual([250, 245, 32, 13, 93]);
    expect(k.quake).toBeUndefined();
    expect(d.inpres).toEqual({ settings: S, phi: 3, capped: false });
  });

  it('takes the axial force its beams\' hinges give, and no less than the analysis read', () => {
    const N = (tension: number, s = S) => run(foot([D]), { of: () => 3, axial: { compression: 400, tension } }, s).combos[0]!.N;
    expect(N(180)).toBe(350 + 50 - 180);
    expect(N(20)).toBe(350);
    expect(N(400, { ...S, r: 6 })).toBe(350 + 50 - 200);
    const pressed = act('1.2D+E', 600, 0, 0, 0, 0, [{ ...E, N: 50 }]);
    expect(run(foot([pressed]), { of: () => 3, axial: { compression: 400, tension: 1 } }).combos[0]!.N).toBe(600 - 50 + 400);
  });

  it('bounds it by an elastic response, and says so', () => {
    const d = run(foot([D]), { of: () => 9 }, { ...S, r: 3 }), k = d.combos[0]!;
    expect(k.Mx).toBe(85 + 80);
    expect(d.inpres).toMatchObject({ phi: 2, capped: true });
    expect(run(foot([D]), { of: () => 9 }, { ...S, edition: '2005', r: 3 }).combos[0]!.Mx).toBeCloseTo(85 + 1.4 * 80, 9);
  });

  it('raises each case of a combination by its own factor', () => {
    const F = act('8', 10, 5, 60, 20, 1), d = run(foot([act('mixed', 400, 90, 80, 30, 40, [E, F])]), { of: (q) => (q === '7' ? 2 : 4) });
    expect([d.combos[0]!.Mx, d.combos[0]!.My]).toEqual([90 + 80 + 15, 80 + 10 + 180]);
  });

  it('leaves a combination without earthquake, and a base of no lateral system, as they are', () => {
    const G = act('1.4D', 500, 3, 2, 1, 1);
    expect(run(foot([G]), { of: () => 5 }).combos).toEqual([G]);
    const { quake: _, ...own } = D;
    expect(run(foot([D]), null)).toMatchObject({ combos: [own], inpres: { phi: 1 } });
  });

  it('raises the column a base carries as well', () => {
    const d = capacityFeet103([foot([D], { carried: foot([D], { key: 'footing:2' }) } as Partial<FootingDemand>)], S, (x) => ({ of: () => (x.key === 'footing:2' ? 2 : 3) }))[0]!;
    expect([d.combos[0]!.Mx, d.carried!.combos[0]!.Mx]).toEqual([245, 165]);
  });
});

describe('what a column and a wall bring', () => {
  const row = (quake: unknown) => ({ key: 'C1', demand: { inpres: quake } }) as unknown as ColumnRow;
  const axis = (bottom: number[], top: number[]) => ({ bottom, top });
  const frame = (o: { x?: number; y?: number; head?: number; raise?: number } = {}) => ({
    moc: () => ({ x: o.x ?? 300, y: o.y ?? 240 }),
    actions: new Map([['C1', { x: { raise: o.raise ?? 1, top: { phi: o.head ?? 2.2 } }, y: { raise: 1, top: { phi: 2.5 } }, poe: { compression: 400, tension: 350, rv: 1 } }]]),
  }) as unknown as JointContext103;

  it('reads φo of the axis each case bends, Moc over what the analysis gave its foot', () => {
    const b = columnBase103(row({ x: axis([-100, 4], [60, 2]), y: axis([3, 80], [2, 50]), cases: ['7', '8'] }), frame())!;
    expect([b.of('7'), b.of('8'), b.of('9')]).toEqual([3, 3, 1]);
    expect(b.axial).toEqual({ compression: 400, tension: 350 });
  });

  it('under a push askew, takes the axis that hinges first', () => {
    const b = columnBase103(row({ x: axis([-100], [60]), y: axis([120], [70]), cases: ['7'] }), frame())!;
    expect(b.of('7')).toBe(2);
  });

  it('never below the least strength a hinge may have, and by the beams where the foot is pinned', () => {
    const of = (foot: number, o = {}) => columnBase103(row({ x: axis([foot], [60]), y: axis([0], [0]), cases: ['7'] }), frame(o))!.of('7');
    expect(of(290)).toBeCloseTo(1.4 / 0.9, 9);
    expect(of(290, { raise: 1.1 })).toBeCloseTo((1.4 / 0.9) * 1.1, 9);
    expect(of(0)).toBe(2.2);
  });

  it('has nothing to say of a column outside the lateral frame', () => {
    expect(columnBase103({ ...row({}), key: 'C9' } as ColumnRow, frame())).toBeNull();
    expect(columnBase103(row(undefined), frame())).toBeNull();
  });

  it('takes the strongest of the walls on a base, and an elastic response where none was read', () => {
    const wall = (phi?: number) => ({ seismic: { capacity: phi === undefined ? undefined : { phi } } }) as unknown as WallRow;
    expect(wallBase103([wall(1.8), wall(2.6), wall()], S).of('7')).toBe(2.6);
    expect(wallBase103([wall(1.1)], S).of('7')).toBeCloseTo(1.4 / 0.9, 9);
    expect(wallBase103([wall(Infinity)], { ...S, r: 6 }).of('7')).toBe(4);
    expect(wallBase103([wall()], S).of('7')).toBeCloseTo(1.4 / 0.9, 9);
  });
});

it('tells on the sheet the factor of each base it holds, and which bound it met', () => {
  const fmt = (v: number, d = 2) => v.toFixed(d), of = (phi: number, capped = false, s = S) => foot([], { inpres: { settings: s, phi, capped } });
  expect(foundationSteps103(foot([]), fmt)).toEqual([]);
  expect(foundationSteps103(of(1), fmt)).toEqual([]);
  expect(foundationSteps103(of(3.5), fmt)[0]!.steps[0]).toMatchObject({ formula: 'φo = Mo/ME (6.3)', value: '3.50' });
  expect(foundationSteps103(of(4.8, true, { ...S, edition: '2005', r: 6 }), fmt)[0]!.steps[0]).toMatchObject({ formula: 'φo = Mo/ME ≤ μ/1.25 (6.3)' });
  expect(foundationSteps103({ ...of(3), group: { members: [of(12), of(2)] } } as unknown as FootingDemand, fmt)[0]!.steps[0]!.value).toBe('2.00 … 12.00');
});
