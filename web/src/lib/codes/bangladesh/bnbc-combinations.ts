import { combinationLabel, type CombinationInputs, type CombinationTerm, type LoadCombinationSpec, type LoadSymbol } from '../cirsoc101/combinations';
import { EngineMessageError, msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';
import { BNBC } from './refs';

type Roof = 'Lr' | 'R';
const ROOF: readonly Roof[] = ['Lr', 'R'];
/** Sec 2.7.3.1. */
export const FACTORS = { dead: 1.4, deadWith: 1.2, live: 1.6, roofCompanion: 0.5, roofPrincipal: 1.6, windCompanion: 0.8, wind: 1.6, seismic: 1, favourable: 0.9 } as const;
/** Exception 1: L at 0.5 in combinations 3 to 5 where Lo is at most 5.0 kN/m², except garages and public assembly. */
export const EXCEPTION1_LIMIT_KNM2 = 5;

const REF_BASIC = BNBC('2.7.3.1', 'basic combinations, strength design');
const REF_SERVICE = BNBC('2.7.5', 'load combination for serviceability');

const term = (symbol: LoadSymbol, factor: number): CombinationTerm => ({ symbol, factor });

interface Rule { id: string; basic: NonNullable<LoadCombinationSpec['basic']>; terms: CombinationTerm[]; principal: LoadSymbol | null; notes: EngineMessage[] }

export function liveCompanion(ci: CombinationInputs): { factor: number; note: EngineMessage } {
  const lo = ci.maxLoKNm2 ?? Infinity;
  const ok = lo <= EXCEPTION1_LIMIT_KNM2 + 1e-9 && !ci.hasGarageOrPublicAssembly;
  return {
    factor: ok ? 0.5 : 1,
    note: msg(ok ? 'loads.bd.combo.exception1' : 'loads.bd.combo.exception1Not', { lo: Number.isFinite(lo) ? round(lo, 2) : '—', limit: EXCEPTION1_LIMIT_KNM2 }),
  };
}

function rules(ci: CombinationInputs): Rule[] {
  const p = ci.present, f = FACTORS;
  const roof = ROOF.filter((r) => p[r]);
  const { factor: fL, note } = liveCompanion(ci);
  const lNotes = p.L ? [note] : [];
  const L = p.L ? [term('L', fL)] : [];
  const out: Rule[] = [];
  const add = (id: string, basic: Rule['basic'], terms: CombinationTerm[], principal: LoadSymbol | null, notes: EngineMessage[] = []) =>
    out.push({ id, basic, terms, principal, notes });
  add('1', 1, [term('D', f.dead)], null);
  if (p.L) {
    if (!roof.length) add('2', 2, [term('D', f.deadWith), term('L', f.live)], 'L');
    for (const r of roof) add(`2${r}`, 2, [term('D', f.deadWith), term('L', f.live), term(r, f.roofCompanion)], 'L');
  }
  for (const r of roof) {
    if (p.L) add(`3${r}`, 3, [term('D', f.deadWith), term(r, f.roofPrincipal), ...L], r, lNotes);
    if (p.W) add(`3${r}W`, 3, [term('D', f.deadWith), term(r, f.roofPrincipal), term('W', f.windCompanion)], r);
    if (!p.L && !p.W) add(`3${r}`, 3, [term('D', f.deadWith), term(r, f.roofPrincipal)], r);
  }
  if (p.W) {
    if (!roof.length) add('4', 4, [term('D', f.deadWith), term('W', f.wind), ...L], 'W', lNotes);
    for (const r of roof) add(`4${r}`, 4, [term('D', f.deadWith), term('W', f.wind), ...L, term(r, f.roofCompanion)], 'W', lNotes);
    add('6', 6, [term('D', f.favourable), term('W', f.wind)], 'W');
  }
  if (p.E) {
    add('5', 5, [term('D', f.deadWith), term('E', f.seismic), ...L], 'E', lNotes);
    add('7', 7, [term('D', f.favourable), term('E', f.seismic)], 'E');
  }
  return out;
}

function subsetsOf<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let m = 0; m < 1 << items.length; m++) out.push(items.filter((_, i) => m & (1 << i)));
  return out;
}

export function bdStrength(ci: CombinationInputs): { combinations: LoadCombinationSpec[]; refs: ClauseRef[]; notes: EngineMessage[] } {
  const p = ci.present;
  const unsupported = (['F', 'H', 'T', 'S'] as const).filter((s) => p[s]);
  if (unsupported.length) throw new EngineMessageError(msg('loads.bd.combo.notCombined', { symbols: unsupported.join(', ') }));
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
      combinations.push({
        id: drop.length ? `${r.id}-${drop.map((d) => d.symbol).join('')}` : r.id, basic: r.basic, terms, label,
        refs: [REF_BASIC], notes: r.principal !== 'L' && terms.some((x) => x.symbol === 'L') ? r.notes : [],
      });
    }
  }
  const notes: EngineMessage[] = [];
  if (p.W && p.E) notes.push(msg('loads.bd.combo.notTogether'));
  if (p.W) notes.push(msg('loads.bd.combo.windKd'));
  return { combinations, refs: [REF_BASIC], notes };
}

/** Sec 2.7.5: D + L for short-term deflection, D + 0.5 L for long-term effects, D + 0.5 L + 0.7 W for drift under wind. */
export function bdService(ci: Pick<CombinationInputs, 'present'>): LoadCombinationSpec[] {
  const p = ci.present;
  const out: LoadCombinationSpec[] = [];
  const note = msg('loads.bd.service.basis');
  const add = (id: string, terms: CombinationTerm[]) => out.push({ id: `S${id}`, terms, label: combinationLabel(terms), refs: [REF_SERVICE], notes: [note], purpose: 'service' });
  add('0', [term('D', 1)]);
  if (p.L) { add('1', [term('D', 1), term('L', 1)]); add('2', [term('D', 1), term('L', 0.5)]); }
  if (p.W) add('3', [term('D', 1), ...(p.L ? [term('L', 0.5)] : []), term('W', 0.7)]);
  return out;
}
