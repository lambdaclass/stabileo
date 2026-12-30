import { expect, it } from 'vitest';
import { coverageOf, type CaseFactors } from '../combination-coverage';

/** The definition written plainly: every pair solved by its normal equations and compared case by case. */
function byDefinition(asked: CaseFactors, active: readonly CaseFactors[]): boolean {
  const dot = (a: CaseFactors, b: CaseFactors) => [...a].reduce((s, [id, f]) => s + f * (b.get(id) ?? 0), 0);
  const is = (p: CaseFactors, x: number, q: CaseFactors, y: number) =>
    x > -1e-9 && y > -1e-9 && x + y < 1 + 1e-9 && [...new Set([...asked.keys(), ...p.keys(), ...q.keys()])].every((id) => Math.abs((asked.get(id) ?? 0) - x * (p.get(id) ?? 0) - y * (q.get(id) ?? 0)) < 1e-6);
  return active.some((p, i) => active.slice(i).some((q) => {
    const pp = dot(p, p), qq = dot(q, q), pq = dot(p, q), ap = dot(asked, p), aq = dot(asked, q), det = pp * qq - pq * pq;
    return det > 1e-9 * pp * qq ? is(p, (ap * qq - aq * pq) / det, q, (aq * pp - ap * pq) / det) : pp > 0 && is(p, ap / pp, q, 0);
  }));
}

const F = [-1.6, -1, -0.5, 0, 0, 0, 0.5, 0.9, 1, 1.2, 1.35, 1.4, 1.5, 1.6];
let seed = 7;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const one = (ids: readonly number[]): Map<number, number> => new Map(ids.flatMap((id) => { const f = F[Math.floor(random() * F.length)]!; return f ? [[id, f] as const] : []; }));

it('answers as the definition does, over factors like the codes’, their shares and what is just outside them', () => {
  let yes = 0, no = 0;
  for (let run = 0; run < 400; run++) {
    const ids = Array.from({ length: 1 + Math.floor(random() * 6) }, (_, k) => 3 * k + 1);
    const active = Array.from({ length: Math.floor(random() * 9) }, () => one(ids));
    if (active.length && random() < 0.3) active.push(new Map([...active[0]!].map(([id, f]) => [id, f / 2])), new Map(active[0]));
    const covered = coverageOf(active, ids);
    const share = (x: number, y: number) => { const p = active[0] ?? new Map(), q = active.at(-1) ?? new Map(); return new Map(ids.map((id) => [id, x * (p.get(id) ?? 0) + y * (q.get(id) ?? 0)])); };
    const half = random();
    for (const asked of [one(ids), one(ids), share(half, 1 - half), share(half, 1.02 - half), share(half / 2, 0), share(-0.1, 0.5)]) {
      const expected = byDefinition(asked, active);
      if (expected) yes++; else no++;
      expect(covered(asked), JSON.stringify([[...asked], active.map((p) => [...p])])).toBe(expected);
    }
  }
  expect(Math.min(yes, no)).toBeGreaterThan(500);
});

it('covers 1,2 D + 0,5 Lr by 1,4 D and 1,2 D + 1,6 Lr, and not 0,9 D + 1,0 W by 1,2 D + 1,0 W', () => {
  const of = (...f: Array<[number, number]>) => new Map(f);
  expect(coverageOf([of([1, 1.4]), of([1, 1.2], [2, 1.6])], [1, 2])(of([1, 1.2], [2, 0.5]))).toBe(true);
  expect(coverageOf([of([1, 1.4]), of([1, 1.2], [3, 1])], [1, 3])(of([1, 0.9], [3, 1]))).toBe(false);
});
