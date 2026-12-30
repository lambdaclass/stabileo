import { rootFc, type Aci08Mat } from '../aci318-08/basis';
import { nominalAt, uniaxialMoment, type RectSection } from '../aci318-08/biaxial';
import { barArea, roundDown } from '../bars';
import type { Fmt } from '../format';
import { allowedTie, check, ratioOf, tieDiametersOf, type CheckLine, type Step, type WallAdopted } from '../types';
import { wallVerticalBars } from '../wall-member';
import type { WallComboForces, WallContext, WallDemand } from '../wall-row';
import type { WallBoundaryHoops, WallSeismic } from '../wall-seismic';
import { FC_RANGE, REDUCTION, concreteAllowed, leastHoop, type E060System } from './rules';

/** The storey drift ratio read for δu/hm of (21-6) where the sheets do not have the building's own: E.030's limit for concrete, which asks boundary elements soonest. */
export const DRIFT = 0.007, LEAST_DRIFT = 0.005;
/** 0.63·√f'c of 21.9.6.5. */
const TENSION = 0.63;
/** Concrete cast on a joint roughened on purpose (11.7.4.3), and the φ of (21-7). */
const FRICTION = 1, PHI_JOINT = 0.85;

/** Where the wall's storey stands: its base over the whole wall's, m, how many storeys lie below, and how far up its lowest storey may yield (`plasticHeight`), m. */
export interface WallPlace { above: number; storey: number; plastic: number }

const sectionOf = (d: WallDemand, c: WallContext, a: WallAdopted): RectSection => ({
  b: d.length, h: d.thickness,
  bars: wallVerticalBars(d.length, d.thickness, c.cover, { vertical: a.vertical, horizontal: a.horizontal, curtains: a.curtains, ...(a.boundary && a.boundary.count > 0 ? { boundary: a.boundary } : {}) }),
});

/** Mn of the wall at Pn = Pu, kN·m, and its neutral axis, m. */
export function wallNominal(d: WallDemand, c: WallContext, t: Aci08Mat, a: WallAdopted, pu: number): { m: number; c: number } | null {
  const s = nominalAt(sectionOf(d, c, a), t, 0, pu);
  return s ? { m: Math.abs(s.my), c: s.c } : null;
}

/** ℓm and Mu/(4·Vu) of 21.9.5.3 and 21.9.7.4 (b), m: how far up from the base the wall may yield. */
export function plasticHeight(length: number, combos: readonly WallComboForces[]): number {
  const quake = combos.filter((k) => k.seismic && Math.abs(k.vu) > 1e-6);
  return Math.max(length, ...quake.map((k) => Math.abs(k.mu) / (4 * Math.abs(k.vu))));
}

/** Whether 21.9.5.3 asks this storey's shear raised: under the first two storeys' height or the plastic one, whichever is more. */
export const yields = (place: WallPlace | undefined): boolean => !place || place.storey < 2 || place.above < place.plastic - 1e-6;

/** (21-5): Vu = Vua·Mn/Mua, the quotient between 1 and R. */
export const raisedShear = (vua: number, mua: number, mn: number, r: number): number => Math.abs(vua) * Math.min(r, Math.max(1, Math.abs(mua) > 1e-9 ? mn / Math.abs(mua) : r));

/** The demand with every seismic combination's shear raised to the strength of the bars. */
export function raisedDemand(d: WallDemand, c: WallContext, t: Aci08Mat, a: WallAdopted, system: E060System, place: WallPlace | undefined): WallDemand {
  if (!yields(place)) return d;
  const section = sectionOf(d, c, a);
  return { ...d, combos: d.combos.map((k) => {
    if (!k.seismic) return k;
    const s = nominalAt(section, t, 0, k.pu);
    return s ? { ...k, vu: raisedShear(k.vu, k.mu, Math.abs(s.my), REDUCTION[system]) } : k;
  }) };
}

/** Mcr with the axial force, kN·m, where the section's edge passes 0.63·√f'c in tension; 0 where it does not (21.9.6.5). */
export function crackingDemand(d: Pick<WallDemand, 'length' | 'thickness'>, t: Pick<Aci08Mat, 'fc'>, pu: number, mu: number): number {
  const w = d.thickness * d.length ** 2 / 6, axial = pu / (d.length * d.thickness * 1000), fr = TENSION * Math.sqrt(t.fc);
  return Math.abs(mu) / (w * 1000) - axial > fr + 1e-9 ? Math.max(0, (fr + axial) * w * 1000) : 0;
}

/** (21-7), kN, no more than 11.7.5 allows. */
export function jointFriction(d: Pick<WallDemand, 'length' | 'thickness'>, t: Pick<Aci08Mat, 'fc' | 'fy'>, steel: number, nu: number): number {
  const ac = d.length * d.thickness;
  return PHI_JOINT * Math.min(FRICTION * (nu + steel * Math.min(t.fy, 420) * 1000), Math.min(0.2 * t.fc, 5.5) * ac * 1000);
}

