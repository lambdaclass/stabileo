import { ACI_BENDS, barArea } from '../bars';
import { columnArea, columnBars, tiesClear, type ColumnCase, type ColumnContext, type ColumnDemand } from '../column-row';
import { columnBarsClear, heldBars, tiedRule } from '../column-layout';
import { ratioOf, type ColumnAdopted } from '../types';
import type { Aci08Mat } from './basis';
import { utilisation, type RectSection } from './biaxial';
import { avMinOf, phiVnOf, shearState, vcOf } from './beam-shear';

export interface AxisResult { klr: number; lim: number; slender: boolean; m1: number; m2: number; m2min: number; cm: number; pc: number; delta: number; plain: number; total: number }
export interface Tuple { pu: number; mx: number; my: number }
export interface CaseResult { c: ColumnCase; magnified: ColumnCase; x: AxisResult; y: AxisResult; tuples: Tuple[]; ratio: number }

/** M2,min/Pu (10.10.6.5); under the NTC the least eccentricity of every section in compression (5.3.2.1), m. */
export const leastEccentricity = (t: Pick<Aci08Mat, 'set'>, depth: number): number => t.set.ntc?.eccentricity(depth) ?? 0.015 + 0.03 * depth;

export const coverToBar = (c: ColumnContext, tie: number, dia: number) => c.cover + tie / 1000 + dia / 2000;

/**
 * 10.10.1 and 10.10.6 with k = 1: slender past 34 − 12·M1/M2 ≤ 40, and then Mc = δns·max(M2; M2,min),
 * EI = 0.4·Ec·Ig/(1 + βdns); βdns is the share of the axial force the permanent loads bring, and 1 where it is not known.
 * Cm is 1 where M2,min governs or nothing bends the column (10.10.6.4, 10.10.6.5).
 */
export function axis(d: ColumnDemand, t: Aci08Mat, cs: ColumnCase, about: 'x' | 'y'): AxisResult {
  const top = about === 'x' ? cs.mxTop : cs.myTop, bot = about === 'x' ? cs.mxBot : cs.myBot;
  const big = Math.abs(top) >= Math.abs(bot) ? top : bot, small = big === top ? bot : top;
  const m2 = Math.abs(big), m1 = m2 > 1e-9 ? Math.sign(big * small) * Math.abs(small) : 0;
  const depth = about === 'x' ? d.h : d.b, width = about === 'x' ? d.b : d.h, pu = Math.max(0, cs.pu);
  const klr = d.lu / (0.3 * depth), lim = m2 > 0.01 ? Math.min(t.set.ntc ? Infinity : 40, 34 - 12 * m1 / m2) : 22;
  const slender = pu > 0 && klr > lim + 1e-9;
  const m2min = pu * leastEccentricity(t, depth);
  const cm = m2 > m2min && m2 > 0.01 ? Math.max(t.set.cmMin, 0.6 + 0.4 * m1 / m2) : 1;
  const beta = pu > 0 && cs.puD !== undefined ? Math.min(1, Math.max(0, cs.puD / pu)) : 1;
  const ei = 0.4 * t.ec * 1000 * width * depth ** 3 / 12 / (1 + beta);
  const pc = Math.PI ** 2 * ei / (d.lu * d.lu);
  const delta = !slender ? 1 : pu < 0.75 * pc ? Math.max(1, cm / (1 - pu / (0.75 * pc))) : Number.POSITIVE_INFINITY;
  const plain = m2 > 0 ? delta * m2 : 0;
  return { klr, lim, slender, m1, m2, m2min, cm, pc, delta, plain, total: slender ? delta * Math.max(m2, m2min) : m2 };
}

