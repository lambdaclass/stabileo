import { OUTCOMES, triage, type Bank, type BankCase, type Known, type Outcome, type ResultRow } from './compare';
import type { Inventory, InventoryOption } from './inventory';

export type ValidationStatus = 'differential' | 'experimental' | 'reserved' | 'unsupported';

export interface RegistryEntry {
  option: string;
  status: ValidationStatus;
  bank?: { area: 'steel' | 'concrete' | 'loads'; code: string };
  pending?: string;
}

export interface RegistryModule { id: string; name: string; standard: string; path: string; status: 'experimental'; pending: string }

export interface Registry {
  schema: number;
  roleChecks: Record<string, string[]>;
  entries: RegistryEntry[];
  modules: RegistryModule[];
}

export interface Source { id: string; standard: string; edition: string | null; jurisdiction: string | null; access: 'text-read' | 'text-held-not-read' | 'memory' | 'statics'; read: string[]; note?: string }

export interface MatrixCode {
  option: string;
  role: string;
  jurisdiction: string | null;
  standard: string | null;
  edition: string | null;
  editionStatus: string | null;
  product: { state: string; maturity: string; offered: boolean; defaultFor: string[]; inheritedBy: string[]; sheet: string | null };
  validation: { status: ValidationStatus; label: string; pending: string | null };
  coverage: { offered: string[]; covered: string[]; numerator: number; denominator: number };
  evidence: { numeric: number; boundary: number; invalid: number; missingData: number };
  comparisons: Record<Outcome, number> & { total: number };
  known: Array<Pick<Known, 'id' | 'quantity' | 'outcome' | 'classification' | 'note' | 'record'> & { rows: Array<{ case: string; expected: number | string | null; observed: number | string | null; diff: number | null }> }>;
  sources: Array<Pick<Source, 'id' | 'standard' | 'edition' | 'access' | 'read'>>;
  /** How much of what the comparisons cite was read against the text: every source, some, or none. */
  documentary: 'opened' | 'partly' | 'none' | 'no-source';
}

export interface Matrix {
  schema: number;
  summary: {
    jurisdictions: number; options: number; differential: number; experimental: number; reserved: number; unsupported: number;
    comparisons: Record<Outcome, number> & { total: number };
    selection: Record<Outcome, number> & { total: number };
    journeys: Record<Outcome, number> & { total: number };
    /** Rows the reference writes: the ones compared, and the ones kept for the record only. */
    rows: { generated: number; compared: number; referenceOnly: number };
    /** The verdict rows by what the reference expects and what the product answered. */
    verdicts: Record<string, number>;
    /** Compared options by how much of their sources was read against the text. */
    documentary: Record<string, number>;
    sources: Record<string, number>;
  };
  codes: MatrixCode[];
  countries: Array<{ id: string; loads: string | null; concrete: string | null; steel: string | null; inherited: Record<string, string> }>;
  modules: RegistryModule[];
}

export const LABEL: Record<ValidationStatus, string> = {
  differential: 'Compared numerically with an independent implementation',
  experimental: 'Experimental, pending validation',
  reserved: 'Reserved, not selectable',
  unsupported: 'Not implemented',
};

const DESIGN_AREAS: Record<string, 'steel' | 'concrete'> = { steel: 'steel', concrete: 'concrete' };
const zero = (): Record<Outcome, number> & { total: number } => ({ total: 0, ...Object.fromEntries(OUTCOMES.map((o) => [o, 0])) } as Record<Outcome, number> & { total: number });

/** The bank cases that are evidence for one option: its sheet's for a design role, its family's for a load role, cut to the role's checks. */
export function casesOf(entry: RegistryEntry, role: string, banks: Record<string, Bank>, roleChecks: Registry['roleChecks']): { cases: BankCase[]; offered: string[] } {
  if (!entry.bank) return { cases: [], offered: DESIGN_AREAS[role] ? banks[DESIGN_AREAS[role]!]!.checks ?? [] : roleChecks[role] ?? [] };
  const bank = banks[entry.bank.area]!;
  const offered = entry.bank.area === 'loads' ? roleChecks[role] ?? [] : bank.checks ?? [];
  return { cases: bank.cases.filter((c) => c.code === entry.bank!.code && c.checks.some((k) => offered.includes(k))), offered };
}

