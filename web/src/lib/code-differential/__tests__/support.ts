import { expect, it } from 'vitest';
import { describe_, triage, type BankCase, type Known, type ResultRow } from '../compare';
import { narrowed } from '../bank';

const shown = (v: unknown) => (v === null ? 'nothing' : String(v));

/** No difference outside the record, none of the record moved, and (on the whole fast tier) none of it gone. */
export function settle(cases: BankCase[], rows: ResultRow[], known: Known[]): void {
  const t = triage(rows, known, new Set(cases.map((c) => c.id)));
  expect(rows.length, 'no comparison ran').toBeGreaterThan(0);
  expect(t.unexpected.map(describe_), 'differences that are not on record in known.json').toEqual([]);
  expect(t.moved.map((m) => `${m.known.id}: ${m.row.case} · ${m.row.quantity} was ${m.known.outcome} at ${shown(m.recorded)} and is ${m.row.outcome} at ${shown(m.row.observed)} (expected ${shown(m.row.expected)})`),
    'recorded differences whose value changed: investigate, then record the new value or retire the entry').toEqual([]);
  if (!narrowed()) expect(t.stale.map((k) => `${k.id}: ${k.case} · ${k.quantity}`), 'rows of known.json that no longer reproduce: retire them').toEqual([]);
}

/** A run narrowed to one case leaves the other areas with nothing to run, and Vitest fails a suite without tests. */
export function selected<T>(list: T[]): T[] {
  if (list.length === 0) it('no case of this area was selected', () => { expect(narrowed(), 'the bank of this area is empty').toBe(true); });
  return list;
}
