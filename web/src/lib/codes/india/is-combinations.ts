import { combinationLabel, type CombinationInputs, type CombinationTerm, type LoadCombinationSpec, type LoadSymbol } from '../cirsoc101/combinations';
import { EngineMessageError, msg, type EngineMessage } from '../message';
import { invalidField } from '../families/code-input-guard';
import type { ClauseRef } from '../regulation';
import type { LoadPlanInput } from '../../engine/loads/load-plan';
import { BASIS_DEFAULTS, IN_ADAPTER, TABLES, codeInput, type FactorTable, type IsBasisInput } from './inputs';
import { IS_456, IS_800 } from './refs';

type Imposed = 'L' | 'Lr';
type Lateral = 'W' | 'E';

export const FAVOURABLE_D = 0.9;

/** IS 456:2000 Table 18, limit state of collapse and of serviceability; EL stands for WL by note 1. */
export const IS456 = { gravity: 1.5, lateral: 1.5, together: 1.2, serviceTogether: 0.8 } as const;
/** IS 800:2007 Table 4: the leading imposed load, the accompanying ones, and the wind or earthquake with them. */
export const IS800 = {
  gravity: { d: 1.5, lead: 1.5, acc: 1.05 },
  together: [{ d: 1.2, lead: 1.2, acc: 1.05, lateral: 0.6 }, { d: 1.2, lead: 1.2, acc: 0.53, lateral: 1.2 }],
  lateral: 1.5,
} as const;

const REF_456 = IS_456('Table 18', 'partial safety factors for loads');
const REF_456_STABILITY = IS_456('Table 18, note 1)', 'overturning or stress reversal');
const REF_800 = IS_800('Table 4', 'partial safety factors for loads');
const REF_800_STABILITY = IS_800('Table 4, note 2)', 'dead load helping stability');

export function tableOf(input?: LoadPlanInput): FactorTable {
  const given = input ? codeInput<IsBasisInput>(input, IN_ADAPTER.basis) : {};
  const invalid = invalidField(given, { table: TABLES });
  if (invalid) throw new EngineMessageError(invalid);
  return given.table ?? BASIS_DEFAULTS.table;
}

function variablesOf(ci: CombinationInputs): { imposed: Imposed[]; lateral: Lateral[] } {
  const unsupported = (['S', 'R', 'H', 'F', 'T'] as const).filter((s) => (s === 'T' ? !!ci.present.T : ci.present[s]));
  if (unsupported.length) throw new EngineMessageError(msg('loads.is.combo.notCombined', { symbols: unsupported.join(', ') }));
  return { imposed: (['L', 'Lr'] as const).filter((v) => ci.present[v]), lateral: (['W', 'E'] as const).filter((v) => ci.present[v]) };
}

function subsets<T>(xs: readonly T[]): T[][] {
  return xs.reduce<T[][]>((acc, x) => [...acc, ...acc.map((s) => [...s, x])], [[]]);
}

/** The imposed loads that act together: all of them, or, where some may not act, every non-empty set. */
function imposedSets(imposed: readonly Imposed[], notActing: boolean): Imposed[][] {
  return notActing ? subsets(imposed).filter((s) => s.length > 0) : imposed.length ? [[...imposed]] : [];
}

interface Builder { out: LoadCombinationSpec[]; seen: Set<string> }
function push(b: Builder, id: string, terms: CombinationTerm[], purpose: 'strength' | 'service', refs: ClauseRef[]) {
  const t = terms.filter((x) => Math.abs(x.factor) > 1e-12).map((x) => ({ ...x, factor: Math.round(x.factor * 1e6) / 1e6 }));
  const label = combinationLabel(t);
  if (b.seen.has(`${purpose}:${label}`)) return;
  b.seen.add(`${purpose}:${label}`);
  b.out.push({ id, terms: t, label, refs, notes: [], purpose });
}

const term = (symbol: LoadSymbol, factor: number): CombinationTerm => ({ symbol, factor });
const all = (set: readonly Imposed[], f: number) => set.map((v) => term(v, f));
const led = (set: readonly Imposed[], lead: Imposed, f: number, acc: number) => set.map((v) => term(v, v === lead ? f : acc));

