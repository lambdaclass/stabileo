/**
 * Each check of a joint's analysis written out as a person audits it: the clause, what must hold,
 * the values that went in and the working from them to the capacity the engine compared against.
 * The capacities are those the layout gave the engine (`connection/fe/layout-kit.ts`): a bolt's
 * from CIRSOC 301 J.3.6 with φ = 0,75, its bearing from J.3.10 with the plate's thickness and
 * ultimate stress, a weld's strength φ·0,6·FEXX; the plates and welds are held to the plastic
 * strain the finite element method sets as their limit (EN 1993-1-5 C.8). The rows are the
 * memoria's (`design-contract/check-row.ts`), so the report and the memoria print them alike.
 */
import type { CheckInput, CheckRow } from '../../design-contract/check-row';
import { statusOfRatio } from '../../design-contract/status';
import type { FeCaseResult, FeCheck, FeJointGeometry, FeJointInput } from '../../connection/fe/types';

const PHI = 0.75;
const MM = 1000;
const KPA_TO_MPA = 1e-3;

export interface WorkingContext {
  input: FeJointInput;
  geometry: FeJointGeometry;
  /** A part's name in the reader's words: `m3/topFlange` as «Beam · top flange». */
  label: (part: string) => string;
  tr: (key: string, params?: Record<string, string | number>) => string;
  fmt: (v: number, digits: number) => string;
  combination?: string;
  /** The analysis the check is of, for what it reports beside the checked value. */
  result?: FeCaseResult;
}

/** The clause each kind of check comes from. */
export const CLAUSE: Record<FeCheck['kind'], { code: string; edition: string; clause: string }> = {
  boltShear: { code: 'cirsoc-301', edition: '2018', clause: 'J.3.6' },
  boltTension: { code: 'cirsoc-301', edition: '2018', clause: 'J.3.6' },
  boltTensionWithShear: { code: 'cirsoc-301', edition: '2018', clause: 'J.3.7' },
  bearing: { code: 'cirsoc-301', edition: '2018', clause: 'J.3.10' },
  boltTearOut: { code: 'cirsoc-301', edition: '2018', clause: 'J.3.10' },
  weldStress: { code: 'cirsoc-301', edition: '2018', clause: 'J.2.4' },
  weldStrain: { code: 'en-1993-1-5', edition: '2006', clause: 'C.8' },
  weldNormal: { code: 'en-1993-1-8', edition: '2005', clause: '4.5.3.2(6)' },
  plateStrain: { code: 'en-1993-1-5', edition: '2006', clause: 'C.8' },
  concreteCrushing: { code: 'en-1992-1-1', edition: '2004', clause: '3.1.7' },
  slip: { code: 'cirsoc-301', edition: '2018', clause: 'J.3.8' },
  anchorBreakout: { code: 'aci-318', edition: '25', clause: '17.6.2' },
  anchorPullout: { code: 'aci-318', edition: '25', clause: '17.6.3' },
  anchorSideBlowout: { code: 'aci-318', edition: '25', clause: '17.6.4' },
  anchorShearBreakout: { code: 'aci-318', edition: '25', clause: '17.7.2' },
  anchorPryout: { code: 'aci-318', edition: '25', clause: '17.7.3' },
  anchorInteraction: { code: 'aci-318', edition: '25', clause: '17.8' },
  anchorFriction: { code: 'aisc-360', edition: '16', clause: 'DG1 4.3' },
  boltSpacing: { code: 'cirsoc-301', edition: '2018', clause: 'J.3.3' },
  boltEdge: { code: 'cirsoc-301', edition: '2018', clause: 'J.3.4' },
  boltEdgeMax: { code: 'cirsoc-301', edition: '2018', clause: 'J.3.5' },
  boltSpacingMax: { code: 'cirsoc-301', edition: '2018', clause: 'J.3.5' },
  weldSizeMin: { code: 'cirsoc-301', edition: '2018', clause: 'J.2.2b' },
  weldSizeMax: { code: 'cirsoc-301', edition: '2018', clause: 'J.2.2b' },
  boltRoot: { code: 'aisc-360', edition: '2022', clause: 'Manual 16 · T, k' },
};

