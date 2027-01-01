import { PHI_103, aggregateFactor, basicShearStress, elasticR, leastOf, shearStressLimit, type Ductility103, type Edition103, type Settings103 } from './basis';

export interface BeamShape103 {
  /** m; `ln` between the columns' faces. */
  b: number; h: number; ln: number;
  /** Cast with a slab on one side at least. */
  flanged: boolean;
  cantilever?: boolean;
}

/** The slenderness of 2.2.1 and the least web: each with what it reaches. */
export function beamSlenderness(e: Edition103, d: BeamShape103) {
  const long = d.cantilever ? 15 : 25, stocky = d.cantilever ? 60 : 100;
  return {
    length: { value: d.ln / d.b, most: d.flanged ? (e === '2021' ? 1.5 * long : long / 0.7) : long },
    /** Ln·hb/bw², which a web cast with its slab is not held to. */
    area: d.flanged ? null : { value: (d.ln * d.h) / d.b ** 2, most: stocky },
    width: { value: d.b, least: e === '2021' ? 0.18 : 0.2 },
  };
}

/** The widest web that takes what a column hands it, m: `across` and `along` are the column's sides about the beam. */
export const widestWeb = (across: number, along: number): number => Math.min(across + 0.5 * along, 2 * across);

export interface SlabSide103 {
  /** m; the slab's depth, and the clear way to the next beam with its depth where they are known. */
  hs: number; clear?: number; next?: number;
}

/** How far past the web's face the slab's bars pull with the beam, m: 2.2.3.2.2, and 2.2.4.2 of 2005. */
export function slabReach(e: Edition103, d: { b: number; h: number; lb: number }, side: SlabSide103): number {
  if (e === '2005') return Math.max(0, Math.min(d.lb / 4, ...(side.clear === undefined ? [] : [(side.clear + d.b) / 2])) - d.b / 2);
  const shared = side.clear === undefined ? [] : [(side.clear * d.h) / (d.h + (side.next ?? d.h))];
  return Math.min(d.lb / 8, 8 * side.hs, d.h, ...shared);
}

export const beamHingeLength = (h: number): number => 2 * h;

/** The most tension steel of a hinge zone over bw·d. */
export const beamRhoMost = (fc: number, fy: number): number => Math.min((fc + 10) / (6 * fy), 0.025);

/** The least over bw·d; in 2021 more where the flange is what pulls, and more still in a cantilever. */
export function beamRhoLeast(e: Edition103, fc: number, fy: number, o: { flangeInTension?: boolean; cantilever?: boolean } = {}): number {
  if (e === '2005') return Math.sqrt(fc) / (4 * fy);
  const [root, flat] = o.flangeInTension ? (o.cantilever ? [0.5, 2.8] : [0.4, 2.2]) : [0.25, 1.4];
  return Math.max(root * Math.sqrt(fc), flat) / fy;
}

/** The compression steel of a hinge over its tension steel. */
export const compressionShare = (d: Ductility103): number => (d === 'full' ? 1 / 2 : 3 / 8);
/** Of the larger hogging steel at the ends, what runs all along; and the two bars of 12 mm in each face. */
export const RUN_103 = { share: 1 / 4, bars: 2, dia: 12, area: 2 * Math.PI * 0.36 } as const;
/** The least hoop, mm; the first one from the face and the furthest two held bars may stand apart, m. */
export const BEAM_HOOPS_103 = { dia: 6, first: 0.05, apart: 0.2 } as const;

/** The hoops of a hinge zone, m; `oneWay` where it only ever yields in one sense. */
export function beamHoops103(s: Ductility103, d: number, thinnest: number, oneWay = false) {
  const db = s === 'full' && !oneWay ? 6 : 10;
  return leastOf([oneWay ? { name: 'd/3', value: d / 3 } : { name: 'd/4', value: d / 4 }, { name: `${db}·db`, value: (db * thinnest) / 1000 }]);
}

/** The bars that run through a column, mm. */
export const throughBar = (along: number): number => (along * 1000) / 25;

export interface FaceMoments103 { neg: number; pos: number }

