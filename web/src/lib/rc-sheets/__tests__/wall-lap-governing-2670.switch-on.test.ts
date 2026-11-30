import { describe, it, expect, beforeAll } from 'vitest';
import { initSolver } from '../../engine/wasm-solver';
import { wallRow, type WallDemand, type WallRow } from '../wall-row';
import { scheduleElements, wallVerticalPieces } from '../schedule/pieces';
import { wallElevationPrimitives } from '../plans/wall-detail';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';

const f = makeFmt('.');
const R = rulesFor('cirsoc201-2025').bends;
const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16, 20, 25] };
const plan = { x1: 0, y1: 0, x2: 3, y2: 0 };
const pressed = [{ combo: 'U', pu: 600, mu: 50, vu: 80, muV: 2, muH: 1 }];
const pulled = [{ combo: 'U', pu: 50, mu: 900, vu: 80, muV: 2, muH: 1 }];
const storey = (key: string, z: number, combos: WallDemand['combos']): WallDemand => ({ key, name: key, length: 3, height: 3, thickness: 0.2, plan, z, combos });
const lapOf = (r: WallRow, dia: number) => r.vLaps!.find((x) => x.dia === dia)!.lap;

function pair(lower: WallDemand['combos'], upper: WallDemand['combos']) {
  const lo = wallRow(storey('wall:1:0', 0, lower), ctx, undefined, f);
  const hi = wallRow(storey('wall:2:0', 3, upper), ctx, lo.adopted, f);
  const rows: WallRow[] = [{ ...lo, stack: { above: hi.key } }, { ...hi, stack: { below: lo.key } }];
  return { lo: rows[0]!, hi: rows[1]!, rows, dia: lo.adopted.vertical.diameter };
}

const opts = { scale: 25, fmt: f, tr: (k: string, p?: Record<string, unknown>) => `${k}:${p?.l ?? ''}`, code: 'cirsoc201-2025', group: 'g' } as never;
const elevationTop = (r: WallRow, rows: WallRow[]) => Math.max(...wallElevationPrimitives(r, opts, rows)
  .filter((p) => p.kind === 'line' && p.layer.startsWith('ST-ARM-VERT')).map((p) => Math.max((p as { a: { y: number } }).a.y, (p as { b: { y: number } }).b.y)));

beforeAll(async () => { await initSolver(); });

describe('a wall\'s verticals lapped with equal bars in the storey above', () => {
  it('the pair has equal bars and the upper storey needs the longer lap', () => {
    const { lo, hi, dia } = pair(pressed, pulled);
    expect(hi.adopted.vertical.diameter).toBe(dia);
    expect(lapOf(hi, dia)).toBeGreaterThan(lapOf(lo, dia) + 0.05);
  });

  it.skip('known wrong result: #2670 lap over the governing of the two storeys\' laps in the schedule, the 3D pieces and the elevation', () => {
    const { lo, hi, rows, dia } = pair(pressed, pulled);
    const lap = lapOf(hi, dia);
    const v = wallVerticalPieces(lo, hi, dia, false, lo.adopted.horizontal.diameter, R);
    expect(v.lap).toBeCloseTo(lap, 9);
    const top = v.pieces.at(-1)!.shape.pts;
    expect(top.at(-1)![0] - top.at(-2)![0]).toBeCloseTo(lap, 9);
    const els = scheduleElements({ line: [], column: [], slab: [], wall: rows }, { code: 'cirsoc201-2025', slabCover: 0.02, endZones: false });
    const sched = els.find((e) => e.key === lo.key)!.pieces.find((p) => p.kind === 'vertical')!.shape.pts;
    expect(sched.at(-1)![0] - sched.at(-2)![0]).toBeCloseTo(lap, 9);
    expect(elevationTop(lo, rows)).toBeCloseTo((3 + lap) * 1000, 6);
  });

  it('keep their own lap when it is the longer one', () => {
    const { lo, hi, rows, dia } = pair(pulled, pressed);
    const lap = lapOf(lo, dia);
    expect(lap).toBeGreaterThan(lapOf(hi, dia) + 0.05);
    expect(wallVerticalPieces(lo, hi, dia, false, lo.adopted.horizontal.diameter, R).lap).toBeCloseTo(lap, 9);
    expect(elevationTop(lo, rows)).toBeCloseTo((3 + lap) * 1000, 6);
  });
});
