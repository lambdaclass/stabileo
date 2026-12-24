/**
 * The bars a crosstie holds on a face, searched over every symmetric set: 2^(n/2) of them. A
 * bridge pier's 40-bar face made the concrete sheet hang; a face that large now tries evenly
 * stepped sets, under the same rules.
 */
import { describe, it, expect } from 'vitest';
import { heldBars, heldOptions, tiedRule } from '../column-layout';

const symmetric = (held: number[], n: number) => held.every((i) => held.includes(n + 1 - i));
const runs = (held: number[], n: number) => { const at = [0, ...held, n + 1]; return at.slice(1).map((x, i) => x - at[i]!); };

describe('held bars on a large face', () => {
  it('a 60-bar face returns at once, symmetric, every run within the alternate rule', () => {
    const t0 = performance.now();
    const held = heldBars(60, 0.15, 25, tiedRule(0.15));
    expect(performance.now() - t0).toBeLessThan(500);
    expect(symmetric(held, 60)).toBe(true);
    expect(Math.max(...runs(held, 60))).toBeLessThanOrEqual(2);
    expect(held.length).toBeLessThan(60);
  });

  it('every option of a 40-bar face in under two seconds', () => {
    const t0 = performance.now();
    const options = heldOptions(40, 0.15, 25, tiedRule(0.15));
    expect(performance.now() - t0).toBeLessThan(2000);
    for (const o of options) expect(symmetric(o, 40)).toBe(true);
  });

  it('a face the exact search still covers gives the same answer as before', () => {
    expect(heldBars(9, 0.15, 20, tiedRule(0.15))).toEqual([2, 4, 6, 8]);
  });
});
