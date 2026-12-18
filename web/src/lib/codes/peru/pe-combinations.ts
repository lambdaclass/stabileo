import { combinationLabel, type CombinationInputs, type CombinationTerm, type LoadCombinationSpec, type LoadSymbol } from '../cirsoc101/combinations';
import { EngineMessageError, msg, round, type EngineMessage } from '../message';
import { invalidField } from '../families/code-input-guard';
import type { ClauseRef } from '../regulation';
import type { LoadPlanInput } from '../../engine/loads/load-plan';
import { BASIS_DEFAULTS, CATEGORIES, PE_ADAPTER, TABLES, codeInput, type FactorTable, type PeBasisInput } from './inputs';
import { E020, E060, E090 } from './refs';

type Live = 'L' | 'Lr' | 'S' | 'R';
type Roof = 'Lr' | 'S' | 'R';
const LIVE: readonly Live[] = ['L', 'Lr', 'S', 'R'];
const ROOF: readonly Roof[] = ['Lr', 'S', 'R'];

/** E.060 9.2: 1.4 CM + 1.7 CV; 1.25 (CM + CV ± CVi), 0.9 CM ± 1.25 CVi; 1.25 (CM + CV) ± CS, 0.9 CM ± CS. Snow and hail are CV (9.2.8). */
export const E060_FACTORS = { dead: 1.4, live: 1.7, wind: 1.25, together: 1.25, favourable: 0.9, seismic: 1 } as const;
/** E.090 1.4.1 (1.4-1 to 1.4-6). */
export const E090_FACTORS = { principal: 1.6, companion: 0.5, wind: 1.3, windCompanion: 0.8, snowWithE: 0.2 } as const;
/** E.090 1.4.1: L at 1.0 in 1.4-3 to 1.4-5 in parking, assembly and above 4800 Pa. */
export const HEAVY_LIMIT_KNM2 = 4.8;

const REF_060 = E060('9.2', 'resistencia requerida');
const REF_090 = E090('1.4.1', 'combinaciones de cargas LRFD');
const REF_SERVICE = E020('Artículo 19', 'combinaciones para esfuerzos admisibles');

export function tableOf(input?: LoadPlanInput): FactorTable {
  const given = input ? codeInput<PeBasisInput>(input, PE_ADAPTER.basis) : {};
  const invalid = invalidField(given, { table: TABLES, category: CATEGORIES });
  if (invalid) throw new EngineMessageError(invalid);
  return given.table ?? BASIS_DEFAULTS.table;
}

const term = (symbol: LoadSymbol, factor: number): CombinationTerm => ({ symbol, factor });

function refuseUnsupported(ci: CombinationInputs) {
  const unsupported = (['F', 'H', 'T'] as const).filter((s) => (s === 'T' ? !!ci.present.T : ci.present[s]));
  if (unsupported.length) throw new EngineMessageError(msg('loads.pe.combo.notCombined', { symbols: unsupported.join(', ') }));
}

function subsetsOf<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let m = 0; m < 1 << items.length; m++) out.push(items.filter((_, i) => m & (1 << i)));
  return out;
}

interface Builder { out: LoadCombinationSpec[]; seen: Set<string> }
function push(b: Builder, id: string, terms: CombinationTerm[], refs: ClauseRef[], notes: EngineMessage[] = [], purpose: 'strength' | 'service' = 'strength') {
  const t = terms.filter((x) => Math.abs(x.factor) > 1e-12).map((x) => ({ ...x, factor: Math.round(x.factor * 1e6) / 1e6 }));
  const label = combinationLabel(t);
  if (b.seen.has(`${purpose}:${label}`)) return;
  b.seen.add(`${purpose}:${label}`);
  b.out.push({ id, terms: t, label, refs, notes, ...(purpose === 'service' ? { purpose } : {}) });
}

/** The live actions that act together: all of them, or, where some may not act, every non-empty set. */
function liveSets(present: CombinationInputs['present'], notActing: boolean): Live[][] {
  const live = LIVE.filter((v) => present[v]);
  return notActing ? subsetsOf(live).filter((s) => s.length > 0) : live.length ? [[...live]] : [];
}

function strength060(b: Builder, ci: CombinationInputs) {
  const p = ci.present, f = E060_FACTORS;
  const sets = liveSets(p, ci.notActing ?? false);
  const all = (s: readonly Live[], k: number) => s.map((v) => term(v, k));
  if (!sets.length) push(b, '9-1', [term('D', f.dead)], [REF_060]);
  sets.forEach((s, k) => push(b, `9-1-${k + 1}`, [term('D', f.dead), ...all(s, f.live)], [REF_060]));
  if (p.W) {
    push(b, '9-2', [term('D', f.together), term('W', f.wind)], [REF_060]);
    sets.forEach((s, k) => push(b, `9-2-${k + 1}`, [term('D', f.together), ...all(s, f.together), term('W', f.wind)], [REF_060]));
    push(b, '9-3', [term('D', f.favourable), term('W', f.wind)], [REF_060]);
  }
  if (p.E) {
    push(b, '9-4', [term('D', f.together), term('E', f.seismic)], [REF_060]);
    sets.forEach((s, k) => push(b, `9-4-${k + 1}`, [term('D', f.together), ...all(s, f.together), term('E', f.seismic)], [REF_060]));
    push(b, '9-5', [term('D', f.favourable), term('E', f.seismic)], [REF_060]);
  }
}