/** The end sections as the analysis gives them; for a slender column, the magnified moments with M2,min about one axis at a time (10.10.6.5). */
export function tuplesOf(cs: ColumnCase, x: AxisResult, y: AxisResult): Tuple[] {
  const ends: Tuple[] = [{ pu: cs.puTop ?? cs.puMin ?? cs.pu, mx: Math.abs(cs.mxTop), my: Math.abs(cs.myTop) }, { pu: cs.puBottom ?? cs.pu, mx: Math.abs(cs.mxBot), my: Math.abs(cs.myBot) }];
  const inner = (cs.inner ?? []).map((q) => ({ pu: q.pu, mx: Math.abs(q.mx), my: Math.abs(q.my) }));
  if (!x.slender && !y.slender) return [...ends, ...inner];
  const axials = cs.puMin !== undefined && cs.puMin < cs.pu - 1e-9 ? [cs.pu, cs.puMin] : [cs.pu];
  const at = (pu: number, mx = 0, my = 0): Tuple[] => [{ pu, mx: Math.max(mx, x.total), my: Math.max(my, y.plain) }, { pu, mx: Math.max(mx, x.plain), my: Math.max(my, y.total) }];
  return [...axials.flatMap((pu) => at(pu)), ...inner.flatMap((q) => at(q.pu, q.mx, q.my))];
}

/** The tuples with the least eccentricity about one axis at a time, where the code asks it of every section. */
export function eccentric(tuples: Tuple[], d: Pick<ColumnDemand, 'b' | 'h'>, t: Aci08Mat): Tuple[] {
  if (!t.set.ntc) return tuples;
  return tuples.flatMap((q) => {
    const mx = Math.max(0, q.pu) * leastEccentricity(t, d.h), my = Math.max(0, q.pu) * leastEccentricity(t, d.b);
    return q.mx >= mx - 1e-12 && q.my >= my - 1e-12 ? [q] : [{ ...q, mx: Math.max(q.mx, mx) }, { ...q, my: Math.max(q.my, my) }];
  });
}

export function governing(tuples: Tuple[]): Tuple[] {
  if (tuples.length <= 8) return tuples;
  const by = (f: (t: Tuple) => number) => tuples.reduce((a, t) => (f(t) > f(a) ? t : a));
  return [...new Set([by((t) => t.pu), by((t) => -t.pu), by((t) => t.mx), by((t) => t.my), by((t) => t.mx + t.my),
    by((t) => (t.mx + t.my) / Math.max(Math.abs(t.pu), 1)), by((t) => t.mx - t.pu * 1e-3), by((t) => t.my - t.pu * 1e-3)])];
}

/** 10.10.2.1: the moments with second-order effects over those of the first order, each at least Pu·e,min. */
export function secondOrder(r: CaseResult): number {
  const pu = Math.max(0, r.c.pu);
  if (pu <= 0) return 1;
  const first = r.c.first ?? r.c;
  const of = (a: AxisResult, floor: number, top: number, bot: number, top1: number, bot1: number) => {
    const t = Math.max(Math.abs(top1), floor, 1e-9), b = Math.max(Math.abs(bot1), floor, 1e-9);
    return Math.max(Math.abs(top) / t, Math.abs(bot) / b, a.slender ? a.total / Math.max(t, b) : 0);
  };
  return Math.max(1, of(r.x, r.x.m2min, r.magnified.mxTop, r.magnified.mxBot, first.mxTop, first.mxBot), of(r.y, r.y.m2min, r.magnified.myTop, r.magnified.myBot, first.myTop, first.myBot));
}

export const sectionOf = (d: ColumnDemand, a: ColumnAdopted, c: ColumnContext): RectSection => ({ b: d.b, h: d.h, bars: columnBars(d, a, c) });

export const utilOf = (sec: RectSection, t: Aci08Mat, demands: Tuple[]): number =>
  demands.reduce((w, q) => Math.max(w, utilisation(sec, t, q.pu, q.mx, q.my)), 0);

export function evenLayout(d: ColumnDemand, c: ColumnContext, dia: number, tie: number, pitch: number): ColumnAdopted {
  const n = (side: number) => Math.max(0, Math.ceil((side - 2 * coverToBar(c, tie, dia)) / pitch) - 1);
  return { corner: dia, nx: n(d.b), dx: dia, ny: n(d.h), dy: dia, tieDia: tie, tieSpacing: 0 };
}

