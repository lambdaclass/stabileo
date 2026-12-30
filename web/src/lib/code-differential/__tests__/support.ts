import { expect } from 'vitest';
import { describe_, triage, type Known, type ResultRow } from '../compare';
import { narrowed } from '../bank';

export function settle(area: string, rows: ResultRow[], known: Known[], code?: string): void {
  const mine = known.filter((k) => k.case.startsWith(`${area}/`) && (!code || !k.codes || k.codes.includes(code)));
  const t = triage(rows, mine);
  expect(rows.length, 'no comparison ran').toBeGreaterThan(0);
  expect(t.unexpected.map(describe_), 'differences that are not on record in known.json').toEqual([]);
  if (!narrowed()) expect(t.stale.map((k) => `${k.case} · ${k.quantity} · ${k.outcome}`), 'entries of known.json that no longer reproduce').toEqual([]);
}