/** The shear of both hinges at their overstrength over the clear length, kN: the larger of the two senses. */
export const swayShear = (start: FaceMoments103, end: FaceMoments103, ln: number): number => Math.max(start.neg + end.pos, start.pos + end.neg) / ln;

/** What a section's own strength must reach, kN: the capacity shear, or what the elastic response asks over its φ where it is less. */
export function shearToResist(gravity: number, sway: number, elastic?: number): { vn: number; own: number; capped: boolean } {
  const own = gravity + sway, cap = elastic === undefined ? Infinity : (gravity + elastic) / PHI_103.shear;
  return { vn: Math.min(own, cap), own, capped: cap < own - 1e-9 };
}

/** VE of the elastic response, kN, of the shear `ve` an earthquake reduced by R gave. */
export const elasticShear = (ve: number, s: Pick<Settings103, 'edition' | 'r'>): number | undefined => { const k = elasticR(s); return k === undefined ? undefined : k * Math.abs(ve); };

/** vc of a beam, MPa: nothing in a hinge of full ductility, half of it in one of limited. */
export function beamVc(s: Pick<Settings103, 'edition' | 'ductility'>, o: { fc: number; rho: number; aggregate: number; hinge: boolean }): number {
  const v = aggregateFactor(s.edition, o.aggregate) * basicShearStress(o.fc, o.rho);
  return o.hinge ? (s.ductility === 'full' ? 0 : v / 2) : v;
}

export const beamShearMost = (fc: number, b: number, d: number): number => shearStressLimit(fc) * b * d * 1000;

/** The shear past which a hinge that turns both ways needs diagonal bars, kN; `reverse` is the shear of the other sense over it, signed. */
export function diagonalFrom(fc: number, b: number, d: number, reverse: number): number {
  if (reverse > -0.2) return Infinity;
  return 0.25 * (2 + Math.max(-1, reverse)) * Math.sqrt(Math.min(fc, 50)) * b * d * 1000;
}

/** The farthest hoops past the hinges, m; closer where they carry more than 0.07·f'c. */
export function beamShearSpacing(fc: number, b: number, d: number, vs: number) {
  const close = vs > 0.07 * fc * b * d * 1000;
  return leastOf(close ? [{ name: 'd/4', value: d / 4 }, { name: '300 mm', value: 0.3 }] : [{ name: 'd/2', value: d / 2 }, { name: '600 mm', value: 0.6 }]);
}

/** How far into its column a bar yields before its anchorage starts, m (2.2.9.4). */
export const yieldReach = (depth: number, dia: number): number => Math.min(depth / 2, (8 * dia) / 1000);

/** What the hinges bring a span from one of its faces, kN·m: Mo there, Mn turning the other way at the far one, and the shear, kN, its load leaves at the faces (2.2.9.2). */
export interface HingedMoments103 { near: number; far: number; ln: number; vg: number }

/** Where past the face that moment falls to `to`, m. */
export function hingedMomentAt({ near, far, ln, vg }: HingedMoments103, to: number): number {
  if (to >= near) return 0;
  const half = vg / ln, slope = (near + far) / ln + vg, gone = near - to;
  return Math.min(ln, half > 1e-9 ? (slope - Math.sqrt(Math.max(0, slope * slope - 4 * half * gone))) / (2 * half) : gone / slope);
}

/** How far past the face bars cut together run, m: from where they work whole, the face, and from where the rest reach the moment, by their Mo and, unextended, by their Mn (2.2.9.3, C 2.2.9.2). */
export const cutReach103 = (m: HingedMoments103, o: { rest: { mo: number; mn: number }; ld: number; d: number }): number =>
  Math.max(o.ld + o.d, hingedMomentAt(m, o.rest.mo) + CUT_103 * o.d, hingedMomentAt(m, o.rest.mn));
export const CUT_103 = 1.3;

/** Whether a span's load outweighs its hinges' shear, so that the sagging one forms away from the face. */
export const hingesInSpan = (m: HingedMoments103): boolean => m.vg > (m.near + m.far) / m.ln;
