/** Factors by case id; a case left out has none. */
export type CaseFactors = ReadonlyMap<number, number>;

/** Tells whether a set of factors over `ids` lies between no load and one or two of `active`: a share of each, none negative, adding up to no more than 1. */
export function coverageOf(active: readonly CaseFactors[], ids: readonly number[]): (asked: CaseFactors) => boolean {
  const n = ids.length;
  const dense = (p: CaseFactors) => Float64Array.from(ids, (id) => p.get(id) ?? 0);
  const dot = (a: Float64Array, b: Float64Array) => { let s = 0; for (let k = 0; k < n; k++) s += a[k]! * b[k]!; return s; };
  const rows = [...new Map(active.map(dense).map((p) => [p.join(' '), p])).values()].filter((p) => p.some((f) => f !== 0));
  const products = rows.map((p) => Float64Array.from(rows, (q) => dot(p, q)));
  return (asked) => {
    const a = dense(asked), on = Float64Array.from(rows, (p) => dot(a, p));
    const made = (p: Float64Array, x: number, q: Float64Array, y: number) => {
      if (!(x > -1e-9 && y > -1e-9 && x + y < 1 + 1e-9)) return false;
      for (let k = 0; k < n; k++) if (!(Math.abs(a[k]! - x * p[k]! - y * q[k]!) < 1e-6)) return false;
      return true;
    };
    for (let i = 0; i < rows.length; i++) {
      const p = rows[i]!, of = products[i]!, pp = of[i]!, ap = on[i]!;
      if (made(p, ap / pp, p, 0)) return true;
      for (let j = i + 1; j < rows.length; j++) {
        const qq = products[j]![j]!, pq = of[j]!, det = pp * qq - pq * pq;
        if (det > 1e-9 * pp * qq && made(p, (ap * qq - on[j]! * pq) / det, rows[j]!, (on[j]! * pp - ap * pq) / det)) return true;
      }
    }
    return false;
  };
}
