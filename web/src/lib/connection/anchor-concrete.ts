/**
 * Cast-in headed anchors of a column base, two lines of them, by CIRSOC 201-2025 Chapter 17, in
 * cracked concrete without supplementary reinforcement or grouted-in lugs: φ 0,70 for the modes of
 * the concrete (Tablas 17.5.3(b) and (c)), 0,75 and 0,65 for ductile steel (Tabla 17.5.3(a)).
 *
 *   f'c is taken up to 70 MPa (17.3.1).
 *   Steel (17.6.1, 17.7.1): Nsa = Ase·futa; Vsa = 0,6·Ase·futa, times 0,80 over grout (17.7.1.2.1);
 *   futa ≤ 1,9·fya and 860 MPa.
 *   Breakout in tension (17.6.2): kc = 10 at every depth; near three edges or more, hef is that of
 *   17.6.2.1.2.
 *   Pullout (17.6.3): Np = 8·Abrg·f'c, the net area of the nut, or of a square plate under it.
 *   Side-face blowout (17.6.4), where hef > 2,5·ca1: the anchor at the corner (17.6.4.1.1) and the
 *   line along the edge (17.6.4.2).
 *   Breakout in shear (17.7.2): towards either edge, on a slab no deeper than `depthFor` asks.
 *   Where the lines are closer than the edge the front one takes the whole shear; farther, half of
 *   it, and the back one the whole.
 *   Pryout (17.7.3): kcp·Ncpg of every anchor.
 *
 * mm, MPa, kN.
 */
export interface AnchorGroup {
  fc: number;
  /** Anchors in a line, the distance between its ends and the distance between the two lines. */
  perLine: number; width: number; gap: number;
  diameter: number; Fu: number; Fy?: number; hef: number;
  /** Side of the square plate under the nut; absent, the nut alone. */
  headPlate?: number;
  /** From the outer anchors to the edge of the concrete, on every side; absent, far from them. */
  edge?: number;
}

const PHI = 0.7;

const fcOf = (g: AnchorGroup) => Math.min(g.fc, 70);

/** What a distance between anchors adds to the projected area: no more than 3·hef, or 3·ca1, for each step. */
const reached = (width: number, pitch: number, h: number) => (pitch > 3 * h ? (width / pitch) * 3 * h : width);

const THREADS: ReadonlyArray<{ d: number; pitch: number; flats: number }> = Object.freeze([
  { d: 12, pitch: 1.75, flats: 18 }, { d: 16, pitch: 2, flats: 24 }, { d: 20, pitch: 2.5, flats: 30 }, { d: 24, pitch: 3, flats: 36 },
  { d: 30, pitch: 3.5, flats: 46 }, { d: 36, pitch: 4, flats: 55 }, { d: 42, pitch: 4.5, flats: 65 }, { d: 48, pitch: 5, flats: 75 },
]);

const thread = (d: number) => THREADS.find((t) => t.d >= d) ?? { d, pitch: 0.1 * d, flats: 1.5 * d };

/** Width across flats of the hexagon nut of an anchor, ISO 4032; between two sizes, in proportion to the lesser. */
export function nutFlats(d: number): number {
  const at = THREADS.find((t) => t.d === d);
  return at ? at.flats : Math.min(1.5 * d, thread(d).flats);
}

/** Tensile stress area of an anchor with a metric coarse thread (C 17.6.1.2), mm². */
export const stressArea = (d: number) => (Math.PI / 4) * (d - 0.9743 * thread(d).pitch) ** 2;

/** Net bearing area of the head, mm². */
export function headArea(d: number, plate?: number): number {
  const flats = nutFlats(d), gross = plate && plate > flats ? plate * plate : (Math.sqrt(3) / 2) * flats * flats;
  return gross - (Math.PI * d * d) / 4;
}

/** Thickness with which a plate under the nut bears over its whole side, as 17.6.2.1.3 counts it, mm. */
export const headPlateThickness = (d: number, plate: number) => Math.max(10, Math.ceil((plate - nutFlats(d)) / 2));

/** Concrete the anchors need below the plate, mm. */
export const depthFor = (hef: number) => hef + 100;

