import type { Bar } from '../engine/codes/argentina/cirsoc201-section';
import { unbracedClearLimit } from '../codes/cirsoc201/transverse-cage';
import { barArea } from './bars';
import { columnLayout, heldBars, heldOptions, tiedRule } from './column-layout';
import { ringArea, ringChord } from './round/geometry';
import type { ConfinedTies } from './seismic';
import type { ColumnAdopted } from './types';

export const coverToBar = (c: { cover: number }, tie: number, dia: number) => c.cover + tie / 1000 + dia / 2000;

export const innerRowsOf = (a: ColumnAdopted) => (a.inner && (a.inner.nx > 0 || a.inner.ny > 0) ? Math.max(1, a.inner.rows ?? 1) : 0);

/** The bars of a column's section with their areas, m and m², in `columnLayout`'s order: corners, b faces, h faces, inner rows. */
export function columnBars<C extends { cover: number; aggregate?: number }>(d: { b: number; h: number }, a: ColumnAdopted, c: C): Bar[] {
  return columnLayout(d, a, c.cover, c.aggregate).bars.map((p) => ({ x: p.x, y: p.y, area: barArea(p.dia) * 1e-4 }));
}

export const columnArea = (a: ColumnAdopted): number => a.ring ? ringArea(a) : 4 * barArea(a.corner) + 2 * a.nx * barArea(a.dx) + 2 * a.ny * barArea(a.dy)
  + (a.inner ? 2 * innerRowsOf(a) * (a.inner.nx + a.inner.ny) * barArea(a.inner.dia) : 0);

const facePitch = (side: number, n: number, cornerDia: number, c: { cover: number }, tie: number) => (side - 2 * (c.cover + tie / 1000 + cornerDia / 2000)) / (n + 1);

/** The face bars (1 … n, between the corners) crossties hold under §25.7.2.3, symmetric about the face's middle (`heldBars`). */
export function bracedFaceBars(side: number, n: number, dia: number, cornerDia: number, c: { cover: number }, tie: number): number[] {
  return heldBars(n, facePitch(side, n, cornerDia, c, tie), dia, tiedRule(unbracedClearLimit(tie)));
}

/** The face bars crossties hold in the confinement zones: §25.7.2.3's, or the symmetric set of `count` or more that spreads them most evenly. */
export function confinedFaceBars(side: number, n: number, dia: number, cornerDia: number, c: { cover: number }, tie: number, count: number): number[] {
  return heldBars(n, facePitch(side, n, cornerDia, c, tie), dia, tiedRule(unbracedClearLimit(tie), count));
}

/** The counts of crossties along b and along h the confinement zones can take, symmetric on each face, fewest first. */
export function confinedOptions(d: { b: number; h: number }, a: ColumnAdopted, c: { cover: number }): Array<{ x: number; y: number }> {
  const along = (side: number, n: number, dia: number) => heldOptions(n, facePitch(side, n, a.corner, c, a.tieDia), dia, tiedRule(unbracedClearLimit(a.tieDia))).map((x) => x.length);
  const xs = along(d.b, a.nx, a.dx), ys = along(d.h, a.ny, a.dy);
  const out = xs.flatMap((x) => ys.map((y) => ({ x, y })));
  return out.sort((p, q) => p.x + p.y - (q.x + q.y) || Math.max(p.x, p.y) - Math.max(q.x, q.y));
}

/** The crossties in the confinement zones, each face's bars held and the widest run between held bars, hx (§18.7.5.2), m. */
export function confinedTies(d: { b: number; h: number }, a: ColumnAdopted, c: { cover: number }): ConfinedTies & { along: { b: number[]; h: number[] } } {
  if (a.ring) return { x: 0, y: 0, along: { b: [], h: [] }, hx: ringChord(d.b, a, c.cover), held: a.ring, perimeter: a.ring };
  const alongB = confinedFaceBars(d.b, a.nx, a.dx, a.corner, c, a.tieDia, a.confined?.x ?? 0);
  const alongH = confinedFaceBars(d.h, a.ny, a.dy, a.corner, c, a.tieDia, a.confined?.y ?? 0);
  const run = (side: number, n: number, held: number[]) => {
    const pitch = (side - 2 * coverToBar(c, a.tieDia, a.corner)) / (n + 1), at = [0, ...held, n + 1];
    return Math.max(...at.slice(1).map((x, i) => (x - at[i]!) * pitch));
  };
  return {
    x: alongB.length, y: alongH.length, along: { b: alongB, h: alongH },
    hx: Math.max(run(d.b, a.nx, alongB), run(d.h, a.ny, alongH)),
    held: 4 + 2 * (alongB.length + alongH.length), perimeter: 4 + 2 * (a.nx + a.ny),
  };
}
