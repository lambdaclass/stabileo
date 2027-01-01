/**
 * What keeps the design from standing on the combinations of the project's code. It reads and
 * never writes: `code-combinations.ts` is what replaces, and only when asked. A combination the
 * user wrote or edited is theirs: it is never reported. One only renamed keeps the code's factors,
 * so what those stand for under the project's annex is still asked, beside it.
 */
import { caseNameShown, combinationNameShown } from '../axes/case-names';
import { loadCodeFor, withOrigin } from '../codes/families';
import type { CombinationCode } from '../codes/families/load-codes';
import { factorText as formulaFactor, type CombinationInputs, type LoadCombinationSpec } from '../codes/cirsoc101/combinations';
import { STEEL_TABLE } from '../codes/steel-tables';
import { cythyeStrength } from '../codes/turkey/cythye-combinations';
import type { LoadPlanInput } from '../engine/loads/load-plan';
import { familyOfMaterial } from '../model/building/typology-defaults';
import { EngineMessageError } from '../codes/message';
import { bindingLabel } from '../codes/roles';
import { engineFailureMessage } from '../engine/engine-unavailable';
import { coverageOf } from '../engine/loads/combination-coverage';
import { expandCombinations, isCompositeCase, loadCasesWithDirectEffects, modelCombinationCases, presentSymbols, symbolOfCase, type CaseCombination } from '../engine/loads/combination-cases';
import { i18n, t, tp } from '../i18n';
import { te } from '../i18n/engine-text';
import type { WorkbookSheet } from '../export/workbook-cells';
import { DEFAULT_CASE_NAME_KEYS, untouchedDefaults } from '../model/default-loads';
import { codeWritten, isServiceCombination } from '../engine/result-scopes';
import { hasNonlinearBehaviour } from '../engine/member-behaviour';
import { loadGenerationOwner } from '../model/loads/generation-owner';
import { ANNEXES, annexCountry } from '../codes/eurocode/annexes';
import { regionName } from '../utils/region-name';
import { activeCombinations } from './active-results';
import { basisInput } from './basis-input';
import { modelStore, type LoadCase, type LoadCombination } from './model.svelte';
import { regulationsStore } from './regulations.svelte';
import { uiStore } from './ui.svelte';

type Factors = ReadonlyArray<{ caseId: number; factor: number }>;
type Tr = (key: string, params?: Record<string, string | number>) => string;

export type CombinationGap =
  /** No combination for strength: design reads every load at factor 1. `code` is the one that can write them. */
  | { kind: 'none'; code: string | null }
  /** There are some, and the active list leaves them all out. */
  | { kind: 'off' }
  /** The code asks for combinations the project does not have. */
  | { kind: 'missing'; code: string; names: string[]; /** The country of the annex that asks for them, null where the project names none; absent when no annex does. */ annex?: string | null }
  /** Loads that no active combination takes and that the code has no rule for: design never sees them. */
  | { kind: 'uncombined'; cases: string[] }
  /** The combinations are no code's of the project, and there is none to compare them with. */
  | { kind: 'noCode'; code: string | null }
  /** The code's combinations could not be generated: nothing was compared. */
  | { kind: 'unread'; code: string }
  /** Wind typed by hand under combinations that take it as already factored: a pressure at service level falls short. */
  | { kind: 'wind'; factor: number; mark: string };

/** Wind typed by hand under a factor of its own: a pressure already factored errs on the safe side, so nothing is held. */
export interface WindNote { factor: number; mark: string }

/** The code the project combines its loads by, or null when it binds none ready to: nothing stands in for it. */
export function projectCombinationCode(): CombinationCode | null {
  const bound = loadCodeFor(regulationsStore.roles.basis.adapterId);
  return bound?.role === 'basis' && regulationsStore.usable('basis') ? (bound as CombinationCode) : null;
}

let engineFailed = false;

const VARIABLE = ['L', 'Lr', 'S', 'R', 'W', 'Wa', 'E', 'T'] as const;

type Present = CombinationInputs['present'];
type Table = (present: Present) => LoadCombinationSpec[];

