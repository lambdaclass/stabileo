import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { buildSheetRows, type SheetRows } from '../rc-sheets.svelte';
import { framesOf } from '../rc-frames';
import { modelStore } from '../model.svelte';
import { solvedFixture } from './rc-rebar-3d-fixture';

let rows: SheetRows;
beforeAll(async () => {
  await wasmSolver.initSolver();
  await solvedFixture('rc-design-frame');
  rows = buildSheetRows();
}, 240_000);

describe('a building read frame by frame', () => {
  it('stands every column in the frames of its two axes, at its own height', () => {
    const { lines, elevation } = framesOf(rows);
    expect(lines.length).toBeGreaterThan(1);
    const seen = new Map<string, number>();
    for (const l of lines) for (const i of elevation(l.id)!.items) if (i.kind === 'column') {
      seen.set(i.key, (seen.get(i.key) ?? 0) + 1);
      const r = rows.column.find((c) => c.key === i.key)!, z = i.outlines[0]!.map((p) => p[1]);
      const lo = modelStore.nodes.get(r.demand.nodes!.bottom)!, hi = modelStore.nodes.get(r.demand.nodes!.top)!;
      expect([Math.min(...z), Math.max(...z)], r.name).toEqual([lo.z ?? 0, hi.z ?? 0]);
      const s = i.outlines[0]!.map((p) => p[0]), wide = Math.max(...s) - Math.min(...s);
      expect(Math.min(Math.abs(wide - r.b), Math.abs(wide - r.h)), r.name).toBeLessThan(1e-9);
    }
    for (const r of rows.column) expect(seen.get(r.key) ?? 0, r.name).toBeGreaterThan(0);
  });

  it('draws each beam on one frame only, between its own supports, with the envelope its bars were designed for', () => {
    const { lines, elevation } = framesOf(rows);
    const on = new Map<string, number>();
    for (const l of lines) {
      const e = elevation(l.id)!;
      for (const m of e.envelopes) {
        on.set(m.key, (on.get(m.key) ?? 0) + 1);
        const row = rows.line.find((x) => x.key === m.key)!, drawn = e.items.find((i) => i.key === m.key)!;
        const s = drawn.outlines.flat().map((p) => p[0]);
        expect(Math.max(...s) - Math.min(...s), row.name).toBeCloseTo(row.length, 6);
        expect(Math.max(...m.points.map((p) => p.pos))).toBeCloseTo(Math.max(...row.envelope.map((p) => p.pos)), 9);
        expect(Math.max(...m.points.map((p) => p.neg))).toBeCloseTo(Math.max(...row.envelope.map((p) => Math.abs(p.neg))), 9);
        for (const p of m.points) { expect(p.s).toBeGreaterThanOrEqual(Math.min(...s) - 1e-6); expect(p.s).toBeLessThanOrEqual(Math.max(...s) + 1e-6); }
      }
      expect(e.mMax).toBeGreaterThanOrEqual(0);
    }
    expect(on.size).toBeGreaterThan(0);
    for (const [key, n] of on) expect(n, key).toBe(1);
  });

  it('keeps the levels in order and says nothing of an axis it does not have', () => {
    const { lines, elevation } = framesOf(rows);
    for (const l of lines) { const z = elevation(l.id)!.levels.map((q) => q.z); expect(z).toEqual([...z].sort((p, q) => p - q)); }
    expect(elevation('x:none')).toBeNull();
  });
});
