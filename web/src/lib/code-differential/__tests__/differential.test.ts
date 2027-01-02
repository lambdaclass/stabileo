import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { initSolver } from '../../engine/wasm-solver';
import { uiStore } from '../../store/index';
import { runConcrete } from '../adapters/concrete';
import { runJourney } from '../adapters/journey';
import { runLoads } from '../adapters/loads';
import { runSelection } from '../adapters/selection';
import { runSteel } from '../adapters/steel';
import { AREAS, bankDirectory, byCode, loadBank, loadKnown, narrowed, wholeBank } from '../bank';
import { compare, type Bank, type BankCase, type ResultRow } from '../compare';
import { buildInventory } from '../inventory';
import { ROOT, readJson, writeOut } from '../io';
import { baselineJson, baselineOf, buildMatrix, casesOf, matrixCsv, matrixJson, matrixMarkdown, newCodeGaps, normative, regressions, type Baseline, type Registry, type Source } from '../matrix';
import { selected, settle } from './support';

const rows: ResultRow[] = [];
const known = loadKnown();
const record = (list: ResultRow[]) => { rows.push(...list); return list; };
const WRITE = process.env.CODE_DIFFERENTIAL_WRITE === '1';

describe('steel sheets against the independent reference', () => {
  beforeAll(async () => { await initSolver(); }, 60_000);
  afterAll(() => { uiStore.analysisMode = '3d'; });

  it.each(selected(byCode(loadBank('steel'))))('%s', (code, cases) => {
    const observed = runSteel(code, cases);
    settle(cases, record(cases.flatMap((c) => compare(c, observed.get(c.id) ?? { error: 'the adapter returned nothing for this case' }))), known);
  }, 300_000);
});

describe('reinforced concrete sheets against the independent reference', () => {
  it.each(selected(byCode(loadBank('concrete'))))('%s', (code, cases) => {
    settle(cases, record(cases.flatMap((c) => compare(c, runConcrete(code, c)))), known);
  }, 300_000);
});

describe('generated loads and combinations against the independent reference', () => {
  it.each(selected(byCode(loadBank('loads'))))('%s', (_family, cases) => {
    settle(cases, record(cases.flatMap((c) => compare(c, runLoads(c)))), known);
  }, 300_000);
});

describe('the code a project designs to', () => {
  beforeAll(async () => { await initSolver(); }, 60_000);
  afterAll(() => { uiStore.analysisMode = '3d'; });
  const cases = loadBank('selection');
  const groups = [...new Set(cases.map((c) => c.group))].map((g) => [g, cases.filter((c) => c.group === g)] as [string, BankCase[]]);

  it.each(selected(groups))('%s', (_group, list) => {
    settle(list, record(list.flatMap((c) => compare(c, runSelection(c)))), known);
  });
});

describe('whole routes, from the project to the sheet', () => {
  beforeAll(async () => { await initSolver(); }, 60_000);
  afterAll(() => { uiStore.analysisMode = '3d'; });

  it.each(selected(loadBank('journeys').map((c) => [c.id, c] as [string, BankCase])))('%s', (_id, c) => {
    settle([c], record(compare(c, runJourney(c))), known);
  }, 300_000);
});