const hasSteel = (): boolean => {
  const used = new Set([...modelStore.elements.values()].map((e) => e.materialId));
  return [...used].some((id) => { const m = modelStore.materials.get(id); return !!m && familyOfMaterial(m) === 'steel'; });
};

/**
 * The code's combinations, and the ones its steel is designed with where they are others and the model has steel members. The first stay beside them: the foundations of a
 * steel structure are concrete. A table the user chose in the project is the only one.
 */
function tablesOf(code: CombinationCode): { every: Table; steel: Table | null } {
  const id = code.adapterId, split = STEEL_TABLE[id];
  const saved = (regulationsStore.roles.basis.settings as { codeInput?: { table?: string } } | undefined)?.codeInput;
  const by = (table?: string): Table => (present) =>
    code.strength({ present, notActing: true }, table ? { codeInputs: { [id]: { ...saved, table } } } as unknown as LoadPlanInput : basisInput(code)).combinations;
  if (split && saved?.table && saved.table !== split.concrete) return { every: by(saved.table), steel: null };
  const steel = !hasSteel() ? null : split ? by(split.steel) : id === 'ts500-2000-basis' ? (present: Present) => cythyeStrength({ present }) : null;
  return { every: by(split?.concrete), steel };
}

/**
 * What a table writes for `present`, and for each variable action not acting where its combinations without it are not under the others: some codes write them only
 * with every action there is, and one that relieves (roof suction on gravity, live load on uplift) hides the worst.
 */
function strengthSpecs(table: Table, present: Present): LoadCombinationSpec[] {
  const out = new Map<string, LoadCombinationSpec>(), seen = new Set<string>();
  const symbols: string[] = [], at = (s: string) => (symbols.includes(s) ? symbols.indexOf(s) : symbols.push(s) - 1);
  const sum = (terms: LoadCombinationSpec['terms'], but?: string) => {
    const by = new Map<number, number>();
    for (const t of terms) if (t.symbol !== but) by.set(at(t.symbol), (by.get(at(t.symbol)) ?? 0) + t.factor);
    return by;
  };
  const visit = (acting: Present, gone: readonly string[]) => {
    const key = [...gone].sort().join();
    if (seen.has(key)) return;
    seen.add(key);
    const specs = table(acting);
    for (const c of specs) if (!out.has(c.label)) out.set(c.label, gone.length ? { ...c, id: `${c.id}-0${key}` } : c);
    const written = [...out.values()].map((c) => sum(c.terms)), covered = coverageOf(written, symbols.map((_, i) => i));
    for (const v of VARIABLE) {
      if (acting[v] && specs.some((c) => c.terms.some((x) => x.symbol === v) && !covered(sum(c.terms, v)))) visit({ ...acting, [v]: false }, [...gone, v]);
    }
  };
  visit(present, []);
  return [...out.values()];
}

/** The code's strength combinations over the project's cases, or over `only` and the permanent ones; null when it cannot give them. `steel` marks the ones only its steel asks for. */
export function codeStrength(code: CombinationCode, only?: ReadonlySet<number>): Array<CaseCombination & { steel?: true }> | null {
  const cases = modelCombinationCases(modelStore.model).filter((c) => !only || only.has(c.id) || symbolOfCase(c) === 'D');
  try {
    const present = presentSymbols(cases), tables = tablesOf(code);
    const written = (specs: readonly LoadCombinationSpec[]) => expandCombinations(specs.map((c) => withOrigin(c, code)), cases, { bothSenses: { E: true } });
    const every = strengthSpecs(tables.every, present), labels = new Set(every.map((c) => c.label));
    const steel = tables.steel ? strengthSpecs(tables.steel, present).filter((c) => !labels.has(c.label)) : [];
    return [...written(every), ...written(steel).map((c) => ({ ...c, steel: true as const }))];
  } catch (e) {
    if (!(e instanceof EngineMessageError)) {
      if (!engineFailureMessage(e)) throw e;
      engineFailed = true;
    }
    return null;
  }
}

/** The factors case by case, a composite case read as the cases it takes in; `only` leaves out the rest. */
export function factorsKey(factors: Factors, only?: ReadonlySet<number>): string {
  return [...factorsByCase(factors, only)].filter(([, f]) => Math.abs(f) > 1e-9).sort(([a], [b]) => a - b).map(([id, f]) => `${id}:${+f.toFixed(6)}`).join(' ');
}

