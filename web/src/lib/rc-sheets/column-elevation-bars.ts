import { columnBarOffset, columnLayout } from './column-layout';
import { below, columnStorey, storeyBars } from './column-run';
import type { ColumnRow } from './column-row';
import { CRANK_SLOPE, inwardOf, lapOffset } from './column-stack';
import type { ColumnTieLayout } from './column-ties';

interface ElevationBar {
  incoming: boolean;
  dia: number;
  points: Array<[number, number]>;
}

export function columnElevationBars(row: ColumnRow, rows: readonly ColumnRow[], layout: ColumnTieLayout, bottom: number, top: number): ElevationBar[] {
  const profiles = new Map<string, ElevationBar>();
  const add = (incoming: boolean, dia: number, points: ElevationBar['points']) => {
    const bar = { incoming, dia, points };
    profiles.set(JSON.stringify(bar), bar);
  };
  const placed = columnLayout(row, row.adopted, row.cover, row.aggregate).bars;
  for (const bar of placed) {
    const x = row.b / 2 + bar.x;
    add(false, bar.dia, [[x, layout.lap?.from ?? bottom], [x, top]]);
  }
  const lap = layout.lap;
  if (!lap) return [...profiles.values()];

  const incoming = (dia: number, low: number, lapped: number, shift: number, end: number) => {
    const start = end - shift / CRANK_SLOPE;
    const points: ElevationBar['points'] = [];
    if (bottom < start) points.push([low, bottom]);
    if (start < end && bottom < end) {
      const z = Math.max(bottom, start);
      points.push([low + (lapped - low) * (z - start) / (end - start), z]);
    }
    points.push([lapped, Math.max(bottom, end)], [lapped, lap.to]);
    add(true, dia, points);
  };
  const lower = below(rows, row);
  const storey = lower && columnStorey(rows, lower);
  if (lower && storey?.cranked) {
    const offset = (lower.demand.shift?.[0] ?? 0) - (row.demand.shift?.[0] ?? 0);
    for (const { bar, toward, e } of storeyBars(lower, storey)) {
      const x = row.b / 2 + offset + bar.x;
      incoming(bar.dia, x, x + toward[0] * e, e, storey.e > 0.001 ? 0 : lap.from);
    }
  } else {
    const dowels = lower ? columnStorey(rows, row).dowels : row.step?.dowels;
    const step = dowels ? 0 : row.step?.offset ?? 0;
    for (const bar of placed) {
      const n = inwardOf(bar, row), contact = lapOffset(bar.dia, bar.dia);
      const x = row.b / 2 + bar.x, lapped = x + n[0] * contact;
      if (dowels) {
        add(true, bar.dia, [[lapped, Math.max(bottom, lap.from - (lap.to - lap.from))], [lapped, lap.to]]);
      } else {
        const inset = columnBarOffset(row.adopted, row.cover, row.adopted.corner, true);
        const spreadX = step ? step * bar.x / (row.b / 2 - inset) : 0;
        const spreadY = step ? step * bar.y / (row.h / 2 - inset) : 0;
        const shift = Math.hypot(contact * n[0] - spreadX, contact * n[1] - spreadY);
        incoming(bar.dia, x + spreadX, lapped, shift, step > 0 ? 0 : lap.from);
      }
    }
  }
  return [...profiles.values()];
}