/** The formula each anchor check holds to, as ACI 318-25 writes it. */
const ANCHOR_FORMULA: Partial<Record<FeCheck['kind'], string>> = {
  anchorBreakout: 'Nua ≤ φ·(ANc/ANco)·ψec,N·ψed,N·ψc,N·ψcp,N·Nb',
  anchorPullout: 'Nua ≤ φ·ψc,P·8·Abrg·f′c',
  anchorSideBlowout: 'Nua ≤ φ·13·ca1·√Abrg·λa·√f′c',
  anchorShearBreakout: 'Vua ≤ φ·(AVc/AVco)·ψed,V·ψc,V·ψh,V·Vb',
  anchorPryout: 'Vua ≤ φ·kcp·Ncpg',
};

/** The symbols the rows use, for the glossary. */
export const SYMBOLS = ['Vu', 'Tu', 'φ', 'Fnv', 'Fnt', 'Ab', 'φRn', 'F′nt', 'd', 't', 'Fu', 'εPl', 'εlim', 'fw', 'FEXX', 'σ⊥', 'τ⊥', 'τ∥', 'εc', 'εcu', 'Tb', 'μ', 'ksc', 'Nua', 'Vua', 'f′c', 's', 'le', 'w'] as const;

const boltOf = (c: WorkingContext, part: string) => c.input.bolts?.find((b) => b.id === part.split('@')[0]);
const plateOf = (c: WorkingContext, id: string) => c.geometry.plates.find((p) => p.id === id);
function ultimateOf(c: WorkingContext, plateId: string): number | null {
  const own = c.input.plates?.find((p) => p.id === plateId)?.steel ?? c.input.members.find((m) => m.id === plateId.split('/')[0])?.steel;
  const steel = c.input.steels.find((s) => s.id === own);
  return steel ? steel.ultimate * KPA_TO_MPA : null;
}

