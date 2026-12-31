import { shearToResist } from './beam';
import { ELASTIC_R, OVERSTRENGTH_103, PHI_103, STEEL_MOST, limitedMost, type Ductility103, type Edition103, type Limit103, type Settings103 } from './basis';

/** The largest R of a wall system (Part I, table 5.1), and the largest μ of 2005 (table 3.1). */
const WALL_R = 7, WALL_MU = 6;
/** The R (μ) a rule that grows stricter with it takes where none is given. */
export const wallR = (s: Pick<Settings103, 'edition' | 'ductility' | 'r'>): number => s.r ?? (s.ductility === 'limited' ? limitedMost(s.edition) : s.edition === '2021' ? WALL_R : WALL_MU);
/** The μ behind the constants of 2021, which are those of 2005 written for one ductility. */
const muOf = (s: Pick<Settings103, 'edition' | 'ductility' | 'r'>, of2021: { full: number; limited: number }): number => (s.edition === '2021' ? of2021[s.ductility] : wallR(s));

/** How far up from the critical section a wall may hinge, m: 3.5.3 (2021), 3.5.6.2 (a) (2005). */
export const wallHinge = (e: Edition103, lw: number, hw: number): number => { const h = Math.max(lw, hw / 6); return e === '2021' ? Math.min(h, 2 * lw) : h; };

export interface EdgeInput { lw: number; hw: number; ln: number; rhoEnd: number; fc: number; fy: number; oneCurtain: boolean }

/** bcr of the wall's ends, m: [3-2], [7-18]; (3-3). */
export function criticalThickness(s: Pick<Settings103, 'edition' | 'ductility' | 'r'>, o: EdgeInput): { value: number; kcr: number; xi: number } {
  const ar = o.hw / o.lw, xi = Math.max(0.1, 0.3 - (o.rhoEnd * o.fy) / (2.5 * o.fc)), kcr = Math.min(1, o.ln / ((0.25 + 0.055 * ar) * o.lw));
  return { value: ((o.oneCurtain ? 1.25 : 1) * kcr * (muOf(s, { full: 5, limited: 3 }) + 2) * (ar + 2) * o.lw) / (1700 * Math.sqrt(xi)), kcr, xi };
}
/** The least b/Ln of the wall's ends: [3-6], [7-19]; (3-7). */
export const edgeSlenderness = (s: Pick<Settings103, 'edition' | 'ductility' | 'r'>): number => (s.edition === '2021' ? (s.ductility === 'full' ? 0.06 : 0.05) : 0.04 * (1 + wallR(s) / 10));
/** The storeys from which 3.3 bounds the ends. */
export const EDGE_STOREYS = 3;
/** The largest R (μ) of a wall with one curtain (3.3.2). */
export const ONE_CURTAIN_R = 4;
/** An edge element's least area, m²: [3-5], (3-6). */
export const edgeArea = (bcr: number, lw: number): number => Math.max(bcr ** 2, (bcr * lw) / 10);

/** The share of the length at each end of a wall with a least of its own. */
export const END_SHARE = 0.15;
/** The least and most vertical steel of a wall: 3.5.4. `end` and `web` where it may hinge, `above` elsewhere. */
export function verticalRatios(e: Edition103, fc: number, fy: number): { end: number; web: number; webOfEnd: number; above: number; most: number; lapped: number } {
  const most = 16 / fy, lapped = 21 / fy;
  if (e === '2005') { const least = 0.7 / fy; return { end: least, web: least, webOfEnd: 0, above: least, most, lapped }; }
  const web = Math.sqrt(fc) / (5.2 * fy);
  return { end: Math.sqrt(fc) / (2.6 * fy), web, webOfEnd: 0.3, above: web, most, lapped };
}
/** Whether a thickness, m, takes two curtains by itself. */
export const twoCurtainsBy = (e: Edition103, b: number): boolean => (e === '2021' ? b >= 0.2 - 1e-9 : b > 0.2 + 1e-9);
/** The thickest vertical bar, mm. */
export const thickestVertical = (d: Ductility103, b: number): number => (b * 1000) / (d === 'full' ? 10 : 8);

