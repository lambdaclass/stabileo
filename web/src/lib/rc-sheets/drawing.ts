import { ACI_BENDS, faceBars } from './bars';
import { flangeTopAcross, type SpanFlange } from './flange-bars';
import { confinedTies } from './column-row';
import { columnLayout } from './column-layout';
import { arcPath, tiePaths, type Pt } from './column-tie-path';
import { roundHoop, windingRadius } from './round/ties';
import { sideLevels, sideOffset } from './side-bars';
import type { BendRules, HookAngle } from './shape';
import type { BarGroup, ColumnAdopted, Stirrups } from './types';


/** A rectangular section to draw, in metres from its bottom-left corner. */
export interface SectionDrawing {
  b: number; h: number; cover: number; tieDia: number;
  bars: Array<{ x: number; y: number; dia: number; side?: true }>;
  /** A beam's inner stirrup legs, as segments. */
  ties: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  /** A column's closed hoop: its centreline from one 135° hook's free end, wrapped round a corner bar, round to the other's; `w` × `h` between centrelines, `box` its straight sides. */
  hoop?: { pts: Pt[]; w: number; h: number; box: { x0: number; y0: number; x1: number; y1: number }; mark?: string };
  /** A column's crossties, each from the free end of one hook to the other's, its straight `leg` tangent to the bars it engages: `hooks` at the start and end. */
  crossties?: Array<{ pts: Pt[]; hooks: [HookAngle, HookAngle]; across: 'h' | 'b'; length: number; leg: [Pt, Pt]; mark?: string }>;
  /** A T or L beam's flange taken in its design: how far it stands out on each side of the web (left as seen from the line's start), its thickness and its effective width, m. */
  flange?: { left: number; right: number; hf: number; bf: number };
  /** The zone the crossties drawn hold in: chapter 18's lo where it has more than the rest of the storey. */
  zone?: 'lo' | 'all';
  /** A round section of diameter `b`: its hoop is a ring, or a turn of a spiral. */
  round?: 'hoops' | 'spiral';
}

/** A beam section: top and bottom bars layer by layer inside the stirrup, those on its sides, and the stirrup's inner legs. */
export function beamSection(b: number, h: number, cover: number, top: readonly BarGroup[], bottom: readonly BarGroup[], st: Stirrups, flange?: { fl: SpanFlange; spread?: BarGroup }, sides?: { perSide: number; dia: number }): SectionDrawing {
  const sd = st.dia;
  const across = flange?.spread ? flangeTopAcross(flange.fl, b, cover, flange.spread.count) : null;
  const web = across && flange?.spread ? withoutGroup(top, flange.spread) : top;
  const bars = [
    ...faceBars(bottom, b, cover, sd).map((x) => ({ x: x.x, y: x.depth, dia: x.dia })),
    ...faceBars(web, b, cover, sd).map((x) => ({ x: x.x, y: h - x.depth, dia: x.dia })),
    ...(across ? across.map((s) => ({ x: b / 2 - s, y: h - cover - flange!.spread!.dia / 2000, dia: flange!.spread!.dia })) : []),
    ...(sides ? sideLevels(h, cover, sd, sides.perSide).flatMap((y) => [-1, 1].map((e) => ({ x: b / 2 + e * sideOffset(b, cover, sd, sides.dia), y, dia: sides.dia, side: true as const }))) : []),
  ];
  const leg = cover + sd / 2000, ties: SectionDrawing['ties'] = [];
  for (let k = 1; k < st.legs - 1; k++) {
    const x = leg + (k * (b - 2 * leg)) / (st.legs - 1);
    ties.push({ x1: x, y1: leg, x2: x, y2: h - leg });
  }
  const out = flange ? flange.fl.bf - b : 0, two = flange?.fl.sides.length === 2;
  return { b, h, cover, tieDia: sd, bars, ties, ...(flange ? { flange: { left: two ? out / 2 : flange.fl.sides[0] === 1 ? out : 0, right: two ? out / 2 : flange.fl.sides[0] === -1 ? out : 0, hf: flange.fl.hf, bf: flange.fl.bf } } : {}) };
}

