import { combinationLabel, type CombinationInputs, type CombinationTerm, type LoadCombinationSpec, type LoadSymbol } from '../cirsoc101/combinations';
import { EngineMessageError, msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';
import { HEAVY_LIMIT_KNM2 } from './nec-loads';
import { NEC_CG } from './refs';

type Roof = 'Lr' | 'S' | 'R';
const ROOF: readonly Roof[] = ['Lr', 'S', 'R'];
const PRINCIPAL = 1.6;
const COMPANION = 0.5;
export const SEISMIC_HAIL = 0.2;

const REF = NEC_CG('3.4.3', 'combinaciones de última resistencia');
const REF_EXCEPTION = NEC_CG('3.4.3 b', 'excepciones');
const REF_SERVICE = NEC_CG('3.4', 'combinaciones de cargas');

const term = (symbol: LoadSymbol, factor: number): CombinationTerm => ({ symbol, factor });

/**
 * §3.4.3 b: L enters combinations 3, 4 and 5 at 0.5 where Lo ≤ 4.8 kN/m², except in garages and
 * places of public assembly. The note under the combinations prints it as "L = 0.5 kN/m²"; the
 * exception that follows names it a load factor, and so it is read.
 */
export function liveCompanion(ci: CombinationInputs): { factor: number; note: EngineMessage } {
  const lo = ci.maxLoKNm2 ?? Infinity;
  const ok = lo <= HEAVY_LIMIT_KNM2 && !ci.hasGarageOrPublicAssembly;
  return {
    factor: ok ? 0.5 : 1,
    note: msg(ok ? 'loads.nec.combo.exception' : 'loads.nec.combo.exceptionNot', { lo: Number.isFinite(lo) ? round(lo, 2) : '—', limit: HEAVY_LIMIT_KNM2 }),
  };
}

interface Rule { id: string; basic: NonNullable<LoadCombinationSpec['basic']>; terms: CombinationTerm[]; principal: LoadSymbol | null; notes: EngineMessage[] }

function rules(ci: CombinationInputs): Rule[] {
  const p = ci.present;
  const roof = ROOF.filter((r) => p[r]);
  const { factor: fL, note } = liveCompanion(ci);
  const lNotes = p.L ? [note] : [];
  const L = p.L ? [term('L', fL)] : [];
  const out: Rule[] = [];
  const add = (id: string, basic: Rule['basic'], terms: CombinationTerm[], principal: LoadSymbol | null, notes: EngineMessage[] = []) =>
    out.push({ id, basic, terms, principal, notes });
  add('1', 1, [term('D', 1.4)], null);
  if (p.L) {
    if (roof.length === 0) add('2', 2, [term('D', 1.2), term('L', 1.6)], 'L');
    for (const r of roof) add(`2${r}`, 2, [term('D', 1.2), term('L', 1.6), term(r, COMPANION)], 'L');
  }
  for (const r of roof) {
    if (p.L) add(`3${r}`, 3, [term('D', 1.2), term(r, PRINCIPAL), ...L], r, lNotes);
    if (p.W) add(`3${r}W`, 3, [term('D', 1.2), term(r, PRINCIPAL), term('W', 0.5)], r);
    if (!p.L && !p.W) add(`3${r}`, 3, [term('D', 1.2), term(r, PRINCIPAL)], r);
  }
  if (p.W) {
    if (roof.length === 0) add('4', 4, [term('D', 1.2), term('W', 1), ...L], 'W', lNotes);
    for (const r of roof) add(`4${r}`, 4, [term('D', 1.2), term('W', 1), ...L, term(r, COMPANION)], 'W', lNotes);
    add('6', 6, [term('D', 0.9), term('W', 1)], 'W');
  }
  if (p.E) {
    add('5', 5, [term('D', 1.2), term('E', 1), ...L, ...(p.S ? [term('S', SEISMIC_HAIL)] : [])], 'E', lNotes);
    add('7', 7, [term('D', 0.9), term('E', 1)], 'E');
  }
  return out;
}

export function necStrength(ci: CombinationInputs): { combinations: LoadCombinationSpec[]; refs: ClauseRef[]; notes: EngineMessage[] } {
  const p = ci.present;
  const unsupported = (['F', 'H', 'T'] as const).filter((symbol) => p[symbol]);
  if (unsupported.length) throw new EngineMessageError(msg('loads.nec.combo.notCombined', { symbols: unsupported.join(', ') }));
  const seen = new Set<string>();
  const combinations: LoadCombinationSpec[] = [];
  for (const r of rules(ci)) {
    const companions = r.terms.filter((x) => x.symbol !== 'D' && x.symbol !== r.principal);
    const subsets = ci.notActing === false ? [[]] : subsetsOf(companions);
    for (const drop of subsets) {
      const terms = r.terms.filter((x) => !drop.includes(x));
      const label = combinationLabel(terms);
      if (seen.has(label)) continue;
      seen.add(label);
      const halfL = terms.some((x) => x.symbol === 'L' && r.principal !== 'L');
      combinations.push({
        id: drop.length ? `${r.id}-${drop.map((d) => d.symbol).join('')}` : r.id, basic: r.basic, terms, label,
        refs: [REF, ...(halfL ? [REF_EXCEPTION] : [])], notes: halfL ? r.notes : [],
      });
    }
  }
  return { combinations, refs: [REF], notes: [] };
}

function subsetsOf<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let m = 0; m < 1 << items.length; m++) out.push(items.filter((_, i) => m & (1 << i)));
  return out;
}

/** NEC-SE-CG prints strength combinations only: the service checks take the actions unfactored, a reading of Stabileo's. */
export function necService(ci: Pick<CombinationInputs, 'present'>): LoadCombinationSpec[] {
  const p = ci.present;
  const out: LoadCombinationSpec[] = [];
  const note = msg('loads.nec.service.criterion');
  const add = (id: string, terms: CombinationTerm[]) => out.push({ id: `S${id}`, terms, label: combinationLabel(terms), refs: [REF_SERVICE], notes: [note], purpose: 'service' });
  add('1', [term('D', 1)]);
  if (p.L) add('2', [term('D', 1), term('L', 1)]);
  for (const r of ROOF.filter((x) => p[x])) add(`3${r}`, [term('D', 1), ...(p.L ? [term('L', 1)] : []), term(r, 1)]);
  return out;
}