/** The local ratio over which the vertical bars are held (3.5.6.2, 7.4.4), and the widest spacing of what holds them, in their diameters. */
export const holdingOf = (d: Ductility103, fy: number): { from: number; hinge: number; above: number } => ({ from: (d === 'full' ? 2 : 3) / fy, hinge: d === 'full' ? 6 : 10, above: 12 });
/** Bars between two held ones need nothing up to `apart`, nor bars deeper than `deep`, m. */
export const HELD_103 = { apart: 0.2, deep: 0.075 } as const;

/** cc, m: [3-13], [7-20]; (3-11). */
export const criticalAxis = (s: Pick<Settings103, 'edition' | 'ductility' | 'r'>, phi: number, lw: number): number => ((0.3 * phi) / muOf(s, { full: 6, limited: 3 })) * lw;
/** The share of cc from which the wall takes two curtains; with limited ductility, confinement too (7.4.5). */
export const TWO_CURTAINS_AXIS = 0.8;
/** How much of the neutral axis is confined, m. */
export const confinedLength = (e: Edition103, c: number, cc: number): number => (e === '2021' ? c : Math.max(c - 0.7 * cc, 0.5 * c));
export interface WallCore { c: number; lw: number; ratio: number; fc: number; fyt: number }
/** Ash over s·h'': [3-15], [7-21]; (3-14). */
export const wallAsh = (s: Pick<Settings103, 'edition' | 'ductility' | 'r'>, o: WallCore): number =>
  (muOf(s, { full: 6, limited: 3 }) / 40 + 0.1) * o.ratio * (o.fc / Math.min(o.fyt, STEEL_MOST.transverse)) * Math.max(0, o.c / o.lw - 0.07);
/** The widest spacing of a confined end's hoops, m. */
export const confinedSpacing = (d: Ductility103, db: number, b: number): Limit103[] =>
  d === 'full' ? [{ name: '6·db', value: (6 * db) / 1000 }, { name: 'b/2', value: b / 2 }, { name: '150 mm', value: 0.15 }] : [{ name: '10·db', value: db / 100 }, { name: 'b', value: b }, { name: '200 mm', value: 0.2 }];

/** φow: the critical section's strength at its bars' overstrength over what the earthquake asks of it. */
export const wallOverstrength = (mn: number, me: number): number => (me > 0 ? (OVERSTRENGTH_103 * mn) / me : Infinity);
/** ωv under static forces, by the building's storeys. */
export const wallDynamic = (storeys: number): number => (storeys <= 6 ? 0.9 + storeys / 10 : Math.min(1.8, 1.3 + storeys / 30));
/** ωv* where frames share the shear, ηv the walls' part of it at the base. */
export const dualDynamic = (omega: number, share: number): number => 1 + (omega - 1) * Math.min(1, Math.max(0, share));
/** What an elastic response asks over VE: R/1.5, and μ in 2005. */
export const elasticWall = (s: Pick<Settings103, 'edition' | 'r'>): number | undefined => (s.r === undefined ? undefined : Math.max(1, s.edition === '2021' ? s.r / ELASTIC_R[2021] : s.r));

export interface WallShearDemand { ve: number; vg: number; factor: number; base?: { v: number; share: number } }
/** The Vn a storey must reach, kN: [3-17], (3-15), no less than the envelope of a dual system's upper storeys (4.3.2.2). VG counts in 2021 only. */
export function wallShearDemand(s: Pick<Settings103, 'edition' | 'r'>, o: WallShearDemand): { vu: number; capped: boolean; byEnvelope: boolean } {
  const ve = Math.abs(o.ve), most = elasticWall(s), own = shearToResist(s.edition === '2021' ? Math.abs(o.vg) : 0, o.factor * ve, most === undefined ? undefined : most * ve), floor = o.base ? o.base.v * o.base.share : 0;
  return { vu: Math.max(own.vn, floor), capped: own.capped, byEnvelope: floor > own.vn + 1e-9 };
}
/** The share of the critical section's shear at `z` over it, in a dual system (figure 4.3). */
export const shearEnvelope = (z: number, hw: number): number => Math.max(0.5, 1 - (1.5 * Math.max(0, z)) / hw);
/** The share of the critical section's strength a wall keeps at `z` over it: figure 3.4, and 4.2 with `head` the share of the moment that turns back over it. */
export const momentEnvelope = (z: number, lw: number, hw: number, head = 0): number => Math.min(1, 1 - (1 - head) * ((z - lw) / hw));

