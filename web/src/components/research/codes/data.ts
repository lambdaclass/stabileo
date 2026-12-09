export const CODE_AUDIT_PATH = '/autoresearch';

export const REPO_URL = 'https://github.com/lambdaclass/stabileo';
export const LEAN_TREE = `${REPO_URL}/tree/main/lean`;
export const LEAN_ROOT = `${LEAN_TREE}/CodeContradictions`;
export const BUILDING_CODES_ROOT = `${LEAN_TREE}/BuildingCodes`;
export const ERRATA_ROOT = `${REPO_URL}/blob/main/research/papers/docs/errata`;
export const REPORT_URL = `${REPO_URL}/blob/main/research/papers/findings/REPORT.md`;
export const CODECHECK_URL = `${REPO_URL}/tree/main/research/papers/codecheck`;
export const PAPER_URL = `${REPO_URL}/blob/main/research/papers/building-codes/research/PAPER.md`;

export const REPRODUCE = ['(cd lean && lake build CodeContradictions BuildingCodes)', 'python3 -I research/papers/codecheck/run.py'] as const;

export const STATS = { codes: 7, continents: 3, checks: 248, findings: 57, proofs: 61, autoProofs: 46, handProofs: 15, dossiers: 4 } as const;

export const HUB = { mapped: 69, edges: 70, deep: 7, libraries: 19, declarations: 1680, sorry: 0, findings: 57, axioms: 12, dossiers: 4, upstream: 1 } as const;

export type Region = 'americas' | 'europe' | 'asia' | 'argentina';
export const REGIONS: readonly Region[] = ['americas', 'europe', 'asia', 'argentina'];

export type LeanLib = 'CodeContradictions' | 'BuildingCodes';
export type CodeId = 'cirsoc301' | 'cirsoc201' | 'cirsoc103' | 'aci318' | 'aisc360' | 'ec3' | 'ec8' | 'asce7' | 'partitions6' | 'nse' | 'tbdy' | 'sp20' | 'gb55001';
export type DossierId = 'inti' | 'aisc' | 'aci' | 'cen';
export type Theorem = { name: string; file: string; lib: LeanLib };

export const DOSSIERS: Record<DossierId, { file: string; lang: 'es' | 'en' }> = {
  inti: { file: 'INTI-CIRSOC-erratas-verificadas-es.md', lang: 'es' },
  aisc: { file: 'AISC-360-22-errata-note-en.md', lang: 'en' },
  aci: { file: 'ACI-318-19-25-shear-errata-note-en.md', lang: 'en' },
  cen: { file: 'CEN-TC250-Eurocode-3-8-technical-note-en.md', lang: 'en' },
};

export const OPENSEES_REPORT = 'OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md';
export const OPENSEES_ISSUE_URL = 'https://github.com/OpenSees/OpenSees/issues/1874';
export const OPENSEES_ISSUE_LABEL = 'OpenSees#1874';

export const dossierUrl = (id: DossierId) => `${ERRATA_ROOT}/${DOSSIERS[id].file}`;
export const errataUrl = (file: string) => `${ERRATA_ROOT}/${file}`;
export const leanUrl = (t: { file: string; lib: LeanLib }) => `${LEAN_TREE}/${t.lib}/${t.file}`;

export type Codecheck = { examples: string | null; contradictions: number; autoProofs: number; handProofs: number };

export type CodeEntry = {
  id: CodeId;
  regions: readonly Region[];
  name: string;
  module: { file: string; lib: LeanLib };
  dossier?: DossierId;
  codecheck?: Codecheck;
};

const cc = (file: string) => ({ file, lib: 'CodeContradictions' as const });
const axiomsModule = { file: 'Axioms.lean', lib: 'BuildingCodes' as const };

