import { barArea } from '../bars';
import type { WallContext, WallDemand } from '../wall-row';
import type { WallAdopted } from '../types';
import { ratioOf } from '../types';
import { wallEndStrips, wallVerticalBars } from '../wall-member';
import { wallCurtainLayout, wallStripDepth } from '../wall-curtain-layout';
import { fytOf, reducedOf, rootFc, type Aci08Mat } from './basis';
import { vcOf } from './beam-shear';
import { leastEccentricity } from './column-design';
import { uniaxialRatio, type RectSection } from './biaxial';
import { stripCapacity } from './section';

const KN = 1000;
/** DS 60 leaves 9.3.4: a wall that resists earthquakes in shear before its flexural strength takes φ = 0.60. */
const PHI_SEISMIC = 0.6;

/** (11-30) of E.060. */
export const alphaC = (aspect: number): number => 0.25 - 0.08 * Math.min(1, Math.max(0, (aspect - 1.5) / 0.5));

export interface WallShear { vc: number; phi: number; phiVn: number; cap: number }

/** 11.9 with d = 0.8·ℓw; under DS 60, 21.9.4.1 with αc = 0.17, its least, and at most 0.83·Acv·√f'c (21.9.4.4); under E.060, (11-30) with αc from 0.25 at `aspect` = hm/ℓm of 1.5 to 0.17 at 2, which the NTC take on the reduced thickness under 0.63·√f'c·Acv (6.5.5.3). `rhoT` as a ratio, `pu` + in compression, kN. */
export function wallShear(t: Aci08Mat, length: number, thickness: number, rhoT: number, pu: number, aspect = 2): WallShear {
  if (t.set.walls === 'ntc23') {
    const acv = reducedOf(t, thickness) * length, stress = Math.min(0, pu) / (thickness * length * KN), root = rootFc(t.fc), phi = t.set.phiShear;
    const vc = (stress < 0 ? 0.17 * Math.max(0, 1 + stress / 3.5) : alphaC(aspect)) * root * acv * KN, cap = 0.63 * root * acv * KN;
    return { vc, phi, phiVn: Math.min(phi * (vc + rhoT * fytOf(t) * acv * KN), cap), cap };
  }
  const depth = t.set.walls === 'aci' ? 0.8 * length : length, phi = t.set.walls === 'ds60' ? PHI_SEISMIC : t.set.phiShear;
  const area = thickness * depth, squat = t.set.walls === 'e060' ? alphaC(aspect) / 0.17 : 1;
  const vc = squat * vcOf(t, thickness, depth, Math.min(0, pu), thickness * length);
  const cap = phi * 0.83 * rootFc(t.fc) * area * KN;
  return { vc, phi, phiVn: Math.min(phi * (vc + rhoT * fytOf(t) * area * KN), cap), cap };
}

const aspectOf = (d: WallDemand, c: WallContext): number => (c.wallHeight ?? d.height) / d.length;

export interface WallLimits { rhoL: number; rhoT: number; sMaxV: number; sMaxH: number; curtains: 1 | 2; heavy: boolean }

/** The least steel and the largest spacings: 14.3 where Vu stays under half of φVc, 11.9.9 past it; under DS 60, 21.9.2.1 once Vu passes 0.083·Acv·√f'c, in two curtains always (21.9.2.2); under E.060, 11.10.7 up to 0.085·φ·√f'c·Acw and 11.10.10 past it, in two curtains over 200 mm; under the NTC, table 6.5.6.1 up to 0.04·φ·αc·√f'c·Acv, in two curtains from 150 mm where vu reaches 0.19·√f'c. */
export function wallLimits(d: WallDemand, c: WallContext, t: Aci08Mat, bars: { vertical: number; horizontal: number }, rhoT: number): WallLimits {
  const acv = d.length * d.thickness, root = rootFc(t.fc), mexico = t.set.walls === 'ntc23', thin = (dia: number) => dia <= 16 && t.fy >= 420 - 1;
  const heavy = d.combos.some((k) => {
    const s = wallShear(t, d.length, d.thickness, 0, k.pu);
    if (mexico) return Math.abs(k.vu) > 0.04 * s.phi * alphaC(aspectOf(d, c)) * root * acv * KN;
    return Math.abs(k.vu) > (t.set.walls === 'ds60' ? 0.083 * rootFc(t.fc) * acv * KN : t.set.walls === 'e060' ? 0.085 * s.phi * rootFc(t.fc) * acv * KN : 0.5 * s.phi * s.vc);
  });
  const peru = t.set.walls === 'e060', aspect = aspectOf(d, c);
  const least = peru ? { v: 0.0015, h: 0.002 } : { v: thin(bars.vertical) ? 0.0012 : 0.0015, h: thin(bars.horizontal) ? 0.002 : 0.0025 };
  const s = Math.min(3 * d.thickness, t.set.meshMax), curtains: 1 | 2 = mexico ? (d.thickness >= 0.15 - 1e-9 && d.combos.some((k) => Math.abs(k.vu) >= 0.19 * root * acv * KN) ? 2 : 1) : t.set.walls === 'ds60' || d.thickness > (peru ? 0.2 : 0.25) + 1e-9 ? 2 : 1;
  if (!heavy) return { rhoL: least.v, rhoT: least.h, sMaxV: s, sMaxH: s, curtains, heavy };
  if (t.set.walls === 'ds60') return { rhoL: 0.0025, rhoT: 0.0025, sMaxV: s, sMaxH: s, curtains, heavy };
  return {
    rhoL: Math.max(0.0025, Math.min(Math.max(rhoT, 0.0025), 0.0025 + 0.5 * (2.5 - aspect) * (rhoT - 0.0025))), rhoT: 0.0025,
    sMaxV: peru ? s : Math.min(s, d.length / 3), sMaxH: peru ? s : Math.min(s, d.length / 5), curtains, heavy,
  };
}