/** E.090 1.4.1: L at 0.5 in 1.4-3 to 1.4-5, except in parking, assembly and above 4.8 kPa. */
export function liveCompanion(ci: CombinationInputs): { factor: number; note: EngineMessage } {
  const lo = ci.maxLoKNm2 ?? Infinity;
  const ok = lo <= HEAVY_LIMIT_KNM2 + 1e-9 && !ci.hasGarageOrPublicAssembly;
  return { factor: ok ? 0.5 : 1, note: msg(ok ? 'loads.pe.combo.exception' : 'loads.pe.combo.exceptionNot', { lo: Number.isFinite(lo) ? round(lo, 2) : '—', limit: HEAVY_LIMIT_KNM2 }) };
}

function strength090(b: Builder, ci: CombinationInputs) {
  const p = ci.present, f = E090_FACTORS;
  const roof = ROOF.filter((r) => p[r]);
  const { factor: fL, note } = liveCompanion(ci);
  const L = p.L ? [term('L', fL)] : [];
  const lNotes = p.L ? [note] : [];
  type Rule = { id: string; terms: CombinationTerm[]; principal: LoadSymbol | null; notes: EngineMessage[] };
  const rules: Rule[] = [];
  const add = (id: string, terms: CombinationTerm[], principal: LoadSymbol | null, notes: EngineMessage[] = []) => rules.push({ id, terms, principal, notes });
  add('1.4-1', [term('D', 1.4)], null);
  if (p.L) {
    if (!roof.length) add('1.4-2', [term('D', 1.2), term('L', f.principal)], 'L');
    for (const r of roof) add(`1.4-2${r}`, [term('D', 1.2), term('L', f.principal), term(r, f.companion)], 'L');
  }
  for (const r of roof) {
    if (p.L) add(`1.4-3${r}`, [term('D', 1.2), term(r, f.principal), ...L], r, lNotes);
    if (p.W) add(`1.4-3${r}W`, [term('D', 1.2), term(r, f.principal), term('W', f.windCompanion)], r);
    if (!p.L && !p.W) add(`1.4-3${r}`, [term('D', 1.2), term(r, f.principal)], r);
  }
  if (p.W) {
    if (!roof.length) add('1.4-4', [term('D', 1.2), term('W', f.wind), ...L], 'W', lNotes);
    for (const r of roof) add(`1.4-4${r}`, [term('D', 1.2), term('W', f.wind), ...L, term(r, f.companion)], 'W', lNotes);
    add('1.4-6W', [term('D', 0.9), term('W', f.wind)], 'W');
  }
  if (p.E) {
    add('1.4-5', [term('D', 1.2), term('E', 1), ...L, ...(p.S ? [term('S', f.snowWithE)] : [])], 'E', lNotes);
    add('1.4-6E', [term('D', 0.9), term('E', 1)], 'E');
  }
  for (const r of rules) {
    const companions = r.terms.filter((x) => x.symbol !== 'D' && x.symbol !== r.principal);
    const subsets = (ci.notActing ?? false) ? subsetsOf(companions) : [[]];
    for (const drop of subsets) {
      const terms = r.terms.filter((x) => !drop.includes(x));
      push(b, drop.length ? `${r.id}-${drop.map((d) => d.symbol).join('')}` : r.id, terms, [REF_090],
        r.principal !== 'L' && terms.some((x) => x.symbol === 'L') ? r.notes : []);
    }
  }
}

export function peStrength(ci: CombinationInputs, input?: LoadPlanInput): { combinations: LoadCombinationSpec[]; refs: ClauseRef[]; notes: EngineMessage[] } {
  const table = tableOf(input);
  refuseUnsupported(ci);
  const b: Builder = { out: [], seen: new Set() };
  if (table === 'e090') strength090(b, ci);
  else strength060(b, ci);
  const notes: EngineMessage[] = [msg(`loads.pe.combo.table.${table}`)];
  if (table === 'e060' && ci.present.W && ci.present.E) notes.push(msg('loads.pe.combo.notTogether'));
  return { combinations: b.out, refs: [table === 'e090' ? REF_090 : REF_060], notes };
}

/** E.020 Article 19 for service: gravity unfactored, and gravity with wind at 0.75; the earthquake is left to the strength set. */
export function peService(ci: CombinationInputs): LoadCombinationSpec[] {
  const p = ci.present;
  const sets = liveSets(p, ci.notActing ?? false);
  const b: Builder = { out: [], seen: new Set() };
  const note = [msg('loads.pe.service.basis')];
  if (!sets.length) push(b, 'S1', [term('D', 1)], [REF_SERVICE], note, 'service');
  sets.forEach((s, k) => push(b, `S2-${k + 1}`, [term('D', 1), ...s.map((v) => term(v, 1))], [REF_SERVICE], note, 'service'));
  if (p.W) {
    push(b, 'S3', [term('D', 1), term('W', 1)], [REF_SERVICE], note, 'service');
    sets.forEach((s, k) => push(b, `S5-${k + 1}`, [term('D', 0.75), ...s.map((v) => term(v, 0.75)), term('W', 0.75)], [REF_SERVICE], note, 'service'));
  }
  return b.out;
}
