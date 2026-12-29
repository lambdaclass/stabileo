/**
 * EN 1992-1-1:2004 (Eurocode 2): the Nationally Determined Parameters a design reads, as a set the
 * project can state, and the material values the code derives from fck.
 *
 * Two sets come with the app, each read from its code profile (`lib/code-profiles/profiles/rc/`):
 * the values the code recommends (`EC2_RECOMMENDED`, rows coded `en-1992-1-1`) and those of the UK
 * National Annex to BS EN 1992-1-1 (`EC2_UK`, rows coded `bs-en-1992-1-1`). Units: MPa, m.
 */
export { EC2_ES, EC2_IT, EC2_RECOMMENDED, EC2_UK } from './ec2-parameter-sets';

export interface Ec2Params {
  /** Row code: `en-1992-1-1` or `bs-en-1992-1-1`. */
  code: string;
  /** Partial factors for concrete and reinforcing steel, persistent and transient (2.4.2.4(1), Table 2.1N). */
  gammaC: number; gammaS: number;
  /** Long-term coefficient on the compressive strength, in flexure and axial load (3.1.6(1)P). */
  alphaCC: number;
  /** The same coefficient where the strength is used in shear (VRd,max), 3.1.6(1)P. */
  alphaCCShear: number;
  /** Long-term coefficient on the tensile strength (3.1.6(2)P). */
  alphaCT: number;
  /** CRd,c = 0,18/γc, k1 and the coefficient of vmin = 0,035·k^1,5·fck^0,5 (6.2.2(1)). */
  crdc: number; k1: number; vminCoeff: number;
  /** Limits of the strut angle, 1 ≤ cotθ ≤ 2,5 (6.2.3(2)), and the upper one where shear acts with external axial tension (UK: 1,25). */
  cotThetaMin: number; cotThetaMax: number; cotThetaMaxTension: number;
  /** ν1 = ν·(1 − fck/250)·factor: the strength reduction for concrete cracked in shear (6.2.3(3), 6.2.2(6)). */
  nu1Factor: number;
  /** The fck every shear strength is computed with at most: 90 in the EN, the C50/60 value in the UK (NA to 3.1.2(2)P). */
  shearFckMax: number;
  /** Largest neutral axis depth over d without moment redistribution, for fck ≤ 50 and above (5.5(4), δ = 1). */
  xuLimitLow: number; xuLimitHigh: number;
  highStrengthDuctilityNumerator?: number;
  /** Minimum tension steel, 9.2.1.1(1): max(minFctm·fctm/fyk; minAbs)·bt·d. Maximum, 9.2.1.1(3): maxRatio·Ac. */
  beamMinFctm: number; beamMinAbs: number; beamMaxRatio: number;
  /** Minimum links ratio coefficient, ρw,min = coeff·√fck/fyk (9.2.2(5)); largest link spacing over d (9.2.2(6)). */
  linkMinCoeff: number; linkMaxSpacing: number;
  /** Columns, 9.5.2(2) and (3): As,min = max(colMinN·NEd/fyd; colMinAbs·Ac), As,max = colMaxRatio·Ac. */
  colMinN: number; colMinAbs: number; colMaxRatio: number;
  /** Slenderness limit, 5.8.3.1(1): λlim = coeff·A·B·C/√n. */
  lambdaLimCoeff: number;
  /** Modulus of the reinforcement, MPa (3.2.7(4)). */
  es: number;
  /** A fixed ν for the concrete struts, weakened past half of fcd in compression, and no VRd,c under axial tension (NTC 2018 4.1.2.3.5). */
  strutNu?: number;
  /** Minimum links ratio whatever the concrete, instead of `linkMinCoeff` (NTC 2018 4.1.6.1.1), and the largest link spacing, m. */
  linkMinRatio?: number; linkMaxAbs?: number;
  /** Minimum tension steel by the cracking moment of the gross section over this share of h as lever arm, instead of `beamMinFctm` (Código Estructural, Anejo 19, 9.2.1.1(1)). */
  beamMinLever?: number;
  /** The fyd a column's minimum steel is computed with at most, MPa (Código Estructural, Anejo 19, 9.5.2(2)). */
  colMinFydMax?: number;
  /** λlim = this/√n, instead of `lambdaLimCoeff`·A·B·C/√n (NTC 2018 4.1.2.3.9.2). */
  lambdaLimPlain?: number;
  /** The least eccentricity as l0 over this, instead of h/30 (NTC 2018 4.1.2.3.4.2); never under 20 mm. */
  minEccLength?: number;
  /** The least straight anchorage of a bar without a hook: `bar` diameters, `min` m (NTC 2018 4.1.2.3.10). */
  straightAnchorage?: { bar: number; min: number };
}

export interface Ec2Material {
  fcd: number; fctm: number; fcm: number; ecm: number;
  /** The fck and fcd shear strengths are computed with: fck capped at the set's `shearFckMax`. */
  fckShear: number; fcdShear: number;
  fyd: number; eyd: number;
  /** Rectangular block (3.1.7(3)): depth factor λ, strength factor η; ultimate strain εcu3 and εc3. */
  lambda: number; eta: number; ecu3: number; ec3: number;
}

const ultimateConcreteStrain = (fck: number) =>
  fck <= 50 ? 0.0035 : (2.6 + 35 * ((90 - fck) / 100) ** 4) / 1000;

const releasedHighStrengthNumerators: Readonly<Partial<Record<string, number>>> = {
  'en-1992-1-1': (1 - 0.54) / 1.25,
  'bs-en-1992-1-1': 1 - 0.4,
};

