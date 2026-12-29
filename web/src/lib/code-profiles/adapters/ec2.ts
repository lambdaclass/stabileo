import type { Ec2Params } from '../../engine/design/eurocode/ec2-params';
import type { Formula, RcProfile, Table, Val } from '../types';

const k = (f: Formula | { hook: string }, name: string): number => (f as Formula).k[name]!;
const formOf = (f: Formula | { hook: string }): string => (f as Formula).f;

/** The forms a national code gives in place of EN 1992-1-1's: absent from the set where the code keeps the Eurocode's. */
function nationalForms(p: RcProfile): Partial<Ec2Params> {
  const { minSteel, linkMin, linkMaxSpacingAbs } = p.beams, { rhoMin, slenderness, minEccentricity } = p.columns;
  return {
    ...(formOf(p.shear) === 'shear.fixedStrut' && { strutNu: k(p.shear, 'nu') }),
    ...(minSteel.f === 'minSteel.crackingMoment' && { beamMinLever: k(minSteel, 'lever') }),
    ...(linkMin.f === 'minLinks.ratio' && { linkMinRatio: k(linkMin, 'ratio') }),
    ...(linkMaxSpacingAbs && { linkMaxAbs: linkMaxSpacingAbs.v / 1000 }),
    ...(rhoMin.f === 'columnSteel.axialCapped' && { colMinFydMax: k(rhoMin, 'fydMax') }),
    ...(formOf(slenderness) === 'slenderness.limitPlain' && { lambdaLimPlain: k(slenderness, 'c') }),
    ...(p.anchorageMin && { straightAnchorage: { bar: k(p.anchorageMin, 'bar'), min: k(p.anchorageMin, 'min') / 1000 } }),
    ...(minEccentricity && { minEccLength: k(minEccentricity, 'length') }),
  };
}

/** The EN 1992-1-1 parameters a design reads, from a gamma-format profile. */
export function ec2ParamsOf(p: RcProfile): Ec2Params {
  if (p.resistance.kind !== 'gamma') throw new Error(`${p.meta.id}: EN 1992-1-1 parameters need partial factors`);
  const r = p.resistance, xu = (p.beams.xuLimit as Table).values as number[];
  return {
    code: p.meta.id,
    gammaC: r.gammaC.v, gammaS: r.gammaS.v,
    alphaCC: r.alphaCC.v, alphaCCShear: r.alphaCCShear.v, alphaCT: r.alphaCT.v,
    crdc: k(p.shear, 'crdc') / r.gammaC.v, k1: k(p.shear, 'k1'), vminCoeff: k(p.shear, 'vmin'),
    cotThetaMin: k(p.shear, 'cotMin'), cotThetaMax: k(p.shear, 'cotMax'), cotThetaMaxTension: k(p.shear, 'cotMaxTension') ?? k(p.shear, 'cotMax'),
    nu1Factor: k(p.shear, 'nu1') ?? 1, shearFckMax: k(p.shear, 'fckMax'),
    xuLimitLow: xu[0]!, xuLimitHigh: xu[1]!,
    ...(p.beams.highStrengthDuctilityNumerator && { highStrengthDuctilityNumerator: p.beams.highStrengthDuctilityNumerator.v }),
    beamMinFctm: k(p.beams.minSteel, 'c') ?? 0, beamMinAbs: k(p.beams.minSteel, 'floor') ?? 0, beamMaxRatio: p.beams.maxRatio.v,
    linkMinCoeff: k(p.beams.linkMin, 'c') ?? 0, linkMaxSpacing: p.beams.linkMaxSpacing.v,
    colMinN: k(p.columns.rhoMin, 'axial'), colMinAbs: k(p.columns.rhoMin, 'floor') ?? 0, colMaxRatio: p.columns.rhoMax.v,
    lambdaLimCoeff: k(p.columns.slenderness, 'c'),
    es: p.materials.steel.es.v,
    ...nationalForms(p),
  };
}

export interface Ec2SheetExtras {
  /** vRd,max's coefficient, and the thinnest column bar, mm. */
  punchingMaxCoeff: number; colBarMin: number;
  /** The rules below replace EN 1992-1-1's where a national code gives its own. Lengths in m, bars as multiples of their diameter. */
  ties?: { bar: number; max: number; side: boolean };
  colBarGapMax?: number;
  slabSpacing?: { depth: number; max: number };
  wallHorizontal?: { fyk: number[]; ratio: number[]; thickness: number };
}

/** What the reinforcement sheets read beside `Ec2Params`. */
export function ec2SheetExtrasOf(p: RcProfile): Ec2SheetExtras {
  const { tieSpacing: ties, maxBarSpacing } = p.columns, slabs = p.slabs?.maxSpacing, h = p.walls?.rhoMinH as Table | undefined;
  return {
    punchingMaxCoeff: k(p.punching.vmax!, 'c'), colBarMin: (p.columns.minBarDia as Val).v,
    ...(ties && { ties: { bar: k(ties, 'bar'), max: k(ties, 'max') / 1000, side: ties.f === 'ties.barSideAbs' } }),
    ...(maxBarSpacing && { colBarGapMax: maxBarSpacing.v / 1000 }),
    ...(slabs && { slabSpacing: { depth: k(slabs, 'depth'), max: k(slabs, 'max') / 1000 } }),
    ...(h?.axes && { wallHorizontal: { fyk: h.axes[0]!.values as number[], ratio: h.values as number[], thickness: (p.walls!.effectiveThickness?.v ?? Infinity) / 1000 } }),
  };
}
