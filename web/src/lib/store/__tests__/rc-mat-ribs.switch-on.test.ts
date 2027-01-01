/**
 * The ribs of a mat, whose soil bends them the other way: their sagging peaks over the columns, so
 * the bars of two neighbouring spans run through the support as one; a 50 cm web keeps in its runs
 * the bars its crack control and its stirrups' legs need; and the spacing of the stirrups is
 * looked at again once all of the line's share one diameter.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { solveExample } from './rc-proposals-verify';
import { buildSheetRows, setSheetCode, type SheetRows } from '../rc-sheets.svelte';
import type { SheetCode } from '../../rc-sheets/types';

const under = (code: SheetCode): SheetRows => { setSheetCode(code); return buildSheetRows(); };
const lineOf = (rows: SheetRows, name: string) => rows.line.find((l) => l.name === name)!;
const spansOf = (rows: SheetRows, name: string) => rows.beam.filter((b) => b.demand.line?.group === lineOf(rows, name).group);
const broken = (rows: SheetRows, name: string) => spansOf(rows, name).flatMap((b) => b.verifications.filter((v) => !v.ok).map((v) => `${b.name} ${v.label}`));

beforeAll(async () => { await wasmSolver.initSolver(); await solveExample('mat-foundation'); }, 300_000);

describe('a rib of a mat', () => {
  it('runs the bars of two spans through the support its sagging peaks over', () => {
    const line = lineOf(under('en1992-1-1'), 'V4');
    const axes = line.spans.slice(1).map((s) => s.x0);
    const through = line.bars.filter((b) => b.kind === 'span' && (b.at?.length ?? 0) > 1);
    expect(through).toHaveLength(1);
    const bar = through[0]!, over = axes.find((x) => Math.abs(x - bar.peak!) < 1e-6)!;
    expect(bar.from).toBeLessThan(over);
    expect(bar.to).toBeGreaterThan(over);
    const there = line.envelope.filter((e) => Math.abs(e.x - over) < 1e-6), run = line.bars.filter((b) => b.kind === 'continuous' && b.face === 'bottom');
    expect(there.length).toBeGreaterThan(0);
    for (const e of there) {
      expect(e.pos).toBeGreaterThan(100);
      expect(e.phiPos).toBeGreaterThanOrEqual(e.pos);
    }
    expect(run).toHaveLength(1);
    expect(line.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
  });

  it('keeps in its run the bars a 50 cm web needs to hold its cracks and its stirrups', () => {
    const rows = under('cirsoc201-2025'), line = lineOf(rows, 'V13'), spans = spansOf(rows, 'V13');
    expect(spans[0]!.demand.b).toBe(0.5);
    expect(Math.min(...line.spanAdopted.map((x) => x.stirrups.legs))).toBeGreaterThanOrEqual(3);
    expect(line.adopted.bottom.count).toBeGreaterThanOrEqual(3);
    expect(line.adopted.top.count).toBeGreaterThanOrEqual(3);
    for (const label of ['rcSheets.v.crack', 'rcSheets.v.stirrupLegs']) expect(spans.flatMap((s) => s.verifications.filter((v) => v.label === label)).length).toBeGreaterThanOrEqual(spans.length);
    expect(broken(rows, 'V13')).toEqual([]);
  });

  it('spaces its stirrups for the diameter they all end up with', () => {
    const rows = under('nsr10-c-2010'), line = lineOf(rows, 'V3');
    expect(new Set(line.spanAdopted.map((s) => s.stirrups.dia)).size).toBe(1);
    const [first] = spansOf(rows, 'V3'), spacing = first!.verifications.find((v) => v.label === 'rcSheets.v.stirrupSpacing')!;
    expect(spacing.ok).toBe(true);
    expect(broken(rows, 'V3')).toEqual([]);
  });
});