export function ec2NeutralAxisLimit(fck: number, params: Ec2Params): number {
  if (fck <= 50) return params.xuLimitLow;
  const numerator = params.highStrengthDuctilityNumerator ?? releasedHighStrengthNumerators[params.code];
  if (numerator === undefined) return params.xuLimitHigh;
  return numerator / (0.6 + 0.0014 / ultimateConcreteStrain(fck));
}

/** Material values of EN 1992-1-1 Table 3.1 and 3.1.7(3), with the set's partial factors. MPa. */
export function ec2Material(fck: number, fyk: number, p: Ec2Params): Ec2Material {
  const fcm = fck + 8;
  const fctm = fck <= 50 ? 0.3 * fck ** (2 / 3) : 2.12 * Math.log(1 + fcm / 10);
  const ecm = 22000 * (fcm / 10) ** 0.3;
  const high = fck > 50;
  const lambda = high ? 0.8 - (fck - 50) / 400 : 0.8;
  const eta = high ? 1 - (fck - 50) / 200 : 1;
  const ecu3 = ultimateConcreteStrain(fck);
  const ec3 = high ? (1.75 + 0.55 * ((fck - 50) / 40)) / 1000 : 0.00175;
  const fyd = fyk / p.gammaS;
  const fckShear = Math.min(fck, p.shearFckMax);
  return { fcd: (p.alphaCC * fck) / p.gammaC, fckShear, fcdShear: (p.alphaCCShear * fckShear) / p.gammaC, fctm, fcm, ecm, fyd, eyd: fyd / p.es, lambda, eta, ecu3, ec3 };
}

/** Minimum tension steel (9.2.1.1(1)), m²: `bt` the width in tension, `modulus` the gross section's at its fibre in tension, m³. */
export const ec2MinTensionSteel = (m: { fctm: number; fyd: number }, fyk: number, p: Ec2Params, bt: number, d: number, h: number, modulus = (bt * h * h) / 6): number =>
  p.beamMinLever === undefined
    ? Math.max((p.beamMinFctm * m.fctm) / fyk, p.beamMinAbs) * bt * d
    : (modulus * ec2FlexuralTension(m.fctm, h)) / (p.beamMinLever * h * m.fyd);

/** ν of the concrete between shear cracks (6.6N), or the set's fixed one. */
export const ec2Nu = (fckShear: number, p: Ec2Params): number => p.strutNu ?? 0.6 * (1 - fckShear / 250);

/** αc of a compressed member where the set reads it, never above 1: NTC 2018 4.1.2.3.5.2 allows up to 1,25. */
export const ec2StrutFactor = (sigmaCp: number, fcd: number, p: Ec2Params): number =>
  p.strutNu === undefined ? 1 : Math.max(0, Math.min(1, 2.5 * (1 - sigmaCp / fcd)));

export const ec2LinkMinRatio = (fck: number, fyk: number, p: Ec2Params): number => p.linkMinRatio ?? (p.linkMinCoeff * Math.sqrt(fck)) / fyk;

export const ec2LinkMaxSpacing = (d: number, p: Ec2Params): number => Math.min(p.linkMaxSpacing * d, p.linkMaxAbs ?? Infinity);

/** Mean flexural tensile strength (3.1.8(1)), h in m. */
export const ec2FlexuralTension = (fctm: number, h: number): number => Math.max(1.6 - h, 1) * fctm;

/**
 * The final creep coefficient φ(∞,t0) by Annex B of EN 1992-1-1 (B.1, B.2, B.4, B.5, B.8b), for
 * a member of notional size h0 = 2·Ac/u, mm. The defaults are the conditions a building's inside
 * columns are designed for when nothing else is stated: relative humidity 50 % and first loading
 * at t0 = 28 days, cement class N (B.9 leaves t0 as it is). At t = ∞, βc(t,t0) = 1, so φ = φ0.
 *
 *   φRH = 1 + (1 − RH/100)/(0,1·h0^(1/3))                     fcm ≤ 35 MPa
 *   φRH = [1 + (1 − RH/100)/(0,1·h0^(1/3))·α1]·α2             fcm > 35 MPa, α1 = (35/fcm)^0,7, α2 = (35/fcm)^0,2
 *   β(fcm) = 16,8/√fcm,  β(t0) = 1/(0,1 + t0^0,20)
 */
export function ec2CreepCoefficient(fck: number, h0mm: number, rh = 50, t0 = 28): number {
  const fcm = fck + 8;
  const dry = (1 - rh / 100) / (0.1 * Math.cbrt(h0mm));
  const phiRH = fcm <= 35 ? 1 + dry : (1 + dry * (35 / fcm) ** 0.7) * (35 / fcm) ** 0.2;
  return phiRH * (16.8 / Math.sqrt(fcm)) * (1 / (0.1 + t0 ** 0.2));
}

/**
 * ψ2 of EN 1990 Table A1.1 for the quasi-permanent combination, by the load case's type: permanent
 * actions (dead load, earth and fluid pressure) at 1; imposed floor loads at 0,3, the value of
 * categories A and B (domestic, office), which the model does not tell apart from C to E; roof,
 * snow (sites up to 1000 m), rain, wind, temperature and earthquake at 0. A case of no known type
 * is taken as permanent: the larger creep, on the safe side.
 */
export function ec2Psi2(caseType: string | undefined): number {
  switch (caseType) {
    case 'L': return 0.3;
    case 'Lr': case 'LR': case 'S': case 'R': case 'W': case 'T': case 'E': return 0;
    default: return 1;
  }
}
