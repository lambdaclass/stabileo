import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CLOSED_SHEET_NOTICES_KEY, sheetNotices, type SheetNotice } from '../sheet-notices.svelte';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } });

const testing: SheetNotice = { id: 'testing', tone: 'info', text: 'In testing', once: true };
const left = (n: number): SheetNotice => ({ id: 'leftOut', tone: 'warning', text: `${n} members`, lines: [{ text: `C${n}` }] });
const failed: SheetNotice = { id: 'failed', tone: 'danger', text: 'No results' };
const ids = (notices: readonly SheetNotice[]) => sheetNotices.open(notices).map((n) => n.id);

beforeEach(() => { store.clear(); sheetNotices.reload(); });

describe('the notices of the sheets', () => {
  it('go the most serious first, whatever order they come in', () => {
    expect(ids([testing, left(2), failed])).toEqual(['failed', 'leftOut', 'testing']);
  });

  it('closed, one goes and the others stay', () => {
    sheetNotices.close([left(2)]);
    expect(ids([testing, left(2), failed])).toEqual(['failed', 'testing']);
  });

  it('come back when what they say changes, in the sentence or in a line', () => {
    sheetNotices.close([left(2)]);
    expect(ids([left(3)])).toEqual(['leftOut']);
    expect(ids([{ ...left(2), lines: [{ text: 'C9' }] }])).toEqual(['leftOut']);
    expect(ids([left(2)])).toEqual([]);
  });

  it('are shown again when asked for, all that were closed and no other', () => {
    sheetNotices.close([left(2), failed]);
    sheetNotices.reopen([left(2)]);
    expect(ids([left(2), failed])).toEqual(['leftOut']);
  });

  it('only what says the same every time stays closed in the next session', () => {
    sheetNotices.close([testing, left(2)]);
    expect(JSON.parse(store.get(CLOSED_SHEET_NOTICES_KEY)!)).toEqual(['testing']);
    sheetNotices.reload();
    expect(ids([testing, left(2)])).toEqual(['leftOut']);
  });

  it('asked for again, stays open in the next session', () => {
    sheetNotices.close([testing]);
    sheetNotices.reopen([testing]);
    sheetNotices.reload();
    expect(ids([testing])).toEqual(['testing']);
  });

  it('are all open where what was kept cannot be read', () => {
    for (const raw of ['{', '7', '{"testing":true}', '[1,null]']) {
      store.set(CLOSED_SHEET_NOTICES_KEY, raw);
      sheetNotices.reload();
      expect(ids([testing]), raw).toEqual(['testing']);
    }
  });
});