const futa = (g: AnchorGroup) => Math.min(g.Fu, 860, g.Fy ? 1.9 * g.Fy : Infinity);
export const steelTension = (g: AnchorGroup) => (0.75 * stressArea(g.diameter) * futa(g)) / 1000;
export const steelShear = (g: AnchorGroup) => (0.65 * 0.8 * 0.6 * stressArea(g.diameter) * futa(g)) / 1000;

const spacing = (g: AnchorGroup) => (g.perLine > 1 ? g.width / (g.perLine - 1) : 0);

/** φNcbg of one line or of both. */
export function breakoutTension(g: AnchorGroup, lines: 1 | 2): number {
  const ca = g.edge ?? Infinity, depth = lines === 2 ? g.gap : 0, far = lines === 2 ? ca : ca + g.gap;
  const near = [ca, ca, ca, far].filter((c) => c < 1.5 * g.hef);
  const h = near.length >= 3 ? Math.min(g.hef, Math.max(Math.max(...near) / 1.5, Math.max(spacing(g), depth) / 3)) : g.hef;
  const r = 1.5 * h, along = (g.perLine > 1 ? reached(g.width, spacing(g), h) : 0) + 2 * Math.min(ca, r), across = Math.min(depth, 3 * h) + Math.min(ca, r) + Math.min(far, r);
  const share = Math.min((along * across) / (9 * h * h), lines * g.perLine), side = ca < r ? 0.7 + (0.3 * ca) / r : 1;
  return (PHI * share * side * 10 * Math.sqrt(fcOf(g)) * h ** 1.5) / 1000;
}

/** φNpn of one anchor. */
export const pullout = (g: AnchorGroup) => (PHI * 8 * headArea(g.diameter, g.headPlate) * fcOf(g)) / 1000;

/** φ of the side-face blowout, as the force of each anchor of the line; null where 17.6.4 does not ask for it. */
export function sideFace(g: AnchorGroup): number | null {
  const ca = g.edge;
  if (ca === undefined || g.hef <= 2.5 * ca) return null;
  const one = (PHI * 13 * ca * Math.sqrt(headArea(g.diameter, g.headPlate)) * Math.sqrt(fcOf(g))) / 1000;
  const line = g.perLine > 1 && spacing(g) < 6 * ca ? ((1 + g.width / (6 * ca)) * one) / g.perLine : one;
  return Math.min(one / 2, line);
}

function towards(g: AnchorGroup, ca1: number, n: number, width: number, pitch: number): number {
  const ca2 = g.edge!, ha = depthFor(g.hef), narrow = ca2 < 1.5 * ca1 && ha < 1.5 * ca1;
  const c = narrow ? Math.min(ca1, Math.max(ca2 / 1.5, ha / 1.5, pitch / 3)) : ca1, r = 1.5 * c;
  const share = Math.min(((reached(width, pitch, c) + 2 * Math.min(ca2, r)) * Math.min(ha, r)) / (4.5 * c * c), n);
  const side = ca2 < r ? 0.7 + (0.3 * ca2) / r : 1, thin = Math.max(1, Math.sqrt(r / ha));
  const le = Math.min(g.hef, 8 * g.diameter), k = Math.min(0.6 * (le / g.diameter) ** 0.2 * Math.sqrt(g.diameter), 3.7);
  return (PHI * share * side * thin * k * Math.sqrt(fcOf(g)) * c ** 1.5) / 1000;
}

/** φVcbg of the base towards its worse edge; null far from them. */
export function breakoutShear(g: AnchorGroup): number | null {
  const ca = g.edge;
  if (ca === undefined) return null;
  const way = (back: number, n: number, width: number, pitch: number) => {
    const front = towards(g, ca, n, width, pitch);
    return back < ca ? front : Math.min(2 * front, towards(g, ca + back, n, width, pitch));
  };
  return Math.min(way(g.gap, g.perLine, g.perLine > 1 ? g.width : 0, spacing(g)), way(g.perLine > 1 ? g.width : 0, 2, g.gap, g.gap));
}

/** φVcpg of every anchor. */
export const pryout = (g: AnchorGroup) => (g.hef < 65 ? 1 : 2) * breakoutTension(g, 2);
