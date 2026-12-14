import { render } from 'svelte/server';
import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import '../index';
import RcRowDetail from '../../../components/pro/rc-sheets/RcRowDetail.svelte';
import RcLineDetail from '../../../components/pro/rc-sheets/RcLineDetail.svelte';
import { sheetsWorkbook } from '../rc-sheets-workbook';
import { handSetUnverifiedRows, unverifiedRows, verifiedRows } from '../rc-sheets-verified';
import { markUnverified } from '../rc-rebar-3d.svelte';
import type { SheetRow, SheetRows } from '../rc-sheets.svelte';
import { columnStack, fmt, twoSpanLine, wall } from '../../rc-sheets/plans/__tests__/fixtures';
import { rulesFor } from '../../rc-sheets/codes';
import { stairRow } from '../../rc-sheets/stair-row';
import type { FootingContext, FootingDemand } from '../../rc-sheets/footing-types';
import type { Rebar3d } from '../../rc-sheets/rebar-3d';

const NOT_VERIFIED = 'data-testid="rc-fig-unverified"';
const tr = (k: string) => k;
const rowsOf = (over: Partial<SheetRows> = {}): SheetRows => ({ beam: [], line: [], column: [], slab: [], slabPlan: [], wall: [], punching: [], footing: [], stair: [], code: 'CIRSOC 201-2025', basis: 'combinations', combos: 1, ...over });
const detail = (row: SheetRow, rows: SheetRows) => render(RcRowDetail, { props: { row, rows, code: 'cirsoc201-2025', endZones: false, slabCover: 0.02, onleave() {} } }).body;

const lineRows = (spanStatus: 'ok' | 'fail', isAdopted: boolean) => {
  const { line, inLine } = twoSpanLine();
  return rowsOf({ beam: inLine.map((s, i) => (i === 0 ? { ...s, status: spanStatus } : { ...s, status: 'ok' as const })), line: [{ ...line, isAdopted, status: 'ok' }] });
};
const scheduleSheet = (rows: SheetRows) => sheetsWorkbook(rows, tr).find((s) => s.name === 'rcSheets.sheet.schedule')!.rows.slice(2);
const barRows = (rows: SheetRows) => scheduleSheet(rows).filter((r) => r[0] === 'V1');

const footingDemand: FootingDemand = {
  key: 'footing:n1', name: 'Z1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 },
  service: { combo: 'D + L', N: 800, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: '1.2D+1.6L', N: 1100, Mx: 0, My: 0, Vx: 0, Vy: 0 }],
  soil: { name: 'S', allowable: 200 },
};
const footingCtx: FootingContext = { fc: 25, fy: 420, cover: 0.055, sizing: 'full', diameters: [10, 12, 16, 20, 25], preferred: { x: 12, y: 12 }, columnBars: { count: 8, dia: 16, tension: false } };
const footing = () => rulesFor('cirsoc201-2025').footingRow(footingDemand, footingCtx, undefined, fmt);
const stair = () => stairRow({ key: 'stair:e1', name: 'E1', source: 'desk', spec: { riser: 0.175, tread: 0.28, steps: 10, waist: 0.18, width: 1.2, landingBottom: 0.6, landingTop: 0.6, ends: 'monolithic', finishes: 1, live: 5 }, place: null, quads: [], presumed: [] }, { fc: 25, fy: 420, cover: 0.025, diameters: [8, 10, 12, 16] }, undefined, fmt, 'cirsoc201-2025');

beforeEach(() => { modelStore.clear(); });

describe('the workbook\'s beam bar schedule', () => {
  it('leaves out an automatic line that does not verify and names it', () => {
    const rows = lineRows('fail', false);
    expect(barRows(lineRows('ok', false)).length).toBeGreaterThan(0);
    expect(barRows(rows)).toEqual([]);
    expect(scheduleSheet(rows)[0]).toEqual(['rcSheets.bbs.unverified']);
  });

  it('keeps a hand-set line that fails, each of its bars marked not verified, and a passing line unmarked', () => {
    const handSet = barRows(lineRows('fail', true)), passing = barRows(lineRows('ok', false));
    expect(handSet.length).toBe(passing.length);
    for (const r of handSet) expect(r.at(-1)).toBe('rcSheets.fig.unverified');
    for (const r of passing) expect(r).not.toContain('rcSheets.fig.unverified');
    expect(scheduleSheet(lineRows('ok', false)).some((r) => r[0] === 'rcSheets.bbs.unverified')).toBe(false);
  });
});

describe('the workbook\'s beam bar schedule names and headers', () => {
  it('writes a left-out line\'s name literally, even with replacement patterns in it', () => {
    const rows = lineRows('fail', false);
    const named = { ...rows, line: rows.line.map((l) => ({ ...l, name: 'V$&1$$' })) };
    const notice = sheetsWorkbook(named, (k: string) => (k === 'rcSheets.bbs.unverified' ? 'Left out: {names}.' : k)).find((s) => s.name === 'rcSheets.sheet.schedule')!.rows[2];
    expect(notice).toEqual(['Left out: V$&1$$.']);
  });

  it('heads the verification column when a hand-set line that fails is listed, and only then', () => {
    const header = (rows: SheetRows) => sheetsWorkbook(rows, tr).find((s) => s.name === 'rcSheets.sheet.schedule')!.rows[1]!;
    const marked = header(lineRows('fail', true)), plain = header(lineRows('ok', false));
    expect(marked).toEqual([...plain, 'rcSheets.bbs.verification']);
    expect(plain).not.toContain('rcSheets.bbs.verification');
    expect(marked.length).toBe(barRows(lineRows('fail', true))[0]!.length);
  });
});

