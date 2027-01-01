import { PILE_COVER, PILE_EMBED } from './pile-cap';
import type { BarShape, BendRules } from './shape';
import type { CapPiles, FootingRow } from './footing-types';
import type { Fmt } from './format';

/** Sides of the polygon a pile's hoop is drawn and cut with, and how many of them it laps over. */
const HOOP_SIDES = 16, HOOP_LAP = 2;

/**
 * A pile cap's piles as placed, m from the cap's centroid and over its underside: each pile's
 * bars round a ring inside its hoops, from its toe's cover up through the pile head into the cap
 * to the cap's top cover; its hoops, closed and lapped, at their spacing down the shaft.
 */
export interface PileDetail {
  diameter: number; length: number;
  piles: Array<{ x: number; y: number }>;
  bar: { dia: number; shape: BarShape; z0: number; ring: Array<[number, number]> };
  hoop: { dia: number; shape: BarShape; zs: number[] };
}

/** A pile's hoops as written on a drawing: each stretch from its head down, cm, then the rest. */
export const pileHoopText = (h: CapPiles['hoop'], fmt: Fmt): string =>
  `eØ${h.dia} ${[...(h.zones ?? []).map((z) => `c/${cmText(z.spacing, fmt)} (${fmt(z.length, 2)} m)`), `c/${cmText(h.spacing, fmt)}`].join(' · ')}`;
const cmText = (x: number, fmt: Fmt) => fmt(x * 100, Number.isInteger(Math.round(x * 1000) / 10) ? 0 : 1);

/** Where a pile's hoops stand from `top` down to `bottom`, each stretch of `zones` counted from the cap's underside. */
function hoopLevels(h: CapPiles['hoop'], top: number, bottom: number): number[] {
  const ends = (h.zones ?? []).reduce<Array<{ to: number; s: number }>>((l, z) => [...l, { to: (l[l.length - 1]?.to ?? 0) - z.length, s: z.spacing }], []);
  const out: number[] = [];
  for (let z = top; z >= bottom - 1e-9; z -= ends.find((k) => z > k.to + 1e-9)?.s ?? h.spacing) out.push(z);
  return out;
}

export function pileDetail(r: Pick<FootingRow, 'adopted' | 'cover' | 'cap'>, R: BendRules): PileDetail | null {
  const p = r.adopted.piles;
  if (!p || !r.cap) return null;
  const D = p.diameter, db = p.bars.dia / 1000, dh = p.hoop.dia / 1000;
  const ring = D / 2 - PILE_COVER - dh - db / 2;
  const z0 = -p.length + PILE_COVER, zTop = r.adopted.h - r.cap.topCover - (r.adopted.x.dia + r.adopted.y.dia) / 1000;
  const bar: BarShape = { pts: [[0, 0], [zTop - z0, 0]], mandrel: R.mandrel(p.bars.dia, 'longitudinal'), dia: p.bars.dia };
  const rh = D / 2 - PILE_COVER - dh / 2;
  const hoop: BarShape = { pts: Array.from({ length: HOOP_SIDES + HOOP_LAP + 1 }, (_, j) => { const t = (2 * Math.PI * j) / HOOP_SIDES; return [rh * Math.cos(t), rh * Math.sin(t)] as [number, number]; }), mandrel: R.mandrel(p.hoop.dia, 'transverse'), dia: p.hoop.dia };
  const top = PILE_EMBED - dh, bottom = z0 + dh / 2;
  return {
    diameter: D, length: p.length, piles: p.at.map(([x, y]) => ({ x, y })),
    bar: { dia: p.bars.dia, shape: bar, z0, ring: Array.from({ length: p.bars.count }, (_, k) => { const t = (2 * Math.PI * k) / p.bars.count; return [ring * Math.cos(t), ring * Math.sin(t)] as [number, number]; }) },
    hoop: { dia: p.hoop.dia, shape: hoop, zs: [p.hoop, ...(p.hoop.zones ?? [])].every((k) => k.spacing > 0) ? hoopLevels(p.hoop, top, bottom) : [] },
  };
}