/** The groups but one of `g`'s count of its diameter: the bars that go elsewhere. */
function withoutGroup(groups: readonly BarGroup[], g: BarGroup): BarGroup[] {
  let left = g.count;
  return groups.map((x) => { if (x.dia !== g.dia || left <= 0) return x; const take = Math.min(left, x.count); left -= take; return { ...x, count: x.count - take }; }).filter((x) => x.count > 0);
}

export interface ColumnSectionOptions {
  /** Draw the crossties of the confinement zones (lo) where they are more than the rest of the storey's. */
  confined?: boolean;
  bends?: BendRules;
  /** The largest aggregate the bars were laid for, mm (`ColumnRow.aggregate`). */
  aggregate?: number;
  /** The marks the bending schedule gives the hoop and, by length between hook corners in m, each crosstie. */
  marks?: { hoop?: string; crossTie?: (length: number) => string | undefined };
}

function roundSection(D: number, cover: number, a: ColumnAdopted, o: ColumnSectionOptions): SectionDrawing {
  const move = ([x, y]: Pt): Pt => [x + D / 2, y + D / 2], r = windingRadius(D, a, cover);
  const pts = a.spiral ? arcPath([0, 0], r, Math.PI / 2, 2 * Math.PI) : roundHoop(D, a, cover, o.bends ?? ACI_BENDS).pts;
  return {
    b: D, h: D, cover, tieDia: a.tieDia, ties: [], crossties: [], zone: 'all', round: a.spiral ? 'spiral' : 'hoops',
    bars: columnLayout({ b: D, h: D }, a, cover, o.aggregate).bars.map((x) => ({ x: x.x + D / 2, y: x.y + D / 2, dia: x.dia })),
    hoop: { pts: pts.map(move), w: 2 * r, h: 2 * r, box: { x0: D / 2 - r, y0: D / 2 - r, x1: D / 2 + r, y1: D / 2 + r }, ...(o.marks?.hoop ? { mark: o.marks.hoop } : {}) },
  };
}

/**
 * A column section: its bars as the design places them; the closed hoop with its two 135° hooks
 * round a corner bar; and each crosstie §25.7.2.3 asks for (chapter 18's in lo where it has more)
 * and each one a row inside takes, laid round the bars they engage with the code's hooks
 * (`tiePaths`), none crossing a bar.
 */
export function columnSection(b: number, h: number, cover: number, a: ColumnAdopted, o: ColumnSectionOptions = {}): SectionDrawing {
  if (o.bends && a.eurocodeBends !== o.bends.eurocodeBends) a = { ...a, eurocodeBends: o.bends.eurocodeBends };
  if (a.ring) return roundSection(b, cover, a, o);
  const bars = columnLayout({ b, h }, a, cover, o.aggregate).bars.map((x) => ({ x: x.x + b / 2, y: x.y + h / 2, dia: x.dia }));
  const R = o.bends ?? ACI_BENDS;
  const plain = { ...a, confined: undefined };
  const held = confinedTies({ b, h }, o.confined ? a : plain, { cover }).along;
  const paths = tiePaths({ b, h }, a, cover, { held, extension: (angle) => R.extension(a.tieDia, angle, 'transverse'), hooks: R.crossTieHooks }, o.aggregate);
  const move = (p: Pt): Pt => [p[0] + b / 2, p[1] + h / 2];
  const box = paths.hoop.box;
  const hoop: NonNullable<SectionDrawing['hoop']> = {
    pts: paths.hoop.pts.map(move), w: box.x1 - box.x0, h: box.y1 - box.y0,
    box: { x0: box.x0 + b / 2, y0: box.y0 + h / 2, x1: box.x1 + b / 2, y1: box.y1 + h / 2 },
    ...(o.marks?.hoop ? { mark: o.marks.hoop } : {}),
  };
  const crossties: NonNullable<SectionDrawing['crossties']> = paths.crossties.map((t) => {
    const mark = o.marks?.crossTie?.(t.length);
    return { pts: t.pts.map(move), hooks: t.hooks, across: t.across, length: t.length, leg: [move(t.leg[0]), move(t.leg[1])], ...(mark ? { mark } : {}) };
  });
  const more = !!a.confined && (held.b.length > confinedTies({ b, h }, plain, { cover }).along.b.length || held.h.length > confinedTies({ b, h }, plain, { cover }).along.h.length);
  return { b, h, cover, tieDia: a.tieDia, bars, ties: [], hoop, crossties, zone: o.confined && more ? 'lo' : 'all' };
}