function factorsByCase(factors: Factors, only?: ReadonlySet<number>): Map<number, number> {
  const includes = new Map(modelStore.loadCases.flatMap((c) => (c.includes?.length ? [[c.id, c.includes] as const] : [])));
  const sum = new Map<number, number>();
  for (const f of factors) {
    for (const g of includes.get(f.caseId) ?? [{ caseId: f.caseId, factor: 1 }]) {
      if (!only || only.has(g.caseId)) sum.set(g.caseId, (sum.get(g.caseId) ?? 0) + f.factor * g.factor);
    }
  }
  return sum;
}

export const isLinear = (c: Pick<LoadCombination, 'method'>): boolean => !c.method || c.method === 'linear';

export const startingCombinationIds = (): number[] =>
  untouchedDefaults(modelStore.loadCases, modelStore.combinations, modelStore.loads, (type) => t(DEFAULT_CASE_NAME_KEYS[type])).combinations;

/** The combinations nobody wrote for this project's code: the starting ones, and those of a code it no longer combines by. */
export function combinationsNotOf(adapterId: string | null): Set<number> {
  const others = modelStore.combinations.filter((c) => codeWritten(c) && c.origin!.purpose === 'strength' && c.origin!.code !== 'project' && c.origin!.code !== adapterId);
  return new Set([...startingCombinationIds(), ...others.map((c) => c.id)]);
}

const ACTIONS = /\d (Lr|Wa|[DLSRWEFHTMAI])(?![\p{L}\p{N}])/gu;

/** The combinations this code wrote for what a case no longer is: its type changed, and the formula the combination was written with (`1.2 D + 1.6 L`) names other actions. */
function outgrown(code: CombinationCode): number[] {
  const symbol = new Map(modelStore.loadCases.map((c) => [c.id, symbolOfCase(c)]));
  return modelStore.combinations.filter((c) => {
    if (!codeWritten(c) || c.nameTyped || c.origin!.purpose !== 'strength' || c.origin!.code !== code.adapterId) return false;
    const named = new Set([...c.name.matchAll(ACTIONS)].map((m) => m[1]!));
    const taken = new Set([...factorsByCase(c.factors)].flatMap(([id, f]) => (f !== 0 ? [symbol.get(id) ?? []].flat() : [])));
    return named.size > 0 && (named.size !== taken.size || [...taken].some((s) => !named.has(s)));
  }).map((c) => c.id);
}

/** Whether `code` wrote any of these, edited since or not. */
export const writtenBy = (code: CombinationCode, among: readonly LoadCombination[]): boolean =>
  among.some((c) => c.origin?.purpose === 'strength' && c.origin.code === code.adapterId);

/** What the code's combinations go in place of when asked. */
export const replaceable = (code: CombinationCode): Set<number> => new Set([...combinationsNotOf(code.adapterId), ...outgrown(code)]);

const floorLoads = () => [...modelStore.model.groups.values()].flatMap((g) => (g.kind === 'floorLoad' && typeof g.data?.caseId === 'number' ? [{ caseId: g.data.caseId, mark: g.data.generatedBy }] : []));

function loadedCases(): Set<number> {
  const ids = loadCasesWithDirectEffects({ loadCases: modelStore.loadCases, loads: modelStore.loads, analysis: modelStore.analysis });
  for (const g of floorLoads()) ids.add(g.caseId);
  return ids;
}

/** The loaded cases no active combination for strength takes. A mass is not a load, and notional ones join on request (`notional-combinations.ts`). */
export function casesLeftOut(active: readonly LoadCombination[] = activeCombinations(), loaded: ReadonlySet<number> = loadedCases()): Set<number> {
  const taken = new Set(strengthCombinations(active).flatMap((c) => [...factorsByCase(c.factors, loaded)].filter(([, f]) => Math.abs(f) > 1e-9).map(([id]) => id)));
  const joins = (c: LoadCase) => !isCompositeCase(c) && !c.notional && !['M', 'N'].includes((c.type ?? '').toUpperCase());
  return new Set(modelStore.loadCases.filter((c) => loaded.has(c.id) && !taken.has(c.id) && c.solve !== false && joins(c)).map((c) => c.id));
}