/** 14.4 through 10.10.6 on a metre of wall under its mean axial force: k = 1, βdns = 0.6 and Cm = 1, so EI = 0.25·Ec·Ig. */
export function wallSlender(t: Aci08Mat, thickness: number, height: number, puPerM: number, m: number): { slender: boolean; delta: number; moment: number } {
  const pu = Math.max(0, puPerM), first = Math.max(Math.abs(m), pu * leastEccentricity(t, thickness));
  if (pu <= 0 || height / (0.3 * thickness) <= 22) return { slender: false, delta: 1, moment: Math.abs(m) };
  const pc = Math.PI ** 2 * 0.25 * t.ec * KN * thickness ** 3 / 12 / height ** 2;
  const delta = pu < 0.75 * pc ? Math.max(1, 1 / (1 - pu / (0.75 * pc))) : Number.POSITIVE_INFINITY;
  return { slender: true, delta, moment: delta * first };
}

export const rhoOf = (m: { diameter: number; spacing: number }, curtains: number, thickness: number) => (m.spacing > 0 ? curtains * barArea(m.diameter) * 1e-4 / (m.spacing * thickness) : 0);

export interface WallEval {
  pm: number[]; inPlane: number[]; outV: number[]; outH: number[]; out: number[]; slender: number[]; shear: number[]; phiVn: number[];
  rhoL: number; rhoT: number; rhoTShear: number; limits: WallLimits; axial: number; delta: number;
}

export function evaluateWall(d: WallDemand, c: WallContext, t: Aci08Mat, a: WallAdopted): WallEval {
  const rhoL = rhoOf(a.vertical, a.curtains, d.thickness), rhoT = rhoOf(a.horizontal, a.curtains, d.thickness);
  const r = { vertical: a.vertical, horizontal: a.horizontal, curtains: a.curtains, ...(a.boundary && a.boundary.count > 0 ? { boundary: a.boundary } : {}) };
  const net = reducedOf(t, d.thickness);
  const inPlane: RectSection = { b: d.length, h: net, bars: wallVerticalBars(d.length, d.thickness, c.cover, r) };
  const centres = wallCurtainLayout(d.thickness, c.cover, a);
  const strip: RectSection = { b: 1, h: net, bars: centres.vertical.map((y) => ({ x: 0, y, area: barArea(a.vertical.diameter) * 1e-4 / a.vertical.spacing })) };
  const eccentric = centres.vertical.length === 1 && centres.vertical[0] !== 0;
  const across = (axial: number, m: number) => Math.max(uniaxialRatio(strip, t, Math.PI / 2, axial, m), eccentric ? uniaxialRatio(strip, t, -Math.PI / 2, axial, m) : 0);
  const horizontal = stripCapacity({ b: 1, h: net, layers: [{ depth: wallStripDepth(d.thickness, centres.horizontal) - (d.thickness - net) / 2, area: barArea(a.horizontal.diameter) * 1e-4 / a.horizontal.spacing }] }, t);
  const least = (axial: number, m: number, side: number) => (t.set.ntc ? Math.max(m, Math.max(0, axial) * leastEccentricity(t, side)) : m);
  const moments = d.combos.map((k) => least(k.pu, Math.abs(k.mu), d.length));
  const pm = d.combos.map((k, i) => uniaxialRatio(inPlane, t, 0, k.pu, moments[i]!));
  const outV = d.combos.map((k) => Math.max(...wallEndStrips(k.pu, k.mu, d.length).map((n) => across(n, least(n, Math.abs(k.muV), d.thickness)))));
  const outH = d.combos.map((k) => (Math.abs(k.muH) > 1e-6 ? ratioOf(Math.abs(k.muH), horizontal) : 0));
  const second = d.combos.map((k) => wallSlender(t, d.thickness, d.height, k.pu / d.length, k.muV));
  const slender = d.combos.map((k, i) => (second[i]!.slender ? across(k.pu / d.length, second[i]!.moment) : 0));
  const shears = d.combos.map((k) => wallShear(t, d.length, d.thickness, rhoT, k.pu, aspectOf(d, c))), phiVn = shears.map((s) => s.phiVn);
  const area = fytOf(t) * KN * net * (t.set.walls === 'aci' ? 0.8 : 1) * d.length;
  return {
    pm, inPlane: moments, outV, outH, out: outV.map((v, i) => Math.max(v, outH[i]!)), slender, phiVn, rhoL, rhoT,
    shear: d.combos.map((k, i) => ratioOf(Math.abs(k.vu), phiVn[i]!)),
    rhoTShear: Math.max(0, ...d.combos.map((k, i) => (Math.abs(k.vu) / shears[i]!.phi - shears[i]!.vc) / area)),
    limits: wallLimits(d, c, t, { vertical: a.vertical.diameter, horizontal: a.horizontal.diameter }, rhoT),
    axial: Math.max(0, ...d.combos.map((k) => k.pu)) / (t.fc * d.length * d.thickness * KN), delta: Math.max(1, ...second.map((x) => x.delta)),
  };
}
