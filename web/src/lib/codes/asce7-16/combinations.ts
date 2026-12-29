import { combinationLabel, type CombinationInputs, type CombinationTerm, type LoadCombinationSpec, type LoadSymbol } from '../cirsoc101/combinations';
import { EngineMessageError, msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';

/** The basic combinations of ASCE 7-16 Sections 2.3.1 and 2.3.6, for each code that adopts them. */
export interface Combinations716 {
  /** The prefix of the code's messages, such as `loads.pk`. */
  prefix: string;
  roof: ReadonlyArray<'Lr' | 'S' | 'R'>;
  /** Lo up to which L is taken at 0.5 beside another principal load, kN/m². */
  companionLimitKNm2: number;
  refs: { adoption: ClauseRef[]; basic: ClauseRef; seismic: ClauseRef; service: ClauseRef };
}

export const PRINCIPAL = 1.6;
export const COMPANION = 0.5;
export const SEISMIC_SNOW = 0.2;

const term = (symbol: LoadSymbol, factor: number): CombinationTerm => ({ symbol, factor });

interface Rule { id: string; basic: NonNullable<LoadCombinationSpec['basic']>; terms: CombinationTerm[]; principal: LoadSymbol | null; ref: ClauseRef }

/** Exception 1: L at 0.5 in combinations 3 to 5 where Lo is within the limit, outside garages and assembly. */
export function liveCompanion(ci: CombinationInputs, code: Combinations716): { factor: number; note: EngineMessage } {
  const lo = ci.maxLoKNm2 ?? Infinity;
  const ok = lo <= code.companionLimitKNm2 + 1e-9 && !ci.hasGarageOrPublicAssembly;
  return {
    factor: ok ? 0.5 : 1,
    note: msg(`${code.prefix}.combo.${ok ? 'exception1' : 'exception1Not'}`, { lo: Number.isFinite(lo) ? round(lo, 2) : '—', limit: round(code.companionLimitKNm2, 2) }),
  };
}

function rules(ci: CombinationInputs, fL: number, code: Combinations716): Rule[] {
  const p = ci.present;
  const roof = code.roof.filter((r) => p[r]);
  const L = p.L ? [term('L', fL)] : [];
  const out: Rule[] = [];
  const add = (id: string, basic: Rule['basic'], terms: CombinationTerm[], principal: LoadSymbol | null, ref = code.refs.basic) => out.push({ id, basic, terms, principal, ref });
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
    add('6', 6, [term('D', 1.2), term('E', 1), ...L, ...(p.S && code.roof.includes('S') ? [term('S', SEISMIC_SNOW)] : [])], 'E', code.refs.seismic);
    add('7', 7, [term('D', 0.9), term('E', 1)], 'E', code.refs.seismic);
  }
  return out;
}

function subsetsOf<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let m = 0; m < 1 << items.length; m++) out.push(items.filter((_, i) => m & (1 << i)));
  return out;
}

export function strength716(ci: CombinationInputs, code: Combinations716): { combinations: LoadCombinationSpec[]; refs: ClauseRef[]; notes: EngineMessage[] } {
  const p = ci.present;
  const unsupported = (['S', 'R', 'F', 'H', 'T'] as const).filter((s) => p[s] && !(code.roof as readonly string[]).includes(s));
  if (unsupported.length) throw new EngineMessageError(msg(`${code.prefix}.combo.notCombined`, { symbols: unsupported.join(', ') }));
  const { factor: fL, note } = liveCompanion(ci, code);
  const seen = new Set<string>();
  const combinations: LoadCombinationSpec[] = [];
  for (const r of rules(ci, fL, code)) {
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
  return { combinations, refs: [...code.refs.adoption, code.refs.basic, ...(p.E ? [code.refs.seismic] : [])], notes: [] };
}

/** Appendix C: D + L and D + 0.5 L for deflection. */
export function service716(ci: Pick<CombinationInputs, 'present'>, code: Combinations716): LoadCombinationSpec[] {
  const p = ci.present;
  const out: LoadCombinationSpec[] = [];
  const note = msg(`${code.prefix}.service.basis`);
  const add = (id: string, terms: CombinationTerm[]) => out.push({ id: `S${id}`, terms, label: combinationLabel(terms), refs: [code.refs.service], notes: [note], purpose: 'service' });
  add('1', [term('D', 1)]);
  if (p.L) { add('2', [term('D', 1), term('L', 1)]); add('3', [term('D', 1), term('L', 0.5)]); }
  for (const r of code.roof.filter((x) => p[x])) add(`4${r}`, [term('D', 1), term(r, 1)]);
  return out;
}