const IMPOSED = new Set(['L', 'Lr', 'S', 'R']), RELIEVING = new Set(['W', 'Wa', 'T']);

/**
 * What the code asks of a project that already stands on its combinations: the ones that take a loaded case left out, and the ones it has only with the wind or the
 * temperature, only with the imposed loads, or only with some variable action, and the ones of its steel where it has none of them.
 */
export function askedBeside(asked: ReadonlyArray<CaseCombination & { steel?: true }>, active: readonly LoadCombination[], left: ReadonlySet<number>): CaseCombination[] {
  const symbol = new Map(modelStore.loadCases.map((c) => [c.id, symbolOfCase(c) ?? '']));
  const without = (sum: ReadonlyMap<number, number>, gone: ReadonlySet<string>) => [...sum].filter(([id]) => !gone.has(symbol.get(id) ?? '')).map(([caseId, factor]) => ({ caseId, factor }));
  const relieved = new Set(active.filter((c) => codeWritten(c) && isLinear(c)).flatMap((c) => {
    const sum = factorsByCase(c.factors);
    return [IMPOSED, RELIEVING, new Set<string>(VARIABLE)].map((gone) => without(sum, gone)).filter((rest) => rest.length < sum.size).map((rest) => factorsKey(rest));
  }));
  const names = new Set(active.filter((c) => codeWritten(c) && !c.nameTyped).map((c) => c.name));
  const steel = !asked.some((c) => c.steel && names.has(c.name));
  return asked.filter((c) => (steel && c.steel) || c.factors.some((f) => f.factor !== 0 && left.has(f.caseId)) || relieved.has(factorsKey(c.factors)));
}

/** What the code's own combinations stand for today, where the project's annex takes their permanent loads otherwise: beside them, never in their place. */
export function readAgain(code: CombinationCode, among: readonly LoadCombination[]): CaseCombination[] {
  const symbol = new Map(modelStore.loadCases.map((c) => [c.id, symbolOfCase(c)])), input = basisInput(code);
  const out = new Map<string, CaseCombination>();
  for (const c of among) {
    if (!codeWritten(c) || !isLinear(c) || c.origin!.purpose !== 'strength' || c.origin!.code !== code.adapterId) continue;
    // A file may state no rule, or one that is not text.
    const today = code.today?.(typeof c.origin!.rule === 'string' ? c.origin!.rule : '6.10', input);
    if (!today) continue;
    let name = c.name, moved = false;
    const factors = [...factorsByCase(c.factors)].map(([caseId, factor]) => {
      const s = symbol.get(caseId), now = s === 'D' || s === 'H' || s === 'F' ? today.permanent(factor) : factor;
      if (Math.abs(now - factor) > 1e-9) {
        moved = true;
        name = name.replace(`${formulaFactor(factor)} ${s}`, `${formulaFactor(now)} ${s}`);
      }
      return { caseId, factor: now };
    });
    if (moved) out.set(factorsKey(factors), { name: name === c.name ? `${c.name} · ${today.rule}` : name, factors, purpose: 'strength', specId: today.rule, origin: { ...c.origin!, rule: today.rule } });
  }
  return [...out.values()];
}

/** Only where cases superpose: with P-Delta or one-way parts a share of two combinations is not the share of their effects. */
const superposes = (): boolean => modelStore.analysis?.perCombination !== 'pdelta' && !hasNonlinearBehaviour(modelStore.model);

