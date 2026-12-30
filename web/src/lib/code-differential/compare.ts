export type Kind = 'resistance' | 'demand' | 'action' | 'neutral' | 'geometry' | 'verdict' | 'combination-set' | 'presence' | 'reference-only';
export type Outcome = 'match' | 'unsafe' | 'conservative' | 'indeterminate' | 'missing' | 'error';
export type Verdict = 'ok' | 'fail' | 'incomplete' | 'not-ready' | 'ready';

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

function verdict(e: Expectation, observed: unknown): Pick<ResultRow, 'observed' | 'diff' | 'outcome' | 'detail'> {
  const base = { observed: typeof observed === 'string' ? observed : null, diff: null };
  if (typeof observed !== 'string') return { ...base, outcome: 'missing', detail: 'no verdict read from the product' };
  const passes = observed === 'ok' || observed === 'ready';
  if (e.value === 'ok') return passes ? { ...base, outcome: 'match', detail: null } : { ...base, outcome: 'conservative', detail: `the reference passes and the product answers ${observed}` };
  if (passes) return { ...base, outcome: 'unsafe', detail: 'the product passes what the reference fails' };
  if (e.value === 'fail' && observed !== 'fail') return { ...base, outcome: 'conservative', detail: `the reference fails and the product withholds (${observed})` };
  return { ...base, outcome: 'match', detail: null };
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

export interface Known { case: string; codes?: string[]; observed?: string; seeded?: boolean; quantity: string; outcome: Outcome; classification: 'product-defect' | 'declared-limitation' | 'adapter' | 'reference' | 'different-hypothesis' | 'pending-review'; note: string; record?: string }

const globToRegExp = (glob: string) => new RegExp(`^${glob.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);

export function triage(rows: ResultRow[], known: Known[]) {
  const patterns = known.map((k) => ({ k, re: globToRegExp(k.case), hits: 0 }));
  const unexpected: ResultRow[] = [], accepted: Array<ResultRow & { known: Known }> = [];
  for (const r of rows) {
    if (r.outcome === 'match') continue;
    const p = patterns.find((q) => q.k.quantity === r.quantity && q.k.outcome === r.outcome && (!q.k.codes || q.k.codes.includes(r.code)) && (q.k.observed === undefined || q.k.observed === r.observed) && q.re.test(r.case));
    if (p) { p.hits++; accepted.push({ ...r, known: p.k }); } else unexpected.push(r);
  }
  return { unexpected, accepted, stale: patterns.filter((p) => p.hits === 0 && !p.k.seeded).map((p) => p.k) };
}

export const describe_ = (r: ResultRow) => `${r.outcome.toUpperCase()} ${r.case} · ${r.quantity}: expected ${r.expected}${r.unit ? ` ${r.unit}` : ''}, observed ${r.observed}${r.diff === null ? '' : ` (${(100 * r.diff).toFixed(2)} %, tolerance ${(100 * (r.tolRel ?? 0)).toFixed(1)} %)`} [${r.source} ${r.clause}]${r.detail ? ` — ${r.detail}` : ''}`;
