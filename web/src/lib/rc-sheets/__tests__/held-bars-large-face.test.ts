/**
 * The bars a crosstie holds on a face, searched over every symmetric set: 2^(n/2) of them. A
 * bridge pier's 40-bar face made the concrete sheet hang; a face that large now tries evenly
 * stepped sets, under the same rules.
 */
import { describe, it, expect } from 'vitest';
import { heldBars, heldOptions, tiedRule, type HeldRule } from '../column-layout';

const symmetric = (held: number[], n: number) => held.every((i) => held.includes(n + 1 - i));
const runs = (held: number[], n: number) => { const at = [0, ...held, n + 1]; return at.slice(1).map((x, i) => x - at[i]!); };
const meets = (held: number[], n: number, pitch: number, dia: number, rule: HeldRule) => {
  const at = [0, ...held, n + 1];
  if (rule.alternate && runs(held, n).some((r) => r > 2)) return false;
  if (rule.maxRun !== undefined && runs(held, n).some((r) => r * pitch > rule.maxRun! + 1e-9)) return false;
  return Array.from({ length: n }, (_, i) => i + 1).filter((i) => !held.includes(i))
    .every((i) => rule.limit === undefined || Math.min(...at.map((j) => Math.abs(i - j))) * pitch - dia / 1000 <= rule.limit + 1e-9);
};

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

  it('the answer it keeps is the best symmetric set of each pitch and rule, and a caller that edits it spoils no other', () => {
    const rules: HeldRule[] = [{ limit: 0.15 }, { limit: 0.15, alternate: true }, { limit: 0.2 }, { limit: 0.01 }, { maxRun: 0.3 }, { alternate: true, maxRun: 0.15 }];
    const key = (held: number[], n: number) => held.length * 100 + Math.max(...runs(held, n));
    for (let n = 1; n <= 10; n++) for (const pitch of [0.05, 0.075, 0.1, 0.15, 0.22]) for (const dia of [10, 25]) for (const rule of rules) for (const minCount of [0, 3]) {
      const sets = Array.from({ length: 1 << n }, (_, mask) => Array.from({ length: n }, (_, i) => i + 1).filter((i) => mask & (1 << (i - 1))))
        .filter((held) => symmetric(held, n) && held.length >= minCount && meets(held, n, pitch, dia, rule));
      const held = heldBars(n, pitch, dia, { ...rule, minCount });
      const said = JSON.stringify({ n, pitch, dia, rule, minCount });
      if (sets.length) expect(sets.map((x) => key(x, n)).reduce((p, q) => Math.min(p, q)), said).toBe(key(held, n));
      if (sets.length) expect(meets(held, n, pitch, dia, rule), said).toBe(true);
      else expect(held, said).toHaveLength(n);
      held.length = 0;
      expect(heldBars(n, pitch, dia, { ...rule, minCount }).length, said).toBeGreaterThanOrEqual(Math.min(n, minCount));
      if (sets.length) expect(key(heldBars(n, pitch, dia, { ...rule, minCount }), n), said).toBe(Math.min(...sets.map((x) => key(x, n))));
    }
  });
});
