import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from 'svelte/server';
import { publicI18n, setLocale } from '../../../../lib/i18n/store.svelte';
import { publishedLocales } from '../../../../lib/i18n/published';
import { STABILEO_PAPER_PATHS, stabileoPaperPath } from '../../../../lib/research/stabileo-paper-pages';
import { loadResearchDetail } from '../../load-detail';
import { RESEARCH_PAPER_PATHS, RESEARCH_SECTION_PATHS, researchLocales } from '../../locales';
import AutoresearchPipeline from '../AutoresearchPipeline.svelte';
import ClauseCliffExplorer from '../ClauseCliffExplorer.svelte';
import CodeAuditPage from '../CodeAuditPage.svelte';
import CodeFindings from '../CodeFindings.svelte';
import CodeLookup from '../CodeLookup.svelte';
import CommitteeTracker from '../CommitteeTracker.svelte';
import DiscoveriesBoard from '../DiscoveriesBoard.svelte';
import DiscoveryFeed from '../DiscoveryFeed.svelte';
import GlobalComparisonCharts from '../GlobalComparisonCharts.svelte';
import HelpByRole from '../HelpByRole.svelte';
import HeroCheckSheet from '../HeroCheckSheet.svelte';
import JoinAutoresearch from '../JoinAutoresearch.svelte';
import MechanicsShowcase from '../MechanicsShowcase.svelte';
import OpenProvingBoard from '../OpenProvingBoard.svelte';
import ProverLeaderboard from '../ProverLeaderboard.svelte';
import SoftwareChecks from '../SoftwareChecks.svelte';
import TitleBlockPipeline from '../TitleBlockPipeline.svelte';
import TopCliffsStrip from '../TopCliffsStrip.svelte';
import WorldCodeMap from '../WorldCodeMap.svelte';
import LeanBlueprint from '../LeanBlueprint.svelte';
import ProgressChart from '../ProgressChart.svelte';
import { ENGINEER_STRINGS } from '../engineer-copy';
import {
  loadPublicAutoresearch,
  parsePublicSummary,
  resetPublicAutoresearchCache,
  submitAutoresearchReport,
} from '../live-status';
import {
  CERTIFY_MATRIX,
  CODE_BROWSER_TABS,
  CODE_DIRECTORY,
  DERIVED_COUNTS,
  DISCOVERIES,
  DISCOVERY_FILTERS,
  ENGINEER_OP_PREVIEW,
  EVIDENCE_TIERS,
  OP09_MILESTONE,
  QUICK_PICK_IDS,
  ROLE_TABS,
  TOP_CLIFFS,
  buildPrefilledIssueUrl,
  formatEngineerReport,
  searchCodeDirectory,
} from '../engineer-data';
import { AGENT_VERIFY_CLI, AUTORESEARCH_URL, LEAN_GATE, LEDGERS, OPEN_THEOREMS, PROVER_LOOP_PAID_CLI, PROVER_LOOP_PREVIEW_CLI, QUICKSTART, SOLVER_GATES } from '../autoresearch';
import { LAB_STRINGS } from '../lab-copy';
import { CERTIFY, FINDING_SOURCES, IMPORTS, LIBRARIES, RELEASES, RELEASE_NOTES, steps, type LibraryId } from '../progress';
import { BETA_RANGE, RELIABILITY, RELIABILITY_THEOREMS, SEISMIC_GAP, SEISMIC_TABLE, SHARES, SHEAR_TABLE, rank, rankedRows, type ChartTab, type Share } from '../charts';
import { GROUPS, SCENARIOS, column, girder, grid, partitions, scenario, shear, snap, zoneFloors, type ScenarioId } from '../cliffs';
import { EXPLORER_STRINGS } from '../copy-explorer';
import {
  AUDITED_CODES,
  AXIOM_VIOLATIONS,
  CODES,
  CODE_AUDIT_PATH,
  CROSS_CODE,
  DOSSIERS,
  FINDINGS,
  HUB,
  LEAN_ROOT,
  LEAN_TREE,
  OPENSEES_ISSUE_URL,
  OPENSEES_REPORT,
  REGIONS,
  REPRODUCE,
  STATS,
  SURVEY_CONTROLS,
  codeGroups,
  filterFindings,
  type Region,
  type Theorem,
} from '../data';
import { HUB_STRINGS } from '../hub-copy';
import {
  ADDING_A_CODE,
  BOARD_TABS,
  CODE_QUEUE,
  FEED,
  FEED_FILTERS,
  LAKE_VERIFY,
  MAP_COUNTRIES,
  OPEN_PROBLEMS,
  OPEN_PROBLEMS_URL,
  OPEN_PROBLEM_COUNT,
  PROVER_LOOP_URL,
  REGION_DOSSIERS,
  SOLVER_TARGETS,
  STAGES,
  TRACKS,
  VERIFIED_BASELINE,
  openProblemUrl,
  reportClauseUrl,
  toggleRegion,
  type BoardTab,
  type DifficultyFilter,
  type FeedFilter,
} from '../hub';
import { AUDIT_LOCALES, AUDIT_STRINGS, fill, type AuditLocale } from '../i18n';
import { codeAuditHead } from '../meta';
import { sectionMeta } from '../../meta';
import { ORGANIZATION_ID, PUBLISHER } from '../../../../lib/page-meta';

const original = publicI18n.locale;
afterEach(() => setLocale(original));

const ROOT = fileURLToPath(new URL('../../../../../../', import.meta.url));
const CODES_DIR = fileURLToPath(new URL('../', import.meta.url));
const ERRATA = 'https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/';
const LEAN_DIRS = {
  CodeContradictions: [join(ROOT, 'lean', 'CodeContradictions'), join(ROOT, 'research', 'papers', 'CodeContradictions')].find((dir) => existsSync(dir))!,
  BuildingCodes: [join(ROOT, 'lean', 'BuildingCodes'), join(ROOT, 'research', 'papers', 'building-codes', 'formal', 'lean', 'BuildingCodes')].find((dir) => existsSync(dir))!,
};
const errataDir = join(ROOT, 'research', 'papers', 'docs', 'errata');
const openProblems = readFileSync([join(ROOT, 'lean', 'structlean', 'OPEN_PROBLEMS.md'), join(ROOT, 'research', 'papers', 'structlean', 'OPEN_PROBLEMS.md')].find((p) => existsSync(p))!, 'utf8');

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const digits = (text: string) => (text.match(/\d+/g) ?? []).sort();
const hrefs = (body: string) => [...body.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
const attrs = (body: string, name: string) => [...body.matchAll(new RegExp(`${name}="([^"]+)"`, 'g'))].map((m) => m[1]);
const leaves = (value: unknown, at = ''): [string, string][] =>
  typeof value === 'string' ? [[at, value]] : value && typeof value === 'object' ? Object.entries(value).flatMap(([k, v]) => leaves(v, `${at}.${k}`)) : [];
const shape = (value: unknown): unknown => (value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, Array.isArray(v) ? v.length : shape(v)])) : typeof value);

const show = (component: unknown, props: Record<string, unknown> = {}, locale: AuditLocale = 'en') => {
  setLocale(locale);
  return render(component as typeof CodeAuditPage, { props }).body;
};
const page = (locale: AuditLocale, props: Record<string, unknown> = {}) => show(CodeAuditPage, props, locale);
const explorer = (scenarioId: ScenarioId, value?: number, locale: AuditLocale = 'en') => show(ClauseCliffExplorer, { scenarioId, value }, locale);
const state = (body: string) => body.match(/data-testid="ce-state"[^>]*>([^<]*)</)?.[1];
const readout = (body: string) => [...(body.match(/data-testid="ce-readout"[\s\S]*?<\/dl>/)?.[0] ?? '').matchAll(/<dd[^>]*>([^<]*)<\/dd>/g)].map((m) => m[1]);
const shownFindings = (body: string) => [...new Set(attrs(body, 'data-finding'))];
const pressed = (body: string, attr: string) =>
  [...body.matchAll(/<(?:button|path)\b[^>]*>/g)].filter((m) => m[0].includes('aria-pressed="true"')).flatMap((m) => m[0].match(new RegExp(`${attr}="([^"]+)"`))?.slice(1) ?? []);
const litRegions = (body: string) => [...body.matchAll(/<path\b[^>]*>/g)].filter((m) => /\bwm-on\b/.test(m[0])).flatMap((m) => m[0].match(/data-map-region="([^"]+)"/)?.slice(1) ?? []);
const cardOf = (body: string, id: string) => {
  const start = body.indexOf(`data-finding="${id}"`);
  const next = body.indexOf('data-finding="', start + 1);
  return body.slice(start, next < 0 ? undefined : next);
};

const allTheorems: Theorem[] = [
  ...FINDINGS.flatMap((f) => f.theorems),
  ...SCENARIOS.flatMap((s) => s.theorems),
  ...Object.values(REGION_DOSSIERS).flatMap((r) => r.theorems),
  ...SURVEY_CONTROLS.flatMap((c) => (c.theorem ? [c.theorem] : [])),
  ...AXIOM_VIOLATIONS,
  ...RELIABILITY_THEOREMS,
];