/** One check as a row of the memoria, with its working in `derivation`. */
export function rowOf(check: FeCheck, c: WorkingContext): CheckRow {
  const ref = CLAUSE[check.kind];
  const f = c.fmt;
  const base = {
    ...ref,
    title: `${c.tr(`jointFe.check.${check.kind}`)} · ${c.label(check.part)}`,
    titleKey: `jointFe.check.${check.kind}`,
    ratio: Number.isFinite(check.ratio) ? check.ratio : null,
    status: !check.decides ? 'ok' as const : statusOfRatio(check.ratio),
    location: c.label(check.part),
    ...(c.combination ? { combination: c.combination } : {}),
  };
  const inputs: CheckInput[] = [];
  const lines: string[] = [];
  switch (check.kind) {
    case 'boltShear': case 'boltTension': {
      const b = boltOf(c, check.part);
      const d = (b?.diameter ?? 0) * MM, ab = (Math.PI * d * d) / 4;
      const shear = check.kind === 'boltShear';
      const nominal = ab > 0 ? (check.capacity * 1e3) / (PHI * ab) : 0;
      const [u, F] = shear ? ['Vu', 'Fnv'] : ['Tu', 'Fnt'];
      inputs.push({ symbol: u, value: round(check.demand, 2), unit: 'kN' }, { symbol: 'd', value: round(d, 1), unit: 'mm' }, { symbol: 'Ab', value: round(ab, 1), unit: 'mm²' }, { symbol: F, value: round(nominal, 0), unit: 'MPa', clause: 'J.3.6' }, { symbol: 'φ', value: PHI });
      lines.push(`Ab = π·d²/4 = π·${f(d, 1)}²/4 = ${f(ab, 1)} mm²`, `φRn = φ·${F}·Ab = ${f(PHI, 2)}·${f(nominal, 0)}·${f(ab, 1)}·10⁻³ = ${f(check.capacity, 2)} kN`, `${u} = ${f(check.demand, 2)} kN ${check.demand <= check.capacity ? '≤' : '>'} φRn = ${f(check.capacity, 2)} kN`);
      return { ...base, formula: `${u} ≤ φ·${F}·Ab`, inputs, demand: check.demand, capacity: check.capacity, unit: 'kN', derivation: lines };
    }
    case 'boltTensionWithShear': {
      const b = boltOf(c, check.part);
      if (b?.interaction === 'combined') {
        inputs.push({ symbol: 'Vu/φRnv + Tu/(1,4·φRnt)', value: round(check.demand, 3) });
        lines.push(`Vu/φRnv + Tu/(1,4·φRnt) = ${f(check.demand, 3)} ≤ 1`);
        return { ...base, formula: 'Vu/φRnv + Tu/(1,4·φRnt) ≤ 1', inputs, demand: check.demand, capacity: 1, derivation: lines };
      }
      const t = b?.tensionCapacity ?? 0, v = b?.shearCapacity ?? 1;
      const vu = (1.3 * t - check.capacity) * (v / Math.max(t, 1e-9));
      inputs.push({ symbol: 'Tu', value: round(check.demand, 2), unit: 'kN' }, { symbol: 'φFnt·Ab', value: round(t, 2), unit: 'kN' }, { symbol: 'φFnv·Ab', value: round(v, 2), unit: 'kN' });
      lines.push(`φF′nt·Ab = min(φFnt·Ab; 1,3·φFnt·Ab − φFnt·Ab/(φFnv·Ab)·Vu) = min(${f(t, 2)}; 1,3·${f(t, 2)} − ${f(t, 2)}/${f(v, 2)}·${f(Math.max(0, vu), 2)}) = ${f(check.capacity, 2)} kN`, `Tu = ${f(check.demand, 2)} kN ${check.demand <= check.capacity ? '≤' : '>'} ${f(check.capacity, 2)} kN`);
      return { ...base, formula: 'Tu ≤ φ·F′nt·Ab', inputs, demand: check.demand, capacity: check.capacity, unit: 'kN', derivation: lines };
    }
    case 'bearing': {
      const [bolt, plate] = check.part.split('@') as [string, string];
      const b = boltOf(c, bolt), p = plateOf(c, plate);
      const d = (b?.diameter ?? 0) * MM, t = (p?.thickness ?? 0) * MM, fu = ultimateOf(c, plate) ?? 0;
      const factor = b?.bearingFactor ?? PHI * 2.4;
      inputs.push({ symbol: 'Vu', value: round(check.demand, 2), unit: 'kN' }, { symbol: 'd', value: round(d, 1), unit: 'mm' }, { symbol: 't', value: round(t, 1), unit: 'mm' }, { symbol: 'Fu', value: round(fu, 0), unit: 'MPa' }, { symbol: 'φ', value: PHI });
      lines.push(`φRn = φ·2,4·d·t·Fu = ${f(factor, 2)}·${f(d, 1)}·${f(t, 1)}·${f(fu, 0)}·10⁻³ = ${f(check.capacity, 2)} kN`, `Vu = ${f(check.demand, 2)} kN ${check.demand <= check.capacity ? '≤' : '>'} φRn = ${f(check.capacity, 2)} kN`);
      return { ...base, formula: 'Vu ≤ φ·2,4·d·t·Fu', inputs, demand: check.demand, capacity: check.capacity, unit: 'kN', derivation: lines };
    }
    case 'boltTearOut': {
      const [bolt, plate] = check.part.split('@') as [string, string];
      const b = boltOf(c, bolt), p = plateOf(c, plate);
      const t = (p?.thickness ?? 0) * MM, fu = ultimateOf(c, plate) ?? 0;
      const factor = b?.tearOutFactor ?? PHI * 1.2;
      const lc = factor > 0 && t > 0 && fu > 0 ? check.capacity / (factor * t * fu * 1e-3) : 0;
      inputs.push({ symbol: 'Vu', value: round(check.demand, 2), unit: 'kN' }, { symbol: 'lc', value: round(lc, 1), unit: 'mm' }, { symbol: 't', value: round(t, 1), unit: 'mm' }, { symbol: 'Fu', value: round(fu, 0), unit: 'MPa' }, { symbol: 'φ', value: PHI });
      lines.push(c.tr('jointReport.working.tearOut.lc'), `φRn = φ·1,2·lc·t·Fu = ${f(factor, 2)}·${f(lc, 1)}·${f(t, 1)}·${f(fu, 0)}·10⁻³ = ${f(check.capacity, 2)} kN`, `Vu = ${f(check.demand, 2)} kN ${check.demand <= check.capacity ? '≤' : '>'} φRn = ${f(check.capacity, 2)} kN`);
      return { ...base, formula: 'Vu ≤ φ·1,2·lc·t·Fu', inputs, demand: check.demand, capacity: check.capacity, unit: 'kN', derivation: lines };
    }
    case 'weldStress': {
      const directional = c.input.welds.criterion === 'directional';
      const fw = check.capacity * KPA_TO_MPA, s = check.demand * KPA_TO_MPA;
      inputs.push({ symbol: 'fw', value: round(s, 1), unit: 'MPa' }, { symbol: 'φ·0,6·FEXX', value: round(fw, 1), unit: 'MPa', clause: 'J.2.4' });
      const formula = directional ? '√(σ⊥² + 3·(τ⊥² + τ∥²)) ≤ φ·0,6·FEXX' : '|F|/(a·ℓ) ≤ φ·0,6·FEXX';
      const weld = c.result?.analysis.welds.find((w) => w.id === check.part);
      if (weld?.segment && c.input.options?.weldStress !== 'peak') {
        inputs.push({ symbol: 'Ls', value: round(weld.segment * 1000, 1), unit: 'mm' });
        lines.push(c.tr('jointReport.working.weldSegment', { length: f(weld.segment * 1000, 1) }));
      }
      lines.push(`${formula.split(' ≤ ')[0]} = ${f(s, 1)} MPa ${s <= fw + 1e-9 ? '≤' : '='} ${f(fw, 1)} MPa`);
      if (s >= fw - 1e-6) lines.push(c.tr('jointReport.working.weldYields'));
      if (weld?.peakUtilization !== undefined && weld.segmentUtilization !== undefined && c.input.options?.weldStress !== 'peak' && weld.peakUtilization > weld.segmentUtilization * (1 + 1e-3)) {
        lines.push(c.tr('jointReport.working.weldPeak', { peak: f(weld.peakUtilization * fw, 1) }));
      }
      return { ...base, formula, inputs, demand: s, capacity: fw, unit: 'MPa', derivation: lines };
    }
    case 'weldStrain': case 'plateStrain': {
      const part = check.kind === 'plateStrain' ? c.result?.analysis.plates.find((p) => p.id === check.part) : c.result?.analysis.welds.find((w) => w.id === check.part);
      const length = part?.strainLength;
      inputs.push({ symbol: 'εPl,m', value: round(check.demand * 100, 3), unit: '%' }, { symbol: 'εlim', value: round(check.capacity * 100, 2), unit: '%', clause: 'EN 1993-1-5 C.8' });
      if (length) {
        inputs.push({ symbol: 'Lm', value: round(length * 1000, 1), unit: 'mm' });
        lines.push(c.tr(check.kind === 'plateStrain' ? 'jointReport.working.averagedPlate' : 'jointReport.working.averagedWeld', { length: f(length * 1000, 1) }));
      }
      lines.push(`εPl,m = ${f(check.demand * 100, 3)} % ${check.demand <= check.capacity ? '≤' : '>'} εlim = ${f(check.capacity * 100, 2)} %`);
      if (part && part.maxPlasticStrain > check.demand * (1 + 1e-6)) lines.push(c.tr('jointReport.working.peakStrain', { peak: f(part.maxPlasticStrain * 100, 3) }));
      return { ...base, formula: 'εPl,m ≤ εlim', inputs, demand: check.demand * 100, capacity: check.capacity * 100, unit: '%', derivation: lines };
    }
    case 'slip': {
      const b = boltOf(c, check.part);
      const r = b?.slip;
      inputs.push({ symbol: 'Vu', value: round(check.demand, 2), unit: 'kN' }, { symbol: 'φ·μ·Du·hf·Tb', value: round(r?.resistance ?? 0, 2), unit: 'kN', clause: 'J.3.8' }, { symbol: 'Tb', value: round(b?.preload ?? 0, 0), unit: 'kN', clause: 'J.3.1' });
      const ksc = r && r.resistance > 0 ? check.capacity / (r.resistance * (r.planes ?? 1)) : 1;
      lines.push(`ksc = 1 − Tu/(Du·Tb) = ${f(ksc, 3)}`, `φRn = φ·μ·Du·hf·Tb·ns·ksc = ${f(r?.resistance ?? 0, 2)}·${r?.planes ?? 1}·${f(ksc, 3)} = ${f(check.capacity, 2)} kN`, `Vu = ${f(check.demand, 2)} kN ${check.demand <= check.capacity ? '≤' : '>'} ${f(check.capacity, 2)} kN`);
      return { ...base, formula: 'Vu ≤ φ·μ·Du·hf·Tb·ns·ksc', inputs, demand: check.demand, capacity: check.capacity, unit: 'kN', derivation: lines };
    }
    case 'anchorBreakout': case 'anchorPullout': case 'anchorSideBlowout': case 'anchorShearBreakout': case 'anchorPryout': {
      const shear = check.kind === 'anchorShearBreakout' || check.kind === 'anchorPryout';
      const u = shear ? 'Vua' : 'Nua';
      const fc = c.input.foundation?.pedestal?.compressiveStrength;
      inputs.push({ symbol: u, value: round(check.demand, 2), unit: 'kN' }, { symbol: 'φ·Rn', value: round(check.capacity, 2), unit: 'kN', clause: CLAUSE[check.kind].clause });
      if (fc) inputs.push({ symbol: 'f′c', value: round(fc * KPA_TO_MPA, 1), unit: 'MPa' });
      lines.push(`${u} = ${f(check.demand, 2)} kN ${check.demand <= check.capacity ? '≤' : '>'} φ·Rn = ${f(check.capacity, 2)} kN`);
      return { ...base, formula: ANCHOR_FORMULA[check.kind]!, inputs, demand: check.demand, capacity: check.capacity, unit: 'kN', derivation: lines };
    }
    case 'anchorFriction': {
      inputs.push({ symbol: 'Vua', value: round(check.demand, 2), unit: 'kN' }, { symbol: 'φ·μ·C', value: round(check.capacity, 2), unit: 'kN' });
      lines.push(`φ·μ·C = 0,75·0,55·C = ${f(check.capacity, 2)} kN`, `Vua = ${f(check.demand, 2)} kN ${check.demand <= check.capacity ? '≤' : '>'} ${f(check.capacity, 2)} kN`);
      if (check.demand > check.capacity) lines.push(c.tr('jointReport.working.frictionShort'));
      return { ...base, formula: 'Vua ≤ φ·μ·C', inputs, demand: check.demand, capacity: check.capacity, unit: 'kN', derivation: lines };
    }
    case 'anchorInteraction': {
      if (c.input.foundation?.pedestal?.interaction === 'linear') {
        inputs.push({ symbol: 'Nua/φNn + Vua/φVn', value: round(check.demand * 1.2, 3), clause: '17.8.3' });
        lines.push(`(Nua/φNn + Vua/φVn)/1,2 = ${f(check.demand, 3)} ≤ 1`);
        return { ...base, formula: 'Nua/φNn + Vua/φVn ≤ 1,2', inputs, demand: check.demand, capacity: 1, derivation: lines };
      }
      inputs.push({ symbol: '(Nua/φNn)^5/3 + (Vua/φVn)^5/3', value: round(check.demand ** (5 / 3), 3), clause: 'R17.8' });
      lines.push(`[(Nua/φNn)^5/3 + (Vua/φVn)^5/3]^3/5 = ${f(check.demand, 3)} ≤ 1`);
      return { ...base, formula: '(Nua/φNn)^5/3 + (Vua/φVn)^5/3 ≤ 1', inputs, demand: check.demand, capacity: 1, derivation: lines };
    }
    case 'boltSpacing': case 'boltEdge': case 'boltEdgeMax': case 'boltSpacingMax': case 'weldSizeMin': case 'weldSizeMax': case 'boltRoot': {
      const at = check.demand * MM, need = check.capacity * MM, most = check.kind.endsWith('Max');
      const symbol = check.kind === 'boltRoot' ? 'e_r' : check.kind.startsWith('weld') ? 'w' : check.kind.includes('Edge') ? 'le' : 's';
      inputs.push({ symbol, value: round(at, 1), unit: 'mm' }, { symbol: `${symbol}${most ? ',max' : ',min'}`, value: round(need, 1), unit: 'mm', clause: CLAUSE[check.kind].clause });
      lines.push(`${symbol} = ${f(at, 1)} mm ${most ? (at <= need ? '≤' : '>') : (at >= need ? '≥' : '<')} ${f(need, 1)} mm`);
      return { ...base, status: statusOfRatio(check.ratio), formula: most ? `${symbol} ≤ ${symbol},max` : `${symbol} ≥ ${symbol},min`, inputs, demand: at, capacity: need, unit: 'mm', derivation: lines };
    }
    case 'weldNormal': {
      const limit = check.capacity * KPA_TO_MPA, s = check.demand * KPA_TO_MPA;
      inputs.push({ symbol: '|σ⊥|', value: round(s, 1), unit: 'MPa' }, { symbol: '0,9·fu/γM2', value: round(limit, 1), unit: 'MPa', clause: '4.5.3.2(6)' });
      lines.push(`|σ⊥| = ${f(s, 1)} MPa ${s <= limit + 1e-9 ? '≤' : '>'} ${f(limit, 1)} MPa`);
      return { ...base, formula: '|σ⊥| ≤ 0,9·fu/γM2', inputs, demand: s, capacity: limit, unit: 'MPa', derivation: lines };
    }
    case 'concreteCrushing': {
      inputs.push({ symbol: 'εc', value: round(check.demand * 1000, 3), unit: '‰' }, { symbol: 'εcu', value: round(check.capacity * 1000, 2), unit: '‰' });
      lines.push(`εc = ${f(check.demand * 1000, 3)} ‰ ${check.demand <= check.capacity ? '≤' : '>'} εcu = ${f(check.capacity * 1000, 2)} ‰`);
      return { ...base, formula: 'εc ≤ εcu', inputs, demand: check.demand * 1000, capacity: check.capacity * 1000, unit: '‰', derivation: lines };
    }
  }
}

const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;

/** The rows to print at a level of detail: every check, the worst of each kind and part family, or none. */
export function rowsAt(rows: readonly CheckRow[], level: 'none' | 'extremes' | 'all'): CheckRow[] {
  if (level === 'all') return [...rows];
  if (level === 'none') return [];
  const worst = new Map<string, CheckRow>();
  for (const r of rows) {
    const key = r.titleKey ?? r.title;
    const at = worst.get(key);
    if (!at || (r.ratio ?? 0) > (at.ratio ?? 0)) worst.set(key, r);
  }
  return [...worst.values()];
}
