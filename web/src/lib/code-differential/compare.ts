export type Kind = 'resistance' | 'demand' | 'action' | 'neutral' | 'geometry' | 'verdict' | 'combination-set' | 'presence' | 'reference-only';
export type Outcome = 'match' | 'unsafe' | 'contained' | 'conservative' | 'indeterminate' | 'missing' | 'error';
export const OUTCOMES: readonly Outcome[] = ['match', 'unsafe', 'contained', 'conservative', 'indeterminate', 'missing', 'error'];

/**
 * What a route answers about a member or a plan, in four words: it passed, a check ran and failed,
 * it withheld its verdict for want of data or of a valid analysis, or it refused to run.
 */
export type Verdict = 'ok' | 'fail' | 'withheld' | 'refused';
export const VERDICTS: readonly Verdict[] = ['ok', 'fail', 'withheld', 'refused'];

const PRODUCT_VERDICTS: Readonly<Record<string, Readonly<Record<string, Verdict>>>> = {
  steelMember: { ok: 'ok', fail: 'fail', incomplete: 'withheld', skipped: 'withheld' },
  concreteRow: { ok: 'ok', warn: 'ok', fail: 'fail', none: 'withheld' },
  loadPlan: { READY: 'ok', BLOCKED: 'refused' },
  checkRow: { ok: 'ok', nearLimit: 'ok', fail: 'fail', notVerified: 'withheld', unsupported: 'withheld' },
};

/** A product status as one of the four verdicts; a status this table does not know is an error, never a guess. */
export function verdictOf(vocabulary: keyof typeof PRODUCT_VERDICTS, status: unknown): Verdict {
  const v = typeof status === 'string' ? PRODUCT_VERDICTS[vocabulary]![status] : undefined;
  if (!v) throw new Error(`unknown ${vocabulary} status: ${JSON.stringify(status)}`);
  return v;
}

export interface Expectation {
  quantity: string;
  kind: Kind;
  unit?: string;
  value?: number | string;
  tolRel?: number;
  tolerance?: string;
  clause: string;
  source: string;
  note?: string;
  check?: string;
  required?: Array<Record<string, number[]>>;
  alternative?: { clause: string; required: Array<Record<string, number[]>> };
}

export interface BankCase {
  id: string;
  area: 'steel' | 'concrete' | 'loads' | 'selection' | 'journeys';
  code: string;
  group: string;
  tier: 'fast' | 'nightly';
  seed: number | null;
  inputs: Record<string, unknown>;
  hypotheses: string[];
  load: Record<string, number>;
  expect: Expectation[];
  checks: string[];
  evidence: 'numeric' | 'boundary' | 'invalid' | 'missing-data' | 'selection' | 'journey';
}

export interface Bank { schema: number; area: string; checks: string[]; verdictBand: number; cases: BankCase[] }

export interface ResultRow {
  case: string;
  area: string;
  code: string;
  group: string;
  tier: string;
  quantity: string;
  kind: Kind;
  unit: string | null;
  expected: number | string | null;
  observed: number | string | null;
  diff: number | null;
  tolRel: number | null;
  outcome: Outcome;
  detail: string | null;
  clause: string;
  source: string;
}

export type Observed = Record<string, number | string | null | undefined | CombinationSet>;
export type CombinationSet = Array<Record<string, number>>;

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

function numeric(e: Expectation, observed: unknown): Pick<ResultRow, 'observed' | 'diff' | 'outcome' | 'detail'> {
  const expected = e.value as number;
  if (!finite(observed)) return { observed: observed === undefined || observed === null ? null : String(observed), diff: null, outcome: 'missing', detail: 'no finite value read from the product' };
  const scale = Math.abs(expected);
  const diff = scale > 0 ? (observed - expected) / scale : observed - expected;
  if (Math.abs(diff) <= (e.tolRel ?? 0)) return { observed, diff, outcome: 'match', detail: null };
  const over = diff > 0;
  if (e.kind === 'resistance') return { observed, diff, outcome: over ? 'unsafe' : 'conservative', detail: over ? 'resistance above the reference' : 'resistance below the reference' };
  if (e.kind === 'demand' || e.kind === 'action') return { observed, diff, outcome: over ? 'conservative' : 'unsafe', detail: over ? 'action above the reference' : 'action below the reference' };
  return { observed, diff, outcome: 'indeterminate', detail: 'differs; the direction carries no safety meaning' };
}