export const CODES: readonly CodeEntry[] = [
  { id: 'aci318', regions: ['americas'], name: 'ACI 318-19 / 318-25', dossier: 'aci', module: cc('Auto/Aci31819Shear.lean'), codecheck: { examples: '3/3', contradictions: 8, autoProofs: 6, handProofs: 3 } },
  { id: 'aisc360', regions: ['americas'], name: 'ANSI/AISC 360-22', dossier: 'aisc', module: cc('Auto/Aisc36022.lean'), codecheck: { examples: '3/3', contradictions: 4, autoProofs: 4, handProofs: 0 } },
  { id: 'asce7', regions: ['americas'], name: 'ASCE 7-22', module: axiomsModule },
  { id: 'partitions6', regions: ['americas', 'europe', 'asia', 'argentina'], name: 'ASCE 7-22 · CIRSOC 101-2025 · NCh 1537 · KDS 41 12 00 · REP-2021 · EN 1991-1-1 German NA', module: axiomsModule },
  { id: 'nse', regions: ['americas'], name: 'AGIES NSE 7.1-2024 · NSE 2-2024', module: axiomsModule },
  { id: 'ec3', regions: ['europe'], name: 'EN 1993-1-1:2005 · EN 1993-1-5:2006', dossier: 'cen', module: cc('Auto/Eurocode3.lean'), codecheck: { examples: '3/3', contradictions: 8, autoProofs: 8, handProofs: 2 } },
  { id: 'ec8', regions: ['europe'], name: 'EN 1998-1:2004', dossier: 'cen', module: cc('Auto/Eurocode8.lean'), codecheck: { examples: '3/3', contradictions: 3, autoProofs: 3, handProofs: 1 } },
  { id: 'tbdy', regions: ['asia'], name: 'TBDY 2018', module: axiomsModule },
  { id: 'sp20', regions: ['asia'], name: 'SP 20.13330', module: axiomsModule },
  { id: 'gb55001', regions: ['asia'], name: 'GB 55001', module: axiomsModule },
  { id: 'cirsoc301', regions: ['argentina'], name: 'CIRSOC 301-2018', dossier: 'inti', module: cc('Auto/Cirsoc301.lean'), codecheck: { examples: '4/4', contradictions: 18, autoProofs: 13, handProofs: 9 } },
  { id: 'cirsoc201', regions: ['argentina'], name: 'CIRSOC 201-2025', dossier: 'inti', module: cc('Auto/Cirsoc201Aci318.lean'), codecheck: { examples: null, contradictions: 2, autoProofs: 2, handProofs: 0 } },
  { id: 'cirsoc103', regions: ['argentina'], name: 'INPRES-CIRSOC 103 Parte I (2018)', dossier: 'inti', module: cc('Auto/Cirsoc103I.lean'), codecheck: { examples: '4/4', contradictions: 14, autoProofs: 10, handProofs: 0 } },
];

export const AUDITED_CODES = CODES.filter((c) => c.codecheck);

export type Scope = 'upstream' | 'local';

export type Finding = {
  id: string;
  codes: readonly CodeId[];
  tier: 1 | 2;
  scope: Scope;
  source: 'codecheck' | 'paper';
  mitigated?: true;
  observation?: true;
  theorems: readonly Theorem[];
};

const auto = (module: string, name: string): Theorem => ({ name: `CodeContradictions.Auto.${module}.${name}`, file: `Auto/${module}.lean`, lib: 'CodeContradictions' });
const trans = (name: string): Theorem => ({ name: `CodeContradictions.Transcontinental.${name}`, file: 'TranscontinentalTheorems.lean', lib: 'CodeContradictions' });
export const ax = (name: string): Theorem => ({ name: `Axioms.${name}`, file: 'Axioms.lean', lib: 'BuildingCodes' });

const checked = (f: Omit<Finding, 'source'>): Finding => ({ ...f, source: 'codecheck' });
const surveyed = (f: Omit<Finding, 'source'>): Finding => ({ ...f, source: 'paper' });

