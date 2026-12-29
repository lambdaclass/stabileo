import { ec2LinkMaxSpacing, type Ec2Params } from '../../engine/design/eurocode/ec2-params';
import type { Ec2Set } from './basis';

const num = (v: number) => String(Math.round(v * 1000) / 1000);
const mm = (v: number) => String(Math.round(v * 1000));

/** Largest tie spacing of a column, `scl` between its ends and `reduction` times it at them, m. */
export function tieLimits(set: Ec2Set, thinnest: number, b: number, h: number): { scl: number; reduction: number } {
  const t = set.ties;
  if (!t) return { scl: Math.min((20 * thinnest) / 1000, Math.min(b, h), 0.4), reduction: 0.6 };
  const scl = Math.min((t.bar * thinnest) / 1000, t.max, t.side ? Math.min(b, h) : Infinity);
  return { scl, reduction: t.side ? 0.6 : 1 };
}

export function slabSpacing(h: number, principal: boolean, peak: boolean, set?: Ec2Set): number {
  const own = set?.slabSpacing;
  if (own) return Math.min(own.depth * h, own.max);
  if (principal) return peak ? Math.min(2 * h, 0.25) : Math.min(3 * h, 0.4);
  return peak ? Math.min(3 * h, 0.4) : Math.min(3.5 * h, 0.45);
}

/** The least horizontal steel of a wall over its thickness, given its whole vertical ratio. */
export function wallHorizontalMin(set: Ec2Set, fyk: number, thickness: number, rhoV: number): number {
  const own = set.wallHorizontal;
  if (!own) return Math.max(0.25 * rhoV, 0.001);
  const k = own.fyk.findLastIndex((f) => fyk >= f - 1e-9);
  return (own.ratio[Math.max(0, k)]! * Math.min(thickness, own.thickness)) / thickness;
}

export const linkSpacing = (set: Ec2Set, d: number): number => ec2LinkMaxSpacing(d, set.p);

const minSteelOf = (p: Ec2Params) => (p.beamMinLever ? `As,min = W·fctm,fl/(${num(p.beamMinLever)}·h·fyd)` : `As,min = max(${num(p.beamMinFctm)}·fctm/fyk; ${num(p.beamMinAbs)})`);

/** The formulas the sheets print where the codes of the EN 1992-1-1 family differ. */
export function ruleTexts(set: Ec2Set) {
  const p = set.p, t = set.ties, slabs = set.slabSpacing, walls = set.wallHorizontal;
  const link = `${num(p.linkMaxSpacing)}·d`, linkMost = p.linkMaxAbs ? `${link}; ${mm(p.linkMaxAbs)} mm` : link;
  const nu = p.strutNu === undefined ? '0.6(1 − fck/250)' : num(p.strutNu);
  const tie = t ? `min(${t.bar}·Ømin; ${t.side ? 'min(b, h); ' : ''}${mm(t.max)} mm)` : 'min(20·Ømin; min(b, h); 400 mm)';
  return {
    beamMin: p.beamMinLever ? minSteelOf(p) : `${minSteelOf(p)}·bt·d`,
    slabMin: p.beamMinLever ? minSteelOf(p) : `${minSteelOf(p)}·b·d`,
    linkMin: p.linkMinRatio === undefined ? `ρw,min = ${num(p.linkMinCoeff)}·√fck/fyk` : `ρw,min = ${num(p.linkMinRatio)}`,
    linkSpacing: p.linkMaxAbs ? `sl,max = min(${linkMost})` : `sl,max = ${link}`,
    torsionSpacing: `min(${linkMost}; uk/8; min(b; h))`,
    strut: `ν1 = ${p.strutNu === undefined ? `${nu}${p.nu1Factor === 1 ? '' : `·${num(p.nu1Factor)}`}` : `${nu}·min(1; 2.5(1 − σcp/fcd))`}`,
    lambdaLim: p.lambdaLimPlain === undefined ? `λlim = ${num(p.lambdaLimCoeff)}·A·B·C/√n, B = 1.1, C = 1.7 − rm` : `λlim = ${num(p.lambdaLimPlain)}/√n`,
    wallLambdaLim: p.lambdaLimPlain === undefined ? `λlim = ${num(p.lambdaLimCoeff)}·0.7·1.1·0.7/√n` : `λlim = ${num(p.lambdaLimPlain)}/√n`,
    e0: `e0 = max(${p.minEccLength ? `l0/${p.minEccLength}` : 'h/30'}; 20 mm)`,
    colMin: `As,min = ${p.colMinAbs > 0 ? `max(${p.colMinN.toFixed(2)}·NEd/fyd; ${num(p.colMinAbs)}·Ac)` : `${p.colMinN.toFixed(2)}·NEd/min(fyd; ${p.colMinFydMax} MPa)`}`,
    tieSpacing: t && !t.side ? `s ≤ ${tie}` : `s ≤ 0.6·${tie}`,
    slabSpacing: slabs ? `s ≤ min(${slabs.depth}h; ${mm(slabs.max)}) mm` : 's1 ≤ min(3h; 400) [min(2h; 250)]; s2 ≤ min(3.5h; 450) [min(3h; 400)] mm',
    wallMin: walls ? `ρv ≥ 0.002 (9.6.2(1)); ρh ≥ ${walls.fyk.map((f, i) => `${num(walls.ratio[i]!)} (fyk ${f})`).join(', ')}, t ≤ ${mm(walls.thickness)} mm (9.6.3(1))` : 'ρv ≥ 0.002 (9.6.2(1)); ρh ≥ max(0.25·ρv; 0.001) (9.6.3(1))',
  };
}