/** Whether a case compares something against a standard, not only against statics. */
export const normative = (c: BankCase, offered: string[]): boolean =>
  c.expect.some((e) => e.source !== 'statics' && e.kind !== 'presence' && e.kind !== 'reference-only' && (!e.check || offered.includes(e.check)) && c.evidence !== 'missing-data' && c.evidence !== 'invalid');

export function buildMatrix(inventory: Inventory, registry: Registry, banks: Record<string, Bank>, known: Known[], sources: Source[], rows: ResultRow[]): Matrix {
  const byOption = new Map(inventory.options.map((o) => [o.id, o] as const));
  const sourceOf = new Map(sources.map((s) => [s.id, s] as const));
  const rowsByCase = new Map<string, ResultRow[]>();
  for (const r of rows) rowsByCase.set(r.case, [...(rowsByCase.get(r.case) ?? []), r]);
  const accepted = new Map(triage(rows, known, new Set(rows.map((r) => r.case))).accepted.map((a) => [`${a.row.case}|${a.row.quantity}`, a.known] as const));
  const codes: MatrixCode[] = registry.entries.map((entry) => {
    const o = byOption.get(entry.option) as InventoryOption;
    const { cases, offered } = casesOf(entry, o.role, banks, registry.roleChecks);
    const mine = (e: { check?: string }) => !e.check || offered.includes(e.check);
    const covered = [...new Set(cases.flatMap((c) => c.expect.filter((e) => e.check && mine(e) && e.source !== 'statics').map((e) => e.check!)))].filter((k) => offered.includes(k)).sort();
    const counts = zero();
    const recorded = new Map<string, MatrixCode['known'][number]>();
    for (const c of cases) {
      for (const r of rowsByCase.get(c.id) ?? []) {
        const expectation = c.expect.find((e) => e.quantity === r.quantity);
        if (expectation && !mine(expectation)) continue;
        counts.total++; counts[r.outcome]++;
        const k = r.outcome === 'match' ? undefined : accepted.get(`${r.case}|${r.quantity}`);
        if (!k) continue;
        const hit = recorded.get(k.id) ?? { id: k.id, quantity: k.quantity, outcome: k.outcome, classification: k.classification, note: k.note, ...(k.record ? { record: k.record } : {}), rows: [] };
        hit.rows.push({ case: r.case, expected: r.expected, observed: r.observed, diff: r.diff });
        recorded.set(k.id, hit);
      }
    }
    const used = [...new Set(cases.flatMap((c) => c.expect.filter(mine).map((e) => e.source)))].filter((id) => id !== 'statics' && id !== 'national-practice').sort();
    const read = used.filter((id) => sourceOf.get(id)?.access === 'text-read').length;
    const evidence = (kind: string) => cases.filter((c) => c.evidence === kind).length;
    return {
      option: o.id, role: o.role, jurisdiction: o.jurisdiction, standard: o.code, edition: o.edition, editionStatus: o.editionStatus,
      product: { state: o.state, maturity: o.maturity, offered: o.offered, defaultFor: o.defaultFor, inheritedBy: o.inheritedBy, sheet: o.steelSheet ?? o.rcSheet },
      validation: { status: entry.status, label: LABEL[entry.status], pending: entry.pending ?? null },
      coverage: { offered, covered, numerator: covered.length, denominator: offered.length },
      evidence: { numeric: evidence('numeric'), boundary: evidence('boundary'), invalid: evidence('invalid'), missingData: evidence('missing-data') },
      comparisons: counts,
      known: [...recorded.values()],
      sources: used.map((id) => { const s = sourceOf.get(id)!; return { id, standard: s.standard, edition: s.edition, access: s.access, read: s.read }; }),
      documentary: used.length === 0 ? 'no-source' : read === used.length ? 'opened' : read > 0 ? 'partly' : 'none',
    };
  });
  const tally = (pick: (r: ResultRow) => boolean) => { const t = zero(); for (const r of rows.filter(pick)) { t.total++; t[r.outcome]++; } return t; };
  const count = (s: ValidationStatus) => codes.filter((c) => c.validation.status === s).length;
  const access: Record<string, number> = {};
  for (const s of sources) access[s.access] = (access[s.access] ?? 0) + 1;
  const verdicts: Record<string, number> = {};
  for (const r of rows.filter((x) => x.kind === 'verdict')) {
    const key = r.outcome === 'missing' ? `${r.expected} → unreadable` : r.outcome === 'error' ? `${r.expected} → exception` : `${r.expected} → ${r.observed}`;
    verdicts[key] = (verdicts[key] ?? 0) + 1;
  }
  const expectations = Object.values(banks).flatMap((b) => b.cases.filter((c) => c.tier === 'fast').flatMap((c) => c.expect));
  const referenceOnly = expectations.filter((e) => e.kind === 'reference-only').length;
  const documentary: Record<string, number> = {};
  for (const c of codes.filter((x) => x.validation.status === 'differential')) documentary[c.documentary] = (documentary[c.documentary] ?? 0) + 1;
  const selectionCases = banks.selection?.cases.filter((c) => c.group === 'country') ?? [];
  return {
    schema: 2,
    summary: {
      jurisdictions: inventory.jurisdictions.length, options: codes.length, differential: count('differential'), experimental: count('experimental'), reserved: count('reserved'), unsupported: count('unsupported'),
      comparisons: tally((x) => x.area !== 'selection' && x.area !== 'journeys'), selection: tally((x) => x.area === 'selection'), journeys: tally((x) => x.area === 'journeys'),
      rows: { generated: expectations.length, compared: expectations.length - referenceOnly, referenceOnly },
      verdicts: Object.fromEntries(Object.entries(verdicts).sort()), documentary, sources: access,
    },
    codes,
    countries: selectionCases.map((c) => {
      const want = (q: string) => (c.expect.find((e) => e.quantity === q)?.value as string | undefined) ?? null;
      return { id: c.code, loads: want('loads.family'), concrete: want('concrete.sheet'), steel: want('steel.sheet'), inherited: ((c.inputs as { inherited?: Record<string, string> }).inherited) ?? {} };
    }),
    modules: registry.modules,
  };
}