export const FINDINGS: readonly Finding[] = [
  checked({ id: 'aci-shear', codes: ['aci318', 'cirsoc201'], tier: 2, scope: 'upstream', theorems: [auto('Aci31819Shear', 'c22_5_5_1_fc_Vn_318_19_monotone'), auto('Aci31819Shear', 'c22_5_5_1_1_fc_Vn_318_25_monotone'), trans('aci318_25_fc_Vn_residual_cliff_exact'), ax('aci_shear_cliff')] }),
  surveyed({ id: 'aci-017', codes: ['aci318', 'cirsoc201'], tier: 1, scope: 'upstream', observation: true, theorems: [ax('aci_017_unsafe'), ax('cirsoc_sixth_closer')] }),
  surveyed({ id: 'aci14-phi', codes: ['aci318'], tier: 2, scope: 'upstream', mitigated: true, theorems: [ax('aci14_stronger_grade_weaker'), ax('aci19_tension_controlled_monotone')] }),
  checked({ id: 'aisc-e72', codes: ['aisc360'], tier: 1, scope: 'upstream', theorems: [auto('Aisc36022', 'E7_2_round_HSS_continuity_0_11_E_Fy'), auto('Aisc36022', 'E7_2_round_HSS_monotone')] }),
  checked({ id: 'aisc-f32', codes: ['aisc360'], tier: 2, scope: 'upstream', theorems: [auto('Aisc36022', 'F3_2_rolled_continuity_lamrf'), ax('aisc_F3_rolled_drops')] }),
  checked({ id: 'aisc-g21', codes: ['aisc360'], tier: 2, scope: 'upstream', theorems: [auto('Aisc36022', 'G2_1_kv_continuity_a_h_3_0')] }),
  surveyed({ id: 'asce-partition', codes: ['asce7'], tier: 2, scope: 'upstream', theorems: [ax('asce_not_monotone'), ax('taper_monotone'), ax('taper_never_below_cirsoc')] }),
  surveyed({ id: 'asce-snow', codes: ['asce7'], tier: 2, scope: 'upstream', theorems: [ax('asce_snow_cliff'), ax('cirsoc_snow_cliff'), ax('taper_snow_never_below')] }),
  surveyed({ id: 'partition-cutoff', codes: ['partitions6'], tier: 2, scope: 'upstream', theorems: [ax('cutoff_not_monotone'), ax('cirsoc_drop_size')] }),
  surveyed({ id: 'nse-wind', codes: ['nse'], tier: 1, scope: 'local', theorems: [ax('nse_wind_option_drop')] }),
  checked({ id: 'ec3-662', codes: ['ec3'], tier: 2, scope: 'upstream', theorems: [trans('ec3_heb400_s460_longer_column_passes_exact_curves'), auto('Eurocode3', 'c6_3_3_Eq6_62_longer_passes_monotone')] }),
  checked({ id: 'ec3-b1b2', codes: ['ec3'], tier: 2, scope: 'upstream', theorems: [trans('ec3_table_B1_vs_B2_model_gap'), auto('Eurocode3', 'AnnexB_B1_vs_B2_Class12'), auto('Eurocode3', 'AnnexB_B1_vs_B2_Class34')] }),
  checked({ id: 'ec3-42e', codes: ['ec3'], tier: 2, scope: 'upstream', mitigated: true, theorems: [auto('Eurocode3', 'c5_5_1_5_internal_comp_Class3_4_continuity_42_2005_Table_5_2_Class_3_limit')] }),
  checked({ id: 'ec3-class23', codes: ['ec3'], tier: 2, scope: 'upstream', mitigated: true, theorems: [auto('Eurocode3', 'c6_2_5_fy_Class2_3_cliff_continuity_fy_where_c_tf_10')] }),
  checked({ id: 'ec8-lambda', codes: ['ec8'], tier: 2, scope: 'upstream', theorems: [auto('Eurocode8', 'c4_3_3_2_2_lambda_T_cliff_continuity_2_TC'), trans('ec8_lambda_ramp_continuous_and_monotone')] }),
  checked({ id: 'ec8-theta', codes: ['ec8'], tier: 2, scope: 'upstream', theorems: [auto('Eurocode8', 'c4_4_2_2_pdelta_theta_cliff_continuity_0_10')] }),
  surveyed({ id: 'tbdy-torsion', codes: ['tbdy'], tier: 2, scope: 'local', theorems: [ax('tbdy_torsion_step')] }),
  surveyed({ id: 'sp20-step', codes: ['sp20'], tier: 2, scope: 'local', theorems: [ax('sp20_factor_step')] }),
  surveyed({ id: 'gb-step', codes: ['gb55001'], tier: 2, scope: 'local', theorems: [ax('gb_factor_step')] }),
  checked({ id: 'c301-pole', codes: ['cirsoc301'], tier: 1, scope: 'local', theorems: [auto('Cirsoc301', 'F_7_4_positive'), auto('Cirsoc301', 'F_7_16_printed_vs_fixed')] }),
  checked({ id: 'c301-lr', codes: ['cirsoc301'], tier: 1, scope: 'local', theorems: [auto('Cirsoc301', 'F_5_2_continuity_Lr'), auto('Cirsoc301', 'F_5_2_monotone'), ax('cirsoc_F53_jumps')] }),
  checked({ id: 'c301-f46', codes: ['cirsoc301'], tier: 1, scope: 'local', theorems: [auto('Cirsoc301', 'F_4_6_continuity_0_7'), auto('Cirsoc301', 'F_4_6_monotone')] }),
  checked({ id: 'c301-fl', codes: ['cirsoc301'], tier: 1, scope: 'local', theorems: [auto('Cirsoc301', 'FL_two_definitions'), auto('Cirsoc301', 'F_3_rolled_continuity_lamrf')] }),
  checked({ id: 'c301-case21', codes: ['cirsoc301'], tier: 1, scope: 'local', theorems: [auto('Cirsoc301', 'B_4_1b_21_lamrw')] }),
  checked({ id: 'c301-g22', codes: ['cirsoc301'], tier: 1, scope: 'local', theorems: [] }),
  checked({ id: 'c301-kv', codes: ['cirsoc301'], tier: 2, scope: 'local', theorems: [auto('Cirsoc301', 'G_2_1_kv_continuity_min_3_260_h_tw')] }),
  checked({ id: 'c301-f6f9', codes: ['cirsoc301'], tier: 2, scope: 'local', theorems: [auto('Cirsoc301', 'F_6_2_continuity_lamrf'), auto('Cirsoc301', 'F_9_3_continuity_lamrf')] }),
  checked({ id: 'c201-wall', codes: ['cirsoc201'], tier: 1, scope: 'local', theorems: [auto('Cirsoc201Aci318', 'c11_6_1_squat_hw_lw_le_1_5'), auto('Cirsoc201Aci318', 'c11_6_1_slender_hw_lw_2'), ax('e01_sicoefficient')] }),
  checked({ id: 'c103-drift', codes: ['cirsoc103'], tier: 1, scope: 'local', theorems: [auto('Cirsoc103I', 'c7_3_4_double_R')] }),
  checked({ id: 'c103-zones', codes: ['cirsoc103'], tier: 2, scope: 'local', theorems: [auto('Cirsoc103I', 'c6_2_2_Cmin_Z3_vs_Z2_SE_positive'), auto('Cirsoc103I', 'c6_2_2_Cmin_Z4_vs_Z2_SE_positive')] }),
  checked({ id: 'c103-pdelta', codes: ['cirsoc103'], tier: 2, scope: 'local', theorems: [auto('Cirsoc103I', 'c8_4_4_PDelta_order_0_10ltCEM_X'), auto('Cirsoc103I', 'c8_4_4_PDelta_continuity_0_10')] }),
  checked({ id: 'c103-roof', codes: ['cirsoc103'], tier: 2, scope: 'local', theorems: [auto('Cirsoc103I', 'c6_2_4_1_Fn_continuity_2_T2'), auto('Cirsoc103I', 'c6_2_4_1_Fk_continuity_2_T2')] }),
  checked({ id: 'c103-tables', codes: ['cirsoc103'], tier: 1, scope: 'local', theorems: [] }),
];

