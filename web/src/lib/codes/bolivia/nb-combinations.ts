import { combinationLabel, type CombinationInputs, type CombinationTerm, type LoadCombinationSpec, type LoadSymbol } from '../cirsoc101/combinations';
import { EngineMessageError, msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';
import { NB2, NB3 } from './refs';

type Roof = 'Lr' | 'S' | 'R';
const ROOF: readonly Roof[] = ['Lr', 'S', 'R'];
export const LIGHT_LIMIT_KNM2 = 4.8;

const REF_STRENGTH = NB2('2.3.1', 'combinación de cargas');
const REF_SERVICE = NB2('2.4.1.2', 'combinaciones de servicio');
const REF_WIND = NB3('2.1.26', 'velocidad básica, recurrencia de 50 años');

const term = (symbol: LoadSymbol, factor: number): CombinationTerm => ({ symbol, factor });

/** 2.3.2.1: L at 0.5 in (2-3) and (2-4) where Lo is at most 4.8 kPa, outside car parks and public assembly. */
export function liveCompanion(ci: CombinationInputs): { factor: number; note: EngineMessage } {
  const lo = ci.maxLoKNm2 ?? Infinity;
  const ok = lo <= LIGHT_LIMIT_KNM2 + 1e-9 && !ci.hasGarageOrPublicAssembly;
  return {
    factor: ok ? 0.5 : 1,
    note: msg(ok ? 'loads.bo.combo.exception' : 'loads.bo.combo.exceptionNot', { lo: Number.isFinite(lo) ? round(lo, 2) : '—', limit: LIGHT_LIMIT_KNM2 }),
  };
}

interface Rule { id: string; terms: CombinationTerm[]; principal: LoadSymbol | null; reduced?: boolean }

function strengthRules(ci: CombinationInputs, fL: number): Rule[] {
  const p = ci.present;
  const roof = ROOF.filter((r) => p[r]);
  const L = (factor: number) => (p.L ? [term('L', factor)] : []);
  const out: Rule[] = [{ id: '2-1', terms: [term('D', 1.4)], principal: null }];
  if (p.L) {
    if (!roof.length) out.push({ id: '2-2', terms: [term('D', 1.2), term('L', 1.6)], principal: 'L' });
    for (const r of roof) out.push({ id: `2-2${r}`, terms: [term('D', 1.2), term('L', 1.6), term(r, 0.5)], principal: 'L' });
  }
  for (const r of roof) {
    if (p.L) out.push({ id: `2-3${r}`, terms: [term('D', 1.2), term(r, 1.6), ...L(fL)], principal: r, reduced: true });
    if (p.W) out.push({ id: `2-3${r}W`, terms: [term('D', 1.2), term(r, 1.6), term('W', 0.5)], principal: r });
    if (!p.L && !p.W) out.push({ id: `2-3${r}`, terms: [term('D', 1.2), term(r, 1.6)], principal: r });
  }
  if (p.W) {
    if (!roof.length) out.push({ id: '2-4', terms: [term('D', 1.2), term('W', 1), ...L(fL)], principal: 'W', reduced: true });
    for (const r of roof) out.push({ id: `2-4${r}`, terms: [term('D', 1.2), term('W', 1), ...L(fL), term(r, 0.5)], principal: 'W', reduced: true });
    out.push({ id: '2-6', terms: [term('D', 0.9), term('W', 1)], principal: 'W' });
  }
  if (p.E) {
    out.push({ id: '2-5', terms: [term('D', 1.2), term('E', 1), ...L(1), ...(p.S ? [term('S', 0.2)] : [])], principal: 'E' });
    out.push({ id: '2-7', terms: [term('D', 0.9), term('E', 1)], principal: 'E' });
  }
  return out;
}

function subsetsOf<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let m = 0; m < 1 << items.length; m++) out.push(items.filter((_, i) => m & (1 << i)));
  return out;
}

export function boStrength(ci: CombinationInputs): { combinations: LoadCombinationSpec[]; refs: ClauseRef[]; notes: EngineMessage[] } {
  const unsupported = (['F', 'H', 'T'] as const).filter((s) => ci.present[s]);
  if (unsupported.length) throw new EngineMessageError(msg('loads.bo.combo.notCombined', { symbols: unsupported.join(', ') }));
  const { factor: fL, note } = liveCompanion(ci);
  const seen = new Set<string>();
  const combinations: LoadCombinationSpec[] = [];
  for (const r of strengthRules(ci, fL)) {
    const companions = r.terms.filter((x) => x.symbol !== 'D' && x.symbol !== r.principal);
    for (const drop of ci.notActing === false ? [[]] : subsetsOf(companions)) {
      const terms = r.terms.filter((x) => !drop.includes(x));
      const label = combinationLabel(terms);
      if (seen.has(label)) continue;
      seen.add(label);
      combinations.push({
        id: drop.length ? `${r.id}-${drop.map((d) => d.symbol).join('')}` : r.id, terms, label,
        refs: [REF_STRENGTH], notes: r.reduced && terms.some((x) => x.symbol === 'L') ? [note] : [],
      });
    }
  }
  const wind = ci.present.W;
  return { combinations, refs: wind ? [REF_STRENGTH, REF_WIND] : [REF_STRENGTH], notes: wind ? [msg('loads.bo.combo.windReturn')] : [] };
}

/** 2.4.1.2, the unfactored set for deflection, cracking and the ground. */
export function boService(ci: Pick<CombinationInputs, 'present'>): LoadCombinationSpec[] {
  const p = ci.present;
  const roof = ROOF.filter((r) => p[r]);
  const out: LoadCombinationSpec[] = [];
  const add = (id: string, terms: CombinationTerm[]) =>
    out.push({ id: `S${id}`, terms, label: combinationLabel(terms), refs: [REF_SERVICE], notes: [msg('loads.bo.service.basis')], purpose: 'service' });
  add('1', [term('D', 1)]);
  if (p.L) add('2', [term('D', 1), term('L', 1)]);
  for (const r of roof) add(`3${r}`, [term('D', 1), term(r, 1)]);
  if (p.L) for (const r of roof) add(`4${r}`, [term('D', 1), term('L', 0.75), term(r, 0.75)]);
  if (p.W) {
    add('5', [term('D', 1), term('W', 0.6)]);
    if (p.L && !roof.length) add('6', [term('D', 1), term('L', 0.75), term('W', 0.45)]);
    for (const r of roof) add(`6${r}`, [term('D', 1), ...(p.L ? [term('L', 0.75)] : []), term('W', 0.45), term(r, 0.75)]);
    add('7', [term('D', 0.6), term('W', 0.6)]);
  }
  return out;
}
