import { combinationLabel, type CombinationInputs, type CombinationTerm, type LoadCombinationSpec, type LoadSymbol } from '../cirsoc101/combinations';
import { EngineMessageError, msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';
import { PSF } from '../asce7/refs';
import { A716, BCP } from './refs';

type Roof = 'Lr' | 'S' | 'R';
const ROOF: readonly Roof[] = ['Lr', 'S', 'R'];
/** ASCE 7-16 Section 2.3.1 and 2.3.6, which Section 1605.1 adopts. */
export const PRINCIPAL = 1.6;
export const COMPANION = 0.5;
export const SEISMIC_SNOW = 0.2;
export const EXCEPTION1_LIMIT_KNM2 = 100 * PSF;

const REF_BASIC = A716('2.3.1', 'basic combinations');
const REF_SEISMIC = A716('2.3.6', 'basic combinations with seismic load effects');
const REF_ADOPTION = BCP('1605.1', 'load combinations');
const REF_SERVICE = A716('Appendix C', 'serviceability considerations');

const term = (symbol: LoadSymbol, factor: number): CombinationTerm => ({ symbol, factor });

interface Rule { id: string; basic: NonNullable<LoadCombinationSpec['basic']>; terms: CombinationTerm[]; principal: LoadSymbol | null; ref: ClauseRef }

/** Section 2.3.1, exception 1: L at 0.5 in combinations 3 to 5 where Lo is at most 100 psf, outside garages and assembly. */
export function liveCompanion(ci: CombinationInputs): { factor: number; note: EngineMessage } {
  const lo = ci.maxLoKNm2 ?? Infinity;
  const ok = lo <= EXCEPTION1_LIMIT_KNM2 + 1e-9 && !ci.hasGarageOrPublicAssembly;
  return {
    factor: ok ? 0.5 : 1,
    note: msg(ok ? 'loads.pk.combo.exception1' : 'loads.pk.combo.exception1Not', { lo: Number.isFinite(lo) ? round(lo, 2) : '—', limit: round(EXCEPTION1_LIMIT_KNM2, 2) }),
  };
}

function rules(ci: CombinationInputs, fL: number): Rule[] {
  const p = ci.present;
  const roof = ROOF.filter((r) => p[r]);
  const L = p.L ? [term('L', fL)] : [];
  const out: Rule[] = [];
  const add = (id: string, basic: Rule['basic'], terms: CombinationTerm[], principal: LoadSymbol | null, ref = REF_BASIC) => out.push({ id, basic, terms, principal, ref });
  add('1', 1, [term('D', 1.4)], null);
  if (p.L) {
    if (!roof.length) add('2', 2, [term('D', 1.2), term('L', PRINCIPAL)], 'L');
    for (const r of roof) add(`2${r}`, 2, [term('D', 1.2), term('L', PRINCIPAL), term(r, COMPANION)], 'L');
  }
  for (const r of roof) {
    if (p.L) add(`3${r}`, 3, [term('D', 1.2), term(r, PRINCIPAL), ...L], r);
    if (p.W) add(`3${r}W`, 3, [term('D', 1.2), term(r, PRINCIPAL), term('W', 0.5)], r);
    if (!p.L && !p.W) add(`3${r}`, 3, [term('D', 1.2), term(r, PRINCIPAL)], r);
  }
  if (p.W) {
    if (!roof.length) add('4', 4, [term('D', 1.2), term('W', 1), ...L], 'W');
    for (const r of roof) add(`4${r}`, 4, [term('D', 1.2), term('W', 1), ...L, term(r, COMPANION)], 'W');
    add('5', 5, [term('D', 0.9), term('W', 1)], 'W');
  }
  if (p.E) {
    add('6', 6, [term('D', 1.2), term('E', 1), ...L, ...(p.S ? [term('S', SEISMIC_SNOW)] : [])], 'E', REF_SEISMIC);
    add('7', 7, [term('D', 0.9), term('E', 1)], 'E', REF_SEISMIC);
  }
  return out;
}

function subsetsOf<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let m = 0; m < 1 << items.length; m++) out.push(items.filter((_, i) => m & (1 << i)));
  return out;
}

export function pkStrength(ci: CombinationInputs): { combinations: LoadCombinationSpec[]; refs: ClauseRef[]; notes: EngineMessage[] } {
  const p = ci.present;
  const unsupported = (['F', 'H', 'T'] as const).filter((s) => p[s]);
  if (unsupported.length) throw new EngineMessageError(msg('loads.pk.combo.notCombined', { symbols: unsupported.join(', ') }));
  const { factor: fL, note } = liveCompanion(ci);
  const seen = new Set<string>();
  const combinations: LoadCombinationSpec[] = [];
  for (const r of rules(ci, fL)) {
    const companions = r.terms.filter((x) => x.symbol !== 'D' && x.symbol !== r.principal);
    const subsets = ci.notActing === false ? [[]] : subsetsOf(companions);
    for (const drop of subsets) {
      const terms = r.terms.filter((x) => !drop.includes(x));
      const label = combinationLabel(terms);
      if (seen.has(label)) continue;
      seen.add(label);
      combinations.push({
        id: drop.length ? `${r.id}-${drop.map((d) => d.symbol).join('')}` : r.id, basic: r.basic, terms, label,
        refs: [r.ref], notes: r.principal !== 'L' && terms.some((x) => x.symbol === 'L') ? [note] : [],
      });
    }
  }
  return { combinations, refs: [REF_ADOPTION, REF_BASIC, ...(p.E ? [REF_SEISMIC] : [])], notes: [] };
}

/** ASCE 7-16 Appendix C: D + L and D + 0.5 L for deflection, D + 0.5 L + Wa for drift where a service wind is present. */
export function pkService(ci: Pick<CombinationInputs, 'present'>): LoadCombinationSpec[] {
  const p = ci.present;
  const out: LoadCombinationSpec[] = [];
  const note = msg('loads.pk.service.basis');
  const add = (id: string, terms: CombinationTerm[]) => out.push({ id: `S${id}`, terms, label: combinationLabel(terms), refs: [REF_SERVICE], notes: [note], purpose: 'service' });
  add('1', [term('D', 1)]);
  if (p.L) { add('2', [term('D', 1), term('L', 1)]); add('3', [term('D', 1), term('L', 0.5)]); }
  for (const r of ROOF.filter((x) => p[x])) add(`4${r}`, [term('D', 1), term(r, 1)]);
  return out;
}
