/**
 * Which combinations count, and named envelopes over them.
 *
 * ── The problem ───────────────────────────────────────────────────
 *
 * A real project generates hundreds of combinations, and until now every one of them fed the
 * envelope, the governing search, every design step and every report. There was no way to say
 * "design with these", or to keep a service envelope apart from a strength one.
 *
 * ── The two definitions ───────────────────────────────────────────
 *
 *   · The ACTIVE LIST: the combinations that feed design, detailing, the governing search, the
 *     default envelope and the reports. Unstated, it is all of them — what the app always did.
 *   · NAMED ENVELOPES: a name, a purpose (strength, service or other), a set of combinations and,
 *     if wanted, load cases on their own (a service envelope of D and L alone, a wind envelope of
 *     the wind cases). Each can be shown like a case, and a service envelope is what the deflection
 *     check reads.
 *
 * Both are project definitions: stored on the model, saved with it, and carried by the model
 * code. Every combination still solves; the lists decide what is READ, not what is computed.
 */

import { computeEnvelope3D } from './wasm-solver';
import { envelopeShellStresses } from './shell-combos';
import { t } from '../i18n';
import type { AnalysisResults3D, FullEnvelope3D, ShellEnvelopeSource } from './types-3d';

export type EnvelopePurpose = 'strength' | 'service' | 'other';

export interface NamedEnvelope {
  id: number;
  name: string;
  purpose: EnvelopePurpose;
  comboIds: number[];
  /** Load cases taken as they are, unfactored. Absent: none. */
  caseIds?: number[];
}

/** What the project states. Absent: every combination is active and there are no named envelopes. */
export interface ResultScopes {
  /** The active list, or absent for "all". */
  active?: number[];
  envelopes?: NamedEnvelope[];
}

/** A combination a code wrote for service: a service envelope's, never a design's (`codes/families/origin.ts`). */
export const isServiceCombination = (c: { origin?: { purpose: string } }): boolean => c.origin?.purpose === 'service';

/** A combination a code wrote and nobody has edited since (`CombinationOrigin.edited`). */
export const codeWritten = (c: { origin?: { code?: string; edited?: boolean } }): boolean => !!c.origin && !c.origin.edited;

/**
 * A combination by SRSS or ABS (`combination-methods.ts`): each quantity a magnitude, without a
 * sign, and not a state of the structure. It is listed with its own results and diagrams, and
 * read by nothing that needs a sign or an equilibrium: design, the station demands, the governing
 * search, joints, footings, floors, the design reports, the envelopes and the statics check. Out
 * of the active list whatever the list states (`activeComboIds`), so every one of those, reading
 * the active list, leaves it out in one place.
 */
export const isMagnitudeCombination = (c: { method?: string }): boolean => c.method === 'srss' || c.method === 'abs';

/**
 * How an export names such a result beside its set ("SRSS, magnitudes without a sign"), '' for a
 * result with signs: the choices, the figure titles and the DXF say what the numbers are.
 */
export const magnitudeLabel = (r: Pick<AnalysisResults3D, 'magnitude'> | null | undefined, tr: (key: string) => string): string =>
  r?.magnitude ? `${r.magnitude.method.toUpperCase()}, ${tr('figures.magnitudes')}` : '';

/** A result that is such a magnitude (`AnalysisResults3D.magnitude`): what an envelope over results reads. */
const isMagnitudeResult = (r: AnalysisResults3D | undefined): boolean => !!r?.magnitude;

/**
 * What "all combinations" means for design: every combination but the ones a code wrote for
 * service. The one rule every path with no stated list reads — the active ids, the solved
 * combinations design reads (`store/active-results.ts`), the envelope (`scopeBundle3D`) and the
 * result-scopes panel — so none of them hands the service combinations back to design.
 */
export function designComboIds(combinations: ReadonlyArray<{ id: number; method?: string; origin?: { purpose: string } }>): number[] {
  return combinations.filter((c) => !isServiceCombination(c) && !isMagnitudeCombination(c)).map((c) => c.id);
}

/**
 * The active combination ids: the stated list, pruned to combinations that exist, or all for
 * design (`designComboIds`).
 */