describe('automatic reinforcement is built only from a row that verifies', () => {
  it('leaves out a row with no verdict, and keeps one that passes or warns', () => {
    const [c1, c2] = columnStack();
    const rows = rowsOf({ column: [{ ...c1!, status: 'none' }, { ...c2!, status: 'ok' }] });
    expect(unverifiedRows(rows).map((r) => r.key)).toEqual([c1!.key]);
    expect(verifiedRows(rows).column.map((r) => r.key)).toEqual([c2!.key]);
    expect(unverifiedRows(rowsOf({ column: [{ ...c1!, status: 'warn' }] }))).toEqual([]);
    expect(unverifiedRows(rowsOf({ column: [{ ...c1!, status: 'none', isAdopted: true }] }))).toEqual([]);
    expect(handSetUnverifiedRows(rowsOf({ column: [{ ...c1!, status: 'none', isAdopted: true }] })).map((r) => r.key)).toEqual([c1!.key]);
  });

  it('leaves out every wall and zone column of a pier that fails its combined check, though each member passes', () => {
    const w = wall();
    const pier = { key: 'pier:1', name: 'T1', ratio: 1.2, ok: false, combo: 'U', columns: [], shared: 0 };
    const c = { ...columnStack()[0]!, status: 'ok' as const, pier: { key: 'pier:1', name: 'T1', walls: [w.key], host: w.key } };
    const rows = rowsOf({ wall: [{ ...w, status: 'ok', pier }], column: [c] });
    expect(unverifiedRows(rows).map((r) => r.key).sort()).toEqual([c.key, w.key].sort());
    const passing = rowsOf({ wall: [{ ...w, status: 'ok', pier: { ...pier, ok: true, ratio: 0.8 } }], column: [c] });
    expect(unverifiedRows(passing)).toEqual([]);
  });

  it('keeps a hand-set zone column of a pier that fails its combined check, marked not verified, though its own check passes', () => {
    const w = wall();
    const pier = { key: 'pier:1', name: 'T1', ratio: 1.2, ok: false, combo: 'U', columns: [], shared: 0 };
    const c = { ...columnStack()[0]!, status: 'ok' as const, isAdopted: true, pier: { key: 'pier:1', name: 'T1', walls: [w.key], host: w.key } };
    const rows = rowsOf({ wall: [{ ...w, status: 'ok', pier }], column: [c] });
    expect(unverifiedRows(rows).map((r) => r.key)).toEqual([w.key]);
    expect(handSetUnverifiedRows(rows).map((r) => r.key)).toEqual([c.key]);
    expect(verifiedRows(rows).column.map((r) => r.key)).toEqual([c.key]);
    const bars = markUnverified([{ element: 'C1', rows: [c.key], family: 'column', kind: 'colLong', tone: 'long', dia: 16, mandrel: 64, segments: [[[0, 0, 0], [0, 0, 1]]] } as unknown as Rebar3d], rows);
    expect(bars[0]!.unverified).toBe(true);
    const passing = rowsOf({ wall: [{ ...w, status: 'ok', pier: { ...pier, ok: true, ratio: 0.8 } }], column: [c] });
    expect(handSetUnverifiedRows(passing)).toEqual([]);
  });
});

describe('a drawing of reinforcement that does not verify is marked wherever it is shown', () => {
  it('marks a hand-set column that fails, and not a passing one', () => {
    const col = columnStack()[0]!;
    const handSet = { ...col, status: 'fail' as const, isAdopted: true };
    expect(detail(handSet, rowsOf({ column: [handSet] }))).toContain(NOT_VERIFIED);
    expect(detail({ ...col, status: 'ok' }, rowsOf({ column: [col] }))).not.toContain(NOT_VERIFIED);
  });

  it('marks a footing and a stair detail whose bars do not verify, and not passing ones', () => {
    const f = footing(), s = stair();
    expect(f.status === 'ok' || f.status === 'warn').toBe(true);
    expect(detail(f, rowsOf({ footing: [f] }))).not.toContain(NOT_VERIFIED);
    expect(detail({ ...f, status: 'fail' }, rowsOf({ footing: [{ ...f, status: 'fail' }] }))).toContain(NOT_VERIFIED);
    expect(s.status === 'ok' || s.status === 'warn').toBe(true);
    expect(detail(s, rowsOf({ stair: [s] }))).not.toContain(NOT_VERIFIED);
    expect(detail({ ...s, status: 'fail' }, rowsOf({ stair: [{ ...s, status: 'fail' }] }))).toContain(NOT_VERIFIED);
  });

  it('marks a hand-set beam line that fails, and not a passing unadopted line', () => {
    const { line, inLine } = twoSpanLine();
    const html = (isAdopted: boolean, status: 'ok' | 'fail') => render(RcLineDetail, { props: { line: { ...line, isAdopted, status: 'ok' }, spans: inLine.map((s, i) => (i === 0 ? { ...s, status } : { ...s, status: 'ok' as const })) } }).body;
    expect(html(true, 'fail')).toContain(NOT_VERIFIED);
    expect(html(false, 'ok')).not.toContain(NOT_VERIFIED);
  });

  it('draws a hand-set failing row\'s 3D bars in the unverified colour', () => {
    const col = columnStack()[0]!;
    const bar = (rows: string[]): Rebar3d => ({ element: rows.join('+'), rows, family: 'column', kind: 'columnLong', tone: 'long', dia: 16, mandrel: 64, segments: [[[0, 0, 0], [0, 0, 1]]] } as unknown as Rebar3d);
    expect(markUnverified([bar([col.key])], rowsOf({ column: [{ ...col, status: 'fail', isAdopted: true }] }))[0]!.unverified).toBe(true);
    expect(markUnverified([bar([col.key])], rowsOf({ column: [{ ...col, status: 'ok', isAdopted: true }] }))[0]!.unverified).toBeFalsy();
  });
});
