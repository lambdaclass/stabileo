import { CODECHECK_URL, OPENSEES_REPORT, PAPER_URL, REPO_URL, ax, dossierUrl, errataUrl, type DossierId, type Region, type RegionFilter, type Theorem } from './data';
import type { AuditLocale } from './i18n';

export type MapState = 'deep' | 'mapped' | 'queued';
export type CountryId =
  | 'us' | 'ca' | 'mx' | 'gt' | 'pa' | 'co' | 'pe' | 'cl' | 'br' | 'ar'
  | 'eu' | 'uk' | 'de' | 'fr' | 'es' | 'tr' | 'ru' | 'cn' | 'kr' | 'jp' | 'vn' | 'in' | 'eg' | 'hk' | 'th';

export type MapCountry = { id: CountryId; region: Region; lon: number; lat: number; state: MapState; queued?: true };

export const MAP_COUNTRIES: readonly MapCountry[] = [
  { id: 'us', region: 'americas', lon: -98, lat: 39, state: 'deep', queued: true },
  { id: 'ca', region: 'americas', lon: -106, lat: 56, state: 'mapped', queued: true },
  { id: 'mx', region: 'americas', lon: -102, lat: 23.5, state: 'mapped', queued: true },
  { id: 'gt', region: 'americas', lon: -90.3, lat: 15.5, state: 'mapped' },
  { id: 'pa', region: 'americas', lon: -80, lat: 8.5, state: 'mapped' },
  { id: 'co', region: 'americas', lon: -73, lat: 4, state: 'mapped', queued: true },
  { id: 'pe', region: 'americas', lon: -75, lat: -10, state: 'mapped' },
  { id: 'br', region: 'americas', lon: -51, lat: -10, state: 'mapped', queued: true },
  { id: 'cl', region: 'americas', lon: -71, lat: -33, state: 'mapped', queued: true },
  { id: 'ar', region: 'argentina', lon: -64, lat: -34, state: 'deep' },
  { id: 'eu', region: 'europe', lon: 14, lat: 48, state: 'deep' },
  { id: 'uk', region: 'europe', lon: -2, lat: 53.5, state: 'mapped' },
  { id: 'fr', region: 'europe', lon: 2.5, lat: 46.5, state: 'mapped' },
  { id: 'es', region: 'europe', lon: -3.7, lat: 40.3, state: 'mapped' },
  { id: 'de', region: 'europe', lon: 10.4, lat: 51.2, state: 'mapped' },
  { id: 'tr', region: 'asia', lon: 35, lat: 39, state: 'mapped' },
  { id: 'eg', region: 'asia', lon: 30, lat: 26.5, state: 'mapped' },
  { id: 'ru', region: 'asia', lon: 90, lat: 60, state: 'mapped' },
  { id: 'in', region: 'asia', lon: 79, lat: 22, state: 'mapped', queued: true },
  { id: 'cn', region: 'asia', lon: 104, lat: 34, state: 'mapped' },
  { id: 'th', region: 'asia', lon: 101, lat: 15, state: 'mapped' },
  { id: 'vn', region: 'asia', lon: 106.5, lat: 16.5, state: 'mapped' },
  { id: 'hk', region: 'asia', lon: 114.2, lat: 22.3, state: 'mapped' },
  { id: 'kr', region: 'asia', lon: 127.8, lat: 36.5, state: 'mapped' },
  { id: 'jp', region: 'asia', lon: 138, lat: 36.5, state: 'queued', queued: true },
];

export const toggleRegion = (current: RegionFilter, next: Region): RegionFilter => (current === next ? 'all' : next);

export type RegionDossier = { region: Region; dossiers: readonly DossierId[]; theorems: readonly Theorem[] };

const cc = (module: string, name: string): Theorem => ({ name: `CodeContradictions.Auto.${module}.${name}`, file: `Auto/${module}.lean`, lib: 'CodeContradictions' });
const trans = (name: string): Theorem => ({ name: `CodeContradictions.Transcontinental.${name}`, file: 'TranscontinentalTheorems.lean', lib: 'CodeContradictions' });