describe('every code has its place in the validation registry', () => {
  const inventory = buildInventory();
  const registry = readJson<Registry>('registry.json');
  const sources = readJson<{ sources: Source[] }>('sources.json').sources;
  const banks = Object.fromEntries(AREAS.map((a) => [a, wholeBank(a)])) as Record<string, Bank>;
  const baseline = readJson<Baseline>('baseline.json');
  const byOption = new Map(inventory.options.map((o) => [o.id, o] as const));
  const writeValidation = (matrix: ReturnType<typeof buildMatrix>) => {
    const dir = resolve(ROOT, 'validation');
    mkdirSync(dir, { recursive: true });
    writeFileSync(resolve(dir, 'matrix.json'), matrixJson(matrix));
    writeFileSync(resolve(dir, 'matrix.csv'), matrixCsv(matrix));
    writeFileSync(resolve(dir, 'MATRIX.md'), matrixMarkdown(matrix));
    if (process.env.CODE_DIFFERENTIAL_BASELINE === '1') writeFileSync(resolve(ROOT, 'baseline.json'), baselineJson(baselineOf(matrix, baseline.grandfatheredClaims)));
  };
  const sha256 = (...files: string[]) => { const h = createHash('sha256'); for (const f of [...files].sort()) { h.update(`${f.split('/').pop()}\0`); h.update(readFileSync(f)); h.update('\0'); } return h.digest('hex'); };

  it('lists every option of the catalogue, and nothing else', () => {
    writeOut('inventory.json', inventory);
    const listed = registry.entries.map((e) => e.option);
    expect(inventory.options.map((o) => o.id).filter((id) => !listed.includes(id)), 'options with no entry in testing/code-differential/registry.json').toEqual([]);
    expect(listed.filter((id) => !byOption.has(id)), 'registry entries of options that no longer exist').toEqual([]);
    expect(listed.length).toBe(new Set(listed).size);
  });

  it('lists every sheet code and every design module', () => {
    const banked = (area: string) => new Set(banks[area]!.cases.map((c) => c.code));
    expect(inventory.steelSheets.map((s) => s.id).filter((id) => !banked('steel').has(id)), 'steel sheet codes with no case in the bank').toEqual([]);
    expect(inventory.rcSheets.map((s) => s.id).filter((id) => !banked('concrete').has(id)), 'concrete sheet codes with no case in the bank').toEqual([]);
    expect(inventory.loadFamilies.map((f) => f.id).filter((id) => !banked('loads').has(id)), 'load families with no case in the bank').toEqual([]);
    const design = resolve(process.cwd(), 'src/lib/engine/design');
    const folders = readdirSync(design, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== '__tests__').map((d) => `web/src/lib/engine/design/${d.name}`);
    const paths = registry.modules.map((m) => m.path);
    expect(folders.filter((f) => !paths.includes(f)), 'design modules with no entry in registry.json').toEqual([]);
    for (const m of registry.modules) expect(existsSync(resolve(process.cwd(), '..', m.path)), `${m.path} of module ${m.id}`).toBe(true);
  });

  it('states for each one what the bank proves', () => {
    const wrong: string[] = [];
    for (const entry of registry.entries) {
      const o = byOption.get(entry.option);
      if (!o) continue;
      if (o.state === 'reserved' || o.state === 'unsupported') { if (entry.status !== o.state) wrong.push(`${entry.option}: the catalogue says ${o.state}`); continue; }
      const { cases, offered } = casesOf(entry, o.role, banks, registry.roleChecks);
      const proven = cases.some((c) => normative(c, offered));
      if (proven && entry.status !== 'differential') wrong.push(`${entry.option}: the bank compares it with a reference, so its status is differential`);
      if (!proven && entry.status !== 'experimental') wrong.push(`${entry.option}: no comparison with an independent reference, so its status is experimental`);
      if (entry.status === 'experimental' && !entry.pending) wrong.push(`${entry.option}: an experimental entry says what is pending`);
    }
    expect(wrong).toEqual([]);
  });

  it('lets no option claim validation the bank does not back', () => {
    const claims = inventory.options.filter((o) => o.maturity === 'VALIDATED' || inventory.rcSheets.some((s) => s.id === o.rcSheet && s.maturity === 'validated') || inventory.steelSheets.some((s) => s.id === o.steelSheet && s.validated));
    const unbacked = claims.filter((o) => registry.entries.find((e) => e.option === o.id)?.status !== 'differential').map((o) => o.id);
    expect(unbacked.filter((id) => !baseline.grandfatheredClaims.includes(id)), 'shown as validated in the product with no independent reference here').toEqual([]);
    expect(baseline.grandfatheredClaims.filter((id) => !unbacked.includes(id)), 'no longer need the exemption: take them out of baseline.json').toEqual([]);
  });

  it('traces every expected value to a standard, an edition and a clause', () => {
    const ids = new Set(sources.map((s) => s.id));
    const loose: string[] = [];
    for (const bank of Object.values(banks)) {
      for (const c of bank.cases) {
        if (!c.hypotheses?.length || !c.inputs || !c.code) loose.push(`${c.id}: no hypotheses, inputs or code`);
        for (const e of c.expect) {
          if (!e.clause || !ids.has(e.source)) loose.push(`${c.id} · ${e.quantity}: clause "${e.clause}", source "${e.source}"`);
          if (typeof e.value === 'number' && !(typeof e.tolRel === 'number' && e.tolRel > 0 && e.tolRel <= 0.05)) loose.push(`${c.id} · ${e.quantity}: tolerance ${e.tolRel}`);
        }
      }
    }
    expect(loose).toEqual([]);
    expect(sources.filter((s) => s.access === 'text-read' && s.read.length === 0).map((s) => s.id), 'sources marked as read that name no clause').toEqual([]);
  });

  it('keeps the bank as the reference wrote it', () => {
    const manifest = JSON.parse(readFileSync(resolve(bankDirectory(), 'MANIFEST.json'), 'utf8')) as { reference: string; banks: Record<string, string> };
    for (const area of AREAS) expect(sha256(resolve(bankDirectory(), `${area}.json`)), `bank/${area}.json was edited by hand: run make code-differential.bank`).toBe(manifest.banks[area]);
    if (!process.env.CODE_DIFFERENTIAL_BANK) {
      const dir = resolve(ROOT, 'reference');
      expect(sha256(...readdirSync(dir).filter((f) => f.endsWith('.py')).map((f) => resolve(dir, f))), 'the reference changed and the bank was not rebuilt: run make code-differential.bank').toBe(manifest.reference);
    }
  });

  it('keeps the record of differences by case and by value', () => {
    const cases = new Map(Object.values(banks).flatMap((b) => b.cases.map((c) => [c.id, c] as const)));
    const wrong: string[] = [];
    const ids = known.map((k) => k.id);
    for (const id of ids.filter((x, i) => ids.indexOf(x) !== i)) wrong.push(`${id}: the id is used twice`);
    const seen = new Set<string>();
    for (const k of known) {
      if (!k.note || !k.classification) wrong.push(`${k.id}: no note or no class`);
      if (k.rows.length === 0 && !k.seeded) wrong.push(`${k.id}: covers nothing`);
      for (const r of k.rows) {
        const c = cases.get(r.case);
        const key = `${r.case}|${k.quantity}`;
        if (seen.has(key)) wrong.push(`${k.id}: ${key} is on record twice`);
        seen.add(key);
        if (!c) wrong.push(`${k.id}: ${r.case} is not a case of the bank`);
        else if (c.tier !== 'fast') wrong.push(`${k.id}: ${r.case} is not of the fast tier`);
        else if (!c.expect.some((e) => e.quantity === k.quantity)) wrong.push(`${k.id}: ${r.case} expects no ${k.quantity}`);
        if (r.case.includes('*')) wrong.push(`${k.id}: ${r.case} is a pattern, and a row names one case`);
      }
      if (k.seeded) {
        if (!k.seeded.why) wrong.push(`${k.id}: the seeded pattern does not say why its bounds are what they are`);
        if ((k.seeded.diff === undefined) === (k.seeded.observed === undefined)) wrong.push(`${k.id}: a seeded pattern states bounds on the difference or the one answer it covers`);
        if (k.seeded.diff && !(k.seeded.diff[0] <= k.seeded.diff[1] && k.seeded.diff[0] * k.seeded.diff[1] > 0)) wrong.push(`${k.id}: the bounds ${k.seeded.diff.join(' to ')} must be ordered and on one side of zero`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('does not go backwards from the baseline, and asks a new code for its evidence', () => {
    writeOut('results.json', rows);
    if (narrowed()) return;
    const matrix = buildMatrix(inventory, registry, banks, known, sources, rows);
    if (WRITE) writeValidation(matrix);
    const inForce = readJson<Baseline>('baseline.json');
    expect(regressions(matrix, inForce), 'coverage went backwards against testing/code-differential/baseline.json').toEqual([]);
    const fresh = matrix.codes.filter((c) => !inForce.entries[c.option] && c.validation.status === 'differential');
    expect(fresh.flatMap((c) => newCodeGaps(c).map((gap) => `${c.option}: ${gap}`)), 'a code new to the registry is compared only with all its evidence; otherwise it is experimental').toEqual([]);
    expect(JSON.parse(readFileSync(resolve(ROOT, 'validation/matrix.json'), 'utf8')), 'validation/matrix.json is out of date: run make code-differential.matrix').toEqual(JSON.parse(JSON.stringify(matrix)));
  });
});