const ACV = 0.8;
/** 0.8·bw·Lw, m². */
export const shearArea = (bw: number, lw: number): number => ACV * bw * lw;

/** The largest vu, MPa: 3.6.2, 7.4.6.3; 3.6.2.2 and 3.6.2.3 of 2005. */
export function wallShearMost(s: Pick<Settings103, 'edition' | 'ductility' | 'r'>, fc: number, o: { hinge: boolean; phi: number }): { value: number; text: string } {
  const root = Math.sqrt(fc);
  if (o.hinge) { const r = s.edition === '2021' && s.ductility === 'limited' ? 3 : wallR(s); return { value: (o.phi / r + 0.15) * root, text: `(φow/${r} + 0.15)·√f'c` }; }
  const terms: Limit103[] = [{ name: "0.20·f'c", value: 0.2 * fc }, { name: "1.10·√f'c", value: 1.1 * root }, { name: '9 MPa', value: 9 }];
  const w = terms.reduce((p, q) => (q.value < p.value ? q : p));
  return { value: w.value, text: w.name };
}

export interface WallVc { fc: number; pu: number; ag: number; lw: number; mu: number; vu: number }
/** vc of a wall, MPa: 3.6.3.1, 7.4.6.2; 3.6.2.4, 7.4.6.3 of 2005. */
export function wallVc(s: Pick<Settings103, 'edition' | 'ductility' | 'r'>, o: WallVc, hinge: boolean): number {
  const root = Math.sqrt(o.fc), sigma = o.pu / o.ag / 1000, plain = 0.27 * root + sigma / 4;
  if (hinge) {
    if (s.edition === '2021') return Math.max(0, (s.ductility === 'full' ? 0.067 : 0.135) * root + sigma / 4);
    const full = sigma > 0 ? 0.6 * Math.sqrt(sigma) : 0;
    return s.ductility === 'full' ? full : Math.max(0, full, ((5 - wallR(s)) / 4) * plain);
  }
  const arm = o.vu > 0 ? o.mu / o.vu - o.lw / 2 : 0;
  return Math.max(0, Math.min(plain, arm > 0 ? 0.05 * root + (o.lw * (0.1 * root + 0.2 * sigma)) / arm : Infinity));
}

/** The least steel each way against shear, as a ratio. */
export const leastWeb = (fy: number): number => 0.7 / fy;
/** The widest spacing of each mesh, m. */
export const meshSpacing = (lw: number, bw: number): { horizontal: number; vertical: number } => ({ horizontal: Math.min(lw / 5, 3 * bw, 0.45), vertical: Math.min(lw / 3, 3 * bw, 0.45) });
/** Vs, kN, of `av` cm² every `s` m. */
export const wallVs = (av: number, fyt: number, lw: number, s: number): number => (av * 1e-4 * Math.min(fyt, STEEL_MOST.transverse) * 1000 * ACV * lw) / s;

/** Avf, cm², across a joint between two castings: [3-32], (3-26). */
export const jointSteel = (vu: number, pu: number, mu: number, fy: number, phi: number): number => Math.max(0, (vu - phi * mu * pu) / (phi * mu * fy * 1000)) * 1e4;