export const REGION_DOSSIERS: Record<Region, RegionDossier> = {
  americas: { region: 'americas', dossiers: ['aci', 'aisc'], theorems: [cc('Aci31819Shear', 'c22_5_5_1_fc_Vn_318_19_monotone'), ax('asce_not_monotone'), ax('asce_snow_cliff'), ax('nse_wind_option_drop')] },
  europe: { region: 'europe', dossiers: ['cen'], theorems: [trans('ec3_heb400_s460_longer_column_passes_exact_curves'), cc('Eurocode8', 'c4_3_3_2_2_lambda_T_cliff_continuity_2_TC'), ax('en_stronger_grade_stronger')] },
  asia: { region: 'asia', dossiers: [], theorems: [ax('tbdy_torsion_step'), ax('sp20_factor_step'), ax('gb_factor_step'), ax('tcvn_monotone')] },
  argentina: { region: 'argentina', dossiers: ['inti'], theorems: [cc('Cirsoc103I', 'c7_3_4_double_R'), cc('Cirsoc103I', 'c6_2_2_Cmin_Z3_vs_Z2_SE_positive'), cc('Cirsoc301', 'F_5_2_continuity_Lr'), ax('cirsoc_drop_size')] },
};

export type FeedStatus = 'dossier' | 'upstream' | 'paper' | 'audit' | 'draft';
export type FeedFilter = 'all' | 'codes' | 'solver' | 'research';
export type EvidenceKind = 'lean' | 'repro' | 'sim' | 'audit';
export const FEED_FILTERS: readonly FeedFilter[] = ['all', 'codes', 'solver', 'research'];
export type FeedLink = { href: string; internal?: true };
export type FeedId = 'corrections' | 'aci' | 'cen' | 'opensees' | 'inti' | 'aisc' | 'legendre' | 'lineage' | 'codecheck';
export type FeedEntry = {
  id: FeedId;
  date: string;
  status: FeedStatus;
  evidence: EvidenceKind;
  category: Exclude<FeedFilter, 'all'>;
  link: FeedLink;
  trackerHref?: string;
  explorerHref?: '#explorer';
};

export const FEED: readonly FeedEntry[] = [
  { id: 'corrections', date: '2026-12-05', status: 'audit', evidence: 'audit', category: 'research', link: { href: `${REPO_URL}/blob/main/research/papers/codecheck/CHANGELOG.md` } },
  { id: 'aci', date: '2026-12-05', status: 'dossier', evidence: 'lean', category: 'codes', link: { href: dossierUrl('aci') }, trackerHref: '#tracker-aci', explorerHref: '#explorer' },
  { id: 'cen', date: '2026-12-05', status: 'dossier', evidence: 'lean', category: 'codes', link: { href: dossierUrl('cen') }, trackerHref: '#tracker-cen', explorerHref: '#explorer' },
  { id: 'opensees', date: '2026-12-04', status: 'upstream', evidence: 'repro', category: 'solver', link: { href: errataUrl(OPENSEES_REPORT) }, trackerHref: '#tracker-opensees' },
  { id: 'inti', date: '2026-12-04', status: 'dossier', evidence: 'lean', category: 'codes', link: { href: dossierUrl('inti') }, trackerHref: '#tracker-inti', explorerHref: '#explorer' },
  { id: 'aisc', date: '2026-12-04', status: 'dossier', evidence: 'lean', category: 'codes', link: { href: dossierUrl('aisc') }, trackerHref: '#tracker-aisc' },
  { id: 'legendre', date: '2026-12-04', status: 'paper', evidence: 'sim', category: 'research', link: { href: '/research/papers/legendre-shear-envelopes', internal: true } },
  { id: 'lineage', date: '2026-11-30', status: 'draft', evidence: 'lean', category: 'research', link: { href: PAPER_URL } },
  { id: 'codecheck', date: '2026-11-29', status: 'audit', evidence: 'lean', category: 'codes', link: { href: CODECHECK_URL }, explorerHref: '#explorer' },
];

export const ADDING_A_CODE = `${REPO_URL}/blob/main/research/papers/codecheck/README.md#adding-a-code`;
export const OPEN_PROBLEMS_URL = `${REPO_URL}/blob/main/lean/structlean/OPEN_PROBLEMS.md`;
export const PROVER_LOOP_URL = `${REPO_URL}/blob/main/lean/tools/autoresearch/README.md`;
export const VERIFY_URL = `${REPO_URL}/tree/main/verify`;
export const RESEARCH_URL = `${REPO_URL}/tree/main/research`;

const REPORT_TEMPLATES: Record<AuditLocale, { title: string; body: string }> = {
  en: {
    title: 'Code clause check request: ',
    body: [
      '**Standard and exact edition:**',
      '**Clause, table, or equation number:**',
      '**Unit system (SI or US customary) and design assumptions:**',
      '**Expected vs. observed calculated output (minimal worked example):**',
    ].join('\n'),
  },
  es: {
    title: 'Solicitud de revisión de cláusula: ',
    body: [
      '**Reglamento y edición exacta:**',
      '**Número de cláusula, tabla o ecuación:**',
      '**Sistema de unidades (SI o EE. UU.) e hipótesis de cálculo:**',
      '**Resultado esperado frente al calculado (ejemplo numérico mínimo):**',
    ].join('\n'),
  },
  pt: {
    title: 'Solicitação de verificação de cláusula: ',
    body: [
      '**Norma e edição exata:**',
      '**Número da cláusula, tabela ou equação:**',
      '**Sistema de unidades (SI ou americano) e hipóteses de cálculo:**',
      '**Resultado esperado vs. calculado (exemplo numérico mínimo):**',
    ].join('\n'),
  },
};