export function activeComboIds(scopes: ResultScopes | undefined, combinations: ReadonlyArray<{ id: number; method?: string; origin?: { purpose: string } }>): number[] {
  const all = designComboIds(combinations);
  if (!scopes?.active) return all;
  // An SRSS or ABS combination ticked in the list is still a magnitude: design never reads it.
  const exist = new Set(combinations.filter((c) => !isMagnitudeCombination(c)).map((c) => c.id));
  return scopes.active.filter((id) => exist.has(id));
}

/**
 * The result-scopes panel's edits of the active list (`ProResultScopes.svelte`), on the same rule:
 * a list it states starts from what design reads now, in the model's order. It started from every
 * combination, so unticking one strength combination, "Chosen" or "Mark all" handed the service
 * combinations back to design. A service combination still goes in when the user ticks it.
 */
export const scopeEdits = {
  /** What design reads now, in the model's order. */
  current(scopes: ResultScopes | undefined, combinations: ReadonlyArray<{ id: number; method?: string; origin?: { purpose: string } }>): number[] {
    const on = new Set(activeComboIds(scopes, combinations));
    return combinations.filter((c) => on.has(c.id)).map((c) => c.id);
  },
  /** `id` ticked or unticked on what design reads now. */
  toggle(scopes: ResultScopes | undefined, combinations: ReadonlyArray<{ id: number; method?: string; origin?: { purpose: string } }>, id: number): number[] {
    const cur = new Set(scopeEdits.current(scopes, combinations));
    if (cur.has(id)) cur.delete(id); else cur.add(id);
    return combinations.map((c) => c.id).filter((x) => cur.has(x));
  },
  /** "Mark all" (every combination for design) or "mark none". */
  mark(combinations: ReadonlyArray<{ id: number; method?: string; origin?: { purpose: string } }>, all: boolean): number[] {
    return all ? designComboIds(combinations) : [];
  },
};

/** `perCombo` narrowed to the given ids, in their order. */
export function narrowPerCombo<T>(perCombo: ReadonlyMap<number, T>, ids: readonly number[]): Map<number, T> {
  const out = new Map<number, T>();
  for (const id of ids) { const r = perCombo.get(id); if (r !== undefined) out.set(id, r); }
  return out;
}

/** The result sets a named envelope reads: its combinations, then its load cases, those solved. */
export function envelopeMembers(
  env: Pick<NamedEnvelope, 'comboIds' | 'caseIds'>,
  perCombo: ReadonlyMap<number, AnalysisResults3D>,
  perCase: ReadonlyMap<number, AnalysisResults3D>,
): Array<{ kind: 'combo' | 'case'; id: number; results: AnalysisResults3D }> {
  return [
    // An SRSS or ABS combination is no state to envelope or to measure a deflection on.
    ...env.comboIds.flatMap((id) => { const r = perCombo.get(id); return r && !isMagnitudeResult(r) ? [{ kind: 'combo' as const, id, results: r }] : []; }),
    ...(env.caseIds ?? []).flatMap((id) => { const r = perCase.get(id); return r ? [{ kind: 'case' as const, id, results: r }] : []; }),
  ];
}

const selections = new WeakMap<FullEnvelope3D, Pick<NamedEnvelope, 'comboIds' | 'caseIds'>>();
export function envelopeSelection(env: FullEnvelope3D) { return selections.get(env); }

export function completeEnvelopeSelection(available: { cases: ReadonlyMap<number, AnalysisResults3D>; combos: ReadonlyMap<number, AnalysisResults3D> }, env: Pick<NamedEnvelope, 'comboIds' | 'caseIds'>): boolean {
  const cases = env.caseIds ?? [];
  const eligible = (set: ReadonlyMap<number, AnalysisResults3D>, id: number) => set.has(id) && !isMagnitudeResult(set.get(id));
  return env.comboIds.length + cases.length > 0 && env.comboIds.every(id => eligible(available.combos, id)) && cases.every(id => eligible(available.cases, id));
}

/**
 * The envelope of a set of combinations (and, with `perCase`, load cases), or null when none of them
 * solved. An SRSS or ABS combination named among them is left out (`isMagnitudeCombination`).
 */
