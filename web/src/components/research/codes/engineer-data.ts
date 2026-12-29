import { CODES, DOSSIERS, FINDINGS, HUB, REPO_URL, STATS, type CodeId, type DossierId, type Region, type RegionFilter } from './data';
import { CODE_QUEUE, OPEN_PROBLEMS, type CountryId, type OpenProblemId, type QueueItem } from './hub';
import type { ScenarioId } from './cliffs';

export type EvidenceTier = 'proved' | 'counterexample' | 'editorial' | 'simulation' | 'repro';
export const EVIDENCE_TIERS: readonly EvidenceTier[] = ['proved', 'counterexample', 'editorial', 'simulation', 'repro'];

export type DiscoveryPillar = 'mechanics' | 'ai' | 'software' | 'codes';
export type DiscoveryFilter = 'all' | DiscoveryPillar;
export const DISCOVERY_FILTERS: readonly DiscoveryFilter[] = ['all', 'mechanics', 'ai', 'software', 'codes'];

export type DiscoveryId =
  | 'op09Ai'
  | 'legendreFrame'
  | 'ec3Column'
  | 'openseesRollback'
  | 'aciShear'
  | 'cirsocDriftZones'
  | 'aiscHss'
  | 'masonryDuality'
  | 'seismicPounding'
  | 'biaxialYield'
  | 'certifyEngine'
  | 'globalReliability';

export type DiscoveryAction =
  | { kind: 'paper'; number: string }
  | { kind: 'external'; href: string }
  | { kind: 'demo'; scenarioId: ScenarioId }
  | { kind: 'section'; id: string; region?: RegionFilter; query?: string };

export type DiscoveryItem = {
  id: DiscoveryId;
  pillar: DiscoveryPillar;
  evidence: EvidenceTier;
  action: DiscoveryAction;
  secondaryAction?: DiscoveryAction;
};

export const DISCOVERIES: readonly DiscoveryItem[] = [
  {
    id: 'op09Ai',
    pillar: 'ai',
    evidence: 'proved',
    action: { kind: 'external', href: `${REPO_URL}/blob/main/lean/FrictionalDuality/PolyhedralDiscontinuity3D.lean` },
    secondaryAction: { kind: 'external', href: `${REPO_URL}/pull/2797` },
  },
  {
    id: 'legendreFrame',
    pillar: 'mechanics',
    evidence: 'simulation',
    action: { kind: 'paper', number: '04' },
  },
  {
    id: 'openseesRollback',
    pillar: 'software',
    evidence: 'repro',
    action: { kind: 'external', href: `${REPO_URL}/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md` },
  },
  {
    id: 'ec3Column',
    pillar: 'codes',
    evidence: 'proved',
    action: { kind: 'demo', scenarioId: 'column' },
  },
  {
    id: 'aciShear',
    pillar: 'codes',
    evidence: 'proved',
    action: { kind: 'demo', scenarioId: 'shear' },
  },
  {
    id: 'cirsocDriftZones',
    pillar: 'codes',
    evidence: 'proved',
    action: { kind: 'demo', scenarioId: 'zones' },
  },
  {
    id: 'masonryDuality',
    pillar: 'mechanics',
    evidence: 'proved',
    action: { kind: 'paper', number: '10' },
  },
  {
    id: 'seismicPounding',
    pillar: 'mechanics',
    evidence: 'proved',
    action: { kind: 'paper', number: '17' },
  },
  {
    id: 'certifyEngine',
    pillar: 'software',
    evidence: 'proved',
    action: { kind: 'section', id: 'software' },
  },
  {
    id: 'aiscHss',
    pillar: 'codes',
    evidence: 'proved',
    action: { kind: 'section', id: 'findings', region: 'americas', query: 'ANSI/AISC 360-22' },
  },
  {
    id: 'biaxialYield',
    pillar: 'mechanics',
    evidence: 'proved',
    action: { kind: 'paper', number: '01' },
  },
  {
    id: 'globalReliability',
    pillar: 'codes',
    evidence: 'proved',
    action: { kind: 'section', id: 'charts' },
  },
];

export type LookupStatus = 'audited' | 'surveyed' | 'queued';

export type CodeDirectoryEntry = {
  id: string;
  name: string;
  country: CountryId;
  region: Region;
  status: LookupStatus;
  codeId?: CodeId;
  queueId?: QueueItem['id'];
  scenarioId?: ScenarioId;
  dossier?: DossierId;
  parentCode?: string;
  aliases: readonly string[];
};