/** Aspect under which a wall is squat (3.9). */
export const squatUnder = (e: Edition103): number => (e === '2021' ? 2 : 3);
export interface SlidingInput { voe: number; asw: number; af: number; fc: number; fy: number; phi: number; r: number }
/** What slides at a squat wall's base, kN: its dowels and friction against VoE, and what is left to diagonal bars (3.9.1). */
export function sliding(e: Edition103, o: SlidingInput): { dowel: number; friction: number; rd: number; diagonal: number } {
  const dowel = 0.25 * o.asw * 1e-4 * o.fy * 1000, friction = 0.25 * o.fc * o.af * 1000, has = dowel + friction;
  const rd = Math.min(1, 1.6 - ((e === '2021' ? 1.95 : 2.2) * o.phi) / o.r);
  return { dowel, friction, rd, diagonal: o.voe > has && rd > 0 ? rd * (o.voe - has) : 0 };
}
/** The storeys' shear of a wall no taller than it is long: [3-44], (3-41). */
export const stockyFactor = (aspect: number, phi: number, omega: number): number => (aspect <= 1 ? phi * aspect : phi * omega);

/** m from the floor to each group of laps of a hinge zone's verticals, a third of them at a level (half under limited ductility), or null where the storey has no room for them apart: 3.7.1, 3.7.2. */
export function lapRises(s: Pick<Settings103, 'edition' | 'ductility'>, lap: number, room: number): number[] | null {
  const groups = s.ductility === 'full' ? 3 : 2, steps = s.edition === '2005' && s.ductility === 'full' ? [2 * lap] : [1.5 * lap, lap];
  const step = steps.find((x) => (groups - 1) * x + lap <= room + 1e-9);
  return step === undefined ? null : Array.from({ length: groups }, (_, i) => i * step);
}
/** The same for bars joined by couplers: half of them at a level, 0.60 m apart (3.7.3), or all at one under limited ductility. */
export const couplerRises = (s: Pick<Settings103, 'ductility'>): number[] => (s.ductility === 'full' ? [0.6, 1.2] : [0.6]);
/** The leg across each lap of bars of `db` mm, cm², held every `spacing` m: [2.2-29]. */
export const lapLeg = (db: number, fy: number, fyt: number, spacing: number): number => (db / 48) * (fy / fyt) * spacing * 10;

/** PoE at a level, kN, of the coupling beams' overstrength shears over it: [3-35], (3-29). */
export const couplingAxial = (over: readonly number[]): number => (1 - Math.min(20, over.length) / 80) * over.reduce((t, v) => t + v, 0);
export const COUPLED = { least: 1 / 3, most: 2 / 3 } as const;

export interface CouplingShape { ln: number; h: number; b: number; d: number; fc: number }
/** Whether a coupling beam goes without diagonal bars: 3.8.1.2, 7.4.8; 7.4.7 (a) of 2005. */
export function plainCoupling(s: Pick<Settings103, 'edition' | 'ductility' | 'r'>, o: CouplingShape, vu: number): { plain: boolean; limit: number; share: number } {
  const slender = o.ln / o.h, share = s.ductility === 'full' ? 0.1 : s.edition === '2021' ? 0.2 : 0.1 * (5 - wallR(s));
  const limit = share * slender * Math.sqrt(o.fc) * o.b * o.d * 1000;
  return { plain: vu <= limit || (s.edition === '2021' && slender > 2), limit, share };
}
/** Each group of diagonal bars, cm²: [3-34], (3-28). */
export const couplingDiagonal = (v: number, fy: number, sin: number): number => (v / (2 * PHI_103.flexure * fy * 1000 * sin)) * 1e4;
/** What the diagonals carry at their overstrength, kN. */
export const couplingOverstrength = (area: number, fy: number, sin: number): number => 2 * area * 1e-4 * OVERSTRENGTH_103 * fy * 1000 * sin;
/** ld of the diagonal bars into each wall, fy·ρ of the bars and stirrups that hold them over the whole beam, and how far into the walls those bars go at most, m (3.8.1.4 (b), 3.8.1.5). */
export const COUPLING_103 = { anchorage: 1.5, held: 2.1, enters: 0.15 } as const;