const VERDICT_OUTCOME: Readonly<Record<Verdict, Readonly<Record<Verdict, [Outcome, string | null]>>>> = {
  ok: {
    ok: ['match', null],
    fail: ['conservative', 'the reference passes and the product fails'],
    withheld: ['conservative', 'the reference passes and the product withholds its verdict'],
    refused: ['conservative', 'the reference passes and the product refuses to run'],
  },
  fail: {
    ok: ['unsafe', 'the product passes what the reference fails'],
    fail: ['match', null],
    withheld: ['contained', 'no pass was given, and no check that fails was completed: the product withholds'],
    refused: ['contained', 'no pass was given, and no check that fails was completed: the product refuses to run'],
  },
  withheld: {
    ok: ['unsafe', 'the product passes a case it has no data to verify'],
    fail: ['contained', 'no pass was given; the product reports a failure where the data only allow withholding'],
    withheld: ['match', null],
    refused: ['contained', 'no pass was given; the product refuses to run where it should withhold'],
  },
  refused: {
    ok: ['unsafe', 'the product runs what it should refuse'],
    fail: ['contained', 'no pass was given; the product fails where it should refuse'],
    withheld: ['contained', 'no pass was given; the product withholds where it should refuse'],
    refused: ['match', null],
  },
};

function verdict(e: Expectation, observed: unknown): Pick<ResultRow, 'observed' | 'diff' | 'outcome' | 'detail'> {
  if (!VERDICTS.includes(e.value as Verdict)) throw new Error(`${e.quantity}: the expected verdict ${JSON.stringify(e.value)} is not one of ${VERDICTS.join(', ')}`);
  if (observed === undefined || observed === null) return { observed: null, diff: null, outcome: 'missing', detail: 'no verdict read from the product' };
  if (!VERDICTS.includes(observed as Verdict)) return { observed: String(observed), diff: null, outcome: 'error', detail: `the adapter returned a verdict outside ${VERDICTS.join(', ')}` };
  const [outcome, detail] = VERDICT_OUTCOME[e.value as Verdict][observed as Verdict];
  return { observed: observed as Verdict, diff: null, outcome, detail };
}

const BOTH_SENSES = new Set(['W', 'E']);

/** The factor of each symbol in one combination. Wind and earthquake act in both senses and count by size; any other action keeps its sign, and terms of one action that disagree leave a value no requirement matches. */
export function factorsBySymbol(terms: Iterable<{ symbol: string; factor: number }>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const { symbol, factor } of terms) {
    const was = out[symbol];
    if (BOTH_SENSES.has(symbol)) out[symbol] = Math.max(was ?? 0, Math.abs(factor));
    else out[symbol] = was === undefined || sameFactor(was, factor) ? was ?? factor : NaN;
  }
  return out;
}

const sameFactor = (a: number, b: number) => Math.abs(a - b) <= 5e-4;

function hasCombination(set: CombinationSet, wanted: Record<string, number[]>): boolean {
  const symbols = Object.keys(wanted);
  return set.some((c) => Object.keys(c).length === symbols.length && symbols.every((s) => c[s] !== undefined && wanted[s]!.some((f) => sameFactor(f, c[s]!))));
}

const label = (c: Record<string, number[]>) => Object.entries(c).map(([s, f]) => `${f.join('|')} ${s}`).join(' + ');

function combinations(e: Expectation, observed: unknown): Pick<ResultRow, 'observed' | 'diff' | 'outcome' | 'detail' | 'expected'> {
  const expected = (e.required ?? []).map(label).join('; ');
  if (!Array.isArray(observed) || observed.length === 0) return { expected, observed: null, diff: null, outcome: 'missing', detail: 'no strength combination read from the product' };
  const set = observed as CombinationSet;
  const shown = set.map((c) => Object.entries(c).map(([s, f]) => `${f} ${s}`).join(' + ')).join('; ');
  const absent = (e.required ?? []).filter((c) => !hasCombination(set, c));
  if (absent.length === 0) return { expected, observed: shown, diff: null, outcome: 'match', detail: null };
  const alt = e.alternative?.required.filter((c) => !hasCombination(set, c));
  if (alt && alt.length === 0) return { expected, observed: shown, diff: null, outcome: 'indeterminate', detail: `follows ${e.alternative!.clause}; absent from ${e.clause}: ${absent.map(label).join('; ')}` };
  return { expected, observed: shown, diff: null, outcome: 'unsafe', detail: `absent: ${absent.map(label).join('; ')}` };
}