export const CODE_DIRECTORY: readonly CodeDirectoryEntry[] = [
  {
    id: 'aci318',
    name: 'ACI 318-19 / 318-25',
    country: 'us',
    region: 'americas',
    status: 'audited',
    codeId: 'aci318',
    scenarioId: 'shear',
    dossier: 'aci',
    aliases: ['aci', '318', 'concrete', 'hormigon', 'concreto', 'shear', 'corte', 'cisalhamento', '22.5.5.1', 'usa', 'us'],
  },
  {
    id: 'aisc360',
    name: 'ANSI/AISC 360-22',
    country: 'us',
    region: 'americas',
    status: 'audited',
    codeId: 'aisc360',
    dossier: 'aisc',
    aliases: ['aisc', '360', 'steel', 'acero', 'aco', 'hss', 'e7.2', 'f3.2', 'g2.1', 'usa', 'us'],
  },
  {
    id: 'asce7',
    name: 'ASCE 7-22',
    country: 'us',
    region: 'americas',
    status: 'surveyed',
    codeId: 'asce7',
    queueId: 'asce',
    scenarioId: 'partition',
    aliases: ['asce', '7-22', 'loads', 'cargas', 'snow', 'nieve', 'neve', 'partition', 'tabiques', 'divisoria', 'wind', 'seismic'],
  },
  {
    id: 'ec3',
    name: 'EN 1993-1-1 / EN 1993-1-5 (Eurocode 3)',
    country: 'eu',
    region: 'europe',
    status: 'audited',
    codeId: 'ec3',
    scenarioId: 'column',
    dossier: 'cen',
    aliases: ['ec3', 'eurocode 3', 'eurocodigo 3', 'en 1993', '1993', 'steel', 'acero', 'aco', 'heb 400', '6.3.3', '6.62', 'europe', 'cen'],
  },
  {
    id: 'ec8',
    name: 'EN 1998-1:2004 (Eurocode 8)',
    country: 'eu',
    region: 'europe',
    status: 'audited',
    codeId: 'ec8',
    dossier: 'cen',
    aliases: ['ec8', 'eurocode 8', 'eurocodigo 8', 'en 1998', '1998', 'seismic', 'sismico', 'europe', 'cen', '4.3.3.2.2'],
  },
  {
    id: 'cirsoc103',
    name: 'INPRES-CIRSOC 103 Parte I (2018)',
    country: 'ar',
    region: 'argentina',
    status: 'audited',
    codeId: 'cirsoc103',
    scenarioId: 'zones',
    dossier: 'inti',
    aliases: ['cirsoc 103', 'inpres', '103', 'argentina', 'sismo', 'seismic', 'drift', 'deriva', 'distorsion', '7.3.4', '6.2.2', 'hospital'],
  },
  {
    id: 'cirsoc201',
    name: 'CIRSOC 201-2025',
    country: 'ar',
    region: 'argentina',
    status: 'audited',
    codeId: 'cirsoc201',
    scenarioId: 'shear',
    dossier: 'inti',
    parentCode: 'ACI 318-19',
    aliases: ['cirsoc 201', '201', 'argentina', 'hormigon', 'concrete', 'concreto', '11.6.1', 'wall', 'tabique', 'muro'],
  },
  {
    id: 'cirsoc301',
    name: 'CIRSOC 301-2018',
    country: 'ar',
    region: 'argentina',
    status: 'audited',
    codeId: 'cirsoc301',
    scenarioId: 'girder',
    dossier: 'inti',
    parentCode: 'ANSI/AISC 360',
    aliases: ['cirsoc 301', '301', 'argentina', 'acero', 'steel', 'aco', 'f.5.2', 'f.5.3', 'f.7', 'lr'],
  },
  {
    id: 'nbr',
    name: 'NBR 6118 / NBR 8800',
    country: 'br',
    region: 'americas',
    status: 'queued',
    queueId: 'nbr',
    parentCode: 'EN 1992-1-1',
    aliases: ['nbr', '6118', '8800', 'abnt', 'brazil', 'brasil', 'concreto', 'aco'],
  },
  {
    id: 'nch',
    name: 'NCh 433 / NCh 1537',
    country: 'cl',
    region: 'americas',
    status: 'queued',
    queueId: 'nch',
    parentCode: 'ASCE 7-22 (wind) · Chilean seismic lineage',
    aliases: ['nch', '433', '1537', '432', 'chile', 'sismo', 'seismic'],
  },
  {
    id: 'ntc',
    name: 'NTC 2023 (Mexico City)',
    country: 'mx',
    region: 'americas',
    status: 'queued',
    queueId: 'ntc',
    aliases: ['ntc', '2023', 'mexico', 'cdmx', 'sismo', 'concreto'],
  },
  {
    id: 'nsr',
    name: 'NSR-10 (Colombia)',
    country: 'co',
    region: 'americas',
    status: 'queued',
    queueId: 'nsr',
    parentCode: 'ASCE 7-05 & ACI 318S-08',
    aliases: ['nsr', 'nsr-10', 'colombia', 'titulo b', 'titulo c'],
  },
  {
    id: 'csa',
    name: 'CSA S16 / NBC 2020',
    country: 'ca',
    region: 'americas',
    status: 'queued',
    queueId: 'csa',
    aliases: ['csa', 's16', 'nbc', '2020', 'canada'],
  },
  {
    id: 'is',
    name: 'IS 456 / IS 1893',
    country: 'in',
    region: 'asia',
    status: 'queued',
    queueId: 'is',
    aliases: ['is 456', 'is 1893', '456', '1893', 'india', 'concrete', 'seismic'],
  },
  {
    id: 'aij',
    name: 'AIJ (Japan)',
    country: 'jp',
    region: 'asia',
    status: 'queued',
    queueId: 'aij',
    aliases: ['aij', 'japan', 'japon', 'japao'],
  },
  {
    id: 'tbdy',
    name: 'TBDY 2018 (Turkey)',
    country: 'tr',
    region: 'asia',
    status: 'surveyed',
    codeId: 'tbdy',
    scenarioId: 'torsion',
    aliases: ['tbdy', '2018', 'turkey', 'turquia', 'torsion', 'torsao'],
  },
  {
    id: 'sp20',
    name: 'SP 20.13330 (Russia)',
    country: 'ru',
    region: 'asia',
    status: 'surveyed',
    codeId: 'sp20',
    scenarioId: 'factors',
    aliases: ['sp 20', 'sp20', '13330', 'russia', 'rusia'],
  },
  {
    id: 'gb55001',
    name: 'GB 55001 (China)',
    country: 'cn',
    region: 'asia',
    status: 'surveyed',
    codeId: 'gb55001',
    scenarioId: 'factors',
    aliases: ['gb', '55001', 'china'],
  },
  {
    id: 'nse',
    name: 'AGIES NSE 7.1-2024 (Guatemala)',
    country: 'gt',
    region: 'americas',
    status: 'surveyed',
    codeId: 'nse',
    parentCode: 'ASCE 7',
    aliases: ['nse', 'agies', 'guatemala', 'wind', 'viento', 'vento'],
  },
];

