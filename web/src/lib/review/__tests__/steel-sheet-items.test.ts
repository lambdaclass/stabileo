import { describe, expect, it } from 'vitest';
import { steelCoverage, steelSheetItems } from '../senior-review';
import type { SteelSheet, SheetGroup } from '../../steel-sheets/sheet';
import { setLocale } from '../../i18n';
import '../../store/index';

const group = (key: string, ids: number[], ratio: number | null, verdict: SheetGroup['verdict']): SheetGroup => ({ key, elementIds: ids, members: [], ratio, verdict, sectionName: key, profile: null, mixed: false } as unknown as SheetGroup);
const sheet = (code: SteelSheet['code'], groups: SheetGroup[], counts: SteelSheet['counts']): SteelSheet => ({ code, groups, pieces: [], counts });

describe('the steel items read from a steel sheet', () => {
  it('name the sheet\'s own code, not CIRSOC 301', () => {
    setLocale('en');
    const s = sheet('aisc360-22', [group('W10x12', [1, 2], 1.3, 'fail'), group('W8x10', [3], 0.6, 'ok')], { ok: 1, fail: 2, incomplete: 0, skipped: 0 });
    const { items } = steelSheetItems(s, false, []);
    const fail = items.find((i) => i.key === 'steel-W10x12')!;
    expect(fail.title).toContain('AISC 360');
    expect(fail.title).not.toContain('CIRSOC');
    const ok = steelSheetItems(sheet('en1993-1-1', [group('IPE 200', [1], 0.6, 'ok')], { ok: 1, fail: 0, incomplete: 0, skipped: 0 }), false, []).items.find((i) => i.key === 'steel-ok')!;
    expect(ok.title).toContain('EN 1993-1-1');
  });

  it('say how many of the steel members were checked, and list those left out and those held, so a partial check never reads as the model\'s', () => {
    setLocale('en');
    const s = sheet('cirsoc301-2018', [group('IPE 200', [1, 2], 0.7, 'ok'), group('L 50', [3], null, 'incomplete')], { ok: 2, fail: 0, incomplete: 1, skipped: 0 });
    const { items } = steelSheetItems(s, false, [{ elementId: 9, reason: 'composite' }, { elementId: 10, reason: 'variable' }]);
    expect(items.find((i) => i.key === 'steel-ok')!.detail).toBe('2 of 5 steel members checked. · New module in testing: check results independently');
    expect(items.find((i) => i.key === 'steel-held')!.elementIds).toEqual([3]);
    const left = items.find((i) => i.key === 'steel-left-out')!;
    expect(left.status).toBe('pending');
    expect(left.elementIds).toEqual([9, 10]);
  });

  it('with failing groups still say the coverage, and keep starting profiles apart from corrected ones that fail', () => {
    setLocale('en');
    const s = sheet('cirsoc301-2018', [group('IPE 100', [1], 1.4, 'fail'), group('IPE 200', [2], 0.8, 'ok')], { ok: 1, fail: 1, incomplete: 0, skipped: 0 });
    const corrected = steelSheetItems(s, false, []).items;
    expect(corrected.find((i) => i.key === 'steel-IPE 100')?.status).toBe('fail');
    expect(corrected.find((i) => i.key === 'steel-coverage')?.title).toBe('2 of 2 steel members checked.');
    const starting = steelSheetItems(s, true, []).items;
    expect(starting.some((i) => i.key === 'steel-IPE 100')).toBe(false);
    expect(starting.find((i) => i.key === 'steel-unsized')?.status).toBe('warn');
  });

  it('tell members held for second-order moments apart from those held for data and those outside the checks\' scope', () => {
    setLocale('en');
    const member = (id: number, key: string) => ({ elementId: id, rows: [], ratio: null, verdict: 'incomplete', reasonKeys: [key], reasons: [{ key }] });
    const held = (name: string, ids: number[], key: string) => ({ ...group(name, ids, null, 'incomplete'), members: ids.map((id) => member(id, key)) } as unknown as SheetGroup);
    const s = sheet('cirsoc301-2018', [
      group('IPE 200', [1], 0.7, 'ok'),
      held('IPE 270', [2, 3], 'c301.refuse.firstOrderMoments'),
      held('L 50x50x5', [4], 'c301.refuse.e5Condition'),
      held('C 100x50x15x2', [5], 'c301.refuse.coldFormed'),
    ], { ok: 1, fail: 0, incomplete: 4, skipped: 0 });
    const { items } = steelSheetItems(s, false, []);
    expect(items.find((i) => i.key === 'steel-second-order')).toMatchObject({ status: 'pending', elementIds: [2, 3] });
    expect(items.find((i) => i.key === 'steel-second-order')!.why).toMatch(/P-Δ/);
    expect(items.find((i) => i.key === 'steel-held')).toMatchObject({ status: 'pending', elementIds: [4] });
    expect(items.find((i) => i.key === 'steel-scope')).toMatchObject({ status: 'pending', elementIds: [5] });
    // What passes is said as what was checked, never as the whole model.
    expect(items.find((i) => i.key === 'steel-ok')!.detail).toBe('1 of 5 steel members checked. · New module in testing: check results independently');
  });

  it('count coverage once for every reading: members left out by section count as pending, so no reading can say all verify', () => {
    const member = (id: number, verdict: string, key?: string) => ({ elementId: id, rows: [], ratio: verdict === 'ok' ? 0.5 : null, verdict, reasonKeys: key ? [key] : [], reasons: key ? [{ key }] : [] });
    const g = { ...group('IPE 200', [1, 2, 3], 0.5, 'incomplete'), members: [member(1, 'ok'), member(2, 'ok'), member(3, 'incomplete', 'c301.refuse.firstOrderMoments')] } as unknown as SheetGroup;
    const c = steelCoverage(sheet('cirsoc301-2018', [g], { ok: 2, fail: 0, incomplete: 1, skipped: 0 }), [{ elementId: 9, reason: 'composite' }]);
    expect(c).toMatchObject({ ok: 2, fail: 0, secondOrder: 1, excluded: 1, pending: 2, total: 4 });
  });
});