export interface WallChapter21 { checks: CheckLine[]; steps: Step[]; seismic: WallSeismic }

export function wallChapter21(d: WallDemand, c: WallContext, t: Aci08Mat, a: WallAdopted, system: E060System, place: WallPlace | undefined, fmt: Fmt): WallChapter21 {
  const section = sectionOf(d, c, a), L = d.length, tw = d.thickness, ag = L * tw, root = rootFc(t.fc);
  const quake = d.combos.filter((k) => k.seismic), raised = raisedDemand(d, c, t, a, system, place);
  const vu = Math.max(0, ...raised.combos.filter((k) => k.seismic).map((k) => Math.abs(k.vu)));
  const rho = (m: { diameter: number; spacing: number }) => a.curtains * barArea(m.diameter) * 1e-4 / (m.spacing * tw);
  const rhoL = rho(a.vertical), rhoT = rho(a.horizontal), aspect = (c.wallHeight ?? d.height) / L;
  const two = tw >= 0.2 - 1e-9 || vu > 0.17 * root * ag * 1000;
  const cm = (x: number, n = 0) => `${fmt(x * 100, n)} cm`;

  const states = quake.map((k) => wallNominal(d, c, t, a, k.pu)), axis = Math.max(0, ...states.map((s) => s?.c ?? 0));
  const sigma = Math.max(0, ...quake.map((k) => (k.pu / ag + 6 * Math.abs(k.mu) / (tw * L * L)) / 1000));
  const whole = !d.segment && !d.openings?.length;
  const limit = L / (600 * Math.max(DRIFT, LEAST_DRIFT));
  const asked = whole ? axis > limit + 1e-9 : sigma > 0.2 * t.fc + 1e-9;
  const carried = !asked && !!c.belowSpecial && (whole ? !!place && place.above < place.plastic - 1e-6 : sigma >= 0.15 * t.fc - 1e-9);
  const special = asked || carried;

  const ends = a.boundary && a.boundary.count > 0 ? a.boundary : null;
  const thinnest = Math.min(a.vertical.diameter, ends?.diameter ?? Infinity), thickest = Math.max(a.vertical.diameter, ends?.diameter ?? 0);
  const tieLeast = leastHoop(thickest, 'limited', 'wall'), tie = allowedTie(c, tieLeast), dia = tie ?? tieDiametersOf(c).at(-1)!;
  const extent = Math.max(axis - 0.1 * L, axis / 2), length = special ? Math.min(L / 2, extent) : ends ? edgeZone(d, c, a) : 0;
  const side = Math.max(0.05, Math.min(length, tw));
  const spacing = special
    ? Math.min(10 * thinnest / 1000, side, 0.25)
    : Math.min(16 * thinnest / 1000, 48 * dia / 1000, side, 0.25);
  const clause = special ? '21.9.7.6' : '21.9.7.7', hooped = special || !!ends;
  const hoops: WallBoundaryHoops | null = hooped
    ? { dia, spacing: Math.max(0.05, roundDown(spacing, 0.025)), legsAcross: Math.max(2, Math.ceil(Math.max(0, length - c.cover) / 0.35 - 1e-9) + 1), legsAlong: 2, clause }
    : null;

  const cracks = quake.map((k) => ({ need: crackingDemand(d, t, k.pu, k.mu), has: uniaxialMoment(section, t, 0, k.pu) }));
  const crack = cracks.reduce<(typeof cracks)[number] | undefined>((w, x) => (x.need > 0 && (!w || ratioOf(x.need, x.has) > ratioOf(w.need, w.has)) ? x : w), undefined);
  const steel = section.bars.reduce((s, b) => s + b.area, 0);
  const joint = quake.length ? { vu, has: Math.max(0, jointFriction(d, t, steel, Math.min(...quake.map((k) => k.pu)))) } : undefined;

  const checks: CheckLine[] = [
    check('rcSheets.e060.v.concrete', concreteAllowed(c.mat.fc), { clause: '21.3.2', demand: `f'c = ${fmt(c.mat.fc, 0)} MPa`, capacity: `${FC_RANGE.min} … ${FC_RANGE.max} MPa` }),
    check('rcSheets.e060.v.wallCurtains', !two || a.curtains === 2, { clause: '21.9.4.3', demand: two ? 't ≥ 20 cm ∨ Vu > 0.17·√f\'c·Acv' : '—', capacity: String(a.curtains) }),
    ...(aspect <= 2 + 1e-9 ? [check('rcSheets.e060.v.wallSquat', rhoL >= rhoT - 1e-9, { clause: '21.9.5.2', demand: `ρh = ${fmt(rhoT * 100, 3)} %`, capacity: `ρv = ${fmt(rhoL * 100, 3)} %`, ratio: ratioOf(rhoT, rhoL) })] : []),
    ...(crack ? [check('rcSheets.e060.v.wallCracking', crack.has >= crack.need - 1e-6, { clause: '21.9.6.5', demand: `Mcr = ${fmt(crack.need)} kN·m`, capacity: `${fmt(crack.has)} kN·m`, ratio: ratioOf(crack.need, crack.has) })] : []),
    ...(joint ? [check('rcSheets.e060.v.wallJoint', joint.vu <= joint.has + 1e-6, { clause: '21.9.8', demand: `${fmt(joint.vu)} kN`, capacity: `${fmt(joint.has)} kN`, ratio: ratioOf(joint.vu, joint.has) })] : []),
    ...(special ? [check('rcSheets.v.wallSpecialBoundary', tw >= 0.15 - 1e-9 && extent <= L / 2 + 1e-9, { clause: '21.9.7.2, 21.9.7.6 (a)', demand: whole ? `c = ${cm(axis)} ≥ ${cm(limit)}` : `σ = ${fmt(sigma)} MPa ≥ 0.2·f'c`, capacity: `${cm(length)} · t ≥ 15 cm` })] : []),
    ...(hooped ? [check('rcSheets.e060.v.wallEdgeHoops', tie !== null, { clause, demand: `≥ ${fmt(tieLeast, 1)} mm`, capacity: `Ø${dia} c/${fmt(hoops!.spacing * 100, 1)}` })] : []),
  ];
  const worst = quake.reduce<{ k: WallComboForces; mn: number } | undefined>((w, k, i) => {
    const mn = states[i]?.m ?? 0, by = raisedShear(k.vu, k.mu, mn, REDUCTION[system]);
    return !w || by > raisedShear(w.k.vu, w.k.mu, w.mn, REDUCTION[system]) ? { k, mn } : w;
  }, undefined);
  const steps: Step[] = [
    yields(place) && worst
      ? { label: 'rcSheets.e060.s.wallShear', formula: `Vu = Vua·Mn/Mua, 1 ≤ Mn/Mua ≤ R = ${REDUCTION[system]} (21.9.5.3)`, value: `${fmt(Math.abs(worst.k.vu))}·${fmt(Math.min(REDUCTION[system], Math.max(1, Math.abs(worst.k.mu) > 1e-9 ? worst.mn / Math.abs(worst.k.mu) : Infinity)))} = ${fmt(raisedShear(worst.k.vu, worst.k.mu, worst.mn, REDUCTION[system]))} kN` }
      : { label: 'rcSheets.e060.s.wallAbove', formula: 'z ≥ max(ℓm; Mu/(4·Vu); h1 + h2) (21.9.5.3)', value: 'Vu = Vua' },
    whole
      ? { label: 'rcSheets.e060.s.wallAxis', formula: `c ≥ ℓm/(600·δu/hm), δu/hm = ${fmt(DRIFT, 3)} (21.9.7.4)`, value: `${cm(axis)} ${asked ? '≥' : '<'} ${cm(limit)}` }
      : { label: 'rcSheets.s.wallSigma', formula: "σ = Pu/Ag + Mu·(ℓm/2)/Ig ≥ 0.2·f'c (21.9.7.5)", value: `${fmt(sigma)} MPa` },
    ...(special ? [{ label: 'rcSheets.s.wallBoundaryLength', formula: 'max(c − 0.1·ℓm; c/2) (21.9.7.6 (a))', value: cm(extent) }] : []),
    ...(hoops ? [{ label: 'rcSheets.s.wallBoundaryHoops', formula: `s ≤ min(${special ? '10·db; t; 250 mm' : '16·db; 48·de; t; 250 mm'}) (${clause})`, value: `Ø${hoops.dia} c/${fmt(hoops.spacing * 100, 1)}` }] : []),
  ];
  return { checks, steps, seismic: { twoCurtains: two, sigma, special, ...(whole ? {} : { byStress: true as const }), c: axis, boundaryLength: length, hoops, anchorEnds: true, checks, steps } };
}

/** How far in from its end a wall's concentrated bars reach, m, two diameters apart in each curtain. */
export function edgeZone(d: Pick<WallDemand, 'length'>, c: Pick<WallContext, 'cover'>, a: WallAdopted): number {
  const b = a.boundary;
  if (!b || b.count <= 0) return 0;
  const pitch = Math.max(0.05, 2 * b.diameter / 1000);
  return Math.min(d.length / 2, c.cover + Math.ceil(b.count / a.curtains) * pitch + pitch / 2);
}
