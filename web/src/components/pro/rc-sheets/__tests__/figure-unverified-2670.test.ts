import { render } from 'svelte/server';
import { describe, expect, it, beforeEach } from 'vitest';
import RcRowDetail from '../RcRowDetail.svelte';
import RcLineDetail from '../RcLineDetail.svelte';
import { modelStore } from '../../../../lib/store/model.svelte';
import '../../../../lib/store/index';
import { columnStack, level, twoSpanLine } from '../../../../lib/rc-sheets/plans/__tests__/fixtures';
import type { SheetRow, SheetRows } from '../../../../lib/store/rc-sheets.svelte';

const NOT_VERIFIED = 'data-testid="rc-fig-unverified"';
const rowsOf = (over: Partial<SheetRows> = {}): SheetRows => ({ beam: [], line: [], column: columnStack(), slab: [], slabPlan: [], wall: [], punching: [], footing: [], stair: [], code: 'CIRSOC 201-2025', basis: 'combinations', combos: 1, ...over });
const detail = (row: SheetRow, rows: SheetRows) => render(RcRowDetail, { props: { row, rows, code: 'cirsoc201-2025', endZones: false, slabCover: 0.02, onleave() {} } }).body;

beforeEach(() => { modelStore.clear(); });

describe('a drawing of a proposal that does not verify is marked as not verified', () => {
  it('marks a column\'s section and elevation, failing or set by hand and failing, and not a verified one', () => {
    const col = columnStack()[0]!;
    const failing = { ...col, status: 'fail' as const, isAdopted: false };
    expect(detail(failing, rowsOf({ column: [failing] }))).toContain(NOT_VERIFIED);
    expect(detail({ ...col, status: 'ok' }, rowsOf())).not.toContain(NOT_VERIFIED);
    expect(detail({ ...failing, isAdopted: true }, rowsOf({ column: [{ ...failing, isAdopted: true }] }))).toContain(NOT_VERIFIED);
  });

  it('marks a slab panel\'s layers', () => {
    const slab = level().rows[0]!;
    expect(detail({ ...slab, status: 'fail', isAdopted: false }, rowsOf())).toContain(NOT_VERIFIED);
    expect(detail({ ...slab, status: 'ok' }, rowsOf())).not.toContain(NOT_VERIFIED);
  });

  it('marks a beam line whose span fails, automatic or set by hand', () => {
    const { line, inLine } = twoSpanLine();
    const spans = inLine.map((s, i) => (i === 0 ? { ...s, status: 'fail' as const } : s));
    const lineHtml = (isAdopted: boolean) => render(RcLineDetail, { props: { line: { ...line, isAdopted }, spans } }).body;
    expect(lineHtml(false)).toContain(NOT_VERIFIED);
    expect(lineHtml(true)).toContain(NOT_VERIFIED);
  });
});
