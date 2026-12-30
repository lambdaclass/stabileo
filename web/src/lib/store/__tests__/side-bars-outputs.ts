/** The side bars a building's beams take for torsion and skin are in every output that is built from: the line, its bending schedule, its plans and the model. */
import { beforeAll, describe, it, expect } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import type { LineLayout } from '../../rc-sheets/beam-line';
import { makeFmt } from '../../rc-sheets/format';
import { sideBarsOf } from '../../rc-sheets/line-geometry';
import { beamPlans } from '../../rc-sheets/plans/beam-elevation';
import { rebar3d, type Rebar3dFrames } from '../../rc-sheets/rebar-3d';
import { WORLD } from '../../rc-sheets/rebar-3d-geometry';
import { scheduleElements } from '../../rc-sheets/schedule/pieces';
import { developedLength, shapeWeight } from '../../rc-sheets/shape';
import { sideBarsPlaced, torsionOnFace } from '../../rc-sheets/side-bars';
import type { SheetCode } from '../../rc-sheets/types';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { solveExample } from './rc-proposals-verify';

const none = () => null;
const frames: Rebar3dFrames = { line: () => WORLD, column: none, wall: none, footing: none, strap: none, slabSoffit: none };
const fmt = makeFmt('.');
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

function check(code: SheetCode, l: LineLayout): number {
  const placed = l.spanAdopted.map((a) => sideBarsPlaced(a)), at = `${code} ${l.name}`, sides = l.sides ?? [];
  expect(sides.map((s) => [s.span, s.perSide, s.dia]), at).toEqual(placed.flatMap((p, k) => (p.perSide ? [[k, p.perSide, p.dia]] : [])));
  if (!sides.length) return 0;
  const bars = sum(sides.map((s) => s.count));

  const pieces = scheduleElements({ line: [l], column: [], slab: [], wall: [] }, { code, slabCover: 0.02 })[0]!.pieces.filter((p) => p.kind === 'side');
  expect(sum(pieces.map((p) => p.count)), at).toBe(sum(sides.map((s) => s.count * s.cuts.length)));
  expect(sum(pieces.map((p) => shapeWeight(p.shape, p.count))), at).toBeCloseTo(sum(sides.map((s) => s.weight)), 6);
  for (const p of pieces) expect(developedLength(p.shape), at).toBeLessThanOrEqual(12 + 1e-9);

  const model = rebar3d({ line: [l], column: [], slab: [], wall: [] }, frames, { code, slabCover: 0.02 }).filter((b) => b.kind === 'side');
  expect(model, at).toHaveLength(bars);
  const hMax = Math.max(...l.spans.map((s) => s.h));
  // A 180° hook goes round the column's outer bar, 16 mm past where the line's own hooks stop.
  const x0 = Math.min(...l.bars.map((b) => b.from)) - 0.016, x1 = Math.max(...l.bars.map((b) => b.to)) + 0.016;
  for (const b of model) {
    const side = sides.find((s) => s.mark === b.mark)!, sp = l.spans[side.span]!, points = b.segments.flat();
    for (const p of points) {
      expect(p[0], at).toBeGreaterThan(x0 - 1e-9);
      expect(p[0], at).toBeLessThan(x1 + 1e-9);
      expect(Math.abs(p[1]), at).toBeLessThanOrEqual(sp.b / 2 - l.cover + 1e-9);
      expect(p[2], at).toBeGreaterThan(hMax / 2 - sp.h + l.cover);
      expect(p[2], at).toBeLessThan(hMax / 2 - l.cover);
    }
    expect(Math.min(...points.map((p) => p[0])), at).toBeLessThanOrEqual(side.from + 1e-9);
    expect(Math.max(...points.map((p) => p[0])), at).toBeGreaterThanOrEqual(side.to - 1e-9);
  }

  const drawings = beamPlans(l, [], { code, scale: 50, fmt, tr: (k) => k, maxWidth: 1e6, group: 'g' });
  const elevation = drawings.find((d) => d.key === `${l.key}:elev`)!;
  for (const s of sides) {
    const drawn = elevation.primitives.filter((q) => q.kind === 'line' && q.layer === `ST-ARM-LAT-Ø${s.dia}` && Math.abs(q.a.x - s.from * 1000) < 1e-6 && Math.abs(q.b.x - s.to * 1000) < 1e-6);
    expect(drawn, `${at} ${s.mark}`).toHaveLength(s.perSide);
  }
  const texts = drawings.flatMap((d) => d.primitives.flatMap((q) => (q.kind === 'text' ? [q.text] : [])));
  for (const b of sideBarsOf(l)) expect(texts.some((x) => x.startsWith(`2×${b.bars.count / 2}Ø${b.bars.dia} L=`)), `${at} ${b.mark}`).toBe(true);
  return bars;
}

export function describeSideBars(example: string, codes: SheetCode[]): void {
  describe(`side bars from the design to the bending schedule: ${example}`, () => {
    beforeAll(async () => { await wasmSolver.initSolver(); await solveExample(example); }, 300_000);

    it.each(codes)('%s carries each span\'s to its line, schedule, model and plans, and torsion\'s share is on its faces', (code) => {
      setSheetCode(code);
      const rows = buildSheetRows();
      expect(sum(rows.line.map((l) => check(code, l)))).toBeGreaterThan(0);
      for (const r of rows.beam) {
        const s = sideBarsPlaced(r.adopted), share = torsionOnFace(r.adopted.torsionLong);
        if (!r.req.torsionNeglected) expect(s.area + 2 * share, `${code} ${r.name}`).toBeGreaterThanOrEqual(r.req.al - 1e-6);
        expect(r.verifications.filter((v) => /\.(al|alSpacing|alDia|skin|sideBars)$/.test(v.label) && !v.ok), `${code} ${r.name}`).toEqual([]);
      }
    }, 300_000);
  });
}
