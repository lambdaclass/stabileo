import type { Bank, BankCase, Known, Outcome, ResultRow } from './compare';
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
  known: Array<Pick<Known, 'quantity' | 'outcome' | 'classification' | 'note' | 'record'> & { count: number }>;
  sources: Array<Pick<Source, 'id' | 'standard' | 'edition' | 'access' | 'read'>>;
}

export interface Matrix {
  schema: number;
  summary: {
    jurisdictions: number; options: number; differential: number; experimental: number; reserved: number; unsupported: number;
    comparisons: Record<Outcome, number> & { total: number };
    selection: Record<Outcome, number> & { total: number };
    journeys: Record<Outcome, number> & { total: number };
    sources: Record<string, number>;
  };
  codes: MatrixCode[];
  countries: Array<{ id: string; loads: string | null; concrete: string | null; steel: string | null; inherited: Record<string, string> }>;
  modules: RegistryModule[];
}

export const LABEL: Record<ValidationStatus, string> = {
  differential: 'Compared with an independent reference',
  experimental: 'Experimental, pending validation',
  reserved: 'Reserved, not selectable',
  unsupported: 'Not implemented',
};

const DESIGN_AREAS: Record<string, 'steel' | 'concrete'> = { steel: 'steel', concrete: 'concrete' };
const zero = (): Record<Outcome, number> & { total: number } => ({ total: 0, match: 0, unsafe: 0, conservative: 0, indeterminate: 0, missing: 0, error: 0 });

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
  const codes: MatrixCode[] = registry.entries.map((entry) => {
    const o = byOption.get(entry.option) as InventoryOption;
    const { cases, offered } = casesOf(entry, o.role, banks, registry.roleChecks);
    const mine = (e: { check?: string }) => !e.check || offered.includes(e.check);
    const covered = [...new Set(cases.flatMap((c) => c.expect.filter((e) => e.check && mine(e) && e.source !== 'statics').map((e) => e.check!)))].filter((k) => offered.includes(k)).sort();
    const counts = zero();
    const knownHits = new Map<string, MatrixCode['known'][number]>();
    for (const c of cases) {
      for (const r of rowsByCase.get(c.id) ?? []) {
        const expectation = c.expect.find((e) => e.quantity === r.quantity);
        if (expectation && !mine(expectation)) continue;
        counts.total++; counts[r.outcome]++;
        if (r.outcome === 'match') continue;
        const k = known.find((q) => q.quantity === r.quantity && q.outcome === r.outcome && (!q.codes || q.codes.includes(r.code)) && (q.observed === undefined || q.observed === r.observed) && new RegExp(`^${q.case.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`).test(r.case));
        if (!k) continue;
        const key = `${k.case}|${k.quantity}|${k.outcome}`;
        const hit = knownHits.get(key) ?? { quantity: k.quantity, outcome: k.outcome, classification: k.classification, note: k.note, ...(k.record ? { record: k.record } : {}), count: 0 };
        hit.count++; knownHits.set(key, hit);
      }
    }
    const used = [...new Set(cases.flatMap((c) => c.expect.filter(mine).map((e) => e.source)))].filter((id) => id !== 'statics').sort();
    const evidence = (kind: string) => cases.filter((c) => c.evidence === kind).length;
    return {
      option: o.id, role: o.role, jurisdiction: o.jurisdiction, standard: o.code, edition: o.edition, editionStatus: o.editionStatus,
      product: { state: o.state, maturity: o.maturity, offered: o.offered, defaultFor: o.defaultFor, inheritedBy: o.inheritedBy, sheet: o.steelSheet ?? o.rcSheet },
      validation: { status: entry.status, label: LABEL[entry.status], pending: entry.pending ?? null },
      coverage: { offered, covered, numerator: covered.length, denominator: offered.length },
      evidence: { numeric: evidence('numeric'), boundary: evidence('boundary'), invalid: evidence('invalid'), missingData: evidence('missing-data') },
      comparisons: counts,
      known: [...knownHits.values()],
      sources: used.map((id) => { const s = sourceOf.get(id)!; return { id, standard: s.standard, edition: s.edition, access: s.access, read: s.read }; }),
    };
  });
  const selection = zero();
  for (const r of rows.filter((x) => x.area === 'selection')) { selection.total++; selection[r.outcome]++; }
  const all = zero();
  for (const r of rows.filter((x) => x.area !== 'selection' && x.area !== 'journeys')) { all.total++; all[r.outcome]++; }
  const journeys = zero();
  for (const r of rows.filter((x) => x.area === 'journeys')) { journeys.total++; journeys[r.outcome]++; }
  const count = (s: ValidationStatus) => codes.filter((c) => c.validation.status === s).length;
  const access: Record<string, number> = {};
  for (const s of sources) access[s.access] = (access[s.access] ?? 0) + 1;
  const selectionCases = banks.selection?.cases.filter((c) => c.group === 'country') ?? [];
  return {
    schema: 1,
    summary: { jurisdictions: inventory.jurisdictions.length, options: codes.length, differential: count('differential'), experimental: count('experimental'), reserved: count('reserved'), unsupported: count('unsupported'), comparisons: all, selection, journeys, sources: access },
    codes,
    countries: selectionCases.map((c) => {
      const want = (q: string) => (c.expect.find((e) => e.quantity === q)?.value as string | undefined) ?? null;
      return { id: c.code, loads: want('loads.family'), concrete: want('concrete.sheet'), steel: want('steel.sheet'), inherited: ((c.inputs as { inherited?: Record<string, string> }).inherited) ?? {} };
    }),
    modules: registry.modules,
  };
}

