import { combinationLabel, type CombinationInputs, type CombinationTerm, type LoadCombinationSpec, type LoadSymbol } from '../cirsoc101/combinations';
import { EngineMessageError, msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';
import { HEAVY_LIMIT_KNM2 } from './nsr-loads';
import { NSR_B } from './refs';

type Roof = 'Lr' | 'S' | 'R';
const ROOF: readonly Roof[] = ['Lr', 'S', 'R'];
const PRINCIPAL = 1.6;
const COMPANION = 0.5;
export const WIND = 1.6;

const REF = NSR_B('B.2.4.2', 'combinaciones básicas');
const REF_EXCEPTION = NSR_B('B.2.4.2.2', 'factor 0.5 de la carga viva');
const REF_SERVICE = NSR_B('B.2.3', 'cargas de servicio');

const term = (symbol: LoadSymbol, factor: number): CombinationTerm => ({ symbol, factor });

/** B.2.4.2.2: L may enter B.2.4-3, -4 and -5 at 0.5, except in parking, public assembly and where Lo exceeds 4.8 kN/m². */
export function liveCompanion(ci: CombinationInputs): { factor: number; note: EngineMessage } {
  const lo = ci.maxLoKNm2 ?? Infinity;
  const ok = lo <= HEAVY_LIMIT_KNM2 && !ci.hasGarageOrPublicAssembly;
  return {
    factor: ok ? 0.5 : 1,
    note: msg(ok ? 'loads.nsr.combo.exception' : 'loads.nsr.combo.exceptionNot', { lo: Number.isFinite(lo) ? round(lo, 2) : '—', limit: HEAVY_LIMIT_KNM2 }),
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
    if (p.W) add(`3${r}W`, 3, [term('D', 1.2), term(r, PRINCIPAL), term('W', 0.8)], r);
    if (!p.L && !p.W) add(`3${r}`, 3, [term('D', 1.2), term(r, PRINCIPAL)], r);
  }
  if (p.W) {
    if (roof.length === 0) add('4', 4, [term('D', 1.2), term('W', WIND), ...L], 'W', lNotes);
    for (const r of roof) add(`4${r}`, 4, [term('D', 1.2), term('W', WIND), ...L, term(r, COMPANION)], 'W', lNotes);
    add('6', 6, [term('D', 0.9), term('W', WIND)], 'W');
  }
  if (p.E) {
    add('5', 5, [term('D', 1.2), term('E', 1), ...L], 'E', lNotes);
    add('7', 7, [term('D', 0.9), term('E', 1)], 'E');
  }
  return out;
}

export function nsrStrength(ci: CombinationInputs): { combinations: LoadCombinationSpec[]; refs: ClauseRef[]; notes: EngineMessage[] } {
  const p = ci.present;
  const unsupported = (['F', 'H', 'T'] as const).filter((symbol) => p[symbol]);
  if (unsupported.length) throw new EngineMessageError(msg('loads.nsr.combo.notCombined', { symbols: unsupported.join(', ') }));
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
      const halfL = terms.some((x) => x.symbol === 'L' && x.factor < 1);
      combinations.push({
        id: drop.length ? `${r.id}-${drop.map((d) => d.symbol).join('')}` : r.id, basic: r.basic, terms, label,
        refs: [REF, ...(halfL ? [REF_EXCEPTION] : [])], notes: r.principal !== 'L' && terms.some((x) => x.symbol === 'L') ? r.notes : [],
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

/** B.2.3's gravity and wind combinations; those with E and with 0.6 D check strength and stability, and are left to the strength set. */
export function nsrService(ci: Pick<CombinationInputs, 'present'>): LoadCombinationSpec[] {
  const p = ci.present;
  const out: LoadCombinationSpec[] = [];
  const note = msg('loads.nsr.service.basis');
  const add = (id: string, terms: CombinationTerm[]) => out.push({ id: `S${id}`, terms, label: combinationLabel(terms), refs: [REF_SERVICE], notes: [note], purpose: 'service' });
  const roof = ROOF.filter((x) => p[x]);
  add('1', [term('D', 1)]);
  if (p.L) add('2', [term('D', 1), term('L', 1)]);
  for (const r of roof) {
    add(`3${r}`, [term('D', 1), term(r, 1)]);
    if (p.L) add(`4${r}`, [term('D', 1), term('L', 0.75), term(r, 0.75)]);
  }
  if (p.W) {
    add('5', [term('D', 1), term('W', 1)]);
    if (p.L && roof.length === 0) add('7', [term('D', 1), term('W', 0.75), term('L', 0.75)]);
    for (const r of roof) add(`7${r}`, [term('D', 1), term('W', 0.75), ...(p.L ? [term('L', 0.75)] : []), term(r, 0.75)]);
  }
  return out;
}