/** `known` names each recorded difference of the option by case, quantity and outcome: a count would let one failure stand in for another. */
export interface BaselineEntry { status: ValidationStatus; comparisons: number; covered: string[]; known: string[]; gaps: string[] }
export interface Baseline { schema: number; grandfatheredClaims: string[]; entries: Record<string, BaselineEntry> }

export const identityOf = (k: { quantity: string; outcome: Outcome }, row: { case: string }): string => `${row.case} · ${k.quantity} · ${k.outcome}`;

export function baselineOf(matrix: Matrix, grandfathered: string[]): Baseline {
  return {
    schema: 2, grandfatheredClaims: [...grandfathered].sort(),
    entries: Object.fromEntries(matrix.codes.map((c) => [c.option, {
      status: c.validation.status, comparisons: c.comparisons.total, covered: c.coverage.covered,
      known: c.known.flatMap((k) => k.rows.map((r) => identityOf(k, r))).sort(),
      gaps: c.validation.status === 'differential' ? newCodeGaps(c) : [],
    }])),
  };
}

/** What went backwards against the baseline: fewer comparisons, a check no longer covered, a lower status, a difference on record or a gap in the evidence the baseline does not name. */
export function regressions(matrix: Matrix, baseline: Baseline): string[] {
  const out: string[] = [];
  const rank: Record<ValidationStatus, number> = { differential: 3, experimental: 2, reserved: 1, unsupported: 0 };
  const now = baselineOf(matrix, baseline.grandfatheredClaims).entries;
  for (const [option, was] of Object.entries(baseline.entries)) {
    const is = now[option];
    if (!is) { out.push(`${option}: in the baseline and no longer in the registry`); continue; }
    if (rank[is.status] < rank[was.status]) out.push(`${option}: status ${was.status} → ${is.status}`);
    if (is.comparisons < was.comparisons) out.push(`${option}: ${was.comparisons} → ${is.comparisons} comparisons`);
    const lost = was.covered.filter((k) => !is.covered.includes(k));
    if (lost.length) out.push(`${option}: no longer covers ${lost.join(', ')}`);
    for (const id of is.known.filter((k) => !was.known.includes(k))) out.push(`${option}: a difference the baseline does not name: ${id}`);
    for (const gap of is.gaps.filter((k) => !was.gaps?.includes(k))) out.push(`${option}: a gap in its evidence the baseline does not name: ${gap}`);
  }
  return out;
}