function codeGaps(active: readonly LoadCombination[], loaded: ReadonlySet<number>): CombinationGap[] {
  const code = projectCombinationCode(), bound = regulationsStore.roles.basis;
  const others = code ? replaceable(code) : combinationsNotOf(bound.adapterId);
  const whole = active.some((c) => others.has(c.id));
  if (!code) return whole ? [{ kind: 'noCode', code: bound.adapterId ? te(bindingLabel(bound)) : null }] : [];
  const left = casesLeftOut(active, loaded);
  if (!whole && !writtenBy(code, active)) return [];
  const every = codeStrength(code, loaded);
  if (!every?.length) return whole || left.size ? [{ kind: 'unread', code: code.title }] : [];
  // The code's own are not compared whole: the generator writes them with options the plain ones do not have.
  const again = readAgain(code, active), asked = [...(whole ? every : askedBeside(every, active, left)), ...again];
  const has = active.filter(isLinear), same = new Set(has.map((c) => factorsKey(c.factors, loaded)));
  const covered = superposes() ? coverageOf(has.map((c) => factorsByCase(c.factors, loaded)), [...loaded]) : () => false;
  const missing = new Map<string, string>();
  for (const c of asked) {
    const key = factorsKey(c.factors, loaded);
    if (key && !same.has(key) && !missing.has(key) && !covered(factorsByCase(c.factors, loaded))) missing.set(key, combinationNameShown({ ...c, origin: c.origin ?? code.adapterId }));
  }
  const annexed = again.some((c) => missing.has(factorsKey(c.factors, loaded)));
  const cases = modelStore.loadCases.filter((c) => left.has(c.id) && !asked.some((a) => a.factors.some((f) => f.caseId === c.id && f.factor !== 0))).map(caseNameShown);
  return [
    ...(missing.size ? [{ kind: 'missing' as const, code: code.title, names: [...missing.values()], ...(annexed ? { annex: annexCountry(basisInput(code)) } : {}) }] : []),
    ...(cases.length ? [{ kind: 'uncombined' as const, cases }] : []),
  ];
}

/** The combinations design can read for strength: linear, and neither a code's for service nor in a service envelope. */
export function strengthCombinations(among: readonly LoadCombination[]): LoadCombination[] {
  const service = new Set((modelStore.resultScopes?.envelopes ?? []).filter((e) => e.purpose === 'service').flatMap((e) => e.comboIds));
  return among.filter((c) => isLinear(c) && !isServiceCombination(c) && !service.has(c.id));
}

function windByHand(active: readonly LoadCombination[]): WindNote | null {
  const wind = new Set(modelStore.loadCases.filter((c) => c.type === 'W').map((c) => c.id));
  const byHand = new Set([
    ...modelStore.loads.map((l) => ({ caseId: l.data.caseId ?? 1, mark: (l.data as { generatedBy?: unknown }).generatedBy })), ...floorLoads(),
  ].filter((l) => wind.has(l.caseId) && loadGenerationOwner(l.mark) === 'unmarked').map((l) => l.caseId));
  if (!byHand.size) return null;
  const starting = new Set(startingCombinationIds());
  const factor = Math.max(0, ...active.filter((c) => isLinear(c) && (starting.has(c.id) || codeWritten(c)))
    .flatMap((c) => [...factorsByCase(c.factors, byHand).values()].map(Math.abs)));
  if (!factor) return null;
  const mark = `${regulationsStore.roles.basis.adapterId ?? ''}:${+factor.toFixed(6)}`;
  return modelStore.model.designData?.windByHand === mark ? null : { factor, mark };
}

interface Reading { gaps: CombinationGap[]; windNote: WindNote | null }
const NOTHING: Reading = { gaps: [], windNote: null };

function read(): Reading {
  if (uiStore.analysisMode !== 'pro') return NOTHING;
  const loaded = loadedCases();
  if (!loaded.size) return NOTHING;
  const active = activeCombinations();
  if (!strengthCombinations(active).length) {
    if (strengthCombinations(modelStore.combinations).length) return { gaps: [{ kind: 'off' }], windNote: null };
    const code = projectCombinationCode();
    return { gaps: [{ kind: 'none', code: code && codeStrength(code)?.length ? code.title : null }], windNote: null };
  }
  const wind = windByHand(active), short = !!wind && wind.factor < 1 + 1e-9;
  const gaps: CombinationGap[] = [...codeGaps(active, loaded), ...(short ? [{ kind: 'wind' as const, ...wind }] : [])];
  return { gaps, windNote: gaps.length ? null : wind };
}