export const AXIOM_VIOLATIONS: readonly Theorem[] = [
  'asce_not_monotone',
  'cirsoc_drop_size',
  'asce_snow_cliff',
  'cirsoc_snow_cliff',
  'cirsoc_F53_jumps',
  'aisc_F3_rolled_drops',
  'aci14_stronger_grade_weaker',
  'cutoff_not_monotone',
  'sp20_factor_step',
  'gb_factor_step',
  'tbdy_torsion_step',
  'aci_017_unsafe',
].map(ax);

export const AISC_CONTROLS = ['F4', 'F5.2', 'F6.2', 'F9.3', 'G2.1', 'H1.1'] as const;

export type SurveyControl = { id: 'tcvn' | 'en1991-3' | 'en1992' | 'aci19'; theorem: Theorem | null };

export const SURVEY_CONTROLS: readonly SurveyControl[] = [
  { id: 'tcvn', theorem: ax('tcvn_monotone') },
  { id: 'en1991-3', theorem: null },
  { id: 'en1992', theorem: ax('en_stronger_grade_stronger') },
  { id: 'aci19', theorem: ax('aci19_tension_controlled_monotone') },
];

export type RegionFilter = 'all' | Region;
export type TierFilter = 'all' | 1 | 2;

export function codeOf(id: CodeId): CodeEntry {
  return CODES.find((c) => c.id === id)!;
}

export function findingRegions(f: Finding): Region[] {
  return REGIONS.filter((r) => f.codes.some((c) => codeOf(c).regions.includes(r)));
}

export function filterFindings(region: RegionFilter, tier: TierFilter): Finding[] {
  return FINDINGS.filter((f) => (region === 'all' || findingRegions(f).includes(region)) && (tier === 'all' || (f.tier === tier && !f.observation)));
}

export function codeGroups(region: RegionFilter, tier: TierFilter): { code: CodeEntry; findings: Finding[] }[] {
  const shown = filterFindings(region, tier);
  return CODES.filter((c) => region === 'all' || c.regions.includes(region))
    .map((code) => ({ code, findings: shown.filter((f) => f.codes.includes(code.id)) }))
    .filter((g) => g.findings.length > 0);
}

export type CrossPaper = { id: 'envelopes' | 'masonry' | 'separation' | 'biaxial'; papers: readonly string[] };

export const CROSS_CODE: readonly CrossPaper[] = [
  { id: 'envelopes', papers: ['04'] },
  { id: 'masonry', papers: ['10'] },
  { id: 'separation', papers: ['17', '19'] },
  { id: 'biaxial', papers: ['18', '01'] },
];