/** What a code that is not in the baseline must bring to be listed as compared. */
export function newCodeGaps(c: MatrixCode): string[] {
  const out: string[] = [];
  const design = c.role === 'steel' || c.role === 'concrete';
  if (c.evidence.numeric === 0) out.push('no numeric comparison');
  if (design && c.evidence.boundary === 0) out.push('no pair of cases on both sides of a verdict');
  if (c.evidence.invalid + c.evidence.missingData === 0) out.push('no case with invalid or missing data');
  if (c.sources.length === 0) out.push('no standard cited');
  if (c.sources.length > 0 && !c.sources.some((s) => s.access === 'text-read')) out.push('no source read against its text');
  return out;
}

const pct = (n: number, d: number) => (d === 0 ? '—' : `${n} of ${d}`);

/** One record per line: a change to a code is one line of diff. */
export function matrixJson(m: Matrix): string {
  const list = (items: unknown[]) => `[\n${items.map((x) => JSON.stringify(x)).join(',\n')}\n]`;
  return `{"schema": ${m.schema}, "summary": ${JSON.stringify(m.summary)},\n"codes": ${list(m.codes)},\n"countries": ${list(m.countries)},\n"modules": ${list(m.modules)}}\n`;
}

export function baselineJson(b: Baseline): string {
  const entries = Object.entries(b.entries).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
  return `{"schema": ${b.schema}, "grandfatheredClaims": ${JSON.stringify(b.grandfatheredClaims)},\n"entries": {\n${entries}\n}}\n`;
}

export function matrixCsv(m: Matrix): string {
  const head = ['option', 'role', 'jurisdiction', 'standard', 'edition', 'edition_status', 'product_state', 'product_maturity', 'default_for', 'inherited_by', 'numeric_comparison', 'documentary_check', 'checks_covered', 'checks_offered', 'covered', 'not_covered', 'comparisons', 'match', 'unsafe', 'contained', 'conservative', 'indeterminate', 'missing', 'sources_read', 'sources_cited', 'pending'];
  const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = m.codes.map((c) => [
    c.option, c.role, c.jurisdiction, c.standard, c.edition, c.editionStatus, c.product.state, c.product.maturity, c.product.defaultFor.join(' '), c.product.inheritedBy.join(' '), c.validation.status, c.documentary,
    c.coverage.numerator, c.coverage.denominator, c.coverage.covered.join(' '), c.coverage.offered.filter((k) => !c.coverage.covered.includes(k)).join(' '),
    c.comparisons.total, c.comparisons.match, c.comparisons.unsafe, c.comparisons.contained, c.comparisons.conservative, c.comparisons.indeterminate, c.comparisons.missing,
    c.sources.filter((s) => s.access === 'text-read').length, c.sources.length, c.validation.pending,
  ].map(cell).join(','));
  return `${[head.join(','), ...lines].join('\n')}\n`;
}

const shown = (v: number | string | null) => (typeof v === 'number' ? Number(v.toPrecision(6)).toString() : v === null ? 'nothing' : v);

