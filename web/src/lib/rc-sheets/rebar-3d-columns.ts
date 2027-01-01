import { placedColumnTies, jointRise, type ColumnRow } from './column-row';
import { columnLayout } from './column-layout';
import { columnTieLayout } from './column-ties';
import { columnHoopShape, columnCrossTieShape, placeCrossTie } from './column-tie-path';
import type { PieceOptions } from './schedule/pieces';
import { columnBarPieces, columnDowel, columnStorey, storeyBars, storeyRun } from './column-run';
import { inwardOf, lapOffset } from './column-stack';
import { roundHoop, spiralPath, spiralShape } from './round/ties';
import { at, barOf, laid, type Frame, type Rebar3d } from './rebar-3d-geometry';
import type { BendRules } from './shape';

/** Which way a bar's top hook turns: toward the section's middle, or along its longer side where the hook would come out through the far face. */
export function topHookWay(bar: { x: number; y: number }, reach: number, d: { b: number; h: number }): [number, number] {
  const l = Math.hypot(bar.x, bar.y), middle: [number, number] = l > 1e-9 ? [-bar.x / l, -bar.y / l] : [1, 0];
  const holds = ([x, y]: [number, number]) => Math.abs(bar.x + x * reach) <= d.b / 2 && Math.abs(bar.y + y * reach) <= d.h / 2;
  const sx = bar.x > 0 ? -1 : 1, sy = bar.y > 0 ? -1 : 1;
  const long: [number, number] = d.h >= d.b ? [0, sy] : [sx, 0];
  return holds(middle) || !holds(long) ? middle : long;
}

export function columnBars3d(rows: readonly ColumnRow[], r: ColumnRow, f: Frame, o: PieceOptions, R: BendRules): Rebar3d[] {
  const out: Rebar3d[] = [];
  const base = { element: r.key, rows: [r.key], family: 'column' as const, ...(r.level !== undefined ? { level: r.level } : {}) };
  const a = r.adopted, s = columnStorey(rows, r), run = storeyRun(r, s, o.code);
  const layout = columnTieLayout(r, o.code, { endZones: o.endZones });
  const floor = jointRise(r.demand, 'bottom');
  for (const { bar, e, toward } of storeyBars(r, s)) {
    const pieces = columnBarPieces(run, bar.dia, e, R).flatMap((pc) => Array.from({ length: pc.count }, () => pc));
    let z = run.from;
    for (const pc of pieces) {
      const [dx, dy] = pc.kind === 'cranked' ? toward : topHookWay(bar, Math.max(...pc.shape.pts.map((p) => Math.abs(p[1]))), r);
      const z0 = z;
      out.push(barOf(pc.shape, laid(pc.shape, f, (u, v) => [bar.x + v * dx, bar.y + v * dy, z0 + u]), { ...base, kind: pc.kind, tone: 'column' }));
      z += pc.shape.pts.reduce((m, p) => Math.max(m, p[0]), 0) - run.own;
    }
  }
  if (s.dowels) {
    for (const bar of columnLayout(r, a, r.cover, r.aggregate).bars) {
      const { shape, from } = columnDowel(r, s.down, bar.dia, R, o.code), n = inwardOf(bar, r), c = lapOffset(bar.dia, bar.dia);
      out.push(barOf(shape, laid(shape, f, (u) => [bar.x + c * n[0], bar.y + c * n[1], from + u]), { ...base, kind: 'dowel', tone: 'dowel' }));
    }
  }
  if (a.ring) {
    const ring = { ...a, eurocodeBends: R.eurocodeBends }, hoop = roundHoop(r.b, ring, r.cover, R), n = Math.max(1, hoop.pts.length - 1);
    if (layout.spiral) {
      const shape = spiralShape(r.b, ring, r.cover, layout.spiral.to - layout.spiral.from, r.winding?.anchor);
      out.push(barOf(shape, spiralPath(shape).map(([x, y, z]) => at(f, x, y, floor + layout.spiral!.from + z)), { ...base, kind: 'spiral', tone: 'tie' }));
    }
    // One bar's diameter of climb, so the ends that run past each other do not share a place.
    for (const y of layout.ties) out.push(barOf(hoop.shape, hoop.pts.map(([u, v], i) => at(f, u, v, floor + y + (a.tieDia / 1000) * (i / n - 0.5))), { ...base, kind: 'hoop', tone: 'tie' }));
    return out;
  }
  const t = a.tieDia;
  const plain = placedColumnTies(r, false, R), confined = a.confined ? placedColumnTies(r, true, R) : plain;
  for (const y of layout.ties) {
    const z = floor + y;
    const inConfined = layout.zones.some(zn => zn.confined && y >= zn.from - 1e-6 && y <= zn.to + 1e-6);
    const { hoop, crossties } = inConfined ? confined : plain;
    const shape = columnHoopShape(hoop, t, R);
    out.push(barOf(shape, laid(shape, f, (u, v) => [hoop.sx * (u + hoop.box.x0), hoop.sy * (v + hoop.box.y0), z]), { ...base, kind: 'hoop', tone: 'tie' }));
    for (const tie of crossties) {
      const cross = columnCrossTieShape(tie, t, R);
      out.push(barOf(cross, laid(cross, f, (u, v) => [...placeCrossTie(tie, u, v), z]), { ...base, kind: 'crossTie', tone: 'tie' }));
    }
  }
  return out;
}