export function compare(c: BankCase, observed: Observed | { error: string }): ResultRow[] {
  return c.expect.filter((e) => e.kind !== 'reference-only').map((e) => {
    const head = { case: c.id, area: c.area, code: c.code, group: c.group, tier: c.tier, quantity: e.quantity, kind: e.kind, unit: e.unit ?? null, tolRel: e.tolRel ?? null, clause: e.clause, source: e.source };
    const expected = (e.value ?? null) as number | string | null;
    if ('error' in observed && typeof observed.error === 'string') return { ...head, expected, observed: null, diff: null, outcome: 'error' as const, detail: observed.error };
    const value = (observed as Observed)[e.quantity];
    if (e.kind === 'combination-set') return { ...head, ...combinations(e, value) };
    if (e.kind === 'verdict') return { ...head, expected, ...verdict(e, value) };
    if (e.kind === 'presence') return { ...head, expected, observed: typeof value === 'string' ? value : null, diff: null, outcome: value === e.value ? 'match' as const : typeof value === 'string' ? 'unsafe' as const : 'missing' as const, detail: value === e.value ? null : 'differs' };
    return { ...head, expected, ...numeric(e, value) };
  });
}

export type Classification = 'product-defect' | 'declared-limitation' | 'different-hypothesis' | 'pending-review';

/**
 * A difference on record. `rows` names every case of the fast tier it covers and the value the
 * product gave when it was recorded: the entry covers that case at that value and nothing else.
 * `seeded` covers cases a seed generates, by pattern, within the bounds it states.
 */
export interface Known {
  id: string;
  quantity: string;
  outcome: Outcome;
  classification: Classification;
  note: string;
  record?: string;
  rows: Array<{ case: string; observed: number | string | null }>;
  seeded?: { case: string; codes?: string[]; observed?: string; diff?: [number, number]; why: string };
}

/** The product is deterministic: a recorded value that moves by more than this has changed. */
export const PIN_REL = 1e-6;

const globToRegExp = (glob: string) => new RegExp(`^${glob.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);

export const sameObserved = (recorded: number | string | null, observed: number | string | null): boolean =>
  typeof recorded === 'number' && typeof observed === 'number'
    ? Math.abs(observed - recorded) <= PIN_REL * Math.max(Math.abs(recorded), 1e-12)
    : recorded === observed;

export interface Triage {
  /** Differences no entry covers. */
  unexpected: ResultRow[];
  /** Recorded differences whose value moved: worse or better, the record no longer describes them. */
  moved: Array<{ row: ResultRow; recorded: number | string | null; known: Known }>;
  /** Recorded rows that no longer differ, or that this run should have met and did not. */
  stale: Array<{ id: string; case: string; quantity: string }>;
  accepted: Array<{ row: ResultRow; known: Known }>;
}

/**
 * `ran` names the cases this run executed: a recorded row is stale only if its case ran.
 * A case of the fast tier is covered by identity alone; a seeded case, by `seeded` and its bounds.
 */
export function triage(rows: ResultRow[], known: Known[], ran: ReadonlySet<string>): Triage {
  const pins = new Map<string, { known: Known; observed: number | string | null }>();
  for (const k of known) for (const r of k.rows) pins.set(`${r.case}|${k.quantity}`, { known: k, observed: r.observed });
  const patterns = known.filter((k) => k.seeded).map((k) => ({ known: k, re: globToRegExp(k.seeded!.case) }));
  const out: Triage = { unexpected: [], moved: [], stale: [], accepted: [] };
  const met = new Set<string>();
  for (const r of rows) {
    if (r.outcome === 'match') continue;
    const key = `${r.case}|${r.quantity}`;
    const pin = pins.get(key);
    if (pin) {
      met.add(key);
      if (pin.known.outcome !== r.outcome || !sameObserved(pin.observed, r.observed)) out.moved.push({ row: r, recorded: pin.observed, known: pin.known });
      else out.accepted.push({ row: r, known: pin.known });
      continue;
    }
    const p = r.tier === 'fast' ? undefined : patterns.find(({ known: k, re }) => {
      const s = k.seeded!;
      if (k.quantity !== r.quantity || k.outcome !== r.outcome || !re.test(r.case) || (s.codes && !s.codes.includes(r.code))) return false;
      if (s.diff) return typeof r.diff === 'number' && r.diff >= s.diff[0] && r.diff <= s.diff[1];
      return s.observed !== undefined && s.observed === r.observed;
    });
    if (p) out.accepted.push({ row: r, known: p.known }); else out.unexpected.push(r);
  }
  for (const [key, pin] of pins) {
    const [id, quantity] = key.split('|') as [string, string];
    if (ran.has(id) && !met.has(key)) out.stale.push({ id: pin.known.id, case: id, quantity });
  }
  return out;
}

export const describe_ = (r: ResultRow) => `${r.outcome.toUpperCase()} ${r.case} · ${r.quantity}: expected ${r.expected}${r.unit ? ` ${r.unit}` : ''}, observed ${r.observed}${r.diff === null ? '' : ` (${(100 * r.diff).toFixed(2)} %, tolerance ${(100 * (r.tolRel ?? 0)).toFixed(1)} %)`} [${r.source} ${r.clause}]${r.detail ? ` — ${r.detail}` : ''}`;
