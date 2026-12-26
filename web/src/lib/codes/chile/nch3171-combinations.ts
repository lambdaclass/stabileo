import { combinationLabel, type CombinationInputs, type CombinationTerm, type LoadCombinationSpec, type LoadSymbol } from '../cirsoc101/combinations';
import { EngineMessageError, msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';
import { N3171 } from './refs';

type Roof = 'Lr' | 'S' | 'R';
const ROOF: readonly Roof[] = ['Lr', 'S', 'R'];
export const PRINCIPAL = 1.6;
export const COMPANION = 0.5;
export const SEISMIC = 1.4;
export const WIND = 1.6;
export const SEISMIC_SNOW = 0.2;
/** 9.1.1, exception a). */
export const LIVE_LIMIT_KNM2 = 5;

const REF_STRENGTH = N3171('9.1.1', 'combinaciones de carga por resistencia');
const REF_SERVICE = N3171('9.2.1', 'combinaciones por tensiones admisibles');
const REF_NOT_ACTING = N3171('9.1.1', 'una o más cargas no actuantes');

const term = (symbol: LoadSymbol, factor: number): CombinationTerm => ({ symbol, factor });

interface Rule { id: string; basic: NonNullable<LoadCombinationSpec['basic']>; terms: CombinationTerm[]; principal: LoadSymbol | null }

/** Exception a): L at 0,5 in 3a), 4) and 5) where Lo is at most 5 kN/m², outside parking and public assembly. */
export function liveCompanion(ci: CombinationInputs): { factor: number; note: EngineMessage } {
  const lo = ci.maxLoKNm2 ?? Infinity;
  const ok = lo <= LIVE_LIMIT_KNM2 + 1e-9 && !ci.hasGarageOrPublicAssembly;
  return {
    factor: ok ? 0.5 : 1,
    note: msg(ok ? 'loads.cl.combo.exceptionA' : 'loads.cl.combo.exceptionANot', { lo: Number.isFinite(lo) ? round(lo, 2) : '—', limit: LIVE_LIMIT_KNM2 }),
  };
}

function rules(ci: CombinationInputs, fL: number): Rule[] {
  const p = ci.present;
  const roof = ROOF.filter((r) => p[r]);
  const L = p.L ? [term('L', fL)] : [];
  const out: Rule[] = [];
  const add = (id: string, basic: Rule['basic'], terms: CombinationTerm[], principal: LoadSymbol | null) => out.push({ id, basic, terms, principal });
  add('1', 1, [term('D', 1.4)], null);
  if (p.L) {
    if (!roof.length) add('2', 2, [term('D', 1.2), term('L', PRINCIPAL)], 'L');
    for (const r of roof) add(`2${r}`, 2, [term('D', 1.2), term('L', PRINCIPAL), term(r, COMPANION)], 'L');
  }
  for (const r of roof) {
    if (p.L || !p.W) add(`3a${r}`, 3, [term('D', 1.2), term(r, PRINCIPAL), ...L], r);
    if (p.W) add(`3b${r}`, 3, [term('D', 1.2), term(r, PRINCIPAL), term('W', 0.8)], r);
  }
  if (p.W) {
    if (!roof.length) add('4', 4, [term('D', 1.2), term('W', WIND), ...L], 'W');
    for (const r of roof) add(`4${r}`, 4, [term('D', 1.2), term('W', WIND), ...L, term(r, COMPANION)], 'W');
  }
  if (p.E) add('5', 5, [term('D', 1.2), term('E', SEISMIC), ...L, ...(p.S ? [term('S', SEISMIC_SNOW)] : [])], 'E');
  if (p.W) add('6', 6, [term('D', 0.9), term('W', WIND)], 'W');
  if (p.E) add('7', 7, [term('D', 0.9), term('E', SEISMIC)], 'E');
  return out;
}

function subsetsOf<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let m = 0; m < 1 << items.length; m++) out.push(items.filter((_, i) => m & (1 << i)));
  return out;
}

export function clStrength(ci: CombinationInputs): { combinations: LoadCombinationSpec[]; refs: ClauseRef[]; notes: EngineMessage[] } {
  const p = ci.present;
  const unsupported = (['F', 'H', 'T'] as const).filter((s) => p[s]);
  if (unsupported.length) throw new EngineMessageError(msg('loads.cl.combo.notCombined', { symbols: unsupported.join(', ') }));
  const { factor: fL, note } = liveCompanion(ci);
  const seen = new Set<string>();
  const combinations: LoadCombinationSpec[] = [];
  for (const r of rules(ci, fL)) {
    const companions = r.terms.filter((x) => x.symbol !== 'D' && x.symbol !== r.principal);
    for (const drop of ci.notActing === false ? [[]] : subsetsOf(companions)) {
      const terms = r.terms.filter((x) => !drop.includes(x));
      const label = combinationLabel(terms);
      if (seen.has(label)) continue;
      seen.add(label);
      combinations.push({
        id: drop.length ? `${r.id}-${drop.map((d) => d.symbol).join('')}` : r.id, basic: r.basic, terms, label,
        refs: [drop.length ? REF_NOT_ACTING : REF_STRENGTH], notes: r.principal !== 'L' && terms.some((x) => x.symbol === 'L') ? [note] : [],
      });
    }
  }
  return { combinations, refs: [REF_STRENGTH], notes: p.S ? [msg('loads.cl.combo.mountain')] : [] };
}

/** 9.2.1 without the lateral loads: D, D + L, D + (Lr, S or R) and D + 0,75 L + 0,75 (Lr, S or R), for deflections and soil stresses. */
export function clService(ci: Pick<CombinationInputs, 'present'>): LoadCombinationSpec[] {
  const p = ci.present;
  const out: LoadCombinationSpec[] = [];
  const note = msg('loads.cl.service.basis');
  const add = (id: string, terms: CombinationTerm[]) => out.push({ id: `S${id}`, terms, label: combinationLabel(terms), refs: [REF_SERVICE], notes: [note], purpose: 'service' });
  add('1', [term('D', 1)]);
  if (p.L) add('2', [term('D', 1), term('L', 1)]);
  for (const r of ROOF.filter((x) => p[x])) {
    add(`3${r}`, [term('D', 1), term(r, 1)]);
    if (p.L) add(`4${r}`, [term('D', 1), term('L', 0.75), term(r, 0.75)]);
  }
  return out;
}