export function matrixMarkdown(m: Matrix): string {
  const s = m.summary;
  const out: string[] = [
    '# Code validation matrix', '',
    'Generated by `make code-differential.matrix` from the comparisons that ran. Do not edit by hand.', '',
    '## What this says and what it does not', '',
    `Two things are kept apart. **Numeric comparison**: the product and a second implementation of the same rule were run on the same case and compared. **Documentary check**: the text of the standard was opened and the clauses listed in \`sources.json\` were read against it; that list is shorter than what the second implementation uses, and the rest is quoted from memory. ${s.differential} of ${s.options} options have at least one numeric comparison. For ${s.documentary.opened ?? 0} of them every source cited was opened, for ${s.documentary.partly ?? 0} some, for ${s.documentary.none ?? 0} none. None of this validates a standard: an agreement shows that two implementations of the same reading agree, on the checks compared and nowhere else.`, '',
    `${s.options} options of ${s.jurisdictions} jurisdictions: ${s.differential} with a numeric comparison, ${s.experimental} experimental and pending validation, ${s.reserved} reserved, ${s.unsupported} not implemented.`, '',
    `The reference writes ${s.rows.generated} rows for the fast tier: ${s.rows.compared} are compared and ${s.rows.referenceOnly} are kept for the record only. Of the ${s.comparisons.total} comparisons of loads, steel and concrete, ${s.comparisons.match} agree, ${s.comparisons.unsafe} are on the unsafe side, ${s.comparisons.contained} gave no pass and no completed check either, ${s.comparisons.conservative} are on the safe side, ${s.comparisons.indeterminate} carry no safety direction and ${s.comparisons.missing} had nothing to read. ${s.selection.total} checks of the code a project designs to: ${s.selection.match} agree. ${s.journeys.total} checks along whole routes: ${s.journeys.match} agree.`, '',
    `Sources: ${s.sources['text-read'] ?? 0} with clauses read against the text, ${s.sources['text-held-not-read'] ?? 0} held and not read, ${s.sources.memory ?? 0} quoted from general knowledge of the standard.`, '',
    '## Verdicts', '',
    'What the reference expects of each verdict row and what the product answered. A product that withholds or refuses where a failure is expected gave no pass, and completed no numeric check either: those rows are counted apart and are on record one by one.', '',
    '| Reference → product | Rows |', '|---|---|',
    ...Object.entries(s.verdicts).map(([k, v]) => `| ${k} | ${v} |`), '',
  ];
  for (const role of [...new Set(m.codes.map((c) => c.role))]) {
    out.push(`## ${role}`, '', '| Option | Country | Standard | Edition | In the product | Numeric comparison | Sources read | Checks | Comparisons | Unsafe | Contained | Safe side |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
    for (const c of m.codes.filter((x) => x.role === role)) {
      out.push(`| \`${c.option}\` | ${c.jurisdiction ?? ''} | ${c.standard ?? ''} | ${c.edition ?? ''} | ${c.product.state} | ${c.validation.status === 'differential' ? 'yes' : c.validation.status} | ${c.sources.length ? `${c.sources.filter((x) => x.access === 'text-read').length} of ${c.sources.length}` : '—'} | ${pct(c.coverage.numerator, c.coverage.denominator)} | ${c.comparisons.total ? `${c.comparisons.match} of ${c.comparisons.total}` : '—'} | ${c.comparisons.unsafe || ''} | ${c.comparisons.contained || ''} | ${c.comparisons.conservative || ''} |`);
    }
    out.push('');
  }
  out.push('## Differences on record', '', 'Each row is one case at the value the product gave when it was recorded. The suite fails when a row moves, appears or goes away.', '', '| Record | Option | Case | Quantity | Side | Class | Reference | Product |', '|---|---|---|---|---|---|---|---|');
  const listed = new Set<string>();
  for (const c of m.codes) for (const k of c.known) for (const r of k.rows) {
    const key = `${k.id}|${r.case}`;
    if (listed.has(key)) continue;
    listed.add(key);
    out.push(`| ${k.record ?? k.id} | \`${c.option}\` | ${r.case} | ${k.quantity} | ${k.outcome} | ${k.classification} | ${shown(r.expected)} | ${shown(r.observed)} |`);
  }
  out.push('', '## Not covered', '', '| Option | Checks without a comparison |', '|---|---|');
  for (const c of m.codes.filter((x) => x.validation.status === 'differential')) out.push(`| \`${c.option}\` | ${c.coverage.offered.filter((k) => !c.coverage.covered.includes(k)).join(', ')} |`);
  out.push('', '## Countries', '', '| Country | Loads | Concrete | Steel | Standing in for the national standard |', '|---|---|---|---|---|');
  for (const c of m.countries) out.push(`| ${c.id} | ${c.loads ?? ''} | ${c.concrete ?? ''} | ${c.steel ?? ''} | ${Object.entries(c.inherited).map(([k, v]) => `${k}: ${v}`).join('; ')} |`);
  out.push('', '## Other modules', '', '| Module | Standard | Validation | Pending |', '|---|---|---|---|');
  for (const x of m.modules) out.push(`| ${x.name} | ${x.standard} | ${x.status} | ${x.pending} |`);
  return `${out.join('\n')}\n`;
}
