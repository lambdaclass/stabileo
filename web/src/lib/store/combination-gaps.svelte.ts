/**
 * What keeps the design from standing on the combinations of the project's code. It reads and
 * never writes: `code-combinations.ts` is what replaces, and only when asked. A combination the
 * user wrote, renamed or edited is theirs: it is never reported.
 */
import { loadCodeFor, withOrigin } from '../codes/families';
import type { CombinationCode } from '../codes/families/load-codes';
import { EngineMessageError } from '../codes/message';
import { bindingLabel } from '../codes/roles';
import { engineFailureMessage } from '../engine/engine-unavailable';
import { coverageOf } from '../engine/loads/combination-coverage';
import { expandCombinations, loadCasesWithDirectEffects, modelCombinationCases, presentSymbols, symbolOfCase, type CaseCombination } from '../engine/loads/combination-cases';
import { i18n, t, tp } from '../i18n';
import { te } from '../i18n/engine-text';
import type { WorkbookSheet } from '../export/workbook-cells';
import { DEFAULT_CASE_NAME_KEYS, untouchedDefaults } from '../model/default-loads';
import { codeWritten, isServiceCombination } from '../engine/result-scopes';
import { hasNonlinearBehaviour } from '../engine/member-behaviour';
import { loadGenerationOwner } from '../model/loads/generation-owner';
import { activeCombinations } from './active-results';
import { modelStore, type LoadCombination } from './model.svelte';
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
  | { kind: 'missing'; code: string; names: string[] }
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

/** The code's strength combinations over the project's cases, or over `only` and the permanent ones; null when it cannot give them. */
export function codeStrength(code: CombinationCode, only?: ReadonlySet<number>): CaseCombination[] | null {
  const cases = modelCombinationCases(modelStore.model).filter((c) => !only || only.has(c.id) || symbolOfCase(c) === 'D');
  try {
    const specs = code.strength({ present: presentSymbols(cases) }).combinations.map((c) => withOrigin(c, code));
    return expandCombinations(specs, cases, { bothSenses: { E: true } });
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

const floorLoads = () => [...modelStore.model.groups.values()].flatMap((g) => (g.kind === 'floorLoad' && typeof g.data?.caseId === 'number' ? [{ caseId: g.data.caseId, mark: g.data.generatedBy }] : []));

function loadedCases(): Set<number> {
  const ids = loadCasesWithDirectEffects({ loadCases: modelStore.loadCases, loads: modelStore.loads, analysis: modelStore.analysis });
  for (const g of floorLoads()) ids.add(g.caseId);
  return ids;
}

/** Only where cases superpose: with P-Delta or one-way parts a share of two combinations is not the share of their effects. */
const superposes = (): boolean => modelStore.analysis?.perCombination !== 'pdelta' && !hasNonlinearBehaviour(modelStore.model);

function codeGap(active: readonly LoadCombination[], loaded: ReadonlySet<number>): CombinationGap | null {
  const code = projectCombinationCode(), bound = regulationsStore.roles.basis;
  const others = combinationsNotOf(code?.adapterId ?? bound.adapterId);
  if (!active.some((c) => others.has(c.id))) return null;
  if (!code) return { kind: 'noCode', code: bound.adapterId ? te(bindingLabel(bound)) : null };
  const asked = codeStrength(code, loaded);
  if (!asked?.length) return { kind: 'unread', code: code.title };
  const has = active.filter(isLinear), same = new Set(has.map((c) => factorsKey(c.factors, loaded)));
  const covered = superposes() ? coverageOf(has.map((c) => factorsByCase(c.factors, loaded)), [...loaded]) : () => false;
  const missing = new Map<string, string>();
  for (const c of asked) {
    const key = factorsKey(c.factors, loaded);
    if (key && !same.has(key) && !missing.has(key) && !covered(factorsByCase(c.factors, loaded))) missing.set(key, c.name);
  }
  return missing.size ? { kind: 'missing', code: code.title, names: [...missing.values()] } : null;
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
  const code = codeGap(active, loaded), wind = windByHand(active), short = !!wind && wind.factor < 1 + 1e-9;
  const gaps: CombinationGap[] = [...(code ? [code] : []), ...(short ? [{ kind: 'wind' as const, ...wind }] : [])];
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

export function gapText(g: CombinationGap, tr: Tr = tp): string {
  switch (g.kind) {
    case 'none': return tr('codeCombos.none');
    case 'off': return tr('codeCombos.off');
    case 'missing': return `${tr('codeCombos.title', { code: g.code })} ${tr('codeCombos.missing', { list: g.names.join(' · ') })}`;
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