export function reportClauseUrl(locale: AuditLocale = 'en'): string {
  const tpl = REPORT_TEMPLATES[locale];
  return `${REPO_URL}/issues/new?title=${encodeURIComponent(tpl.title)}&body=${encodeURIComponent(tpl.body)}`;
}

export const REPORT_CLAUSE_URL = reportClauseUrl('en');

export type QueueItem = { id: 'nbr' | 'nch' | 'ntc' | 'nsr' | 'csa' | 'is' | 'aij' | 'asce'; code: string; country: CountryId; region: Region };

export const CODE_QUEUE: readonly QueueItem[] = [
  { id: 'nbr', code: 'NBR 6118 / 8800', country: 'br', region: 'americas' },
  { id: 'nch', code: 'NCh 433', country: 'cl', region: 'americas' },
  { id: 'ntc', code: 'NTC 2023', country: 'mx', region: 'americas' },
  { id: 'nsr', code: 'NSR-10', country: 'co', region: 'americas' },
  { id: 'csa', code: 'CSA S16 / NBC 2020', country: 'ca', region: 'americas' },
  { id: 'is', code: 'IS 456 / IS 1893', country: 'in', region: 'asia' },
  { id: 'aij', code: 'AIJ', country: 'jp', region: 'asia' },
  { id: 'asce', code: 'ASCE 7-22 · seismic & wind', country: 'us', region: 'americas' },
];

export type Difficulty = 'hard' | 'veryHard' | 'grand';
export type DifficultyFilter = 'all' | Difficulty;
export const DIFFICULTIES: readonly Difficulty[] = ['hard', 'veryHard', 'grand'];
export type OpenProblemId = 'OP-01' | 'OP-02' | 'OP-03' | 'OP-04' | 'OP-05' | 'OP-06' | 'OP-07' | 'OP-08' | 'OP-09' | 'OP-10' | 'OP-11' | 'OP-12';
export type OpenProblem = { id: OpenProblemId; difficulty: Difficulty; anchor: string; lineage: string };

export const OPEN_PROBLEMS: readonly OpenProblem[] = [
  { id: 'OP-01', difficulty: 'veryHard', anchor: 'op-01-full-global-bellman-optimality-for-active-plastic-bilinear-ratcheting', lineage: 'FrictionIsolator · Paper 07' },
  { id: 'OP-02', difficulty: 'grand', anchor: 'op-02-multi-dof-nonlinear-bellman-optimality--interstory-coupling', lineage: 'RockingOverturning · FrictionIsolator' },
  { id: 'OP-03', difficulty: 'grand', anchor: 'op-03-non-associative-elastic-plastic-shakedown-beyond-melan-1936', lineage: 'FrictionalDuality · GeomechanicsLimit' },
  { id: 'OP-04', difficulty: 'hard', anchor: 'op-04-waveform-free-blast-pressureimpulse-ptext--i-iso-damage-curves-biggs-1964', lineage: 'RockingOverturning · FrictionIsolator' },
  { id: 'OP-05', difficulty: 'veryHard', anchor: 'op-05-concrete-cohesive-crack-bažant-size-effect-snap-back', lineage: 'GeomechanicsLimit · ContinuumFEM' },
  { id: 'OP-06', difficulty: 'veryHard', anchor: 'op-06-gravity-dam-pressurized-heel-crack-hydro-fracture--uplift-coupling', lineage: 'GeomechanicsLimit · Paper 11' },
  { id: 'OP-07', difficulty: 'hard', anchor: 'op-07-high-speed-rail-moving-load-resonance--critical-track-velocity', lineage: 'FrictionIsolator · ContinuumFEM' },
  { id: 'OP-08', difficulty: 'veryHard', anchor: 'op-08-finite-duration-rocking-multi-impact-optimality', lineage: 'RockingOverturning · Paper 06' },
  { id: 'OP-09', difficulty: 'veryHard', anchor: 'op-09-3d-polyhedral-non-associative-discontinuity-classification', lineage: 'FrictionalDuality3D · Paper 10' },
  { id: 'OP-10', difficulty: 'grand', anchor: 'op-10-stochastic-itôfreidlinwentzell-collapse-fragility-cutoffs', lineage: 'StochasticFragility · Paper 09' },
  { id: 'OP-11', difficulty: 'veryHard', anchor: 'op-11-coupled-rockingsliding-overturning-phase-diagram', lineage: 'RockingOverturning · FrictionIsolator' },
  { id: 'OP-12', difficulty: 'grand', anchor: 'op-12-nonlinear-3d-tensegrity-finite-strain-snap-through--global-prestress-stability', lineage: 'CertifiedTrussOpt · TensegrityCables' },
];