export interface BaselineEntry { status: ValidationStatus; comparisons: number; covered: string[]; unsafe: number; otherKnown: number }
export interface Baseline { schema: number; grandfatheredClaims: string[]; entries: Record<string, BaselineEntry> }

export function baselineOf(matrix: Matrix, grandfathered: string[]): Baseline {
  return {
    schema: 1, grandfatheredClaims: [...grandfathered].sort(),
    entries: Object.fromEntries(matrix.codes.map((c) => [c.option, {
      status: c.validation.status, comparisons: c.comparisons.total, covered: c.coverage.covered,
      unsafe: c.known.filter((k) => k.outcome === 'unsafe').reduce((s, k) => s + k.count, 0),
      otherKnown: c.known.filter((k) => k.outcome !== 'unsafe').reduce((s, k) => s + k.count, 0),
    }])),
  };
}

/** What went backwards against the baseline: fewer comparisons, a check no longer covered, a lower status, more discrepancies on record. */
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
    if (is.unsafe > was.unsafe) out.push(`${option}: ${was.unsafe} → ${is.unsafe} unsafe differences on record`);
    if (is.otherKnown > was.otherKnown) out.push(`${option}: ${was.otherKnown} → ${is.otherKnown} other differences on record`);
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
  if (c.sources.length > 0 && c.sources.every((s) => s.access === 'memory')) out.push('no source read against a text or a published example');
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
  const head = ['option', 'role', 'jurisdiction', 'standard', 'edition', 'edition_status', 'product_state', 'product_maturity', 'default_for', 'inherited_by', 'validation', 'checks_covered', 'checks_offered', 'covered', 'not_covered', 'comparisons', 'match', 'unsafe', 'conservative', 'indeterminate', 'missing', 'sources_read', 'sources_cited', 'pending'];
  const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = m.codes.map((c) => [
    c.option, c.role, c.jurisdiction, c.standard, c.edition, c.editionStatus, c.product.state, c.product.maturity, c.product.defaultFor.join(' '), c.product.inheritedBy.join(' '), c.validation.status,
    c.coverage.numerator, c.coverage.denominator, c.coverage.covered.join(' '), c.coverage.offered.filter((k) => !c.coverage.covered.includes(k)).join(' '),
    c.comparisons.total, c.comparisons.match, c.comparisons.unsafe, c.comparisons.conservative, c.comparisons.indeterminate, c.comparisons.missing,
    c.sources.filter((s) => s.access === 'text-read').length, c.sources.length, c.validation.pending,
  ].map(cell).join(','));
  return `${[head.join(','), ...lines].join('\n')}\n`;
}

