import { type Ec3Reader, renumberedBy } from './ec3-reader';

/** Código Estructural (RD 470/2021), Anejo 22: EN 1993-1-1 with its own numbering kept and Spain's partial factors (6.1). */
export const CE_A22: Ec3Reader = {
  code: 'codigo-estructural-a22', edition: '2021', scopeKey: 'steelSheet.ce.scope', basisKey: 'steelSheet.ce.basis', clause: (c) => c ?? '',
  gamma: { m0: 1.05, m1: 1.05, m2: 1.25 }, curveLt: (curve) => curve,
};

const NTC_CLAUSE: Readonly<Record<string, string>> = {
  '6.2.3': '4.2.4.1.2.1', '6.2.4': '4.2.4.1.2.2', '6.2.5': '4.2.4.1.2.3', '6.2.6': '4.2.4.1.2.4', '6.2.8': '4.2.4.1.2.6',
  '6.2.9': '4.2.4.1.2.7, 4.2.4.1.2.8', '6.2.9.1': '4.2.4.1.2.7, 4.2.4.1.2.8',
  '6.3.1': '4.2.4.1.3.1', '6.3.2': '4.2.4.1.3.2', '6.3.3': '4.2.4.1.3.3, EN 1993-1-1 6.3.3',
  '6.61': '4.2.4.1.3.3, EN 1993-1-1 (6.61)', '6.62': '4.2.4.1.3.3, EN 1993-1-1 (6.62)',
};

/**
 * NTC 2018, 4.2: the resistances of EN 1993-1-1 with the factors of Tab. 4.2.VII. Its general case of lateral-torsional
 * buckling (β = 1, λLT,0 = 0.2) takes the curves of Tab. 4.2.IX(b), one below EN 1993-1-1 Table 6.4 for rolled sections.
 */
export const NTC_STEEL: Ec3Reader = {
  code: 'ntc-it', edition: '2018', scopeKey: 'steelSheet.ntc2018.scope', basisKey: 'steelSheet.ntc2018.basis', clause: renumberedBy(NTC_CLAUSE),
  gamma: { m0: 1.05, m1: 1.05, m2: 1.25 }, curveLt: (curve) => (curve === 'a' ? 'b' : curve === 'b' ? 'c' : curve),
};