/** A case and a combination are written in place by some edits, so they are compared by what they hold; everything else is replaced. */
const inPlace = (o: object): unknown[] => { const v = Object.values(o); return [o, v.length, ...v]; };
function inputs(): unknown[] {
  const m = modelStore.model;
  return [
    uiStore.analysisMode, i18n.locale, modelStore.loadEpoch, modelStore.modelVersion,
    m.loads, m.analysis, m.groups, m.elements, m.supports, m.regulations, m.resultScopes, m.designData,
    m.loadCases.length, ...m.loadCases.flatMap(inPlace), ...m.combinations.flatMap(inPlace),
  ];
}

let last: { from: unknown[]; reading: Reading } | null = null;
/** Read once for the same project, also outside an effect, where a derived may run again on every call. */
function readOnce(): Reading {
  const from = inputs();
  if (last && last.from.length === from.length && last.from.every((v, i) => v === from[i])) return last.reading;
  engineFailed = false;
  const reading = read();
  last = engineFailed ? null : { from, reading };
  return reading;
}

const current = $derived.by(readOnce);
/** Empty where the project has what its code asks for the loads there are, or combines by its own. PRO only. */
export const combinationGaps = (): CombinationGap[] => current.gaps;
/** What the notice says of a hand-typed wind when nothing is held. */
export const windNote = (): WindNote | null => current.windNote;

const factorText = (factor: number) => factor.toLocaleString(i18n.locale, { minimumFractionDigits: 1, maximumFractionDigits: 3 });
export const windNoteText = (n: WindNote, tr: Tr = tp): string => tr('codeCombos.windNote', { factor: factorText(n.factor) });

function annexText(code: string, country: string | null, tr: Tr): string {
  if (!country) return tr('codeCombos.annexNone', { code });
  return tr(ANNEXES[country] ? 'codeCombos.annexOf' : 'codeCombos.annexUnread', { country: regionName(country, i18n.locale) });
}

export function gapText(g: CombinationGap, tr: Tr = tp): string {
  switch (g.kind) {
    case 'none': return tr('codeCombos.none');
    case 'off': return tr('codeCombos.off');
    case 'missing': return `${g.annex === undefined ? tr('codeCombos.title', { code: g.code }) : annexText(g.code, g.annex, tr)} ${tr('codeCombos.missing', { list: g.names.join(' · ') })}`;
    case 'uncombined': return tr('codeCombos.uncombined', { list: g.cases.join(' · ') });
    case 'noCode': return g.code ? tr('codeCombos.noCode', { code: g.code }) : tr('codeCombos.noneBound');
    case 'unread': return tr('codeCombos.unread', { code: g.code });
    case 'wind': return tr('codeCombos.wind', { factor: factorText(g.factor) });
  }
}

/** Why no element can be said to verify yet, in words; null when nothing stands in the way. */
export const combinationsHold = (tr: Tr = tp): string | null => (combinationGaps().map((g) => gapText(g, tr)).join(' ') || null);

const PASSES = new Set(['rcSheets.status.ok', 'rcSheets.status.warn', 'steelSheet.verdict.ok', 'steelSheet.verdict.provisional', 'mat.state.ok', 'mat.state.near']);

/** The words a sheet, a file or a report is written with: while the combinations are held, none of them says an element verifies, and the module's notice says why (`why`, or in full). */
export function heldWords<T extends (key: string, params?: Record<string, string | number>) => string>(tr: T, why: string | null = combinationsHold()): T {
  if (!combinationGaps().length || !why) return tr;
  return ((key, params) => (PASSES.has(key) ? tr('rcSheets.status.held') : key === 'rcSheets.testingNotice' ? `${tr(key)}. ${why}` : tr(key, params))) as T;
}

/** A workbook's pages with the reason beside each heading. */
export function heldSheets(sheets: WorkbookSheet[]): WorkbookSheet[] {
  const why = combinationsHold();
  return why ? sheets.map((s) => ({ ...s, rows: [[...(s.rows[0] ?? []), why], ...s.rows.slice(1)] })) : sheets;
}

/** A CSV with the reason on a line of its own before the heading. */
export function heldCsv(csv: string): string {
  const why = combinationsHold();
  return why ? `"${why.replaceAll('"', '""')}"\n${csv}` : csv;
}

/** A sheet row's status as it is coloured. */
export const heldStatus = (status: string): string => (combinationGaps().length && (status === 'ok' || status === 'warn') ? 'held' : status);