export const OPEN_PROBLEM_COUNT = OPEN_PROBLEMS.length;
export const openProblemUrl = (p: Pick<OpenProblem, 'anchor'>) => `${OPEN_PROBLEMS_URL}#${p.anchor}`;

export type BaselineId = 'base04' | 'base03' | 'base02' | 'base01';
export type BaselineEntry = {
  id: BaselineId;
  code: string;
  commit: string;
  date: string;
  track: 'codes' | 'solver' | 'theorems';
  parentIds: readonly string[];
  href: string;
  checkHref: string;
};

const STRUCTLEAN_COMMIT = 'ad511f3e2c5fdac7e4a9afd06372aac1162b3fa7';
const OPENSEES_COMMIT = 'd5bc81dd9442be2d5cb79d7ab7ca86b90f1f8646';
const LEAN_WORKFLOW_URL = `${REPO_URL}/blob/${STRUCTLEAN_COMMIT}/.github/workflows/lean.yml`;

export const VERIFIED_BASELINE: readonly BaselineEntry[] = [
  { id: 'base04', code: 'BASE-04', commit: STRUCTLEAN_COMMIT.slice(0, 7), date: '2026-12-06', track: 'theorems', parentIds: [], href: `${REPO_URL}/blob/${STRUCTLEAN_COMMIT}/lean/structlean/README.md`, checkHref: LEAN_WORKFLOW_URL },
  { id: 'base03', code: 'BASE-03', commit: STRUCTLEAN_COMMIT.slice(0, 7), date: '2026-12-05', track: 'codes', parentIds: ['BASE-01'], href: `${REPO_URL}/tree/${STRUCTLEAN_COMMIT}/lean/CodeContradictions`, checkHref: LEAN_WORKFLOW_URL },
  { id: 'base02', code: 'BASE-02', commit: OPENSEES_COMMIT.slice(0, 7), date: '2026-12-04', track: 'solver', parentIds: [], href: `${REPO_URL}/blob/${OPENSEES_COMMIT}/research/papers/docs/errata/${OPENSEES_REPORT}`, checkHref: `${REPO_URL}/blob/${OPENSEES_COMMIT}/research/papers/docs/errata/${OPENSEES_REPORT}` },
  { id: 'base01', code: 'BASE-01', commit: STRUCTLEAN_COMMIT.slice(0, 7), date: '2026-11-30', track: 'codes', parentIds: [], href: `${REPO_URL}/tree/${STRUCTLEAN_COMMIT}/lean/BuildingCodes`, checkHref: LEAN_WORKFLOW_URL },
];

export type SolverTarget = { id: 'shells' | 'masonry' | 'pdelta' | 'differential'; href: string };

export const SOLVER_TARGETS: readonly SolverTarget[] = [
  { id: 'shells', href: RESEARCH_URL },
  { id: 'masonry', href: RESEARCH_URL },
  { id: 'pdelta', href: VERIFY_URL },
  { id: 'differential', href: RESEARCH_URL },
];

export type BoardTab = 'codes' | 'theorems' | 'solvers';
export const BOARD_TABS: readonly BoardTab[] = ['codes', 'theorems', 'solvers'];

export const LAKE_REQUIRE = ['[[require]]', 'name = "structlean"', 'git = "https://github.com/lambdaclass/stabileo"', 'rev = "main"', 'subDir = "lean"'].join('\n');
export const LAKE_VERIFY = '(cd lean && lake exe cache get && lake build && ./scripts/check-axioms.sh)';

export type TrackId = 'a' | 'b' | 'c';
export const TRACKS: readonly { id: TrackId; href: string }[] = [
  { id: 'a', href: ADDING_A_CODE },
  { id: 'b', href: OPEN_PROBLEMS_URL },
  { id: 'c', href: VERIFY_URL },
];
export const STAGES = ['spec', 'gate', 'smt', 'lean', 'review', 'feed'] as const;
export type StageId = (typeof STAGES)[number];