/** 7.6.3: max(1.5·db; 40 mm) and 4/3 of the aggregate (3.3.2). */
export const clearOk = (d: ColumnDemand, c: ColumnContext, a: ColumnAdopted, share = 4 / 3): boolean =>
  columnBarsClear(d, a, c.cover, c.aggregate, (dia) => Math.max(1.5 * dia, 40, share * (c.aggregate ?? 0)) / 1000) && tiesClear(d, a, c.cover, ACI_BENDS, c.aggregate);

/** 7.10.5.2. */
export const tieMaxOf = (thinnest: number, tie: number, minDim: number): number => Math.min(16 * thinnest / 1000, 48 * tie / 1000, minDim);

/** 7.10.5.3: every corner and alternate bar held, and none farther than 150 mm clear from a held one. */
export function crosstiesOf(d: ColumnDemand, a: ColumnAdopted, c: ColumnContext): { x: number; y: number } {
  const held = (side: number, n: number) => heldBars(n, (side - 2 * coverToBar(c, a.tieDia, a.corner)) / (n + 1), a.corner, tiedRule(0.15)).length;
  return { x: held(d.b, a.nx), y: held(d.h, a.ny) };
}

/** φ·Vn each way: with ties that miss the spacing of 11.4.5 or the least area of 11.4.6.3, half of φ·Vc (11.4.6.1), or under the NTC the floor of Vc without stirrups. */
export function shearRatios(d: ColumnDemand, c: ColumnContext, t: Aci08Mat, a: ColumnAdopted, ct: { x: number; y: number }): Array<{ x: number; y: number; px: number; py: number }> {
  const dx = d.h - coverToBar(c, a.tieDia, a.corner), dy = d.b - coverToBar(c, a.tieDia, a.corner), ag = d.b * d.h;
  return d.cases.map((cs) => {
    const strength = (vu: number, bw: number, depth: number, legs: number) => {
      const s = shearState(t, bw, depth, vu, cs.puMin ?? cs.pu, ag);
      const counts = a.tieSpacing > 0 && a.tieSpacing <= s.sMax + 1e-6 && legs * barArea(a.tieDia) / a.tieSpacing >= avMinOf(t, bw) - 1e-6;
      return counts ? phiVnOf(t, s, { dia: a.tieDia, legs, spacing: a.tieSpacing }) : t.set.phiShear * (t.set.ntc ? vcOf(t, bw, depth, cs.puMin ?? cs.pu, ag, 0) : 0.5 * s.vc);
    };
    const vx = Math.abs(cs.vx ?? 0), vy = Math.abs(cs.vy ?? 0);
    const px = strength(vx, d.b, dx, 2 + ct.x), py = strength(vy, d.h, dy, 2 + ct.y);
    return { x: ratioOf(vx, px), y: ratioOf(vy, py), px, py };
  });
}

/** NTC 5.5.3.9: past half of the strength both ways, the two shares add to 1.5 at most. */
export const biaxialShear = (r: { x: number; y: number }): number => (r.x > 0.5 && r.y > 0.5 ? (r.x + r.y) / 1.5 : 0);

/** NTC 6.4.3.2.1: the ties' area over the least of each direction. */
export function leastTies(d: Pick<ColumnDemand, 'b' | 'h'>, t: Aci08Mat, a: ColumnAdopted, ct: { x: number; y: number }): number {
  const of = (bw: number, legs: number) => ratioOf(avMinOf(t, bw), legs * barArea(a.tieDia) / Math.max(a.tieSpacing, 1e-9));
  return Math.max(of(d.b, 2 + ct.x), of(d.h, 2 + ct.y));
}

export function anyTension(d: ColumnDemand, tuples: Tuple[]): boolean {
  const ac = d.b * d.h, wx = ac * d.h / 6, wy = ac * d.b / 6;
  return tuples.some((q) => q.pu / ac - q.mx / wx - q.my / wy < 0);
}

export const areaOf = columnArea;
