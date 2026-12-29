/**
 * The closed catalog of formula forms a profile may name. A profile gives the coefficients by
 * name; the code that evaluates the form reads them by the same names.
 */
export interface FormulaForm { expression: string; coefficients: readonly string[] }

export const FORMULAS: Readonly<Record<string, FormulaForm>> = {
  'shear.variableStrut': {
    expression: 'VRd,c = [max((crdc/γc)·k·(100·ρl·fck)^(1/3); vmin·k^1.5·fck^0.5) + k1·σcp]·bw·d; cotMin ≤ cotθ ≤ cotMax (cotMaxTension with external axial tension); ν1 = ν·nu1; fck ≤ fckMax in every shear term',
    coefficients: ['crdc', 'k1', 'vmin', 'cotMin', 'cotMax', 'cotMaxTension', 'nu1', 'fckMax'],
  },
  'shear.fixedStrut': {
    expression: 'as shear.variableStrut with ν1 = nu·min(1; 2.5·(1 − σcp/fcd)), and VRd,c = 0 under external axial tension',
    coefficients: ['crdc', 'k1', 'vmin', 'cotMin', 'cotMax', 'nu', 'fckMax'],
  },
  'minSteel.crackingMoment': { expression: 'As,min = W·fctm,fl/(lever·h·fyd), W of the gross section at its fibre in tension', coefficients: ['lever'] },
  'minSteel.tensileRatio': { expression: 'As,min = max(c·fctm/fyk; floor)·bt·d', coefficients: ['c', 'floor'] },
  'minLinks.sqrtFc': { expression: 'ρw,min = c·√fck/fyk', coefficients: ['c'] },
  'minLinks.ratio': { expression: 'ρw,min = ratio', coefficients: ['ratio'] },
  'columnSteel.axialCapped': { expression: 'As,min = axial·NEd/min(fyd; fydMax)', coefficients: ['axial', 'fydMax'] },
  'columnSteel.axialOrArea': { expression: 'As,min = max(axial·NEd/fyd; floor·Ac)', coefficients: ['axial', 'floor'] },
  'slenderness.limitABC': { expression: 'λlim = c·A·B·C/√n', coefficients: ['c'] },
  'slenderness.limitPlain': { expression: 'λlim = c/√n', coefficients: ['c'] },
  'ties.barAbs': { expression: 's ≤ min(bar·Ø; max), max in mm', coefficients: ['bar', 'max'] },
  'ties.barSideAbs': { expression: 's ≤ min(bar·Ø; min(b; h); max), max in mm', coefficients: ['bar', 'max'] },
  'slabSpacing.depthAbs': { expression: 's ≤ min(depth·h; max), max in mm, main and secondary bars', coefficients: ['depth', 'max'] },
  'eccentricity.lengthAbs': { expression: 'e0 = max(l0/length; min), min in mm', coefficients: ['length', 'min'] },
  'anchorage.straightMin': { expression: 'lb ≥ max(bar·Ø; min), min in mm, for a bar without a hook', coefficients: ['bar', 'min'] },
  'punching.vmax': { expression: 'vRd,max = c·ν·fcd', coefficients: ['c'] },
};