function strength456(b: Builder, imposed: readonly Imposed[], lateral: readonly Lateral[], notActing: boolean) {
  const sets = imposedSets(imposed, notActing);
  if (!sets.length) push(b, 'G0', [term('D', IS456.gravity)], 'strength', [REF_456]);
  sets.forEach((s, k) => push(b, `G-${k + 1}`, [term('D', IS456.gravity), ...all(s, IS456.gravity)], 'strength', [REF_456]));
  for (const a of lateral) {
    push(b, `${a}`, [term('D', IS456.lateral), term(a, IS456.lateral)], 'strength', [REF_456]);
    push(b, `${a}-fav`, [term('D', FAVOURABLE_D), term(a, IS456.lateral)], 'strength', [REF_456, REF_456_STABILITY]);
    sets.forEach((s, k) => push(b, `${a}-G-${k + 1}`, [term('D', IS456.together), ...all(s, IS456.together), term(a, IS456.together)], 'strength', [REF_456]));
  }
}

function strength800(b: Builder, imposed: readonly Imposed[], lateral: readonly Lateral[], notActing: boolean) {
  const sets = imposedSets(imposed, notActing);
  const g = IS800.gravity;
  if (!sets.length) push(b, 'G0', [term('D', g.d)], 'strength', [REF_800]);
  sets.forEach((s, k) => s.forEach((lead) => push(b, `G-${k + 1}-${lead}`, [term('D', g.d), ...led(s, lead, g.lead, g.acc)], 'strength', [REF_800])));
  for (const a of lateral) {
    push(b, `${a}`, [term('D', IS800.lateral), term(a, IS800.lateral)], 'strength', [REF_800]);
    push(b, `${a}-fav`, [term('D', FAVOURABLE_D), term(a, IS800.lateral)], 'strength', [REF_800, REF_800_STABILITY]);
    sets.forEach((s, k) => s.forEach((lead) => IS800.together.forEach((f, j) => push(b, `${a}-G-${k + 1}-${lead}-${j + 1}`,
      [term('D', f.d), ...led(s, lead, f.lead, f.acc), term(a, f.lateral)], 'strength', [REF_800]))));
  }
}

export function isStrength(ci: CombinationInputs, input?: LoadPlanInput): { combinations: LoadCombinationSpec[]; refs: ClauseRef[]; notes: EngineMessage[] } {
  const table = tableOf(input);
  const { imposed, lateral } = variablesOf(ci);
  const notActing = ci.notActing ?? false;
  const b: Builder = { out: [], seen: new Set() };
  if (table === 'is800') strength800(b, imposed, lateral, notActing);
  else strength456(b, imposed, lateral, notActing);
  const notes: EngineMessage[] = [msg(`loads.is.combo.table.${table}`)];
  if (lateral.length) notes.push(msg('loads.is.combo.favourable', { g: FAVOURABLE_D }));
  if (table === 'is800' && imposed.length > 1) notes.push(msg('loads.is.combo.leading'));
  return { combinations: b.out, refs: [table === 'is800' ? REF_800 : REF_456], notes };
}

/** Both tables' serviceability columns: 1.0 each, 0.8 the imposed loads and the wind or earthquake acting together. */
export function isService(ci: CombinationInputs, input?: LoadPlanInput): LoadCombinationSpec[] {
  const table = tableOf(input);
  const { imposed, lateral } = variablesOf(ci);
  const ref = table === 'is800' ? REF_800 : REF_456;
  const sets = imposedSets(imposed, ci.notActing ?? false);
  const b: Builder = { out: [], seen: new Set() };
  if (!sets.length) push(b, 'S0', [term('D', 1)], 'service', [ref]);
  sets.forEach((s, k) => push(b, `S-${k + 1}`, [term('D', 1), ...all(s, 1)], 'service', [ref]));
  for (const a of lateral) {
    push(b, `S-${a}`, [term('D', 1), term(a, 1)], 'service', [ref]);
    sets.forEach((s, k) => push(b, `S-${a}-${k + 1}`, [term('D', 1), ...all(s, IS456.serviceTogether), term(a, IS456.serviceTogether)], 'service', [ref]));
  }
  return b.out;
}