export function envelopeOver(
  perCombo: ReadonlyMap<number, AnalysisResults3D>, ids: readonly number[],
  perCase?: ReadonlyMap<number, AnalysisResults3D>, caseIds: readonly number[] = [],
): FullEnvelope3D | null {
  const candidates: Array<{ source: ShellEnvelopeSource; results: AnalysisResults3D | undefined }> = [
    ...ids.map((id) => ({ source: { kind: 'combination' as const, id }, results: perCombo.get(id) })),
    ...(perCase ? caseIds.map((id) => ({ source: { kind: 'case' as const, id }, results: perCase.get(id) })) : []),
  ];
  const sets = candidates.flatMap((s) => (s.results && !isMagnitudeResult(s.results) ? [{ source: s.source, results: s.results }] : []));
  const results = sets.map((s) => s.results);
  if (results.length === 0) return null;
  const envelope = computeEnvelope3D(results);
  if (!envelope) return null;
  // The engine's envelope drops shell stresses; they are recombined from the combinations'.
  if (envelope.maxAbsResults3D && results.some((r) => (r.plateStresses?.length ?? 0) > 0 || (r.quadStresses?.length ?? 0) > 0)) {
    const env = envelopeShellStresses(sets);
    envelope.maxAbsResults3D.plateStresses = env.plateStresses;
    envelope.maxAbsResults3D.quadStresses = env.quadStresses;
  }
  selections.set(envelope, {
    comboIds: sets.filter(s => s.source.kind === 'combination').map(s => s.source.id),
    caseIds: sets.filter(s => s.source.kind === 'case').map(s => s.source.id),
  });
  return envelope;
}

/** A scopes value with ids that no longer name a combination removed. */
export function pruneScopes(scopes: ResultScopes | undefined, combinationIds: ReadonlySet<number>, caseIds?: ReadonlySet<number>): ResultScopes | undefined {
  if (!scopes) return undefined;
  const keep = (ids: number[]) => ids.filter((id) => combinationIds.has(id));
  const keepCases = (ids: number[] | undefined) => (ids && caseIds ? ids.filter((id) => caseIds.has(id)) : ids);
  return {
    ...(scopes.active ? { active: keep(scopes.active) } : {}),
    ...(scopes.envelopes ? { envelopes: scopes.envelopes.map((e) => {
      const cases = keepCases(e.caseIds);
      return { ...e, comboIds: keep(e.comboIds), ...(cases ? { caseIds: cases } : {}) };
    }) } : {}),
  };
}

type Bundle3D = { perCase: Map<number, AnalysisResults3D>; perCombo: Map<number, AnalysisResults3D>; envelope: FullEnvelope3D };

/**
 * A solved combination bundle with its envelope taken over the active list only.
 *
 * Every combination stays in `perCombo` — each can still be shown on its own — but the envelope
 * the viewport and the tables call "Envelope" is the one the project stated. With no active list
 * it is the envelope of every combination but the service ones a code wrote (`designComboIds`):
 * the bundle as solved when there are none. A list that names no solved combination is an error,
 * not an empty envelope: a design reading it would find no demand and pass everything.
 */
export function scopeBundle3D<B extends Bundle3D>(
  bundle: B | string | null,
  scopes: ResultScopes | undefined,
  combinations: ReadonlyArray<{ id: number; method?: string; origin?: { purpose: string } }>,
): B | string | null {
  if (!bundle || typeof bundle === 'string') return bundle;
  if (!scopes?.active && !combinations.some(isServiceCombination)) return bundle;
  // An SRSS or ABS combination is a magnitude: it is listed, not enveloped (`activeComboIds`). The
  // bundle's envelope is already the linear combinations' (`combination-methods.ts` `finishBundle`).
  const magnitude = new Set(combinations.filter(isMagnitudeCombination).map((c) => c.id));
  const linear = [...bundle.perCombo.keys()].filter((id) => !magnitude.has(id));
  const ids = activeComboIds(scopes, combinations).filter((id) => bundle.perCombo.has(id));
  if (ids.length === linear.length) return bundle;
  // A list naming only SRSS or ABS combinations reads as no linear combination at all: the listed
  // cases' envelope, as `finishBundle` takes it then, rather than an error the unscoped solve does not give.
  if (ids.length === 0 && scopes?.active?.some((id) => magnitude.has(id) && bundle.perCombo.has(id))) {
    const cases = envelopeOver(new Map(), [], bundle.perCase, [...bundle.perCase.keys()]);
    return cases ? { ...bundle, envelope: cases } : t('scopes.noneActive');
  }
  const envelope = envelopeOver(bundle.perCombo, ids);
  if (!envelope) return t('scopes.noneActive');
  return { ...bundle, envelope };
}
