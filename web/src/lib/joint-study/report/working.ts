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
import type { FeCheck, FeJointGeometry, FeJointInput } from '../../connection/fe/types';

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
}

/** The clause each kind of check comes from. */
export const CLAUSE: Record<FeCheck['kind'], { code: string; edition: string; clause: string }> = {
  boltShear: { code: 'cirsoc-301', edition: '2018', clause: 'J.3.6' },
  boltTension: { code: 'cirsoc-301', edition: '2018', clause: 'J.3.6' },
  boltTensionWithShear: { code: 'cirsoc-301', edition: '2018', clause: 'J.3.7' },
  bearing: { code: 'cirsoc-301', edition: '2018', clause: 'J.3.10' },
  weldStress: { code: 'cirsoc-301', edition: '2018', clause: 'J.2.4' },
  weldStrain: { code: 'en-1993-1-5', edition: '2006', clause: 'C.8' },
  plateStrain: { code: 'en-1993-1-5', edition: '2006', clause: 'C.8' },
  concreteCrushing: { code: 'en-1992-1-1', edition: '2004', clause: '3.1.7' },
};

/** The symbols the rows use, for the glossary. */
export const SYMBOLS = ['Vu', 'Tu', 'φ', 'Fnv', 'Fnt', 'Ab', 'φRn', 'F′nt', 'd', 't', 'Fu', 'εPl', 'εlim', 'fw', 'FEXX', 'σ⊥', 'τ⊥', 'τ∥', 'εc', 'εcu'] as const;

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
    case 'weldStress': {
      const directional = c.input.welds.criterion === 'directional';
      const fw = check.capacity * KPA_TO_MPA, s = check.demand * KPA_TO_MPA;
      inputs.push({ symbol: 'fw', value: round(s, 1), unit: 'MPa' }, { symbol: 'φ·0,6·FEXX', value: round(fw, 1), unit: 'MPa', clause: 'J.2.4' });
      const formula = directional ? '√(σ⊥² + 3·(τ⊥² + τ∥²)) ≤ φ·0,6·FEXX' : '|F|/(a·ℓ) ≤ φ·0,6·FEXX';
      lines.push(`${formula.split(' ≤ ')[0]} = ${f(s, 1)} MPa ${s <= fw + 1e-9 ? '≤' : '='} ${f(fw, 1)} MPa`);
      if (s >= fw - 1e-6) lines.push(c.tr('jointReport.working.weldYields'));
      return { ...base, formula, inputs, demand: s, capacity: fw, unit: 'MPa', derivation: lines };
    }
    case 'weldStrain': case 'plateStrain': {
      inputs.push({ symbol: 'εPl', value: round(check.demand * 100, 3), unit: '%' }, { symbol: 'εlim', value: round(check.capacity * 100, 2), unit: '%', clause: 'EN 1993-1-5 C.8' });
      lines.push(`εPl = ${f(check.demand * 100, 3)} % ${check.demand <= check.capacity ? '≤' : '>'} εlim = ${f(check.capacity * 100, 2)} %`);
      return { ...base, formula: 'εPl ≤ εlim', inputs, demand: check.demand * 100, capacity: check.capacity * 100, unit: '%', derivation: lines };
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