export function matrixMarkdown(m: Matrix): string {
  const s = m.summary;
  const out: string[] = [
    '# Code validation matrix', '',
    'Generated by `make code-differential.matrix` from the comparisons that ran. Do not edit by hand.', '',
    `${s.options} options of ${s.jurisdictions} jurisdictions: ${s.differential} compared with an independent reference, ${s.experimental} experimental and pending validation, ${s.reserved} reserved, ${s.unsupported} not implemented.`, '',
    `${s.comparisons.total} comparisons of loads, steel and concrete: ${s.comparisons.match} agree, ${s.comparisons.unsafe} on the unsafe side, ${s.comparisons.conservative} on the safe side, ${s.comparisons.indeterminate} with no safety direction, ${s.comparisons.missing} with nothing to read. ${s.selection.total} checks of the code a project designs to: ${s.selection.match} agree, ${s.selection.total - s.selection.match} do not. ${s.journeys.total} checks along whole routes, from the project to the sheet: ${s.journeys.match} agree.`, '',
    `Sources: ${s.sources['text-read'] ?? 0} read against the text in part, ${s.sources['text-held-not-read'] ?? 0} held and not read, ${s.sources.memory ?? 0} quoted from general knowledge of the standard. A comparison that agrees shows that two implementations of the same reading agree. It does not certify the standard.`, '',
  ];
  for (const role of [...new Set(m.codes.map((c) => c.role))]) {
    out.push(`## ${role}`, '', '| Option | Country | Standard | Edition | In the product | Validation | Checks | Comparisons | Unsafe | Safe side | Sources read |', '|---|---|---|---|---|---|---|---|---|---|---|');
    for (const c of m.codes.filter((x) => x.role === role)) {
      out.push(`| \`${c.option}\` | ${c.jurisdiction ?? ''} | ${c.standard ?? ''} | ${c.edition ?? ''} | ${c.product.state} | ${c.validation.status} | ${pct(c.coverage.numerator, c.coverage.denominator)} | ${c.comparisons.total ? `${c.comparisons.match} of ${c.comparisons.total}` : '—'} | ${c.comparisons.unsafe || ''} | ${c.comparisons.conservative || ''} | ${c.sources.length ? `${c.sources.filter((x) => x.access === 'text-read').length} of ${c.sources.length}` : '—'} |`);
    }
    out.push('');
  }
  out.push('## Differences on record', '', '| Option | Quantity | Side | Class | Rows | Record | What happens |', '|---|---|---|---|---|---|---|');
  for (const c of m.codes) for (const k of c.known) out.push(`| \`${c.option}\` | ${k.quantity} | ${k.outcome} | ${k.classification} | ${k.count} | ${k.record ?? ''} | ${k.note} |`);
  out.push('', '## Not covered', '', '| Option | Checks without a comparison |', '|---|---|');
  for (const c of m.codes.filter((x) => x.validation.status === 'differential')) out.push(`| \`${c.option}\` | ${c.coverage.offered.filter((k) => !c.coverage.covered.includes(k)).join(', ')} |`);
  out.push('', '## Countries', '', '| Country | Loads | Concrete | Steel | Standing in for the national standard |', '|---|---|---|---|---|');
  for (const c of m.countries) out.push(`| ${c.id} | ${c.loads ?? ''} | ${c.concrete ?? ''} | ${c.steel ?? ''} | ${Object.entries(c.inherited).map(([k, v]) => `${k}: ${v}`).join('; ')} |`);
  out.push('', '## Other modules', '', '| Module | Standard | Validation | Pending |', '|---|---|---|---|');
  for (const x of m.modules) out.push(`| ${x.name} | ${x.standard} | ${x.status} | ${x.pending} |`);
  return `${out.join('\n')}\n`;
}