describe('route', () => {
  it('is published in English, Spanish and Portuguese, lazily loaded, and kept out of the gallery’s paper list', async () => {
    expect(RESEARCH_SECTION_PATHS).toEqual([CODE_AUDIT_PATH]);
    expect(RESEARCH_PAPER_PATHS).not.toContain(CODE_AUDIT_PATH);
    expect(researchLocales(CODE_AUDIT_PATH)).toEqual(['en', 'es', 'pt']);
    expect(publishedLocales(CODE_AUDIT_PATH)).toEqual(['en', 'es', 'pt']);
    expect(await loadResearchDetail(`${CODE_AUDIT_PATH}/`)).toBe(CodeAuditPage);
  });

  it.each(AUDIT_LOCALES)('states a %s head with its own canonical URL and a breadcrumb that ends at the page', (locale) => {
    const head = codeAuditHead(locale, { research: 'Research', researchTitle: 'Research in structural engineering' });
    const url = `https://stabileo.com/${locale}/autoresearch/`;
    expect(head.path).toBe(CODE_AUDIT_PATH);
    expect(head.title).toMatch(/ — Stabileo Research$/);
    expect(head.title.length).toBeLessThanOrEqual(120);
    expect(head.description.length).toBeGreaterThanOrEqual(90);
    expect(head.description.length).toBeLessThanOrEqual(300);
    const [article, crumbs] = head.graph as { '@id'?: string; inLanguage?: string; itemListElement?: { item: string }[] }[];
    expect(article['@id']).toBe(`${url}#article`);
    expect(article.inLanguage).toBe(locale);
    expect(crumbs.itemListElement!.map((i) => i.item)).toEqual([`https://stabileo.com/${locale}/`, `https://stabileo.com/${locale}/research/`, url]);
    const meta = sectionMeta(head, locale);
    expect(meta.written).toEqual(['en', 'es', 'pt']);
    expect(meta.locale).toBe(locale);
    expect(meta.graph[0]).toMatchObject({ '@id': `${url}#article`, author: { '@id': ORGANIZATION_ID }, publisher: PUBLISHER });
    expect(meta.graph[1]).not.toHaveProperty('publisher');
  });

  it('sets every SVG text size in the new charts at 12 px or more', () => {
    for (const file of ['ProgressChart.svelte', 'LeanBlueprint.svelte', 'AutoresearchPipeline.svelte']) {
      const sizes = [...readFileSync(join(CODES_DIR, file), 'utf8').matchAll(/font(?:-size)?:[^;]*?(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
      expect(sizes.length, file).toBeGreaterThan(0);
      for (const size of sizes) expect(size, file).toBeGreaterThanOrEqual(12);
    }
  });

  it('keeps page-meta, the head component and raw colors out of the lazily loaded codes chunk', () => {
    const files = readdirSync(CODES_DIR).filter((f) => /\.(ts|svelte)$/.test(f));
    expect(files).toEqual(expect.arrayContaining(['WorldCodeMap.svelte', 'GlobalComparisonCharts.svelte', 'AutoresearchPipeline.svelte', 'OpenProvingBoard.svelte', 'DiscoveryFeed.svelte', 'ClauseCliffExplorer.svelte', 'ProverLeaderboard.svelte', 'JoinAutoresearch.svelte', 'CodeAuditPage.svelte']));
    for (const file of files) {
      const source = readFileSync(join(CODES_DIR, file), 'utf8');
      expect(source, file).not.toMatch(/page-meta|head\.svelte/);
      if (file.endsWith('.svelte')) expect(source.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/g), file).toBeNull();
    }
  });
});

describe('copy', () => {
  it('has the same keys in every locale', () => {
    for (const locale of AUDIT_LOCALES) {
      expect(shape(AUDIT_STRINGS[locale]), locale).toEqual(shape(AUDIT_STRINGS.en));
      expect(shape(HUB_STRINGS[locale]), locale).toEqual(shape(HUB_STRINGS.en));
      expect(shape(EXPLORER_STRINGS[locale]), locale).toEqual(shape(EXPLORER_STRINGS.en));
      expect(shape(LAB_STRINGS[locale]), locale).toEqual(shape(LAB_STRINGS.en));
      expect(shape(ENGINEER_STRINGS[locale]), locale).toEqual(shape(ENGINEER_STRINGS.en));
    }
    expect(Object.keys(AUDIT_STRINGS.en.findings).sort()).toEqual(FINDINGS.map((f) => f.id).sort());
    expect(Object.keys(HUB_STRINGS.en.feed.items).sort()).toEqual(FEED.map((f) => f.id).sort());
    expect(Object.keys(HUB_STRINGS.en.board.problems.items).sort()).toEqual(OPEN_PROBLEMS.map((p) => p.id).sort());
    expect(Object.keys(HUB_STRINGS.en.charts.reliability.countries).sort()).toEqual(RELIABILITY.map((r) => r.id).sort());
    expect(Object.keys(HUB_STRINGS.en.map.countries).sort()).toEqual(MAP_COUNTRIES.map((c) => c.id).sort());
    expect(Object.keys(EXPLORER_STRINGS.en.scenarios).sort()).toEqual(SCENARIOS.map((s) => s.id).sort());
  });

  it.each(['es', 'pt'] as const)('translates every finding, card, hub and explorer string into %s with the same numbers', (locale) => {
    for (const f of FINDINGS) {
      const en = AUDIT_STRINGS.en.findings[f.id];
      const copy = AUDIT_STRINGS[locale].findings[f.id];
      for (const key of ['clause', 'magnitude', 'what', 'fix'] as const) {
        expect(copy[key].trim(), `${f.id}.${key}`).not.toBe('');
        expect(digits(copy[key]), `${locale} ${f.id}.${key}: ${copy[key]}`).toEqual(digits(en[key]));
      }
      expect(copy.what).not.toBe(en.what);
      expect(copy.fix).not.toBe(en.fix);
    }
    for (const card of CROSS_CODE) {
      const en = AUDIT_STRINGS.en.cross.cards[card.id];
      const copy = AUDIT_STRINGS[locale].cross.cards[card.id];
      expect(digits(copy.text), card.id).toEqual(digits(en.text));
      expect(digits(copy.value), card.id).toEqual(digits(en.value));
      expect(copy.text).not.toBe(en.text);
    }
    for (const [strings, name] of [
      [HUB_STRINGS, 'hub'],
      [EXPLORER_STRINGS, 'explorer'],
      [LAB_STRINGS, 'lab'],
      [ENGINEER_STRINGS, 'engineer'],
    ] as const) {
      const en = new Map(leaves(strings.en));
      for (const [key, text] of leaves(strings[locale])) {
        if (en.get(key) !== '') expect(text.trim(), `${name}${key}`).not.toBe('');
        expect(digits(text), `${locale} ${name}${key}: ${text}`).toEqual(digits(en.get(key)!));
        if ((en.get(key)!.match(/\b[a-z]{3,}\b/g) ?? []).length >= 5) expect(text, `${locale} ${name}${key}`).not.toBe(en.get(key));
      }
    }
    expect(AUDIT_STRINGS[locale].title).toBe('Autoresearch');
    expect(AUDIT_STRINGS[locale].lead).not.toBe(AUDIT_STRINGS.en.lead);
  });

  it('states the hub totals and keeps the codecheck totals consistent with the audited codes', () => {
    expect(AUDIT_STRINGS.en.title).toBe('Autoresearch');
    expect(AUDIT_STRINGS.en.engineer.items.proof.text).toContain('Z3');
    expect(AUDIT_STRINGS.en.engineer.items.proof.text).toContain('Lean 4');
    expect(STATS).toMatchObject({ codes: 7, checks: 248, findings: 57, proofs: 61, autoProofs: 46, handProofs: 15, dossiers: 4 });
    expect(STATS.autoProofs + STATS.handProofs).toBe(STATS.proofs);
    expect(HUB).toMatchObject({ mapped: 69, edges: 70, deep: 7, libraries: 19, declarations: 1723, sorry: 0, findings: 57, axioms: 12, dossiers: 4, upstream: 1 });
    expect(AUDITED_CODES).toHaveLength(HUB.deep);
    expect(AUDITED_CODES).toHaveLength(STATS.codes);
    expect(AUDITED_CODES.reduce((n, c) => n + c.codecheck!.contradictions, 0)).toBe(HUB.findings);
    expect(AUDITED_CODES.reduce((n, c) => n + c.codecheck!.autoProofs, 0)).toBe(STATS.autoProofs);
    expect(AUDITED_CODES.reduce((n, c) => n + c.codecheck!.handProofs, 0)).toBe(STATS.handProofs);
    expect(new Set(AUDITED_CODES.map((c) => c.dossier)).size).toBe(HUB.dossiers);
    expect(AXIOM_VIOLATIONS).toHaveLength(HUB.axioms);
    expect(new Set(AXIOM_VIOLATIONS.map((t) => t.name)).size).toBe(HUB.axioms);
  });
});

describe('page', () => {
  it.each(AUDIT_LOCALES)('renders the six practicing-engineer sections, collapsible Proof Lab and footer in %s with no raw template', (locale) => {
    const t = AUDIT_STRINGS[locale];
    const h = HUB_STRINGS[locale];
    const e = ENGINEER_STRINGS[locale];
    const body = page(locale);
    expect(body).toContain('<h1');
    expect(body).toContain(escape(e.hero.h1));
    expect(body).toContain(escape(e.hero.lead));
    expect(body).toContain(escape(t.designNote));
    expect(attrs(body, 'data-band')).toEqual(['intro', 'discoveries', 'mechanics', 'software', 'codes', 'method', 'help', 'proofs', 'reproduce']);
    const ids = attrs(body, 'id');
    const order = ['discoveries', 'mechanics', 'software', 'check-your-code', 'explorer', 'findings', 'map', 'charts', 'studies', 'how-we-check', 'join', 'proofs', 'leaderboard', 'open-problems', 'blueprint', 'progress', 'timeline', 'reproduce'].map((id) => ids.indexOf(id));
    expect(order.every((i, k) => i >= 0 && (k === 0 || i > order[k - 1]))).toBe(true);
    const nav = body.match(/data-testid="ca-nav"[\s\S]*?<\/nav>/)![0];
    expect(hrefs(nav)).toEqual(['#discoveries', '#mechanics', '#software', '#check-your-code', '#how-we-check', '#join']);
    expect(body).toContain('id="recent"');
    expect(body).toContain('data-testid="hero-check-sheet"');
    expect(body).toContain('data-testid="discoveries-board"');
    expect(body).toContain('data-testid="code-lookup"');
    expect(body).toContain('data-testid="top-cliffs-strip"');
    expect(body).toContain('data-testid="printed-vs-corrected"');
    expect(body).toContain('data-testid="software-checks"');
    expect(body).toContain('data-testid="title-block-pipeline"');
    expect(body).toContain('data-testid="ai-hallucination-contrast"');
    expect(body).toContain('data-testid="mechanics-showcase"');
    expect(body).toContain('data-testid="op09-milestone"');
    expect(body).toContain('data-testid="help-by-role"');
    expect(body).toContain('data-testid="proof-lab"');
    const strip = body.match(/data-testid="ca-stats"[\s\S]*?<\/dl>/)![0];
    expect(attrs(strip, 'data-stat')).toEqual(['mechanics', 'ai', 'software', 'codes']);
    for (const value of [(1723).toLocaleString(locale), '1', '298', '61']) expect(strip).toMatch(new RegExp(`<dd[^>]*>${value}</dd>`));
    expect(attrs(body, 'data-code-tab')).toEqual([...CODE_BROWSER_TABS]);
    expect(attrs(body, 'data-top-cliff')).toEqual(TOP_CLIFFS.map((c) => c.id));
    expect(attrs(body, 'data-role-tab')).toEqual([...ROLE_TABS]);
    expect(body).toContain(escape(t.audit.heading));
    for (const code of CODES) expect(body).toContain(`data-code="${code.id}"`);
    expect(shownFindings(body).sort()).toEqual(FINDINGS.map((f) => f.id).sort());
    for (const f of FINDINGS) expect(body).toContain(escape(t.findings[f.id].magnitude));
    expect(attrs(body, 'data-country')).toHaveLength(MAP_COUNTRIES.length);
    expect(attrs(body, 'data-stage')).toEqual([...STAGES]);
    expect(attrs(body, 'data-board-tab')).toEqual([...BOARD_TABS]);
    expect(body).toMatch(/aria-selected="true"[^>]*data-board-tab="theorems"/);
    expect(attrs(body, 'data-problem')).toHaveLength(OPEN_PROBLEM_COUNT);
    expect(attrs(body, 'data-baseline')).toEqual(VERIFIED_BASELINE.map((b) => b.id));
    expect(attrs(body, 'data-ledger')).toEqual(LEDGERS.map((l) => l.id));
    expect(body).toContain(escape(h.bands.leaderboard.intro));
    expect(body).not.toMatch(/\{[a-z]+\}/);
  });

  it.each(AUDIT_LOCALES)('keeps file names out of visible %s prose and drops the slogans', (locale) => {
    const visible = page(locale).replace(/<pre[\s\S]*?<\/pre>/g, '').replace(/<code[^>]*>[^<]*<\/code>/g, '').replace(/<[^>]+>/g, ' ');
    expect(visible).not.toMatch(/\b[\w/-]+\.(md|json|lean)\b/);
    for (const phrase of ['Research, not a design tool', 'would not deserve trust', 'untrusted proposer', 'three queues', '60 seconds', 'Prose is not a result', 'Nothing else counts', 'STATEMENT READY'])
      expect(visible).not.toContain(phrase);
  });

  it('marks every finding with its tier, scope, source and at least one Lean link or an editorial note', () => {
    const body = page('en');
    const t = AUDIT_STRINGS.en.audit;
    for (const f of FINDINGS) {
      const card = cardOf(body, f.id);
      expect(card, f.id).toContain(`data-scope="${f.scope}"`);
      expect(card, f.id).toContain(`data-source="${f.source}"`);
      expect(card, f.id).toContain(escape(`${t.scopes[f.scope]} · ${t.sources[f.source]}`));
      expect(card, f.id).toContain(escape(t.badges[f.observation ? 'observation' : f.mitigated ? 'mitigated' : f.tier === 1 ? 'tier1' : 'tier2']));
      if (f.theorems.length) for (const th of f.theorems) expect(card, f.id).toContain(`href="${LEAN_TREE}/${th.lib}/${th.file}"`);
      else expect(card, f.id).toContain(escape(t.noTheorem));
    }
    expect(FINDINGS.filter((f) => f.source === 'paper').map((f) => f.id)).toEqual(['aci-017', 'aci14-phi', 'asce-partition', 'asce-snow', 'partition-cutoff', 'nse-wind', 'tbdy-torsion', 'sp20-step', 'gb-step']);
    expect(FINDINGS.filter((f) => f.observation).map((f) => f.id)).toEqual(['aci-017']);
    const note = cardOf(body, 'aci-017');
    expect(note).toContain('data-pill="observation"');
    expect(note).not.toContain('data-pill="defect"');
    expect(note).not.toContain(escape(t.badges.tier1));
  });

  it.each([
    ['americas', ['aci318', 'aisc360', 'asce7', 'partitions6', 'nse']],
    ['europe', ['partitions6', 'ec3', 'ec8']],
    ['asia', ['partitions6', 'tbdy', 'sp20', 'gb55001']],
    ['argentina', ['partitions6', 'cirsoc301', 'cirsoc201', 'cirsoc103']],
  ] as [Region, string[]][])('filters the table, the map and its dossier callout to %s together', (region, codes) => {
    const body = page('en', { region });
    expect(attrs(body, 'data-code')).toEqual(codes);
    const expected = filterFindings(region, 'all').map((f) => f.id);
    expect(shownFindings(body).sort()).toEqual(expected.sort());
    expect(body).toContain(`${expected.length} findings shown`);
    expect(pressed(body, 'data-filter-region')).toEqual([region]);
    expect(pressed(body, 'data-region-button')).toEqual([region]);
    expect(litRegions(body)).toEqual(region === 'asia' ? [] : [region]);
    expect(body).toContain(`data-callout="${region}"`);
    expect(body).toContain(escape(HUB_STRINGS.en.map.regions[region].title));
    for (const th of REGION_DOSSIERS[region].theorems) expect(body).toContain(`href="${LEAN_TREE}/${th.lib}/${th.file}"`);
  });

  it('selects a region from the map, toggles it off on a second click, and keeps every region reachable', () => {
    expect(toggleRegion('all', 'asia')).toBe('asia');
    expect(toggleRegion('asia', 'asia')).toBe('all');
    expect(toggleRegion('asia', 'europe')).toBe('europe');
    for (const region of REGIONS) expect(MAP_COUNTRIES.some((c) => c.region === region && c.state === 'deep') || region === 'asia').toBe(true);
    const all = show(WorldCodeMap);
    expect(all).not.toContain('data-callout');
    expect(attrs(all, 'data-map-region').sort()).toEqual(['americas', 'argentina', 'europe']);
    expect(attrs(all, 'data-region-button')).toEqual(['all', ...REGIONS]);
    expect(new Set(attrs(all, 'data-state'))).toEqual(new Set(['deep', 'mapped', 'queued']));
    const svg = all.match(/<svg class="wm-svg[\s\S]*?<\/svg>/)![0];
    expect(svg).toMatch(/^<svg[^>]*aria-hidden="true"/);
    expect(svg).not.toMatch(/role="button"|tabindex=|onclick/);
    expect(all.match(/data-region-button=/g)).toHaveLength(REGIONS.length + 1);
    const asia = show(WorldCodeMap, { region: 'asia' }, 'pt');
    expect(asia).toContain(escape(HUB_STRINGS.pt.map.noDossier));
    expect(show(WorldCodeMap, { region: 'argentina' })).toContain(`href="${ERRATA}${DOSSIERS.inti.file}"`);
  });

  it('lists the shear cliff under ACI 318 and CIRSOC 201, and the partition cut-off in every region', () => {
    expect(filterFindings('argentina', 'all').map((f) => f.id)).toContain('aci-shear');
    expect(filterFindings('americas', 'all').map((f) => f.id)).toContain('aci-shear');
    expect(codeGroups('argentina', 'all').find((g) => g.code.id === 'cirsoc201')!.findings.map((f) => f.id)).toEqual(['aci-shear', 'aci-017', 'c201-wall']);
    expect(page('en', { region: 'argentina' })).toContain('Shared with ACI 318-19 / 318-25');
    for (const region of REGIONS) expect(filterFindings(region, 'all').map((f) => f.id)).toContain('partition-cutoff');
  });

  it.each([1, 2] as const)('filters to Tier %s', (tier) => {
    const shown = shownFindings(page('en', { tier }));
    expect(shown.sort()).toEqual(FINDINGS.filter((f) => f.tier === tier && !f.observation).map((f) => f.id).sort());
    expect(page('en', { tier, region: 'europe' })).not.toContain('data-code="cirsoc301"');
  });

  it('shows the mitigated badge only where a newer edition of the same code closed the gap', () => {
    expect(FINDINGS.filter((f) => f.mitigated).map((f) => f.id)).toEqual(['aci14-phi', 'ec3-42e', 'ec3-class23']);
    expect(page('en', { region: 'europe' }).match(/Mitigated in newer edition/g)).toHaveLength(2);
    expect(page('en', { region: 'americas' }).match(/Mitigated in newer edition/g)).toHaveLength(1);
  });

  it('shows codecheck totals only for the seven audited codes, and the survey controls with their theorems', () => {
    const body = page('en');
    for (const code of CODES) {
      const head = body.match(new RegExp(`data-code="${code.id}"[\\s\\S]*?</header>`))![0];
      if (code.codecheck) expect(head, code.id).toContain(`${code.codecheck.contradictions} contradictions`);
      else expect(head, code.id).toContain(AUDIT_STRINGS.en.audit.survey);
      if (code.dossier) expect(head).toContain(`href="${ERRATA}${DOSSIERS[code.dossier].file}"`);
    }
    expect(attrs(body, 'data-control')).toEqual(['F4', 'F5.2', 'F6.2', 'F9.3', 'G2.1', 'H1.1', 'tcvn', 'en1991-3', 'en1992', 'aci19']);
    for (const c of SURVEY_CONTROLS) if (c.theorem) expect(body).toMatch(new RegExp(`<code[^>]*>${c.theorem.name}</code>`));
  });
});

describe('links', () => {
  const body = page('en');
  const links = hrefs(body);

  it('points every Lean 4 link at lean/CodeContradictions or lean/BuildingCodes on main', () => {
    const lean = links.filter((h) => h.includes('/tree/main/lean/'));
    expect(lean.length).toBeGreaterThan(FINDINGS.length);
    for (const href of lean) expect(href, href).toMatch(/^https:\/\/github\.com\/lambdaclass\/stabileo\/tree\/main\/lean\/(CodeContradictions|BuildingCodes)\b/);
    expect(LEAN_ROOT).toBe(`${LEAN_TREE}/CodeContradictions`);
    expect(links.filter((h) => h.includes('/research/papers/CodeContradictions') || h.includes('formal/lean'))).toEqual([]);
    for (const s of SCENARIOS) for (const th of s.theorems) expect(explorer(s.id)).toContain(`href="${LEAN_TREE}/${th.lib}/${th.file}"`);
  });

  it('names theorems and modules that exist in both Lean libraries', () => {
    for (const { name, file, lib } of allTheorems) {
      const source = readFileSync(join(LEAN_DIRS[lib], file), 'utf8');
      const short = name.split('.').at(-1)!;
      const namespace = name.split('.').slice(0, -1).join('.');
      expect(source, name).toMatch(new RegExp(`^theorem ${short}\\b`, 'm'));
      if (namespace) expect(source, name).toContain(`namespace ${namespace}`);
    }
    for (const code of CODES) expect(existsSync(join(LEAN_DIRS[code.module.lib], code.module.file)), code.module.file).toBe(true);
    const cc = allTheorems.filter((t) => t.lib === 'CodeContradictions');
    const files = [...new Set([...cc.map((t) => t.file), ...AUDITED_CODES.map((c) => c.module.file), 'Cirsoc301.lean'])];
    const count = files.reduce((n, file) => n + (readFileSync(join(LEAN_DIRS.CodeContradictions, file), 'utf8').match(/^theorem /gm) ?? []).length, 0);
    expect(count).toBe(STATS.proofs);
  });

  it('points every committee dossier and the OpenSees report at research/papers/docs/errata on main (and BASE-02 at its pinned commit), and each one exists', () => {
    const dossiers = links.filter((h) => h.includes('/docs/errata/'));
    const base02 = VERIFIED_BASELINE.find((row) => row.code === 'BASE-02')!;
    expect(new Set(dossiers)).toEqual(
      new Set([...Object.values(DOSSIERS).map((d) => `${ERRATA}${d.file}`), `${ERRATA}${OPENSEES_REPORT}`, base02.href]),
    );
    expect(base02.href).toMatch(/\/blob\/[0-9a-f]{40}\/research\/papers\/docs\/errata\/OPENSEES-3\.8\.0-IMKBilin-rollback-bug-report\.md$/);
    for (const file of [...Object.values(DOSSIERS).map((d) => d.file), OPENSEES_REPORT]) expect(existsSync(join(errataDir, file)), file).toBe(true);
  });

  it.each(AUDIT_LOCALES)('links every cross-code paper and the feed’s paper to published Stabileo paper pages in %s', (locale) => {
    const localized = page(locale);
    for (const card of CROSS_CODE) {
      for (const number of card.papers) {
        const path = stabileoPaperPath(number);
        expect(STABILEO_PAPER_PATHS, number).toContain(path);
        expect(localized).toContain(`href="/${locale}${path}/"`);
      }
    }
    for (const entry of FEED.filter((e) => e.link.internal)) {
      expect(STABILEO_PAPER_PATHS).toContain(entry.link.href);
      expect(localized).toContain(`href="/${locale}${entry.link.href}/"`);
    }
    expect(localized).toContain(`href="/${locale}/research/#stabileo-research"`);
  });
});

describe('clause explorer', () => {
  it('orders six code families globally first and reproduces each witness at its starting position', () => {
    expect(GROUPS.map((g) => g.id)).toEqual(['aci', 'asce', 'ec3', 'tbdy', 'eurasia', 'argentina']);
    expect(GROUPS.flatMap((g) => g.scenarios).sort()).toEqual(SCENARIOS.map((s) => s.id).sort());
    for (const g of GROUPS) {
      for (const id of g.scenarios) {
        const body = explorer(id);
        expect(body).toContain(`data-scenario="${id}"`);
        expect(pressed(body, 'data-group-tab')).toEqual([g.id]);
        expect(attrs(body, 'data-group-tab')).toHaveLength(6);
        expect(attrs(body, 'data-variant')).toEqual(g.scenarios.length > 1 ? [...g.scenarios] : []);
        if (g.scenarios.length > 1) expect(pressed(body, 'data-variant')).toEqual([id]);
        expect(body).toContain('type="range"');
      }
    }
    expect(readout(explorer('shear'))).toEqual(['37.32 MPa', '620.9 kN (−51.8% vs. f′c,crit)', '808.9 kN (−37.2% vs. f′c,crit)']);
    expect(readout(explorer('partition'))).toEqual(['4.00 kN/m²', '−11.5%', '4.00 kN/m²', '4.60 kN/m²']);
    expect(readout(explorer('snow'))).toEqual(['0.70 kN/m²', '−30.0%', '1.00 kN/m²']);
    expect(readout(explorer('torsion'))).toEqual(['1.00', '5.0%', '−64.0%']);
    expect(readout(explorer('factors'))).toEqual(['2.52 kPa (γf = 1.2)', '3.15 kPa (γQ = 1.5)', '2.73 kPa (γf = 1.3)']);
    expect(readout(explorer('zones'))).toEqual(['0.0495', '0.0343 (−30.7% vs. Zone 2)', '0.0480 (−3.0% vs. Zone 2)', '0.0578']);
    expect(readout(explorer('column'))).toEqual(['0.363', '0.642', '1.034', 'FAIL']);
    expect(readout(explorer('column', 3.6))).toEqual(['0.725', '0.664', '0.994', 'PASS']);
  });

  it('exempts ASCE 7-22 partitions at or above 3.83 kN/m², as §4.3.2 reads', () => {
    expect(partitions.asce(3.83)).toBe(3.83);
    expect(partitions.asce(3.82)).toBeCloseTo(4.54, 10);
    const p = EXPLORER_STRINGS.en.scenarios.partition.states;
    expect(state(explorer('partition', 3.83))).toBe(p.drop);
    expect(readout(explorer('partition', 3.83))[0]).toBe('3.83 kN/m²');
    expect(state(explorer('partition', 3.82))).toBe(p.below);
  });

  it('computes the Eurocode 3 lateral-torsional slenderness continuously, with PASS only when both equations pass', () => {
    const s = scenario('column');
    const xs = grid(s);
    for (let i = 1; i < xs.length; i++) expect(Math.abs(column.chiLT(xs[i]) - column.chiLT(xs[i - 1])), String(xs[i])).toBeLessThan(0.002);
    expect(column.lambdaLT(1.8)).toBeCloseTo(0.216, 6);
    expect(column.lambdaLT(3.6)).toBeCloseTo(0.404, 6);
    expect(column.chiLT(3.5)).toBe(1);
    expect(column.chiLT(3.6)).toBeCloseTo(0.998453, 5);
    for (const x of xs) expect(column.passes(x)).toBe(column.u661(x) <= 1 && column.u662(x) <= 1);
    const t = EXPLORER_STRINGS.en.scenarios.column.states;
    expect(state(explorer('column', 1.8))).toBe(escape(t.fail));
    expect(state(explorer('column', 3.6))).toBe(escape(t.pass));
    expect(s.breakpoints()[1]).toBeCloseTo(1.8 + ((0.4 - 0.216) * 1.8) / (0.404 - 0.216), 6);
  });

  it('drops the ACI 318-19 shear strength as f′c crosses f′c,crit, and the ACI 318-25 floor softens it', () => {
    const crit = shear.fcCrit();
    expect(crit).toBeCloseTo(37.32, 2);
    expect(shear.vn19(crit - 1e-6) / shear.vn19(crit + 1e-6)).toBeGreaterThan(1.9);
    expect(1 - shear.vn25(crit + 1e-6) / shear.atCrit()).toBeCloseTo(0.375, 2);
    const t = EXPLORER_STRINGS.en.scenarios.shear.states;
    expect(state(explorer('shear', 37))).toBe(escape(t.below));
    expect(state(explorer('shear', 38))).toBe(escape(t.above));
  });

  it('walks ASCE 7-22 partitions and snow across their cut-offs, with the tapers never below', () => {
    const p = EXPLORER_STRINGS.en.scenarios.partition.states;
    expect(state(explorer('partition', 3.8))).toBe(p.below);
    expect(state(explorer('partition', 3.84))).toBe(p.drop);
    expect(readout(explorer('partition', 3.84))[1]).toBe('−15.0%');
    expect(EXPLORER_STRINGS.en.scenarios.snow.code).toContain('§7.3.3');
    expect(EXPLORER_STRINGS.en.scenarios.snow.code).toContain('§7.4');
    for (const locale of AUDIT_LOCALES) expect(JSON.stringify([AUDIT_STRINGS[locale], EXPLORER_STRINGS[locale], HUB_STRINGS[locale]])).not.toContain('7.3.4\u2013');
    expect(state(explorer('partition', 4.6))).toBe(p.recovered);
    const s = EXPLORER_STRINGS.en.scenarios.snow.states;
    expect(state(explorer('snow', 14.9))).toBe(s.low);
    expect(state(explorer('snow', 15))).toBe(s.cliff);
    const marks = explorer('partition').match(/class="ex-grid ex-mark[ "]/g);
    expect(marks).toHaveLength(2);
  });

  it('shows the TBDY torsion step and the SP 20 and GB 55001 factor steps against TCVN', () => {
    const t = EXPLORER_STRINGS.en.scenarios.torsion.states;
    expect(state(explorer('torsion', 1.1))).toBe(t.none);
    expect(state(explorer('torsion', 2))).toBe(t.rising);
    expect(readout(explorer('torsion', 2))).toEqual(['2.78', '13.9%', '+0.0%']);
    expect(state(explorer('torsion', 2.01))).toBe(t.cliff);
    const f = EXPLORER_STRINGS.en.scenarios.factors.states;
    expect(state(explorer('factors', 1.99))).toBe(f.below);
    expect(readout(explorer('factors', 1.99))[0]).toBe('2.59 kPa (γf = 1.3)');
    expect(state(explorer('factors', 4))).toBe(f.sp20);
    expect(readout(explorer('factors', 4))[1]).toBe('6.00 kPa (γQ = 1.5)');
    expect(state(explorer('factors', 4.25))).toBe(f.both);
    expect(readout(explorer('factors', 4.25))[1]).toBe('5.95 kPa (γQ = 1.4)');
  });

  it('moves across Lr and the CIRSOC 103-I zone crossings', () => {
    const lr = girder.lr();
    expect(girder.printed(lr)).toBeCloseTo(80.73, 2);
    expect(girder.printed(lr + 1e-6)).toBeCloseTo(444.88, 1);
    expect(Math.abs(girder.fixed(lr) / girder.fixed(lr + 1e-6) - 1)).toBeLessThan(0.002);
    expect(readout(explorer('girder', 990))).toEqual(['320.0 mm', '993.3 mm', '82.9 MPa', '446.2 MPa']);
    const [z3, z4] = scenario('zones').breakpoints();
    expect(z3).toBeCloseTo(4.848, 3);
    expect(z4).toBeCloseTo(6.788, 3);
    for (const R of [3, 5, 7]) expect(zoneFloors.zone3Fixed(R)).toBeGreaterThanOrEqual(zoneFloors.zone2());
    expect(column.u662(1.8)).toBeGreaterThan(1.03);
    expect(column.u662(3.6)).toBeLessThan(1);
  });

  it('redraws only the moving point, not the curves, as the slider moves', () => {
    const curves = (body: string) => [...body.matchAll(/<path class="ex-line [^"]*" d="(M[^"]{40,})"/g)].map((m) => m[1]);
    const dots = (body: string) => attrs(body, 'cy');
    for (const s of SCENARIOS) {
      const bodies = [s.min, (s.min + s.max) / 2, s.max].map((v) => explorer(s.id, v));
      for (const body of bodies) expect(curves(body), s.id).toEqual(curves(bodies[0]));
      expect(curves(bodies[0])).toHaveLength(s.series.length);
      expect(new Set(bodies.map((body) => dots(body).join())).size, s.id).toBeGreaterThan(1);
    }
  });

  it('snaps and clamps the slider value to the scenario’s range and samples both sides of every breakpoint', () => {
    for (const s of SCENARIOS) {
      expect(snap(s, s.min - 100)).toBe(s.min);
      expect(snap(s, s.max + 100)).toBe(s.max);
      const xs = grid(s);
      for (const b of s.breakpoints()) expect(xs.some((x) => x < b && b - x < 1e-5) && xs.some((x) => x > b && x - b < 1e-5)).toBe(true);
    }
  });

  it.each(['es', 'pt'] as const)('formats the readouts with a decimal comma in %s', (locale) => {
    const body = explorer('shear', undefined, locale);
    expect(readout(body)[1]).toMatch(/^620,9 kN \(−51,8%/);
    expect(state(body)).toBe(escape(EXPLORER_STRINGS[locale].scenarios.shear.states.above));
    expect(readout(explorer('column', 1.8, locale))[3]).toBe(EXPLORER_STRINGS[locale].fail);
    expect(readout(explorer('factors', undefined, locale))[0]).toBe('2,52 kPa (γf = 1,2)');
  });
});

describe('global comparison charts', () => {
  const rows = (body: string) => attrs(body, 'data-row');

  it.each(SHARES.map((s) => [s]))('ranks the 13 gravity formats at L/(D + L) = %s', (share: Share) => {
    const body = show(GlobalComparisonCharts, { share });
    expect(rows(body)).toEqual(rankedRows(share).map((r) => r.row.id));
    expect(rows(body)).toHaveLength(13);
    expect(pressed(body, 'data-share-button')).toEqual([String(share)]);
    for (const { row, beta } of rankedRows(share)) expect(body).toContain(`data-row="${row.id}" data-beta="${beta}"`);
    const ranked = rankedRows(share);
    ranked.forEach(({ row, beta }, i) => {
      const place = rank(ranked, i);
      expect(place.rank).toBe(ranked.filter((r) => r.beta > beta).length + 1);
      expect(body).toMatch(new RegExp(`data-row="${row.id}"[^>]*data-rank="${place.rank}" data-tied="${place.tied}"[^>]*>\\s*<span class="gc-rank[^"]*">${place.tied ? '=' : ''}${place.rank}</span>`));
    });
    expect(rows(body).at(-1)).toBe('ru');
  });

  it('keeps PAPER.md §4.3’s order, ties and range, and labels each row’s provenance', () => {
    expect(rankedRows(0.3)[0].row.id).toBe('in');
    expect(rankedRows(0.5).slice(0, 3).map((r) => r.row.id)).toEqual(['in', 'eg', 'aci99']);
    expect(rankedRows(0.7)[0].row.id).toBe('aci99');
    const betas = RELIABILITY.flatMap((r) => r.beta);
    expect([Math.min(...betas), Math.max(...betas)]).toEqual([...BETA_RANGE]);
    const body = show(GlobalComparisonCharts);
    expect(body).toContain('checked for Hong Kong');
    expect(body).toContain('checked for Germany');
    expect(body.match(/>to confirm</g)).toHaveLength(RELIABILITY.filter((r) => r.status === 'confirm').length);
    expect(body).toContain(escape(HUB_STRINGS.en.charts.reliability.model));
    expect(HUB_STRINGS.en.charts.reliability.model).toContain('At L/(D + L) = 0.5');
    expect(body).toContain(escape(HUB_STRINGS.en.charts.reliability.lean));
    expect(body).toContain(escape(HUB_STRINGS.en.charts.reliability.statuses.loadSide));
    expect(HUB_STRINGS.en.charts.reliability.statuses.loadSide).toContain('to confirm');
    expect([0, 1, 2].map((i) => rank(rankedRows(0.5), i))).toEqual([{ rank: 1, tied: true }, { rank: 1, tied: true }, { rank: 1, tied: true }]);
    expect(body).toContain(`href="${LEAN_TREE}/BuildingCodes/Reliability.lean"`);
    for (const th of RELIABILITY_THEOREMS) expect(body).toContain(th.name);
  });

  it.each(['shear', 'seismic'] as ChartTab[])('switches the gap chart to %s', (tab) => {
    const body = show(GlobalComparisonCharts, { tab });
    expect(body).toContain(`data-tab="${tab}"`);
    expect(pressed(body, 'data-tab-button')).toEqual([tab]);
    expect(body).toContain(escape(HUB_STRINGS.en.charts[tab].gap));
    expect(body).toContain(escape(HUB_STRINGS.en.charts[tab].title));
    expect(body.includes('<table class="gc-table')).toBe(tab === 'seismic');
    expect(Math.max(...SEISMIC_TABLE.tbdy, ...SEISMIC_TABLE.en)).toBe(SEISMIC_GAP);
    if (tab === 'shear') {
      expect(body.match(/data-loose="rho"/g)).toHaveLength(3);
      expect(SHEAR_TABLE.rho.filter((r) => r === 1)).toHaveLength(1);
      expect(HUB_STRINGS.en.charts.shear.gap).toContain('ACI 318-19');
    }
  });
});

describe('pipeline, board and feed', () => {
  it('draws three tracks into six stages with both quickstart snippets', () => {
    const body = show(AutoresearchPipeline);
    expect(body).toContain('<svg');
    expect(body).toContain('data-orientation="horizontal"');
    expect(attrs(body, 'data-track')).toEqual(TRACKS.map((t) => t.id));
    expect(attrs(body, 'data-stage')).toEqual([...STAGES]);
    expect(body.match(/<pre/g)).toHaveLength(3);
    expect(body).toContain('lake exe cache get');
    for (const t of TRACKS) expect(hrefs(body)).toContain(t.href);
    for (const cmd of [QUICKSTART, AGENT_VERIFY_CLI, PROVER_LOOP_PREVIEW_CLI, PROVER_LOOP_PAID_CLI, LAKE_VERIFY, ...REPRODUCE]) for (const line of cmd.split('\n')) expect(line, line).not.toMatch(/^cd \w+ && /);
    expect(body).toContain(escape('subDir = "lean"'));
    for (const id of STAGES) expect(body).toContain(escape(HUB_STRINGS.en.pipeline.stages[id].name));
  });

  it.each(BOARD_TABS.map((t) => [t]))('opens the %s tab of the proving board', (tab: BoardTab) => {
    const body = show(OpenProvingBoard, { tab });
    expect(body.match(/aria-selected="true"/g)).toHaveLength(1);
    expect(body).toMatch(new RegExp(`aria-selected="true"[^>]*data-board-tab="${tab}"`));
    const counts = { codes: attrs(body, 'data-queue').length, theorems: attrs(body, 'data-problem').length, solvers: attrs(body, 'data-solver').length };
    expect(counts).toEqual({ codes: tab === 'codes' ? CODE_QUEUE.length : 0, theorems: tab === 'theorems' ? OPEN_PROBLEMS.length : 0, solvers: tab === 'solvers' ? SOLVER_TARGETS.length : 0 });
    const links = hrefs(body);
    if (tab === 'codes') expect(links).toContain(ADDING_A_CODE);
    if (tab === 'theorems') {
      expect(links).toContain(OPEN_PROBLEMS_URL);
      expect(OPEN_PROBLEMS).toHaveLength(OPEN_PROBLEM_COUNT);
      expect(OPEN_PROBLEMS.map((p) => p.id)).toEqual(['OP-01', 'OP-02', 'OP-03', 'OP-04', 'OP-05', 'OP-06', 'OP-07', 'OP-08', 'OP-09', 'OP-10', 'OP-11', 'OP-12']);
      for (const p of OPEN_PROBLEMS) expect(links).toContain(openProblemUrl(p));
      expect(body).toContain(escape(fill(HUB_STRINGS.en.board.problems.shown, { n: OPEN_PROBLEMS.length, m: OPEN_PROBLEM_COUNT })));
      for (const p of OPEN_PROBLEMS) expect(openProblems, p.id).toMatch(new RegExp(`^## ${p.id}:`, 'm'));
    }
    if (tab === 'solvers') for (const s of SOLVER_TARGETS) expect(links).toContain(s.href);
  });

  it('takes every open theorem, with its difficulty and GitHub anchor, from OPEN_PROBLEMS.md', () => {
    const label = { hard: 'Hard', veryHard: 'Very Hard', grand: 'Grand Challenge' };
    const githubSlug = (heading: string) =>
      heading
        .toLowerCase()
        .replace(/[^\p{L}\p{N} -]/gu, '')
        .replace(/ /g, '-');
    for (const p of OPEN_PROBLEMS) {
      const heading = openProblems.match(new RegExp(`^## (${p.id}:.+)$`, 'm'))?.[1];
      expect(heading, p.id).toBeDefined();
      expect(p.anchor, p.id).toBe(githubSlug(heading!));
      const section = openProblems.split(new RegExp(`^## ${p.id}:`, 'm'))[1]?.split(/^## /m)[0];
      expect(section, p.id).toBeDefined();
      expect(section, p.id).toContain(`Open — ${label[p.difficulty]}\``);
    }
    expect(OPEN_PROBLEMS_URL).toBe('https://github.com/lambdaclass/stabileo/blob/main/lean/structlean/OPEN_PROBLEMS.md');
    expect(readFileSync(join(ROOT, 'research', 'papers', 'codecheck', 'README.md'), 'utf8')).toMatch(/^## Adding a Code$/m);
  });

  it.each(AUDIT_LOCALES)('lists the discovery feed newest first in %s, each entry with its link', (locale) => {
    const body = show(DiscoveryFeed, {}, locale);
    expect(attrs(body, 'data-feed')).toEqual(FEED.map((f) => f.id));
    const dates = attrs(body, 'datetime');
    expect(dates).toEqual([...dates].sort().reverse());
    expect(dates.every((d) => d >= '2026-11-01' && d <= '2026-12-31')).toBe(true);
    const links = hrefs(body);
    for (const entry of FEED) expect(links).toContain(entry.link.internal ? `/${locale}${entry.link.href}/` : entry.link.href);
    for (const entry of FEED) expect(body).toContain(escape(HUB_STRINGS[locale].feed.items[entry.id].magnitude));
  });
});

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : f.endsWith('.lean') ? [join(dir, f)] : []));
const librarySources = (lib: LibraryId) => {
  if (existsSync(join(ROOT, 'lean', lib))) return [join(ROOT, 'lean', `${lib}.lean`), ...walk(join(ROOT, 'lean', lib))];
  if (lib !== 'BuildingCodes') return [join(ROOT, 'research', 'papers', `${lib}.lean`), ...walk(join(ROOT, 'research', 'papers', lib))];
  const base = join(ROOT, 'research', 'papers', 'building-codes', 'formal', 'lean');
  return [join(base, 'Axioms.lean'), join(base, 'BuildingCodes.lean'), ...walk(join(base, 'BuildingCodes'))];
};
const declarations = (files: string[]) => files.reduce((n, f) => n + (readFileSync(f, 'utf8').match(/^(private )?(theorem|lemma) /gm) ?? []).length, 0);
const findingsLedger = JSON.parse(readFileSync(join(ROOT, 'research', 'papers', 'findings', 'findings.json'), 'utf8')) as { spec: string; status: string }[];
const promptsOf = (body: string) => attrs(body, 'data-prompt').map((p) => p.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'));

describe('autoresearch', () => {
  it('specifies the three tracks and the keep-or-revert gate in lean/AUTORESEARCH.md', () => {
    const spec = readFileSync(join(ROOT, 'lean', 'AUTORESEARCH.md'), 'utf8');
    for (const text of ['Building codes', 'Mechanics', 'Solver checks', LEAN_GATE, '(cd lean && lake exe cache get)', 'Keep', '[propext, Classical.choice, Quot.sound]', 'python3 -I research/papers/codecheck/run.py --no-lean <spec>', 'z3-solver', 'mpmath', 'rewrites `research/papers/findings/findings.json`', 'git checkout -- research/papers/findings/', '.github/workflows/lean.yml', 'lambdaclass/stabileo'])
      expect(spec, text).toContain(text);
    expect(spec).toMatch(/Do not run `git checkout -- \.`/);
    expect(spec.replace(/Do not run `git checkout -- \.`/, '')).not.toContain('git checkout -- .');
    expect(spec).not.toMatch(/^cd \w+ && /m);
    expect(spec).not.toMatch(/Nothing else counts|Prose is not a result|60 seconds/);
    for (const ledger of LEDGERS.filter((l) => l.id !== 'loop')) expect(spec, ledger.path).toContain(ledger.path);
    expect(spec).not.toMatch(/```lean|sorry\s*:=|TODO/);
  });

  it.each(BOARD_TABS.map((t) => [t]))('puts a status pill and a copy-agent-prompt button on every %s row', (tab: BoardTab) => {
    const body = show(OpenProvingBoard, { tab });
    const rows = { codes: CODE_QUEUE.length, theorems: OPEN_PROBLEMS.length, solvers: SOLVER_TARGETS.length }[tab];
    const prompts = promptsOf(body);
    expect(prompts).toHaveLength(rows);
    expect(attrs(body, 'data-pill')).toHaveLength(rows);
    expect(body.match(/<button type="button" class="cp[^"]*"/g)).toHaveLength(rows);
    expect(body.match(/aria-live="polite"/g)).toHaveLength(rows);
    expect(body).toContain(`>${LAB_STRINGS.en.prompt.copy}<`);
    for (const prompt of prompts) {
      expect(prompt).toContain('Repository: lambdaclass/stabileo');
      expect(prompt).toContain(`Loop and rules: ${AUTORESEARCH_URL}`);
      expect(prompt).toMatch(/KEEP [\s\S]*REVERT/);
      expect(prompt).toMatch(/^Gate: /m);
    }
    if (tab === 'codes') {
      expect(new Set(attrs(body, 'data-pill'))).toEqual(new Set(['spec']));
      CODE_QUEUE.forEach((item, i) => {
        expect(prompts[i]).toContain(`Target: ${item.code}`);
        expect(prompts[i]).toContain(`python3 -I research/papers/codecheck/run.py <spec> && ${LEAN_GATE}`);
        expect(prompts[i]).toContain('rewrites research/papers/findings/findings.json');
        expect(prompts[i]).toContain('every official worked example');
        expect(prompts[i]).toContain(ADDING_A_CODE);
      });
    }
    if (tab === 'theorems') {
      expect(new Set(attrs(body, 'data-pill'))).toEqual(new Set(['ready']));
      OPEN_PROBLEMS.forEach((p, i) => {
        expect(prompts[i]).toContain(`Prove theorem ${OPEN_THEOREMS[p.id]} exactly as stated in section ${p.id} of lean/structlean/OPEN_PROBLEMS.md`);
        expect(prompts[i]).toContain(`Gate: ${LEAN_GATE}`);
        expect(prompts[i]).toContain('The statement is a draft');
      });
    }
    if (tab === 'solvers') SOLVER_TARGETS.forEach((t, i) => expect(prompts[i]).toContain(`Gate: ${SOLVER_GATES[t.id]}`));
  });

  it('writes the prompts in English in every locale and labels the button in the reader’s language', () => {
    const en = promptsOf(show(OpenProvingBoard, { tab: 'theorems' }, 'en'));
    for (const locale of ['es', 'pt'] as const) {
      const body = show(OpenProvingBoard, { tab: 'theorems' }, locale);
      expect(promptsOf(body)).toEqual(en);
      expect(body).toContain(`>${LAB_STRINGS[locale].prompt.copy}<`);
      expect(body).toContain(escape(LAB_STRINGS[locale].pills.ready));
    }
  });

  it('names every open theorem exactly as OPEN_PROBLEMS.md states it', () => {
    expect(Object.keys(OPEN_THEOREMS).sort()).toEqual(OPEN_PROBLEMS.map((p) => p.id).sort());
    for (const [id, name] of Object.entries(OPEN_THEOREMS)) {
      const section = openProblems.split(new RegExp(`^## ${id}:`, 'm'))[1]?.split(/^## /m)[0];
      expect(section, id).toMatch(new RegExp(`^theorem ${name}$`, 'm'));
    }
  });

  it('links the quickstart to lean/AUTORESEARCH.md with commands that leave the shell at the repository root', () => {
    const body = show(AutoresearchPipeline);
    const start = body.match(/data-testid="ap-start"[\s\S]*?<\/section>/)![0];
    expect(start).toContain(escape(LAB_STRINGS.en.quick.heading));
    expect(start).toContain(`href="${AUTORESEARCH_URL}"`);
    expect(start).toContain(escape(QUICKSTART));
    expect(QUICKSTART).toBe('git clone https://github.com/lambdaclass/stabileo\ncd stabileo\n(cd lean && lake exe cache get)\ncat lean/AUTORESEARCH.md');
    expect(LEAN_GATE).toBe('(cd lean && lake build && ./scripts/check-axioms.sh)');
    expect(REPRODUCE[0]).toBe('(cd lean && lake build CodeContradictions BuildingCodes)');
    expect(AUTORESEARCH_URL).toBe('https://github.com/lambdaclass/stabileo/blob/main/lean/AUTORESEARCH.md');
  });

  it.each(AUDIT_LOCALES)('links every data file once, by name and format, in %s', (locale) => {
    const body = page(locale);
    const strip = body.match(/data-testid="ledgers"[\s\S]*?<\/section>/)![0];
    for (const ledger of LEDGERS) {
      if (ledger.id !== 'loop') expect(body.split(`href="${ledger.href}"`).length - 1, ledger.id).toBe(1);
      expect(strip).toContain(`href="${ledger.href}"`);
      expect(strip).toContain(escape(LAB_STRINGS[locale].ledgers.items[ledger.id].name));
      expect(strip).toContain(`>${ledger.format}<`);
      expect(ledger.href).toMatch(ledger.id === 'loop' ? /^https:\/\/github\.com\/lambdaclass\/stabileo\/blob\/main\// : /^https:\/\/raw\.githubusercontent\.com\/lambdaclass\/stabileo\/main\//);
      expect(ledger.href.endsWith(ledger.path)).toBe(true);
      const local = [join(ROOT, ledger.path), join(ROOT, 'research', 'papers', ledger.path.replace(/^lean\//, ''))];
      expect(local.some((p) => existsSync(p)), ledger.path).toBe(true);
    }
    expect(findingsLedger).toHaveLength(STATS.checks);
  });
});

describe('status pills', () => {
  it('marks every finding card as a found defect and the controls as consistent, in each locale’s words', () => {
    for (const locale of AUDIT_LOCALES) {
      const body = page(locale);
      const groups = codeGroups('all', 'all');
      const cards = groups.reduce((n, g) => n + g.findings.filter((f) => !f.observation).length, 0);
      const notes = groups.reduce((n, g) => n + g.findings.filter((f) => f.observation).length, 0);
      expect(body.match(/data-pill="defect"/g)).toHaveLength(cards);
      expect(body.match(/data-pill="observation"/g)).toHaveLength(notes);
      expect(body.match(/data-pill="consistent"/g)).toHaveLength(1);
      for (const f of FINDINGS) expect(cardOf(body, f.id)).toContain(escape(LAB_STRINGS[locale].pills[f.observation ? 'observation' : 'defect']));
    }
    expect(LAB_STRINGS.en.pills).toEqual({ proved: 'PROVED (0 sorry)', defect: 'DEFECT FOUND', consistent: 'CONSISTENT (Z3 UNSAT)', ready: 'OPEN · DRAFT STATEMENT', spec: 'OPEN · NEEDS SPEC', observation: 'SURVEY NOTE' });
  });
});

describe('progress chart', () => {
  it('counts each library’s declarations from its Lean sources and sums them to the hub total', () => {
    expect(LIBRARIES).toHaveLength(HUB.libraries);
    for (const lib of LIBRARIES) expect(declarations(librarySources(lib.id)), lib.id).toBe(lib.declarations);
    expect(LIBRARIES.reduce((n, l) => n + l.declarations, 0)).toBe(HUB.declarations);
    expect(declarations([join(ROOT, 'verify', 'Certify.lean'), ...walk(join(ROOT, 'verify', 'Certify'))])).toBe(CERTIFY.declarations);
  });

  it('takes each spec’s kept contradictions from findings.json and ends at the hub’s findings', () => {
    for (const source of FINDING_SOURCES.filter((s) => !['axioms', 'opensees'].includes(s.id)))
      expect(findingsLedger.filter((f) => f.status === 'contradiction' && f.spec.replace(/-/g, '_') === source.id), source.id).toHaveLength(source.findings);
    expect(FINDING_SOURCES.find((s) => s.id === 'axioms')!.findings).toBe(HUB.axioms);
    const all = steps();
    const last = all.at(-1)!;
    const repeats = FINDING_SOURCES.reduce((n, s) => n + (s.repeats ?? 0), 0);
    expect(repeats).toBe(2);
    expect(last).toMatchObject({ declarations: HUB.declarations, libraries: HUB.libraries, findings: HUB.findings + HUB.axioms - repeats, solver: HUB.upstream });
    for (let i = 1; i < all.length; i++) {
      expect(all[i].date > all[i - 1].date).toBe(true);
      expect(all[i].declarations).toBeGreaterThanOrEqual(all[i - 1].declarations);
      expect(all[i].findings).toBeGreaterThanOrEqual(all[i - 1].findings);
    }
    for (const lib of LIBRARIES) expect(RELEASES.map((r) => r.date), lib.id).toContain(lib.released);
    for (const s of FINDING_SOURCES) expect(RELEASES.map((r) => r.date), s.id).toContain(s.date);
    expect(all.map((s) => s.declarations)).toEqual([857, 930, 1001, 1185, 1362, 1424, 1723, 1723]);
    expect(all.map((s) => s.findings)).toEqual([0, 20, 31, 31, 31, 48, 67, 67]);
  });

  it.each(AUDIT_LOCALES)('draws both step series with a focusable milestone per release and a table view in %s', (locale) => {
    const p = LAB_STRINGS[locale].progress;
    const body = show(ProgressChart, {}, locale);
    expect(attrs(body, 'data-series')).toEqual(['declarations', 'findings']);
    expect(attrs(body, 'data-release')).toEqual(RELEASES.map((r) => r.id));
    expect(body.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(attrs(body, 'data-row')).toHaveLength(RELEASES.length);
    expect(body).toContain(escape(fill(p.tally, { n: (1723).toLocaleString(locale), m: 67, k: 1 })));
    for (const href of RELEASE_NOTES) expect(hrefs(body)).toContain(href);
    expect(body).not.toContain('CHANGELOG.md<');
    for (const id of RELEASES.map((r) => r.id)) expect(body).toContain(escape(p.releases[id]));
  });

  it('shows the selected milestone’s release, deltas and the solver bug', () => {
    const detail = show(ProgressChart, { active: 'v8' }).match(/data-testid="progress-detail"[\s\S]*?<\/p>/)![0];
    expect(detail).toContain('datetime="2026-12-04"');
    expect(detail).toContain(escape(LAB_STRINGS.en.progress.releases.v8));
    expect(detail).toContain('+62 declarations → 1,424');
    expect(detail).toContain('+17 check results → 48 · 1 solver bug');
  });
});

describe('lean blueprint', () => {
  it('lays out Mathlib, the 19 libraries in three layers, verify/Certify and three open-frontier nodes', () => {
    const body = show(LeanBlueprint);
    const nodes = attrs(body, 'data-node');
    expect(nodes).toEqual(['mathlib', ...LIBRARIES.filter((l) => l.layer < 3).map((l) => l.id), 'CodeContradictions', 'codes', 'BuildingCodes', 'problems', 'certify', 'shells']);
    expect(LIBRARIES.filter((l) => l.layer === 1).map((l) => l.id)).toEqual(['FrictionalDuality', 'GeomechanicsLimit', 'CertifiedTrussOpt', 'TensegrityCables', 'RareGapBuckling', 'ContinuumFEM', 'UnifiedContinuum']);
    expect(LIBRARIES.filter((l) => l.layer === 3).map((l) => l.id)).toEqual(['CodeContradictions', 'BuildingCodes']);
    expect(attrs(body, 'data-edge')).toEqual(['GeomechanicsLimit>FrictionalDuality', 'codes>CodeContradictions', 'shells>certify']);
    expect(body).toContain(escape(LAB_STRINGS.en.blueprint.hint));
    expect(body.match(/role="button"/g)).toHaveLength(nodes.length);
    expect(attrs(body, 'data-count')).toEqual([...LIBRARIES.filter((l) => l.layer < 3).map((l) => l.id), 'CodeContradictions', 'BuildingCodes', 'certify']);
    for (const lib of LIBRARIES) expect(body).toMatch(new RegExp(`data-count="${lib.id}">${lib.declarations}<`));
    const edge = body.match(/<path class="lb-edge[^"]*" d="([^"]+)" data-edge="GeomechanicsLimit&gt;FrictionalDuality"/)?.[1] ?? body.match(/<path class="lb-edge[^"]*" d="([^"]+)" data-edge="GeomechanicsLimit>FrictionalDuality"/)![1];
    expect(edge).toMatch(/^M[\d.]+ [\d.]+H[\d.]+$/);
    expect(body).toContain(escape(LAB_STRINGS.en.blueprint.names.problems));
    expect(body).not.toContain('OPEN_PROBLEMS.md');
  });

  it('draws only the cross-library imports the Lean sources contain', () => {
    const ids = LIBRARIES.map((l) => l.id);
    const found = LIBRARIES.flatMap((lib) => {
      const imports = librarySources(lib.id).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/^import (\w+)/gm)].map((m) => m[1]));
      return [...new Set(imports)].filter((i) => i !== lib.id && ids.includes(i as LibraryId)).map((i) => [lib.id, i]);
    });
    expect(found).toEqual(IMPORTS);
  });

  it.each(AUDIT_LOCALES)('shows a selected node’s status, declarations, topic and GitHub link in %s', (locale) => {
    const b = LAB_STRINGS[locale].blueprint;
    const detail = (selected: string) => show(LeanBlueprint, { selected }, locale).match(/data-testid="blueprint-detail"[\s\S]*?<\/div>/)![0];
    const lib = detail('CodeContradictions');
    expect(lib).toContain(escape(LAB_STRINGS[locale].pills.proved));
    expect(lib).toContain(escape(fill(b.declarations, { n: 73 })));
    expect(lib).toContain(escape(b.topics.CodeContradictions));
    expect(lib).toContain(`href="${LEAN_TREE}/CodeContradictions"`);
    const problems = detail('problems');
    expect(problems).toContain(escape(LAB_STRINGS[locale].pills.ready));
    expect(problems).toContain(`href="${OPEN_PROBLEMS_URL}"`);
    expect(detail('codes')).toContain(escape(LAB_STRINGS[locale].pills.spec));
    expect(detail('certify')).toContain(`href="${CERTIFY.href}"`);
    expect(detail('mathlib')).toContain('href="https://github.com/leanprover-community/mathlib4/tree/v4.34.1"');
  });
});

describe('search and committee tracker', () => {
  it('filters code findings by keyword, clause, and theorem name, and shows an empty state on no match', () => {
    const byTheorem = show(CodeFindings, { query: 'c7_3_4_double_R' });
    expect(shownFindings(byTheorem)).toEqual(['c103-drift']);
    expect(byTheorem).toContain('1 findings shown');
    expect(byTheorem).toContain('data-code="cirsoc103" open');

    const byDiacritic = show(CodeFindings, { query: 'hormigon' }, 'es');
    expect(shownFindings(byDiacritic).length).toBeGreaterThan(0);

    const empty = show(CodeFindings, { query: 'zzz-nonexistent-clause-xyz' });
    expect(shownFindings(empty)).toEqual([]);
    expect(empty).toContain('data-testid="ca-empty"');
    expect(empty).toContain(escape(AUDIT_STRINGS.en.audit.resetFilters));
  });

  it.each(AUDIT_LOCALES)('tracks all 4 committee dossiers and the OpenSees bug report honestly in %s', (locale) => {
    const body = show(CommitteeTracker, {}, locale);
    expect(attrs(body, 'data-tracker')).toEqual(['inti', 'aci', 'aisc', 'cen', 'opensees']);
    expect(attrs(body, 'data-tracker-stage')).toEqual(['drafted', 'drafted', 'drafted', 'drafted', 'submitted']);
    const links = hrefs(body);
    for (const d of Object.values(DOSSIERS)) expect(links).toContain(`${ERRATA}${d.file}`);
    expect(links).toContain(`${ERRATA}${OPENSEES_REPORT}`);
    expect(links).toContain(OPENSEES_ISSUE_URL);
    expect(body).toContain(escape(HUB_STRINGS[locale].tracker.heading));
    expect(body).toContain('34');
    expect(body).toContain('14');
  });

  it('filters the discovery timeline by category and open problems by difficulty', () => {
    const solverOnly = show(DiscoveryFeed, { filter: 'solver' as FeedFilter });
    expect(attrs(solverOnly, 'data-feed')).toEqual(['opensees']);
    const codesOnly = show(DiscoveryFeed, { filter: 'codes' as FeedFilter });
    expect(attrs(codesOnly, 'data-feed')).toEqual(FEED.filter((f) => f.category === 'codes').map((f) => f.id));
    expect(attrs(show(DiscoveryFeed), 'data-feed-filter')).toEqual([...FEED_FILTERS]);

    const hardOnly = show(OpenProvingBoard, { tab: 'theorems', difficulty: 'hard' as DifficultyFilter });
    expect(attrs(hardOnly, 'data-problem')).toEqual(['OP-04', 'OP-07']);
    const grandOnly = show(OpenProvingBoard, { tab: 'theorems', difficulty: 'grand' as DifficultyFilter });
    expect(attrs(grandOnly, 'data-problem')).toEqual(['OP-02', 'OP-03', 'OP-10', 'OP-12']);
    const veryHardOnly = show(OpenProvingBoard, { tab: 'theorems', difficulty: 'veryHard' as DifficultyFilter });
    expect(attrs(veryHardOnly, 'data-problem')).toEqual(['OP-01', 'OP-05', 'OP-06', 'OP-08', 'OP-09', 'OP-11']);
  });

  it.each(AUDIT_LOCALES)('renders the honest verified results ledger and three join paths with separate dry-run vs billable copy payloads in %s', (locale) => {
    const lb = show(ProverLeaderboard, {}, locale);
    expect(attrs(lb, 'data-baseline')).toEqual(VERIFIED_BASELINE.map((b) => b.id));
    expect(lb).toContain('<caption');
    expect(lb).toContain('0 / 12');
    expect(lb).toContain('7 / 15');
    expect(lb).toContain('Mathlib v4.34.1');
    expect(lb).toContain(escape(HUB_STRINGS[locale].leaderboard.openCallout.title));

    const join = show(JoinAutoresearch, {}, locale);
    expect(attrs(join, 'data-join-path')).toEqual(['engineer', 'agent', 'loop']);
    expect(hrefs(join)).toEqual(expect.arrayContaining([reportClauseUrl(locale), '#open-problems', AUTORESEARCH_URL, PROVER_LOOP_URL]));
    const payloads = attrs(join, 'data-copy-payload').map((p) => p.replace(/&amp;/g, '&').replace(/&quot;/g, '"'));
    expect(payloads).toHaveLength(3);
    // Agent setup includes the actual Lean verification gate
    expect(payloads[0]).toContain(LEAN_GATE);
    // Step 1 preview payload MUST NOT trigger any billable run
    expect(payloads[1]).toContain('--dry-run');
    expect(payloads[1]).not.toContain('--max-usd-per-run');
    expect(payloads[1]).not.toContain('OPENROUTER_API_KEY');
    // Step 2 paid payload keeps API key out of copied shell snippets (documented in note instead) and includes both caps + stop/status
    expect(join).toContain('OPENROUTER_API_KEY');
    expect(payloads[2]).not.toContain('export OPENROUTER_API_KEY');
    expect(payloads[2]).not.toContain('autoresearch on');
    expect(payloads[2]).toContain('--max-usd-per-run');
    expect(payloads[2]).toContain('--max-usd-per-day');
    expect(payloads[2]).toContain('python3 -m tools.autoresearch off');
  });
});

describe('engineer-first redesign components', () => {
  it.each(AUDIT_LOCALES)('renders HeroCheckSheet with fixed 1.80 m FAIL and 3.60 m PASS readouts in %s', (locale) => {
    const shortBody = show(HeroCheckSheet, { length: 1.8 }, locale);
    const longBody = show(HeroCheckSheet, { length: 3.6 }, locale);
    const c = ENGINEER_STRINGS[locale].checkSheet;
    expect(shortBody).toContain(c.fails);
    expect(shortBody).toContain(c.passes);
    expect(shortBody).toMatch(/data-testid="hcs-outcome"[^>]*>[^<]*1[.,]034/);
    expect(longBody).toMatch(/data-testid="hcs-outcome"[^>]*>[^<]*0[.,]994/);
  });

  it('searches CodeLookup across audited, surveyed and queued standards with diacritic folding', () => {
    expect(CODE_DIRECTORY.length).toBeGreaterThanOrEqual(19);
    expect(searchCodeDirectory('hormigon').map((e) => e.id)).toEqual(expect.arrayContaining(['aci318', 'cirsoc201']));
    expect(searchCodeDirectory('nbr').map((e) => e.id)).toEqual(['nbr']);
    expect(searchCodeDirectory('eurocode').map((e) => e.id)).toEqual(expect.arrayContaining(['ec3', 'ec8']));
    expect(searchCodeDirectory('zzz-unlisted-standard')).toEqual([]);

    const audited = show(CodeLookup, { selectedId: 'aci318', query: 'ACI 318-19 / 318-25' });
    expect(audited).toContain('data-lookup-selected="aci318"');
    expect(audited).toContain('8 contradictions');

    const queued = show(CodeLookup, { selectedId: 'nbr', query: 'NBR 6118 / NBR 8800' });
    expect(queued).toContain('data-lookup-selected="nbr"');
    expect(queued).toContain(escape(ENGINEER_STRINGS.en.lookup.requestAudit));

    expect(attrs(show(CodeLookup), 'data-quick-code')).toEqual([...QUICK_PICK_IDS]);
  });

  it('renders SoftwareChecks, TitleBlockPipeline, MechanicsShowcase and verifies OP-09 proof file on disk', () => {
    const sw = show(SoftwareChecks);
    expect(attrs(sw, 'data-software-card')).toEqual(['opensees', 'certify']);
    expect(attrs(sw, 'data-certify-item')).toEqual(CERTIFY_MATRIX.map((c) => c.id));
    expect(sw).toContain('1/11.4');

    const tb = show(TitleBlockPipeline);
    expect(attrs(tb, 'data-title-step')).toEqual(['searched', 'checked', 'proved', 'issued']);
    expect(tb).toContain('data-testid="ai-hallucination-contrast"');
    for (const tier of EVIDENCE_TIERS) expect(tb).toContain(`data-evidence-badge="${tier}"`);

    const ms = show(MechanicsShowcase);
    expect(ms).toContain('data-testid="op09-milestone"');
    expect(ms).toContain(OP09_MILESTONE.proofHref);
    expect(ms).toContain(OP09_MILESTONE.prHref);
    expect(attrs(ms, 'data-preview-op')).toEqual([...ENGINEER_OP_PREVIEW]);

    const op09Source = readFileSync(join(ROOT, 'lean', 'FrictionalDuality', 'PolyhedralDiscontinuity3D.lean'), 'utf8');
    expect(op09Source).toMatch(new RegExp(`^theorem ${OP09_MILESTONE.theorem}\\b`, 'm'));
    expect(DERIVED_COUNTS.mechanicsDeclarations).toBe(HUB.declarations - STATS.proofs - 71);
  });

  it('isolates CLI commands to the AI tab in HelpByRole and builds clean prefilled report payloads', () => {
    const eng = show(HelpByRole, { activeRole: 'engineer' });
    expect(eng).toContain('data-role-panel="engineer"');
    expect(eng).not.toContain('OPENROUTER_API_KEY');
    expect(eng).not.toContain('lake exe cache get');

    const ai = show(HelpByRole, { activeRole: 'ai' });
    expect(ai).toContain('data-role-panel="ai"');
    expect(ai).toContain('data-testid="ca-join"');
    expect(ai).toContain('OPENROUTER_API_KEY');

    const labels = { target: 'Code', inputs: 'Inputs', expected: 'Expected' };
    const draft = { target: 'NBR 6118 §17.4.2', inputs: 'bw=300, d=600', expectedVsActual: 'Dropped 35%' };
    const text = formatEngineerReport(draft, labels);
    expect(text).toContain('NBR 6118 §17.4.2');
    const issueUrl = buildPrefilledIssueUrl('Report: ', draft, labels);
    expect(issueUrl).toContain('https://github.com/lambdaclass/stabileo/issues/new?title=');
    expect(issueUrl).toContain(encodeURIComponent('NBR 6118'));

    // Emoji at index 69 must not split a surrogate pair or throw URIError
    const emojiUrl = buildPrefilledIssueUrl('Report: ', { ...draft, target: `${'a'.repeat(69)}🏗️` }, labels);
    expect(emojiUrl).toContain(encodeURIComponent('🏗️'));
  });

  it('renders DiscoveriesBoard upfront across all four pillars and filters cleanly', () => {
    const all = show(DiscoveriesBoard);
    expect(attrs(all, 'data-discovery-filter')).toEqual([...DISCOVERY_FILTERS]);
    expect(attrs(all, 'data-discovery')).toEqual(DISCOVERIES.map((d) => d.id));
    expect(new Set(attrs(all, 'data-discovery-pillar'))).toEqual(new Set(['mechanics', 'ai', 'software', 'codes']));

    const aiOnly = show(DiscoveriesBoard, { filter: 'ai' });
    expect(attrs(aiOnly, 'data-discovery')).toEqual(['op09Ai']);

    const mechOnly = show(DiscoveriesBoard, { filter: 'mechanics' });
    expect(attrs(mechOnly, 'data-discovery')).toEqual(DISCOVERIES.filter((d) => d.pillar === 'mechanics').map((d) => d.id));
  });

  it('renders TopCliffsStrip and limits DiscoveryFeed when limit prop is set', () => {
    const strip = show(TopCliffsStrip);
    expect(attrs(strip, 'data-top-cliff')).toEqual(TOP_CLIFFS.map((c) => c.id));
    expect(strip).toContain('data-testid="printed-vs-corrected"');

    const limited = show(DiscoveryFeed, { limit: 3 });
    expect(attrs(limited, 'data-feed')).toHaveLength(3);
    expect(limited).not.toContain('data-feed-filter=');
  });

  it('parses public autoresearch status safely, stays silent during SSR/prerender, and submits reports cleanly', async () => {
    const parsed = parsePublicSummary({
      data: {
        engine_enabled: true,
        workers_online: 2,
        workers_gpus: ['RTX 6000 Ada', ''],
        queue: {
          queued_count: 3,
          running_count: 1,
          completed_count: 5,
          proved_count: 1,
          attempts_total: 22,
          pending_submissions: 4,
        },
        active_runs: [{ id: 'r1', status: 'running', problem: 'OP-04', preset: 'vast-goedel-v3-fp8', attempts: 3, started_at: '2026-12-08T15:00:00Z' }],
        queued_runs: [{ id: 'r2', status: 'queued', problem: 'OP-07', preset: 'vast-goedel-v3-fp8', priority: 10, inserted_at: '2026-12-08T15:05:00Z' }],
        recent_proved: [{ id: 'r3', problem: 'OP-09', preset: 'vast-goedel-v3-fp8', attempts: 4, axioms: ['propext'], output_file: 'OP_09.lean', finished_at: '2026-12-07T22:00:00Z' }],
        updated_at: '2026-12-08T15:10:00Z',
      },
    });
    expect(parsed?.engine_enabled).toBe(true);
    expect(parsed?.workers_gpus).toEqual(['RTX 6000 Ada']);
    expect(parsed?.queue.pending_submissions).toBe(4);
    expect(parsePublicSummary({ data: null })).toBeNull();

    // SSR (window undefined) and prerender capture must never perform network calls
    resetPublicAutoresearchCache();
    expect(await loadPublicAutoresearch()).toBeNull();

    const origWindow = globalThis.window;
    const origFetch = globalThis.fetch;
    try {
      (globalThis as unknown as { window: Record<string, unknown> }).window = { __prerenderCapture: true };
      resetPublicAutoresearchCache();
      expect(await loadPublicAutoresearch()).toBeNull();

      (globalThis as unknown as { window: Record<string, unknown> }).window = {};
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            data: {
              id: '12345678-1234-1234-1234-1234567890ab',
              status: 'pending',
              category: 'code_clause',
              target: 'NBR 6118:2023 §17.4.2',
              inserted_at: '2026-12-08T15:20:00Z',
            },
          }),
          { status: 201, headers: { 'content-type': 'application/json' } },
        )) as typeof fetch;

      const ok = await submitAutoresearchReport({
        category: 'code_clause',
        target: 'NBR 6118:2023 §17.4.2',
        inputs: 'bw = 300 mm, d = 600 mm',
        expected_vs_actual: 'Jump at threshold',
        locale: 'pt',
      });
      expect(ok.ok).toBe(true);
      if (ok.ok) expect(ok.receipt.id).toContain('12345678');

      globalThis.fetch = (async () => new Response('{}', { status: 429 })) as typeof fetch;
      const limited = await submitAutoresearchReport({
        category: 'code_clause',
        target: 'ACI 318',
        inputs: 'd = 500 mm',
        expected_vs_actual: '',
        locale: 'en',
      });
      expect(limited).toEqual({ ok: false, kind: 'rate_limited' });
    } finally {
      (globalThis as unknown as { window: unknown }).window = origWindow;
      globalThis.fetch = origFetch;
      resetPublicAutoresearchCache();
    }

    const eng = show(HelpByRole, { activeRole: 'engineer' });
    expect(eng).toContain('data-testid="report-category"');
    expect(eng).toContain('data-testid="report-submit"');
    expect(eng).toContain('data-testid="report-email"');
  });
});