export const QUICK_PICK_IDS = ['aci318', 'aisc360', 'asce7', 'ec3', 'cirsoc103', 'nbr'] as const;
export type QuickPickId = (typeof QUICK_PICK_IDS)[number];

export function directoryEntryOf(id: string): CodeDirectoryEntry | undefined {
  return CODE_DIRECTORY.find((entry) => entry.id === id);
}

export function foldText(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function searchCodeDirectory(raw: string): CodeDirectoryEntry[] {
  const tokens = foldText(raw.trim()).split(/\s+/).filter(Boolean);
  if (!tokens.length) return [...CODE_DIRECTORY];
  return CODE_DIRECTORY.filter((entry) => {
    const haystack = foldText([entry.name, entry.id, entry.parentCode ?? '', ...entry.aliases].join(' '));
    return tokens.every((tok) => haystack.includes(tok));
  });
}

export function codeSummaryCounts(entry: CodeDirectoryEntry): { contradictions: number; proofs: number; findingsCount: number } {
  if (!entry.codeId) return { contradictions: 0, proofs: 0, findingsCount: 0 };
  const code = CODES.find((c) => c.id === entry.codeId);
  const findingsCount = FINDINGS.filter((f) => f.codes.includes(entry.codeId!)).length;
  if (!code?.codecheck) return { contradictions: 0, proofs: 0, findingsCount };
  return {
    contradictions: code.codecheck.contradictions,
    proofs: code.codecheck.autoProofs + code.codecheck.handProofs,
    findingsCount,
  };
}

export type TopCliffId = 'aciShear' | 'cirsocDrift' | 'cirsocHospital' | 'aiscHss' | 'asceLoads';

export type TopCliffCard = {
  id: TopCliffId;
  findingId: string;
  codeId: CodeId;
  scenarioId?: ScenarioId;
  evidence: EvidenceTier;
  hasEquationDiff?: true;
};

export const TOP_CLIFFS: readonly TopCliffCard[] = [
  { id: 'aciShear', findingId: 'aci-shear', codeId: 'aci318', scenarioId: 'shear', evidence: 'proved' },
  { id: 'cirsocDrift', findingId: 'c103-drift', codeId: 'cirsoc103', evidence: 'proved', hasEquationDiff: true },
  { id: 'cirsocHospital', findingId: 'c103-zones', codeId: 'cirsoc103', scenarioId: 'zones', evidence: 'proved' },
  { id: 'aiscHss', findingId: 'aisc-e72', codeId: 'aisc360', evidence: 'proved' },
  { id: 'asceLoads', findingId: 'asce-partition', codeId: 'asce7', scenarioId: 'partition', evidence: 'proved' },
];

export const OP09_MILESTONE = {
  problemId: 'OP-09' as OpenProblemId,
  theorem: 'op09_3d_polyhedral_discontinuity_classification',
  model: 'Goedel-Prover-V3-FP8',
  date: '2026-12-07',
  proofHref: `${REPO_URL}/blob/main/lean/FrictionalDuality/PolyhedralDiscontinuity3D.lean`,
  prHref: `${REPO_URL}/pull/2797`,
  prNumber: 2797,
} as const;

export type CertifyItemId = 'static' | 'buckling' | 'modal' | 'plastic' | 'combinations' | 'pdelta' | 'shells' | 'timeHistory';

export const CERTIFY_MATRIX: readonly { id: CertifyItemId; status: 'certified' | 'open' }[] = [
  { id: 'static', status: 'certified' },
  { id: 'buckling', status: 'certified' },
  { id: 'modal', status: 'certified' },
  { id: 'plastic', status: 'certified' },
  { id: 'combinations', status: 'certified' },
  { id: 'pdelta', status: 'open' },
  { id: 'shells', status: 'open' },
  { id: 'timeHistory', status: 'open' },
];

export type FeaturedPaperId = 'p04' | 'p06' | 'p07' | 'p10';
export const FEATURED_PAPERS: readonly { id: FeaturedPaperId; number: string; evidence: EvidenceTier }[] = [
  { id: 'p04', number: '04', evidence: 'simulation' },
  { id: 'p06', number: '06', evidence: 'proved' },
  { id: 'p07', number: '07', evidence: 'proved' },
  { id: 'p10', number: '10', evidence: 'proved' },
];

export const ENGINEER_OP_PREVIEW: readonly OpenProblemId[] = ['OP-04', 'OP-06', 'OP-07', 'OP-09'];

export type RoleTabId = 'engineer' | 'committee' | 'researcher' | 'ai';
export const ROLE_TABS: readonly RoleTabId[] = ['engineer', 'committee', 'researcher', 'ai'];

export type CodeBrowserTab = 'findings' | 'map' | 'charts';
export const CODE_BROWSER_TABS: readonly CodeBrowserTab[] = ['findings', 'map', 'charts'];

export const SUBMISSION_CATEGORIES = [
  'code_clause',
  'solver_disagreement',
  'open_problem',
  'committee_reply',
] as const;
export type SubmissionCategory = (typeof SUBMISSION_CATEGORIES)[number];

export type ReportDraft = {
  category?: SubmissionCategory;
  target: string;
  inputs: string;
  expectedVsActual: string;
  contactEmail?: string;
};

export function formatEngineerReport(draft: ReportDraft, labels: { target: string; inputs: string; expected: string }): string {
  return [
    `**${labels.target}:** ${draft.target.trim() || '—'}`,
    `**${labels.inputs}:** ${draft.inputs.trim() || '—'}`,
    `**${labels.expected}:** ${draft.expectedVsActual.trim() || '—'}`,
  ].join('\n\n');
}

export function buildPrefilledIssueUrl(titlePrefix: string, draft: ReportDraft, labels: { target: string; inputs: string; expected: string }): string {
  const shortTarget = Array.from(draft.target.trim()).slice(0, 70).join('');
  const title = shortTarget ? `${titlePrefix}${shortTarget}` : titlePrefix;
  const body = formatEngineerReport(draft, labels);
  return `${REPO_URL}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}

export const DERIVED_COUNTS = {
  surveyedCodes: HUB.mapped,
  jurisdictions: 28,
  auditedCodes: STATS.codes,
  clauseChecks: STATS.checks,
  contradictions: STATS.findings,
  codeProofs: STATS.proofs,
  dossiers: Object.keys(DOSSIERS).length,
  libraries: HUB.libraries,
  declarations: HUB.declarations,
  mechanicsDeclarations: HUB.declarations - STATS.proofs - 71,
  openProblems: OPEN_PROBLEMS.length,
  queuedCodes: CODE_QUEUE.length,
} as const;
