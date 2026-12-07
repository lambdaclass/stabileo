import type { CodeId, CrossPaper, DossierId, Region, Scope, SurveyControl } from './data';
import { AISC_CONTROLS } from './data';

export type AuditLocale = 'en' | 'es' | 'pt';
export const AUDIT_LOCALES: readonly AuditLocale[] = ['en', 'es', 'pt'];

export function auditLocale(locale: string): AuditLocale {
  return (AUDIT_LOCALES as readonly string[]).includes(locale) ? (locale as AuditLocale) : 'en';
}

export type FindingCopy = { clause: string; magnitude: string; what: string; fix: string };

export type CrossCopy = { rule: string; title: string; value: string; text: string };

export type AuditStrings = {
  metaTitle: string;
  metaDescription: string;
  crumb: string;
  kicker: string;
  title: string;
  lead: string;
  heroCta: { problems: string; report: string; timeline: string };
  engineer: {
    label: string;
    items: Record<'what' | 'proof' | 'join', { title: string; text: string }>;
  };
  toc: { label: string; timeline: string; leaderboard: string; problems: string; join: string; findings: string; explorer: string; pipeline: string; world: string; blueprint: string; reproduce: string };
  stats: Record<'codes' | 'checks' | 'proofs' | 'notes' | 'libraries', { label: string; note: string }>;
  designNote: string;
  tiersHeading: string;
  tier1: { name: string; text: string };
  tier2: { name: string; text: string };
  controlsWhy: string;
  audit: {
    heading: string;
    intro: string;
    region: string;
    tier: string;
    all: string;
    regions: Record<Region, string>;
    scopes: Record<Scope, string>;
    sources: { codecheck: string; paper: string };
    survey: string;
    tierAll: string;
    tier1: string;
    tier2: string;
    badges: { tier1: string; tier2: string; mitigated: string; observation: string };
    magnitude: string;
    what: string;
    fix: string;
    theorem: string;
    noTheorem: string;
    examples: string;
    noExamples: string;
    contradictions: string;
    proofs: string;
    handProofs: string;
    dossier: string;
    dossierLang: Record<'es' | 'en', string>;
    module: string;
    shown: string;
    shared: string;
    expandAll: string;
    collapseAll: string;
    findingOne: string;
    findingMany: string;
    searchLabel: string;
    searchPlaceholder: string;
    clearSearch: string;
    noMatches: string;
    resetFilters: string;
  };
  codes: Record<CodeId, string>;
  findings: Record<string, FindingCopy>;
  controls: { heading: string; intro: string; items: Record<(typeof AISC_CONTROLS)[number], string>; surveyHeading: string; survey: Record<SurveyControl['id'], string>; laterHeading: string; later: string[] };
  cross: { heading: string; intro: string; paper: string; open: string; cards: Record<CrossPaper['id'], CrossCopy> };
  reproduce: { heading: string; intro: string; root: string; dossiers: string; names: Record<DossierId, string>; report: string; lean: string; codecheck: string; cite: string; citation: string };
};

const en: AuditStrings = {
  metaTitle: 'Autoresearch: structural code checks and open problems in structural mechanics',
  metaDescription: 'We check the formulas of seven structural codes with Z3 and Lean 4 (248 checks, 57 contradiction rows, 61 Lean proofs, four draft committee notes) and publish open problems in structural mechanics with draft Lean statements.',
  crumb: 'Original research',
  kicker: 'Stabileo Research',
  title: 'Autoresearch',
  lead: 'We check structural design code formulas for printed errors, unit mistakes, and sudden jumps in calculated resistance or load — publishing worked examples you can check by hand, computer-checked proofs for modeled contradictions, and open mechanics challenges.',
  heroCta: { problems: 'Join & browse 12 open problems', report: 'Report a code clause', timeline: 'Jump to timeline' },
  engineer: {
    label: 'What Autoresearch does for a structural engineer',
    items: {
      what: { title: 'Finds printed errors & sudden formula jumps', text: 'Sweeps published design equations across their valid range to catch typos (such as seismic drift cut to 1/7th at R = 7) and sudden drops in calculated strength (such as −51.8% shear in an ACI 318-19 beam example).' },
      proof: { title: 'Worked numbers + explicit evidence type', text: 'Reproduces official worked examples first, searches with Z3 for modeled counterexamples, and checks proofs step by step in Lean 4 from stated assumptions — while labeling editorial readings and simulations separately.' },
      join: { title: 'Built for engineers, researchers & coding agents', text: 'Report a suspect clause from practice with zero coding, look up findings for your code, or help prove one of 12 open mechanics theorems.' },
    },
  },
  toc: { label: 'On this page', timeline: 'Timeline', leaderboard: 'Verified ledger', problems: 'Open problems', join: 'How to join', findings: 'Findings by code', explorer: 'Interactive cliffs', pipeline: 'Verification', world: 'Map & comparisons', blueprint: 'Lean libraries', reproduce: 'Data & tracker' },
  stats: { codes: { label: 'codes checked clause by clause', note: '69 codes surveyed across 28 jurisdictions' }, checks: { label: 'clause checks', note: '57 contradiction rows' }, proofs: { label: 'Lean proofs of contradictions', note: '46 generated + 15 by hand' }, notes: { label: 'committee notes drafted', note: 'INTI-CIRSOC · AISC · ACI · CEN' }, libraries: { label: 'Lean libraries', note: '{n} declarations, 0 sorry' } },
  designNote: 'For design, use the edition adopted for your project.',
  tiersHeading: 'How findings are graded',
  tier1: { name: 'Tier 1 · Printed errata', text: 'Typographical, algebraic or unit errors, broken references and inconsistent definitions that a committee can correct directly.' },
  tier2: { name: 'Tier 2 · Cliffs and inversions', text: 'Real jumps or non-monotonic behavior in simplified formulas that change design demands, where the committee has to confirm intent or calibrate a fix.' },
  controlsWhy: 'We also list checks that passed and gaps that later editions closed.',
  audit: {
    heading: 'Findings by code',
    intro: 'A modeled witness is a counterexample computed from the printed formula and proved in Lean. An editorial reading is checked against the printed text. The committee notes are drafts.',
    region: 'Region',
    tier: 'Tier',
    all: 'All regions',
    regions: { americas: 'United States & Americas', europe: 'Europe', asia: 'Asia, Eurasia & Middle East', argentina: 'Argentina' },
    scopes: { upstream: 'Source standard · several countries', local: 'Local · national code or transposition' },
    sources: { codecheck: 'Clause-by-clause check', paper: '69-code survey' },
    survey: 'Checked in the 69-code survey',
    tierAll: 'All tiers',
    tier1: 'Tier 1 · Printed errata',
    tier2: 'Tier 2 · Cliffs & inversions',
    badges: { tier1: 'Tier 1 · Erratum', tier2: 'Tier 2 · Cliff / inversion', mitigated: 'Mitigated in newer edition', observation: 'Survey observation · SI rounding' },
    magnitude: 'By how much',
    what: 'What happens',
    fix: 'Proposed fix and edition status',
    theorem: 'Lean 4 theorem',
    noTheorem: 'Checked against the printed text.',
    examples: '{n} worked examples reproduced',
    noExamples: 'Clause checked against ACI 318',
    contradictions: '{n} contradictions',
    proofs: '{n} Lean 4 proofs',
    handProofs: '{n} generated + {m} hand-proved Lean 4 proofs',
    dossier: 'Committee note, draft',
    dossierLang: { es: 'Spanish', en: 'English' },
    module: 'View Lean source',
    shown: '{n} findings shown',
    shared: 'Shared with {code}',
    expandAll: 'Expand all codes',
    collapseAll: 'Collapse all',
    findingOne: '{n} finding',
    findingMany: '{n} findings',
    searchLabel: 'Search findings',
    searchPlaceholder: 'Search by code, clause, theorem or keyword (e.g. CIRSOC, shear, snow, 6.62)…',
    clearSearch: 'Clear search',
    noMatches: 'No findings match the current search and filters.',
    resetFilters: 'Reset search & filters',
  },
  codes: {
    cirsoc301: 'Argentina · steel structures',
    cirsoc201: 'Argentina · concrete structures',
    cirsoc103: 'Argentina · earthquake-resistant construction',
    aci318: 'United States · structural concrete',
    aisc360: 'United States · structural steel',
    ec3: 'Europe · steel, first generation',
    ec8: 'Europe · earthquake resistance, first generation',
    asce7: 'United States · minimum design loads, mother of most load codes in the Americas',
    partitions6: 'Six codes in four regions · partition allowance with a cut-off',
    nse: 'Guatemala · concrete design with national loads',
    tbdy: 'Turkey · earthquake-resistant design',
    sp20: 'Russia · loads and actions',
    gb55001: 'China · general code for structural safety',
  },
  findings: {
    'aci-017': {
      clause: 'Table 22.5.5.1, SI coefficient 0.17',
      magnitude: '+2.4% (SI rounding, unsafe side)',
      what: 'The SI edition converts 2·√f′c in psi to 0.17·√f′c in MPa; the exact factor is 0.16606, so it credits 2.4% more concrete shear. The 0.66 and 0.33 factors round down, towards safety. CIRSOC 201-2025 inherits 0.17; CIRSOC 201-2005 printed 1/6, which is closer (+0.36%).',
      fix: 'Use 1/6, as CIRSOC 201-2005 did. The ACI note leaves this out as rounding-level; we list it as a survey observation because the rounding goes the unsafe way.',
    },
    'aci14-phi': {
      clause: 'ACI 318-02 to 318-14, strain-dependent φ (εt ≥ 0.004)',
      magnitude: '−2.2%',
      what: 'While beams could sit in the transition band down to εt = 0.004, a stronger bar of the same area deepened the neutral axis faster than it raised Mn: with f′c = 25 MPa and ρ = 1.4%, going from 500 to 550 MPa lowers φMn by 2.2%, both beams allowed. The 12 derivatives pinned between ACI 318-02 and 318-14 still carry it.',
      fix: 'ACI 318-19 requires beams and slabs to be tension-controlled (9.3.3.1, 8.3.3.1, read in CIRSOC 201-2025), and Lean proves the design moment then grows with the grade. Derived codes on older editions can adopt the same rule.',
    },
    'asce-partition': {
      clause: '§4.3.2, partition allowance',
      magnitude: '−16%',
      what: 'The partition allowance of 0.72 kN/m² applies only while the live load is below 3.83 kN/m²; at or above 3.83 kN/m² it is not required. Raising L0 from 3.80 to 4.00 kN/m² lowers L0 + partitions from 4.52 to 4.00 kN/m², and at the cut-off the total drops by 16%.',
      fix: 'Taper the allowance: min(0.75, max(0, 4.60 − L0)) keeps the full value to 3.85 and fades it out by 4.60 kN/m². Lean proves it monotone and never below CIRSOC 101-2025; it adds load only between 3.85 and 4.60.',
    },
    'asce-snow': {
      clause: '§7.3.3 minimum and §7.4 sloped-roof load',
      magnitude: '−30% (−37% with Ce = 0.9)',
      what: 'The low-slope minimum of §7.3.3 applies to roofs below 15°. In this example (pg = 1 kN/m², Ce = Ct = Cs = 1, Risk Category II, so the minimum is capped at 1.44 kN/m²), a gable roof at 14.9° carries 1.00 kN/m² and one at 15° carries the §7.4 sloped load of 0.70. Curved roofs use a different cutoff. CIRSOC 104-2005 inherits the cliff, with an older gable threshold of 21/W + 0.5 degrees.',
      fix: 'Keep the minimum to 15° and reduce it linearly to zero at 20°. Lean proves the taper never below ASCE 7-22, and Z3 finds no 0.1° step that drops the load by 20%.',
    },
    'partition-cutoff': {
      clause: 'Partition allowances that vanish above a cut-off',
      magnitude: 'Up to the whole allowance',
      what: 'ASCE 7-22 (0.72 to 3.83 kN/m²), CIRSOC 101-2025 (0.75 to 3.85), NCh 1537 (0.7 to 4.0), KDS 41 12 00 (1.0 to 4.0), REP-2021 (0.75 to 4.0) and the German annex (to 5.0) drop the allowance above a cut-off, so just above it the total load is lower than at it. One Lean theorem covers every allowance p > 0 that vanishes above a cut-off.',
      fix: 'A taper like the one proved for CIRSOC 101-2025 removes the step, with each code setting its own band. The cost is local: load is added only where the allowance fades.',
    },
    'nse-wind': {
      clause: 'NSE 7.1-2024 §4.1.3 with NSE 2-2024 wind',
      magnitude: '0.74× (−23%)',
      what: 'NSE 7.1 replaces Chapter 5 of ACI 318S-19 with the loads and combinations of NSE 2, then allows the combinations of ASCE 7-22 as an option. Their 1.0·W is meant for strength-level maps; on the 50-year, UBC 1997 pressures of NSE 2 it cuts the wind by 23% against NSE’s own 1.3·W, and to 0.74 of the ASCE 7-05 service format (1.6·W with Kd = 0.85).',
      fix: 'One sentence closes it: the option applies with the wind loads of ASCE 7-22, or with W multiplied by 1.3. The official text was read; the reading of §4.1.3 is ours.',
    },
    'tbdy-torsion': {
      clause: '§4.7.4, torsional amplification',
      magnitude: '−64% in the multiplier’s effect (2.78× → 1.0×)',
      what: 'Where the equivalent lateral force method is allowed (Table 4.4), the 5% accidental eccentricity is multiplied by (ηbi/1.2)², which reaches 2.78 at ηbi = 2.0. The formula stops there and above it the eccentricity is not amplified, so for the more irregular building the multiplier’s effect drops by 64%. This is not a measured drop in total building torsion.',
      fix: 'Reported for committee review; the survey proposes no repair. Lean certifies the witness.',
    },
    'sp20-step': {
      clause: 'Live load factor γf: 1.3 below 2.0 kPa, 1.2 from 2.0',
      magnitude: '−7.7% at 2.0 kPa',
      what: 'A floor of 1.99 kPa is designed for 1.99 × 1.3 = 2.59 kPa, more than one of 2.10 kPa at 2.10 × 1.2 = 2.52. TCVN 2737:2023 in Vietnam, derived from SP 20, removes the step by applying 1.3 to every floor load.',
      fix: 'TCVN 2737:2023 shows the repair: one factor for every uniform floor load. Normative loads, γn and condition factors may compensate elsewhere; only a full reading of SP 20 and SP 63 will settle it.',
    },
    'gb-step': {
      clause: 'γQ = 1.5, and 1.4 for industrial floors above 4 kN/m²',
      magnitude: '−6.7% at 4.0 kN/m²',
      what: 'A floor of 4.00 kN/m² is designed for 4.00 × 1.5 = 6.00, more than one of 4.25 kN/m² at 4.25 × 1.4 = 5.95.',
      fix: 'Reported for committee review; the survey proposes no repair. Lean certifies the witness.',
    },
    'c103-drift': {
      clause: '§7.3.4, Eq. [7.7]',
      magnitude: '−85.7% (7×)',
      what: 'Section 7.3.4 defines de as the elastic displacement already reduced by R, and its own text says du = Cd·de/γr, yet printed Eq. [7.7] divides by R again. For a ductile frame (R = 7, Cd = 5.5, γr = 1.5) the literal equation returns one seventh of the prescribed story drift, on the unsafe side.',
      fix: 'Remove R from the denominator, du = Cd·de/γr, as in §6.4 Eq. [6.17] and §7.2.7 Eq. [7.3], or define de in §7.3.4 without the reduction by R.',
    },
    'c103-zones': {
      clause: '§6.2.2, Eqs. [6.5]–[6.6]',
      magnitude: '−30.7% (Zone 3) · −3.0% (Zone 4)',
      what: 'Zones 3 and 4 use 0.8·as·Nv/R, which drops γr and divides by R; Zones 0 to 2 use 0.11·Ca·γr. For essential hospital areas (Group Ao, γr = 1.5) with R = 7 on site type SE, the Zone 3 floor is 0.0343 and the Zone 4 floor 0.0480, both below the 0.0495 of Zone 2.',
      fix: 'Probably a transcription of UBC-97 §1630.2.1, where 0.11·Ca·I governs in every zone. Including γr in [6.5] and applying [6.6] in all zones raises design forces, so it needs the committee to confirm intent or amend the clause.',
    },
    'c103-pdelta': {
      clause: '§8.4.4, Eqs. [8.3], [8.5], [8.6]',
      magnitude: 'Empty range · +11.1%',
      what: 'CEMÁX = min(0.5/(β·Cd), 0.25). With β = 1.0, Cd = 5.5 gives 0.0909 and Cd = 7 gives 0.0714, both below 0.10, so in those cases the simplified range 0.10 < CE ≤ CEMÁX is empty; the redesign requirement above CEMÁX still applies. When β·Cd < 5, Ψ jumps from 1.00 to 1.111 at CE = 0.10.',
      fix: 'Clarify the wording of the simplified range, and align [8.3] (CE ≥ 0.10) with the strict lower limit of [8.6] (CE > 0.10).',
    },
    'c103-roof': {
      clause: '§6.2.4.1, Eqs. [6.11]–[6.13]',
      magnitude: '+9.2 points of Vo (0.08 → 0.172, +115%)',
      what: 'Crossing T = 2·T2, the top-level force changes from αn·Vo to (0.9·αn + 0.1)·Vo: 0.10·Vo is added at the roof and the original roof share is scaled by 0.90. For αn = 0.08 the roof share rises from 0.08 to 0.172 of Vo, 9.2 percentage points or 115% more than the original roof share, and every intermediate level loses 10.0%.',
      fix: 'Reported for committee review as a simplified-formula step; no fix is proposed.',
    },
    'c103-tables': {
      clause: 'Tables 2.3, 2.4, 10.1 and 10.2',
      magnitude: 'Editorial',
      what: 'Rows 1b (≤ 1.4, ≤ 1.7) and 1c (≥ 1.4, ≥ 1.7) of Tables 2.3 and 2.4 overlap exactly at the irregularity threshold that can trigger redesign under §8.3.1.1. Tables 10.1 and 10.2 call the ap column, the dynamic amplification factor, a risk factor.',
      fix: 'Make one boundary strict in each table, and rename the column as §10.2.2 defines it.',
    },
    'c301-pole': {
      clause: 'F.7.4, Eq. (F.7.16)',
      magnitude: 'Mn = −1.26 × 10⁶ kNm',
      what: 'The printed denominator is λrw − λ instead of λrw − λpw. It has a pole at λrw, and with λrw from Table B.4.1b case 21 it returns a negative nominal moment at λw = 168; the Mp cap does not catch it.',
      fix: 'Write λrw − λpw in the denominator. AISC 360-22 prints it correctly.',
    },
    'c301-lr': {
      clause: 'F.5.2, Eqs. (F.5.3)–(F.5.5)',
      magnitude: '+451.1% (80.73 → 444.88 MPa)',
      what: 'The printed interpolation uses (Fyf − Fr) as its slope and reaches the wrong endpoint at Lr, so Fcr grows as the unbraced length grows. With Cb = 1.17, Fyf = 450 MPa and Fr = 69 MPa, Fcr jumps at Lr from 80.73 to 444.88 MPa, a 451.1% increase (the gap is 81.9% of the larger value). A separate monotonicity witness finds Fcr rising by 410.5% between Lb = 1080 and 1084 mm. INTI’s official Example 15 uses the printed formula.',
      fix: 'Use the AISC form Fcr = Cb·[Fyf − Fr·(Lb − Lp)/(Lr − Lp)]. It meets F.5.4 at Lr to within about 0.20%, the residual from the rounded CIRSOC elastic coefficient. The branches of AISC 360-22 are continuous there (Z3 unsat at 1e-9).',
    },
    'c301-f46': {
      clause: 'F.4.6a/b',
      magnitude: '−26.4%',
      what: 'For Sxt/Sxc ≥ 0.7, FL = min(Fyf − Fr, Fyw) does not meet Fyf·Sxt/Sxc at 0.7: on a welded F-24 section, FL drops from 164.5 to 121 MPa.',
      fix: 'Corrected in AISC 360-22, where Z3 finds no gap above 1e-9.',
    },
    'c301-fl': {
      clause: 'Table B.4.1b note (b) vs F.2 / F.3',
      magnitude: '17.3%',
      what: 'Rolled sections get two uncoordinated definitions of FL, 0.7·Fy and Fyf − 69 MPa, exactly where Table B.4.1b meets F.3; the nominal moment in F.3 differs by 17.2%. F.3.2 also labels Mr in MPa although its formula gives kNm.',
      fix: 'Keep one definition, 0.7·Fy, as AISC 360-22 does, and correct the unit label.',
    },
    'c301-case21': {
      clause: 'Table B.4.1b case 21 vs INTI Example 16',
      magnitude: '−28.2%',
      what: 'The table gives λrw = 5.70·√(E/FL) ≈ 231.7 for a welded F-24 box, while INTI’s official Example 16 uses 2550/√Fy ≈ 166.3. The web of Example 16 is compact under both, so its strength does not change, but the two documents disagree.',
      fix: 'Base the limit on Fy in both documents, as AISC 360-22 does.',
    },
    'c301-g22': {
      clause: 'G.2.2',
      magnitude: 'Broken reference',
      what: 'G.2.2 cites Section G.2.1 (b), which does not exist: CIRSOC dropped item (a) of AISC 360-05 and left the pointer to kv = 5 for stiffened built-up girders dangling.',
      fix: 'Point G.2.2 at the kv = 5 rule of G.2.1.',
    },
    'c301-kv': {
      clause: 'G.2.1, Eq. (G.2.6)',
      magnitude: '−72.7%',
      what: 'The rule inherited from AISC 360-05 for stiffened webs sets kv = 5 when a/h > [260/(h/tw)]². At h/tw = 332.1 the web shear coefficient Cv drops from 0.211 to 0.0576 across that threshold.',
      fix: 'AISC 360-22 removed the [260/(h/tw)]² threshold; check the applicable tension-field provisions as well.',
    },
    'c301-f6f9': {
      clause: 'F.6.2 and F.9.3',
      magnitude: '1.4% – 1.6%',
      what: 'Weak-axis flange local buckling (F.6) and tee flange local buckling (F.9) step by 1.43% and 1.59% where their branches meet at λrf.',
      fix: 'Fixed in AISC 360-22: Eq. (F6-4) went from 0.69 to 0.70, and Z3 finds no gap above 1e-9 in F6 or F9.',
    },
    'c201-wall': {
      clause: '§11.6.1, §11.6.2',
      magnitude: '−92% (12.5×)',
      what: 'The in-plane shear threshold for minimum wall reinforcement prints 0.04·φ·αc·λ·√f′c·Acv, with αc already in SI units. ACI 318 uses 0.5, a dimensionless factor that stays 0.5 in SI because αc absorbs the conversion; 0.04 ≈ 0.5/12 converts twice, so the threshold is 12.5 times too small and ordinary walls fall into the stricter minimum detailing far too early.',
      fix: 'Restore the 0.5 multiplier. ACI 318-25 kept it.',
    },
    'aci-shear': {
      clause: 'Table 22.5.5.1 and §9.6.3.4',
      magnitude: '−51.8% → −37.5%',
      what: 'With stirrups held at Av = Av,min, a slightly higher f′c or a wider web moves the section into size-effect row (c), and the calculated Vn = Vc + Vs drops by up to 51.8% (d = 1500 mm, Nu = 0). ACI 318-25 §22.5.5.1.1 adds a floor of 0.083·λ·√f′c·bw·d that leaves a 37.5% drop; CIRSOC 201-2025 kept the 2019 wording without it.',
      fix: 'Where §9.6.3.1 requires Av ≥ Av,min, a layout below it is already non-compliant. Any smoothing below Av,min needs reliability calibration rather than an ad hoc blend, so the dossier proposes none.',
    },
    'aisc-e72': {
      clause: '§E7.2, Eqs. (E7-6), (E7-7)',
      magnitude: 'Ae = 1.01212·Ag (+1.21%)',
      what: 'Just inside the E7.2 range for round HSS, where D/t passes 0.11·E/Fy, Eq. (E7-7) gives an effective area larger than the gross area: 0.038/0.11 + 2/3 = 1.01212. At Fy = 325 MPa and D/t = 67.7, Ae = 1.01208·Ag.',
      fix: 'Cap Eq. (E7-7) at Ag, which keeps the Table B4.1a case 9 classification limit unchanged. A low-severity Tier 1 candidate.',
    },
    'aisc-f32': {
      clause: '§F3.2, Table B4.1b case 10',
      magnitude: '−50.7%',
      what: 'For rolled I-shapes, λrf = 1.0·√(E/Fy) carries no kc, while Eq. (F3-2) keeps kc = 4/√(h/tw). At the splice, Eq. (F3-1) gives 0.70·Fy·Sx and Eq. (F3-2) gives 0.9·kc·Fy·Sx: a 50.7% drop at kc = 0.383.',
      fix: 'A formula-level splice, not a demonstrated design failure: standard A992 rolled W-shapes have bf/2tf ≤ 11.5, far below λrf = 24.1.',
    },
    'aisc-g21': {
      clause: '§G2.1(b)(2)',
      magnitude: '−3.88%',
      what: 'For stiffened webs, kv = 5 + 5/(a/h)² for a/h ≤ 3.0 steps down to 5.34 beyond it, from 5.5556 to 5.34, which is −1.96% in Cv1 where web buckling governs.',
      fix: 'A simplified-formula step. §G2.2 applies only up to a/h = 3.0, so no tension-field comparison crosses it.',
    },
    'ec3-662': {
      clause: 'Eq. (6.62) + Annex B, Table B.2',
      magnitude: '1.034 FAIL vs 0.994 PASS',
      what: 'On a Class 1 HEB 400 in S460 (ψ = −0.5, NEd/Npl,Rd = 0.35, My,Ed/Mpl,y,Rd = 0.74), kzy falls as λ̄z grows. At 1.80 m the column fails Eq. (6.62) at 1.034; the same column at 3.60 m passes Eqs. (6.61) and (6.62), at 0.994.',
      fix: 'EN 1993-1-1:2022 keeps Method 2 in §8.3.3 with revised buckling-curve rules, so the witness has to be evaluated again there. No fix is proposed.',
    },
    'ec3-b1b2': {
      clause: 'Annex B, Table B.1 vs Table B.2',
      magnitude: '+17.3% / +31.1%',
      what: 'At equal χLT = 1.000 and the stipulated ratios, kzy from Table B.1 exceeds Table B.2 by 17.3% (0.880 → 1.032, Class 1/2) and by 31.1% (0.940 → 1.232, Class 3/4).',
      fix: 'A model-level comparison: a member-level pass or fail needs a specific section, consistent restraints and, under EN 1993-1-1:2022, §8.3.3(8).',
    },
    'ec3-42e': {
      clause: 'Table 5.2 vs EN 1993-1-5 Eq. (4.2)',
      magnitude: '−5.0%',
      what: 'The Class 3 limit c/t = 42ε maps to λ̄p = 0.7394 > 0.673 in EN 1993-1-5, so the plate reduction factor drops from 1.000 to 0.950 just past it (−1.82% for bending webs at 124ε).',
      fix: 'Addressed in EN 1993-1-1:2022, which lowers the limit to 38ε.',
    },
    'ec3-class23': {
      clause: 'Table 5.2 and §6.2.5',
      magnitude: '−13% to −33%',
      what: 'A higher steel grade shrinks ε = √(235/fy) and can push a Class 2 outstand into Class 3, which switches Wpl to Wel and lowers the bending resistance by 13% to 33%, depending on the shape factor.',
      fix: 'Addressed in EN 1993-1-1:2022, whose Annex B gives an elasto-plastic method for the Class 3 sections it covers.',
    },
    'ec8-lambda': {
      clause: '§4.3.3.2.2(1)',
      magnitude: '+17.65%',
      what: 'For buildings of more than two storeys that qualify for the lateral force method, the correction factor λ steps from 0.85 to 1.00 at T1 = 2·TC, so the base shear jumps by 17.65% when the period crosses that line.',
      fix: 'A continuous ramp is proved monotone as a mathematical reference, but adopting it changes design demands and needs calibration. The drafting records of EN 1998-1-2:2026 describe a discrete switch with a revised cutoff; we have not checked the issued clause.',
    },
    'ec8-theta': {
      clause: '§4.4.2.2(2)',
      magnitude: '+11.1%',
      what: 'Second-order effects may be neglected up to θ = 0.10; just above it the optional approximate multiplier 1/(1 − θ) = 1.111 applies, an 11.1% step in the relevant seismic action effects.',
      fix: 'Reported as a simplified-formula step; no fix is proposed.',
    },
  },
  controls: {
    heading: 'Checks that passed',
    intro: 'Under the encoded parameter ranges, Z3 finds no gap above 1e-9 (unsat) in six AISC 360-22 provisions that had discontinuities in earlier editions or adaptations:',
    items: {
      F4: '§F4 (F4-6a/b): FL across Sxt/Sxc = 0.7',
      'F5.2': '§F5.2 (F5-3 to F5-5): slender-web girders at Lp and Lr',
      'F6.2': '§F6.2 (F6-2/F6-4): moving 0.69 to 0.70 removed the earlier 1.43% gap',
      'F9.3': '§F9.3 (F9-14/F9-15): tee flange local buckling at λrf',
      'G2.1': '§G2.1 (G2-3/G2-4): two-branch Cv1, without the [260/(h/tw)]² cutoff',
      'H1.1': '§H1.1 (H1-1a/b): both branches give Mr/Mc = 0.90 at Pr/Pc = 0.2',
    },
    surveyHeading: 'Passed in the 69-code survey',
    survey: {
      'tcvn': 'TCVN 2737:2023: one live load factor, 1.3, on every floor load; the SP 20 step is gone.',
      'en1991-3': 'EN 1991-1-3: the snow shape coefficient μ1 is continuous in roof slope (Z3 finds no violation).',
      'en1992': 'EN 1992-1-1: with x/d ≤ 0.45, the design moment grows with the steel grade for every input.',
      'aci19': 'ACI 318-19 and CIRSOC 201-2025: tension-controlled beams and slabs make the design moment grow with the grade.',
    },
    laterHeading: 'Changes in later editions',
    later: [
      'EN 1993-1-1:2022 lowers the Class 3 limit to 38ε and adds an elasto-plastic Annex B, closing two first-generation cliffs.',
      'ACI 318-25 §22.5.5.1.1 adds a positive floor that cuts the one-way shear drop from 51.8% to 37.5%.',
      'AISC 360-22 already corrects the CIRSOC 301 clauses inherited from AISC 360-05: F.4.6, F.7.16, FL and G.2.1. F.5.3 is different: CIRSOC changed a continuous AISC form locally.',
    ],
  },
  cross: {
    heading: 'Structural mechanics studies',
    intro: 'Some gaps are not in a single equation but in the modeling rules that seismic and masonry practice relies on. Each study has its own interactive page.',
    paper: 'Paper {n}',
    open: 'Open paper {n}',
    cards: {
      envelopes: { rule: 'Story-shear profile of the lateral force method', title: 'Fewer upper-storey collapses in the eight-storey model', value: '73.2% → 3.4%', text: 'In the eight-storey steel moment frame with modal damping, redistributing story shear along a Legendre envelope, with 1.3% less modeled steel, lowers the collapses localized in the upper half from 73.2% to 3.4% of 149 recorded ground motions (109/149 → 5/149).' },
      masonry: { rule: 'Lower-bound assessment of dry-stone masonry', title: 'More friction, a lower safe bound', value: '≥ 0.3685', text: 'On a two-block pier the standard convex lower bound on the collapse load drops by at least 0.3685 where friction reaches 1/√2, although more friction can only make the pier stronger. A per-joint slip condition removes the drop.' },
      separation: { rule: 'SRSS separation of ASCE 7-22 §12.12.2 and EN 1998-1 §4.4.2.7', title: 'Gaps between neighboring buildings', value: '1.31 × SRSS', text: 'A certified spectrum-compatible motion separates two linear buildings by 1.31 times SRSS. Once one building yields, 55.7% to 63.1% of 149 records exceed SRSS even with equal 1.0 s periods.' },
      biaxial: { rule: '100%–30% rule and the ductility reserve', title: 'Two-direction shaking and first yield', value: '2× · α* ≈ 0.41421', text: 'For a circular yield surface, checking each direction separately overstates the elastic energy to first yield on the diagonal by 2×, and the 30% octagon needs α ≥ √2 − 1 ≈ 0.41421 to stay inside it (paper 18 is an early working draft). Under weak random shaking with gravity, the time to collapse depends on first yield, not on ductility.' },
    },
  },
  reproduce: {
    heading: 'Build the proofs and rerun the audit',
    intro: 'You need Lean (through elan) and Python 3 with z3-solver and mpmath.',
    root: 'Run from the repository root:',
    dossiers: 'Committee notes (drafts)',
    names: { inti: 'INTI-CIRSOC (in Spanish)', aisc: 'AISC Committee on Specifications', aci: 'ACI Committee 318 and INTI-CIRSOC 201', cen: 'CEN/TC 250, Eurocodes 3 and 8' },
    report: 'Full audit results',
    lean: 'Lean proofs',
    codecheck: 'Clause specifications',
    cite: 'Cite this page',
    citation: 'Stabileo Research (2026). Autoresearch: checks of structural code formulas and open problems in structural mechanics.',
  },
};

const es: AuditStrings = {
  metaTitle: 'Autoresearch: revisión de reglamentos estructurales y problemas abiertos de mecánica estructural',
  metaDescription: 'Revisamos las fórmulas de siete reglamentos estructurales con Z3 y Lean 4 (248 comprobaciones, 57 filas con contradicciones, 61 demostraciones en Lean, cuatro notas para comisiones en borrador) y publicamos problemas abiertos de mecánica estructural con enunciados en Lean en borrador.',
  crumb: 'Investigación propia',
  kicker: 'Stabileo Research',
  title: 'Autoresearch',
  lead: 'Revisamos fórmulas de reglamentos estructurales para detectar erratas impresas, errores de unidades y saltos bruscos en resistencias o cargas calculadas — publicando ejemplos verificables a mano, demostraciones chequeadas por computadora para contradicciones modeladas y desafíos abiertos de mecánica.',
  heroCta: { problems: 'Sumarse y ver 12 problemas abiertos', report: 'Reportar una cláusula', timeline: 'Ir a la línea de tiempo' },
  engineer: {
    label: 'Qué hace Autoresearch para un ingeniero estructural',
    items: {
      what: { title: 'Detecta erratas impresas y saltos bruscos de fórmulas', text: 'Recorre las ecuaciones publicadas en todo su rango válido para detectar erratas (como distorsión de entrepiso reducida a 1/7 con R = 7) y caídas súbitas de resistencia calculada (como −51,8% de corte en un ejemplo ACI 318-19).' },
      proof: { title: 'Ejemplos numéricos + tipo de evidencia explícito', text: 'Primero reproduce los ejemplos resueltos oficiales, busca contraejemplos modelados con Z3 y verifica demostraciones paso a paso en Lean 4 desde hipótesis declaradas, distinguiendo lecturas editoriales y simulaciones.' },
      join: { title: 'Pensado para ingenieros, investigadores y agentes de código', text: 'Reportá una cláusula sospechosa desde la práctica sin programar, consultá hallazgos para tu reglamento o ayudá a demostrar uno de los 12 teoremas abiertos.' },
    },
  },
  toc: { label: 'En esta página', timeline: 'Línea de tiempo', leaderboard: 'Registro verificado', problems: 'Problemas abiertos', join: 'Cómo sumarse', findings: 'Hallazgos por código', explorer: 'Saltos interactivos', pipeline: 'Verificación', world: 'Mapa y comparaciones', blueprint: 'Bibliotecas Lean', reproduce: 'Datos y seguimiento' },
  stats: { codes: { label: 'reglamentos revisados cláusula por cláusula', note: '69 reglamentos relevados en 28 jurisdicciones' }, checks: { label: 'comprobaciones de cláusulas', note: '57 filas con contradicciones' }, proofs: { label: 'demostraciones de contradicciones en Lean', note: '46 generadas + 15 a mano' }, notes: { label: 'notas para comisiones en borrador', note: 'INTI-CIRSOC · AISC · ACI · CEN' }, libraries: { label: 'bibliotecas de Lean', note: '{n} declaraciones, 0 sorry' } },
  designNote: 'Para el proyecto, usá la edición aplicable.',
  tiersHeading: 'Cómo clasificamos los hallazgos',
  tier1: { name: 'Nivel 1 · Erratas impresas', text: 'Errores tipográficos, algebraicos o de unidades, referencias rotas y definiciones inconsistentes que una comisión puede corregir directamente.' },
  tier2: { name: 'Nivel 2 · Saltos e inversiones', text: 'Discontinuidades reales o comportamientos no monótonos de fórmulas simplificadas que cambian las demandas de diseño, donde la comisión tiene que confirmar la intención o calibrar una corrección.' },
  controlsWhy: 'También listamos las comprobaciones sin discrepancias y las brechas que cerraron ediciones posteriores.',
  audit: {
    heading: 'Hallazgos por reglamento',
    intro: 'Un testigo modelado es un contraejemplo calculado con la fórmula impresa y demostrado en Lean. Una lectura editorial se verifica en el texto impreso. Las notas para las comisiones son borradores.',
    region: 'Región',
    tier: 'Nivel',
    all: 'Todas las regiones',
    regions: { americas: 'Estados Unidos y América', europe: 'Europa', asia: 'Asia, Eurasia y Medio Oriente', argentina: 'Argentina' },
    scopes: { upstream: 'Reglamento de origen · varios países', local: 'Local · reglamento nacional o adaptación' },
    sources: { codecheck: 'Revisión cláusula por cláusula', paper: 'Relevamiento de 69 reglamentos' },
    survey: 'Revisado en el relevamiento de 69 reglamentos',
    tierAll: 'Todos los niveles',
    tier1: 'Nivel 1 · Erratas impresas',
    tier2: 'Nivel 2 · Saltos e inversiones',
    badges: { tier1: 'Nivel 1 · Errata', tier2: 'Nivel 2 · Salto / inversión', mitigated: 'Mitigado en una edición más nueva', observation: 'Observación del relevamiento · redondeo SI' },
    magnitude: 'Cuánto',
    what: 'Qué pasa',
    fix: 'Corrección propuesta y estado por edición',
    theorem: 'Teorema de Lean 4',
    noTheorem: 'Verificado en el texto impreso.',
    examples: '{n} ejemplos resueltos reproducidos',
    noExamples: 'Cláusula contrastada con ACI 318',
    contradictions: '{n} contradicciones',
    proofs: '{n} demostraciones en Lean 4',
    handProofs: '{n} demostraciones generadas + {m} hechas a mano en Lean 4',
    dossier: 'Nota para la comisión, borrador',
    dossierLang: { es: 'en español', en: 'en inglés' },
    module: 'Ver código Lean',
    shown: '{n} hallazgos a la vista',
    shared: 'Compartido con {code}',
    expandAll: 'Expandir todos',
    collapseAll: 'Contraer todos',
    findingOne: '{n} hallazgo',
    findingMany: '{n} hallazgos',
    searchLabel: 'Buscar hallazgos',
    searchPlaceholder: 'Buscar por reglamento, cláusula, teorema o palabra clave (ej. CIRSOC, corte, nieve, 6.62)…',
    clearSearch: 'Limpiar búsqueda',
    noMatches: 'Ningún hallazgo coincide con la búsqueda y los filtros actuales.',
    resetFilters: 'Restablecer búsqueda y filtros',
  },
  codes: {
    cirsoc301: 'Argentina · estructuras de acero',
    cirsoc201: 'Argentina · estructuras de hormigón',
    cirsoc103: 'Argentina · construcciones sismorresistentes',
    aci318: 'Estados Unidos · hormigón estructural',
    aisc360: 'Estados Unidos · acero estructural',
    ec3: 'Europa · acero, primera generación',
    ec8: 'Europa · sismorresistencia, primera generación',
    asce7: 'Estados Unidos · cargas mínimas de diseño, madre de la mayoría de los reglamentos de cargas de América',
    partitions6: 'Seis reglamentos en cuatro regiones · carga por tabiques con corte',
    nse: 'Guatemala · diseño de hormigón con cargas nacionales',
    tbdy: 'Turquía · diseño sismorresistente',
    sp20: 'Rusia · cargas y acciones',
    gb55001: 'China · reglamento general de seguridad estructural',
  },
  findings: {
    'aci-017': {
      clause: 'Tabla 22.5.5.1, coeficiente SI 0,17',
      magnitude: '+2,4% (redondeo SI, del lado inseguro)',
      what: 'La edición SI convierte 2·√f′c en psi a 0,17·√f′c en MPa; el factor exacto es 0,16606, así que acredita un 2,4% más de corte del hormigón. Los factores 0,66 y 0,33 redondean hacia abajo, del lado seguro. El CIRSOC 201-2025 hereda el 0,17; el CIRSOC 201-2005 imprimía 1/6, que está más cerca (+0,36%).',
      fix: 'Usar 1/6, como hacía el CIRSOC 201-2005. La nota para ACI lo deja afuera por ser un redondeo; lo listamos como observación del relevamiento porque el redondeo va hacia el lado inseguro.',
    },
    'aci14-phi': {
      clause: 'ACI 318-02 a 318-14, φ dependiente de la deformación (εt ≥ 0,004)',
      magnitude: '−2,2%',
      what: 'Mientras las vigas podían quedar en la banda de transición hasta εt = 0,004, una barra más resistente de la misma área bajaba el eje neutro más rápido de lo que subía Mn: con f′c = 25 MPa y ρ = 1,4%, pasar de 500 a 550 MPa baja φMn un 2,2%, con ambas vigas permitidas. Los 12 derivados fijados entre ACI 318-02 y 318-14 todavía lo arrastran.',
      fix: 'ACI 318-19 exige que vigas y losas estén controladas por tracción (9.3.3.1, 8.3.3.1, leído en el CIRSOC 201-2025), y Lean demuestra que entonces el momento de diseño crece con la calidad del acero. Los reglamentos derivados de ediciones anteriores pueden adoptar la misma regla.',
    },
    'asce-partition': {
      clause: '§4.3.2, carga por tabiques',
      magnitude: '−16%',
      what: 'La carga por tabiques de 0,72 kN/m² se aplica solo mientras la sobrecarga es menor que 3,83 kN/m²; desde 3,83 kN/m² no se exige. Subir L0 de 3,80 a 4,00 kN/m² baja L0 + tabiques de 4,52 a 4,00 kN/m², y en el corte el total cae un 16%.',
      fix: 'Aplicar una rampa: min(0,75, max(0, 4,60 − L0)) mantiene el valor completo hasta 3,85 y lo anula hacia 4,60 kN/m². Lean demuestra que es monótona y nunca menor que el CIRSOC 101-2025; solo agrega carga entre 3,85 y 4,60.',
    },
    'asce-snow': {
      clause: '§7.3.3, mínimo, y §7.4, carga en cubiertas inclinadas',
      magnitude: '−30% (−37% con Ce = 0,9)',
      what: 'El mínimo del §7.3.3 para cubiertas de poca pendiente rige por debajo de 15°. En este ejemplo (pg = 1 kN/m², Ce = Ct = Cs = 1, Categoría de Riesgo II, con el mínimo limitado a 1,44 kN/m²), una cubierta a dos aguas de 14,9° lleva 1,00 kN/m² y una de 15° lleva la carga inclinada del §7.4, 0,70. Las cubiertas curvas usan otro límite. El CIRSOC 104-2005 hereda el salto, con un umbral más viejo para cubiertas a dos aguas de 21/W + 0,5 grados.',
      fix: 'Mantener el mínimo hasta 15° y bajarlo linealmente a cero en 20°. Lean demuestra que la rampa nunca queda por debajo del ASCE 7-22, y Z3 no encuentra ningún paso de 0,1° que baje la carga un 20%.',
    },
    'partition-cutoff': {
      clause: 'Cargas por tabiques que desaparecen por encima de un corte',
      magnitude: 'Hasta la carga completa',
      what: 'ASCE 7-22 (0,72 hasta 3,83 kN/m²), CIRSOC 101-2025 (0,75 hasta 3,85), NCh 1537 (0,7 hasta 4,0), KDS 41 12 00 (1,0 hasta 4,0), REP-2021 (0,75 hasta 4,0) y el anexo alemán (hasta 5,0) eliminan la carga por encima de un corte, así que apenas por encima la carga total es menor que en el corte. Un solo teorema de Lean cubre toda carga p > 0 que desaparece por encima de un corte.',
      fix: 'Una rampa como la demostrada para el CIRSOC 101-2025 elimina el salto, con cada reglamento fijando su propia banda. El costo es local: solo se agrega carga donde la carga por tabiques se desvanece.',
    },
    'nse-wind': {
      clause: 'NSE 7.1-2024 §4.1.3 con el viento de NSE 2-2024',
      magnitude: '0,74× (−23%)',
      what: 'La NSE 7.1 reemplaza el Capítulo 5 del ACI 318S-19 por las cargas y combinaciones de la NSE 2, y después permite como opción las combinaciones del ASCE 7-22. Su 1,0·W está pensado para mapas a nivel de resistencia; sobre las presiones de 50 años y UBC 1997 de la NSE 2 recorta el viento un 23% frente al 1,3·W de la propia NSE, y lo lleva a 0,74 del formato de servicio del ASCE 7-05 (1,6·W con Kd = 0,85).',
      fix: 'Lo cierra una oración: la opción se aplica con las cargas de viento del ASCE 7-22, o con W multiplicado por 1,3. Se leyó el texto oficial; la lectura del §4.1.3 es nuestra.',
    },
    'tbdy-torsion': {
      clause: '§4.7.4, amplificación torsional',
      magnitude: '−64% en el efecto del multiplicador (2,78× → 1,0×)',
      what: 'Donde se permite el método de fuerzas laterales equivalentes (Tabla 4.4), la excentricidad accidental del 5% se multiplica por (ηbi/1,2)², que llega a 2,78 en ηbi = 2,0. La fórmula termina ahí y por encima la excentricidad no se amplifica, así que en el edificio más irregular el efecto del multiplicador cae un 64%. No es una caída medida de la torsión total del edificio.',
      fix: 'Se informa para revisión de la comisión; el relevamiento no propone reparación. Lean certifica el testigo.',
    },
    'sp20-step': {
      clause: 'Factor de sobrecarga γf: 1,3 por debajo de 2,0 kPa, 1,2 desde 2,0',
      magnitude: '−7,7% en 2,0 kPa',
      what: 'Un piso de 1,99 kPa se diseña para 1,99 × 1,3 = 2,59 kPa, más que uno de 2,10 kPa con 2,10 × 1,2 = 2,52. La TCVN 2737:2023 de Vietnam, derivada del SP 20, elimina el salto aplicando 1,3 a toda carga de piso.',
      fix: 'La TCVN 2737:2023 muestra la reparación: un solo factor para toda carga uniforme de piso. Las cargas normativas, γn y los factores de condición pueden compensar en otro lado; solo una lectura completa del SP 20 y del SP 63 lo va a resolver.',
    },
    'gb-step': {
      clause: 'γQ = 1,5, y 1,4 para pisos industriales por encima de 4 kN/m²',
      magnitude: '−6,7% en 4,0 kN/m²',
      what: 'Un piso de 4,00 kN/m² se diseña para 4,00 × 1,5 = 6,00, más que uno de 4,25 kN/m² con 4,25 × 1,4 = 5,95.',
      fix: 'Se informa para revisión de la comisión; el relevamiento no propone reparación. Lean certifica el testigo.',
    },
    'c103-drift': {
      clause: '§7.3.4, Ec. [7.7]',
      magnitude: '−85,7% (7×)',
      what: 'La sección 7.3.4 define de como el desplazamiento elástico ya reducido por R, y su propio texto indica du = Cd·de/γr, pero la Ec. [7.7] impresa vuelve a dividir por R. Para un pórtico dúctil (R = 7, Cd = 5,5, γr = 1,5), la ecuación literal devuelve un séptimo de la distorsión de piso prescrita, del lado inseguro.',
      fix: 'Quitar R del denominador, du = Cd·de/γr, como en §6.4 Ec. [6.17] y §7.2.7 Ec. [7.3], o definir de en §7.3.4 sin la reducción por R.',
    },
    'c103-zones': {
      clause: '§6.2.2, Ecs. [6.5]–[6.6]',
      magnitude: '−30,7% (Zona 3) · −3,0% (Zona 4)',
      what: 'Las Zonas 3 y 4 usan 0,8·as·Nv/R, que omite γr y divide por R; las Zonas 0 a 2 usan 0,11·Ca·γr. Para áreas esenciales de hospitales (Grupo Ao, γr = 1,5) con R = 7 en sitio tipo SE, el piso de Zona 3 es 0,0343 y el de Zona 4 es 0,0480, ambos por debajo del 0,0495 de la Zona 2.',
      fix: 'Probablemente una transcripción de UBC-97 §1630.2.1, donde 0,11·Ca·I rige en todas las zonas. Incorporar γr en [6.5] y aplicar [6.6] en todas las zonas eleva las fuerzas de diseño, así que requiere que la comisión confirme la intención o enmiende la cláusula.',
    },
    'c103-pdelta': {
      clause: '§8.4.4, Ecs. [8.3], [8.5], [8.6]',
      magnitude: 'Intervalo vacío · +11,1%',
      what: 'CEMÁX = mín(0,5/(β·Cd); 0,25). Con β = 1,0, Cd = 5,5 da 0,0909 y Cd = 7 da 0,0714, ambos por debajo de 0,10, así que en esos casos el intervalo simplificado 0,10 < CE ≤ CEMÁX está vacío; la exigencia de rediseño por encima de CEMÁX sigue vigente. Cuando β·Cd < 5, Ψ salta de 1,00 a 1,111 en CE = 0,10.',
      fix: 'Aclarar la redacción del intervalo simplificado y alinear [8.3] (CE ≥ 0,10) con el límite inferior estricto de [8.6] (CE > 0,10).',
    },
    'c103-roof': {
      clause: '§6.2.4.1, Ecs. [6.11]–[6.13]',
      magnitude: '+9,2 puntos de Vo (0,08 → 0,172, +115%)',
      what: 'Al cruzar T = 2·T2, la fuerza del último nivel pasa de αn·Vo a (0,9·αn + 0,1)·Vo: se suma 0,10·Vo en el techo y la fracción original del techo se multiplica por 0,90. Para αn = 0,08 la fracción del techo sube de 0,08 a 0,172 de Vo, 9,2 puntos porcentuales o un 115% más que la fracción original, y cada nivel intermedio pierde un 10,0%.',
      fix: 'Se informa a la comisión como salto de una fórmula simplificada; no se propone corrección.',
    },
    'c103-tables': {
      clause: 'Tablas 2.3, 2.4, 10.1 y 10.2',
      magnitude: 'Editorial',
      what: 'Las filas 1b (≤ 1,4, ≤ 1,7) y 1c (≥ 1,4, ≥ 1,7) de las Tablas 2.3 y 2.4 se solapan justo en el umbral de irregularidad que puede disparar un rediseño según §8.3.1.1. Las Tablas 10.1 y 10.2 llaman factor de riesgo a la columna de ap, el factor de amplificación dinámica.',
      fix: 'Volver estricto uno de los límites en cada tabla y renombrar la columna como la define §10.2.2.',
    },
    'c301-pole': {
      clause: 'F.7.4, Ec. (F.7.16)',
      magnitude: 'Mn = −1,26 × 10⁶ kNm',
      what: 'El denominador impreso es λrw − λ en lugar de λrw − λpw. Tiene un polo en λrw y, con λrw de la Tabla B.4.1b caso 21, devuelve un momento nominal negativo en λw = 168; la cota Mp no lo corrige.',
      fix: 'Escribir λrw − λpw en el denominador. AISC 360-22 lo imprime correctamente.',
    },
    'c301-lr': {
      clause: 'F.5.2, Ecs. (F.5.3)–(F.5.5)',
      magnitude: '+451,1% (80,73 → 444,88 MPa)',
      what: 'La interpolación impresa usa (Fyf − Fr) como pendiente y llega al extremo equivocado en Lr, así que Fcr crece al crecer la longitud no arriostrada. Con Cb = 1,17, Fyf = 450 MPa y Fr = 69 MPa, Fcr salta en Lr de 80,73 a 444,88 MPa, un aumento del 451,1% (la diferencia es el 81,9% del valor mayor). Un testigo de monotonía aparte encuentra que Fcr sube un 410,5% entre Lb = 1080 y 1084 mm. El Ejemplo 15 oficial del INTI usa la fórmula impresa.',
      fix: 'Usar la forma de AISC Fcr = Cb·[Fyf − Fr·(Lb − Lp)/(Lr − Lp)]. Empalma con la F.5.4 en Lr con una diferencia de alrededor del 0,20%, que viene del coeficiente elástico redondeado del CIRSOC. Las ramas de AISC 360-22 son continuas ahí (Z3 unsat a 1e-9).',
    },
    'c301-f46': {
      clause: 'F.4.6a/b',
      magnitude: '−26,4%',
      what: 'Para Sxt/Sxc ≥ 0,7, FL = mín(Fyf − Fr, Fyw) no coincide con Fyf·Sxt/Sxc en 0,7: en una sección soldada de F-24, FL cae de 164,5 a 121 MPa.',
      fix: 'Corregido en AISC 360-22, donde Z3 no encuentra brechas por encima de 1e-9.',
    },
    'c301-fl': {
      clause: 'Tabla B.4.1b nota (b) frente a F.2 / F.3',
      magnitude: '17,3%',
      what: 'Los perfiles laminados reciben dos definiciones no coordinadas de FL, 0,7·Fy y Fyf − 69 MPa, justo donde la Tabla B.4.1b empalma con F.3; el momento nominal de F.3 difiere un 17,2%. Además, F.3.2 rotula Mr en MPa aunque su fórmula da kNm.',
      fix: 'Dejar una sola definición, 0,7·Fy, como hace AISC 360-22, y corregir el rótulo de unidades.',
    },
    'c301-case21': {
      clause: 'Tabla B.4.1b caso 21 frente al Ejemplo 16 del INTI',
      magnitude: '−28,2%',
      what: 'La tabla da λrw = 5,70·√(E/FL) ≈ 231,7 para un cajón soldado de F-24, mientras que el Ejemplo 16 oficial del INTI usa 2550/√Fy ≈ 166,3. El alma del Ejemplo 16 es compacta con ambos, así que su resistencia no cambia, pero los dos documentos no coinciden.',
      fix: 'Basar el límite en Fy en ambos documentos, como hace AISC 360-22.',
    },
    'c301-g22': {
      clause: 'G.2.2',
      magnitude: 'Referencia rota',
      what: 'G.2.2 cita la Sección G.2.1 (b), que no existe: el CIRSOC eliminó el inciso (a) de AISC 360-05 y dejó colgado el puntero a kv = 5 para vigas armadas rigidizadas.',
      fix: 'Apuntar G.2.2 a la regla kv = 5 de G.2.1.',
    },
    'c301-kv': {
      clause: 'G.2.1, Ec. (G.2.6)',
      magnitude: '−72,7%',
      what: 'La regla heredada de AISC 360-05 para almas rigidizadas fija kv = 5 cuando a/h > [260/(h/tw)]². Con h/tw = 332,1 el coeficiente de corte del alma Cv cae de 0,211 a 0,0576 al cruzar ese umbral.',
      fix: 'AISC 360-22 eliminó el umbral [260/(h/tw)]²; conviene verificar también las disposiciones de campo de tracciones aplicables.',
    },
    'c301-f6f9': {
      clause: 'F.6.2 y F.9.3',
      magnitude: '1,4% – 1,6%',
      what: 'El pandeo local de ala en el eje débil (F.6) y el pandeo local de ala en tes (F.9) saltan un 1,43% y un 1,59% donde sus ramas se unen en λrf.',
      fix: 'Corregido en AISC 360-22: la Ec. (F6-4) pasó de 0,69 a 0,70, y Z3 no encuentra brechas por encima de 1e-9 en F6 ni en F9.',
    },
    'c201-wall': {
      clause: '§11.6.1, §11.6.2',
      magnitude: '−92% (12,5×)',
      what: 'El umbral de corte en el plano para la armadura mínima de tabiques imprime 0,04·φ·αc·λ·√f′c·Acv, con αc ya expresado en SI. ACI 318 usa 0,5, un factor adimensional que sigue siendo 0,5 en SI porque αc absorbe la conversión; 0,04 ≈ 0,5/12 convierte dos veces, así que el umbral queda 12,5 veces más chico y los tabiques ordinarios caen demasiado pronto en los mínimos de detallado más exigentes.',
      fix: 'Restituir el multiplicador 0,5. ACI 318-25 lo conservó.',
    },
    'aci-shear': {
      clause: 'Tabla 22.5.5.1 y §9.6.3.4',
      magnitude: '−51,8% → −37,5%',
      what: 'Con los estribos fijos en Av = Av,mín, un f′c apenas mayor o un alma más ancha llevan la sección a la fila (c) con efecto de tamaño, y el Vn = Vc + Vs calculado cae hasta un 51,8% (d = 1500 mm, Nu = 0). ACI 318-25 §22.5.5.1.1 agrega un piso de 0,083·λ·√f′c·bw·d que deja una caída del 37,5%; el CIRSOC 201-2025 conservó la redacción de 2019 sin ese piso.',
      fix: 'Donde §9.6.3.1 exige Av ≥ Av,mín, una disposición por debajo ya no cumple. Cualquier suavizado por debajo de Av,mín necesita calibración de confiabilidad y no una mezcla ad hoc, así que el dossier no propone ninguno.',
    },
    'aisc-e72': {
      clause: '§E7.2, Ecs. (E7-6), (E7-7)',
      magnitude: 'Ae = 1,01212·Ag (+1,21%)',
      what: 'Apenas dentro del rango de E7.2 para tubos circulares, donde D/t supera 0,11·E/Fy, la Ec. (E7-7) da un área efectiva mayor que el área bruta: 0,038/0,11 + 2/3 = 1,01212. Con Fy = 325 MPa y D/t = 67,7, Ae = 1,01208·Ag.',
      fix: 'Acotar la Ec. (E7-7) a Ag, lo que mantiene sin cambios el límite de clasificación del caso 9 de la Tabla B4.1a. Candidato de Nivel 1 de baja severidad.',
    },
    'aisc-f32': {
      clause: '§F3.2, Tabla B4.1b caso 10',
      magnitude: '−50,7%',
      what: 'Para perfiles I laminados, λrf = 1,0·√(E/Fy) no lleva kc, mientras que la Ec. (F3-2) conserva kc = 4/√(h/tw). En el empalme, la Ec. (F3-1) da 0,70·Fy·Sx y la Ec. (F3-2) da 0,9·kc·Fy·Sx: una caída del 50,7% con kc = 0,383.',
      fix: 'Un empalme de fórmulas, no una falla de diseño demostrada: los perfiles W laminados A992 habituales tienen bf/2tf ≤ 11,5, muy por debajo de λrf = 24,1.',
    },
    'aisc-g21': {
      clause: '§G2.1(b)(2)',
      magnitude: '−3,88%',
      what: 'Para almas rigidizadas, kv = 5 + 5/(a/h)² con a/h ≤ 3,0 baja a 5,34 por encima, de 5,5556 a 5,34, lo que equivale a −1,96% en Cv1 donde gobierna el pandeo del alma.',
      fix: 'Un salto de fórmula simplificada. §G2.2 se aplica solo hasta a/h = 3,0, así que ninguna comparación de campo de tracciones lo cruza.',
    },
    'ec3-662': {
      clause: 'Ec. (6.62) + Anexo B, Tabla B.2',
      magnitude: '1,034 NO VERIFICA vs 0,994 VERIFICA',
      what: 'En una HEB 400 Clase 1 de S460 (ψ = −0,5, NEd/Npl,Rd = 0,35, My,Ed/Mpl,y,Rd = 0,74), kzy baja a medida que crece λ̄z. Con 1,80 m la columna no verifica la Ec. (6.62), con 1,034; la misma columna con 3,60 m verifica las Ecs. (6.61) y (6.62), con 0,994.',
      fix: 'EN 1993-1-1:2022 conserva el Método 2 en §8.3.3 con reglas revisadas de curvas de pandeo, así que el testigo debe evaluarse de nuevo allí. No se propone corrección.',
    },
    'ec3-b1b2': {
      clause: 'Anexo B, Tabla B.1 frente a Tabla B.2',
      magnitude: '+17,3% / +31,1%',
      what: 'Con χLT = 1,000 igual en ambas y las relaciones estipuladas, el kzy de la Tabla B.1 supera al de la Tabla B.2 en un 17,3% (0,880 → 1,032, Clase 1/2) y en un 31,1% (0,940 → 1,232, Clase 3/4).',
      fix: 'Una comparación a nivel de modelo: afirmar que una barra verifica o no exige una sección concreta, restricciones coherentes y, con EN 1993-1-1:2022, §8.3.3(8).',
    },
    'ec3-42e': {
      clause: 'Tabla 5.2 frente a EN 1993-1-5 Ec. (4.2)',
      magnitude: '−5,0%',
      what: 'El límite de Clase 3 c/t = 42ε corresponde a λ̄p = 0,7394 > 0,673 en EN 1993-1-5, así que el factor de reducción de placa cae de 1,000 a 0,950 apenas se lo supera (−1,82% para almas en flexión con 124ε).',
      fix: 'Resuelto en EN 1993-1-1:2022, que baja el límite a 38ε.',
    },
    'ec3-class23': {
      clause: 'Tabla 5.2 y §6.2.5',
      magnitude: '−13% a −33%',
      what: 'Un acero de mayor calidad achica ε = √(235/fy) y puede llevar un ala saliente de Clase 2 a Clase 3, lo que cambia Wpl por Wel y baja la resistencia a flexión entre un 13% y un 33%, según el factor de forma.',
      fix: 'Resuelto en EN 1993-1-1:2022, cuyo Anexo B da un método elastoplástico para las secciones de Clase 3 que abarca.',
    },
    'ec8-lambda': {
      clause: '§4.3.3.2.2(1)',
      magnitude: '+17,65%',
      what: 'En edificios de más de dos pisos que pueden usar el método de fuerzas laterales, el factor de corrección λ salta de 0,85 a 1,00 en T1 = 2·TC, así que el corte basal sube un 17,65% cuando el período cruza esa línea.',
      fix: 'Se demuestra que una rampa continua es monótona como referencia matemática, pero adoptarla cambia las demandas de diseño y requiere calibración. Los registros de redacción del EN 1998-1-2:2026 describen un cambio discreto con un corte revisado; no revisamos la cláusula publicada.',
    },
    'ec8-theta': {
      clause: '§4.4.2.2(2)',
      magnitude: '+11,1%',
      what: 'Los efectos de segundo orden pueden despreciarse hasta θ = 0,10; apenas por encima se aplica el multiplicador aproximado opcional 1/(1 − θ) = 1,111, un salto del 11,1% en los efectos de la acción sísmica correspondientes.',
      fix: 'Se informa como salto de una fórmula simplificada; no se propone corrección.',
    },
  },
  controls: {
    heading: 'Comprobaciones sin discrepancias',
    intro: 'En los rangos de parámetros codificados, Z3 no encuentra brechas por encima de 1e-9 (unsat) en seis disposiciones de AISC 360-22 que tenían discontinuidades en ediciones o adaptaciones anteriores:',
    items: {
      F4: '§F4 (F4-6a/b): FL al cruzar Sxt/Sxc = 0,7',
      'F5.2': '§F5.2 (F5-3 a F5-5): vigas de alma esbelta en Lp y Lr',
      'F6.2': '§F6.2 (F6-2/F6-4): pasar de 0,69 a 0,70 eliminó la brecha anterior del 1,43%',
      'F9.3': '§F9.3 (F9-14/F9-15): pandeo local de ala en tes en λrf',
      'G2.1': '§G2.1 (G2-3/G2-4): Cv1 en dos ramas, sin el corte [260/(h/tw)]²',
      'H1.1': '§H1.1 (H1-1a/b): ambas ramas dan Mr/Mc = 0,90 en Pr/Pc = 0,2',
    },
    surveyHeading: 'Sin discrepancias en el relevamiento de 69 reglamentos',
    survey: {
      'tcvn': 'TCVN 2737:2023: un solo factor de sobrecarga, 1,3, para toda carga de piso; el salto del SP 20 desaparece.',
      'en1991-3': 'EN 1991-1-3: el coeficiente de forma de nieve μ1 es continuo en la pendiente de la cubierta (Z3 no encuentra violación).',
      'en1992': 'EN 1992-1-1: con x/d ≤ 0,45, el momento de diseño crece con la calidad del acero para cualquier dato.',
      'aci19': 'ACI 318-19 y CIRSOC 201-2025: con vigas y losas controladas por tracción, el momento de diseño crece con la calidad del acero.',
    },
    laterHeading: 'Cambios en ediciones posteriores',
    later: [
      'EN 1993-1-1:2022 baja el límite de Clase 3 a 38ε y agrega un Anexo B elastoplástico, lo que cierra dos saltos de la primera generación.',
      'ACI 318-25 §22.5.5.1.1 agrega un piso positivo que reduce la caída del corte en una dirección del 51,8% al 37,5%.',
      'AISC 360-22 ya corrige las cláusulas del CIRSOC 301 heredadas de AISC 360-05: F.4.6, F.7.16, FL y G.2.1. La F.5.3 es distinta: el CIRSOC cambió localmente una forma continua de AISC.',
    ],
  },
  cross: {
    heading: 'Estudios de mecánica estructural',
    intro: 'Algunas brechas no están en una ecuación sino en las reglas de modelado en las que se apoyan la práctica sísmica y la de mampostería. Cada estudio tiene su propia página interactiva.',
    paper: 'Artículo {n}',
    open: 'Abrir el artículo {n}',
    cards: {
      envelopes: { rule: 'Perfil de corte en altura del método de fuerzas laterales', title: 'Menos colapsos en los pisos superiores del modelo de ocho pisos', value: '73,2% → 3,4%', text: 'En el pórtico de acero de ocho pisos con amortiguamiento modal, redistribuir el corte de piso según una envolvente de Legendre, con 1,3% menos de acero modelado, baja los colapsos localizados en la mitad superior del 73,2% al 3,4% de 149 registros sísmicos (109/149 → 5/149).' },
      masonry: { rule: 'Evaluación por cota inferior de mampostería en seco', title: 'Más fricción, una cota segura más baja', value: '≥ 0,3685', text: 'En una pila de dos bloques, la cota inferior convexa estándar de la carga de colapso cae al menos 0,3685 donde la fricción llega a 1/√2, aunque más fricción solo puede hacer más resistente la pila. Una condición de deslizamiento por junta elimina la caída.' },
      separation: { rule: 'Separación SRSS de ASCE 7-22 §12.12.2 y EN 1998-1 §4.4.2.7', title: 'Juntas entre edificios vecinos', value: '1,31 × SRSS', text: 'Un movimiento certificado compatible con el espectro separa dos edificios lineales 1,31 veces la SRSS. Cuando uno de los edificios fluye, entre el 55,7% y el 63,1% de 149 registros superan la SRSS aun con períodos iguales de 1,0 s.' },
      biaxial: { rule: 'Regla del 100%–30% y la reserva de ductilidad', title: 'Sismo en dos direcciones y primera fluencia', value: '2× · α* ≈ 0,41421', text: 'Con una superficie de fluencia circular, verificar cada dirección por separado sobrestima por 2× la energía elástica hasta la primera fluencia en la diagonal, y el octógono del 30% necesita α ≥ √2 − 1 ≈ 0,41421 para quedar adentro (el artículo 18 es un borrador de trabajo temprano). Bajo un sismo aleatorio débil con gravedad, el tiempo hasta el colapso depende de la primera fluencia, no de la ductilidad.' },
    },
  },
  reproduce: {
    heading: 'Compilá las demostraciones y repetí la auditoría',
    intro: 'Necesitás Lean (con elan) y Python 3 con z3-solver y mpmath.',
    root: 'Desde la raíz del repositorio:',
    dossiers: 'Notas para comisiones (borradores)',
    names: { inti: 'INTI-CIRSOC (en español)', aisc: 'AISC Committee on Specifications', aci: 'ACI Committee 318 e INTI-CIRSOC 201', cen: 'CEN/TC 250, Eurocódigos 3 y 8' },
    report: 'Resultados completos',
    lean: 'Demostraciones en Lean',
    codecheck: 'Especificaciones de cláusulas',
    cite: 'Citar esta página',
    citation: 'Stabileo Research (2026). Autoresearch: revisión de fórmulas de reglamentos estructurales y problemas abiertos de mecánica estructural.',
  },
};

const pt: AuditStrings = {
  metaTitle: 'Autoresearch: verificação de normas estruturais e problemas em aberto de mecânica estrutural',
  metaDescription: 'Verificamos as fórmulas de sete normas estruturais com Z3 e Lean 4 (248 verificações, 57 linhas com contradições, 61 provas em Lean, quatro notas para comitês em rascunho) e publicamos problemas em aberto de mecânica estrutural com enunciados em Lean em rascunho.',
  crumb: 'Pesquisa própria',
  kicker: 'Stabileo Research',
  title: 'Autoresearch',
  lead: 'Verificamos fórmulas de normas estruturais para detectar erros impressos, falhas de unidades e saltos bruscos em resistências ou cargas calculadas — publicando exemplos conferíveis à mão, provas verificadas por computador para contradições modeladas e desafios em aberto de mecânica.',
  heroCta: { problems: 'Participar e ver 12 problemas abertos', report: 'Reportar uma cláusula', timeline: 'Ir para a linha do tempo' },
  engineer: {
    label: 'O que o Autoresearch faz para um engenheiro estrutural',
    items: {
      what: { title: 'Detecta erros impressos e saltos bruscos em fórmulas', text: 'Percorre equações publicadas em toda a faixa válida para expor erros (como deslocamento relativo reduzido a 1/7 com R = 7) e quedas súbitas na resistência calculada (como −51,8% de cisalhamento num exemplo ACI 318-19).' },
      proof: { title: 'Exemplos numéricos + tipo de evidência explícito', text: 'Reproduz primeiro os exemplos resolvidos oficiais, busca contraexemplos modelados com Z3 e verifica provas passo a passo em Lean 4 a partir de hipóteses declaradas, diferenciando leituras editoriais e simulações.' },
      join: { title: 'Feito para engenheiros, pesquisadores e agentes de código', text: 'Relate uma cláusula suspeita da prática sem programar, consulte os achados da sua norma ou ajude a provar um dos 12 teoremas em aberto.' },
    },
  },
  toc: { label: 'Nesta página', timeline: 'Linha do tempo', leaderboard: 'Registro verificado', problems: 'Problemas em aberto', join: 'Como participar', findings: 'Achados por norma', explorer: 'Saltos interativos', pipeline: 'Verificação', world: 'Mapa e comparações', blueprint: 'Bibliotecas Lean', reproduce: 'Dados e acompanhamento' },
  stats: { codes: { label: 'normas verificadas cláusula por cláusula', note: '69 normas levantadas em 28 jurisdições' }, checks: { label: 'verificações de cláusulas', note: '57 linhas com contradições' }, proofs: { label: 'provas de contradições em Lean', note: '46 geradas + 15 à mão' }, notes: { label: 'notas para comitês em rascunho', note: 'INTI-CIRSOC · AISC · ACI · CEN' }, libraries: { label: 'bibliotecas Lean', note: '{n} declarações, 0 sorry' } },
  designNote: 'Para o projeto, use a edição aplicável.',
  tiersHeading: 'Como classificamos os achados',
  tier1: { name: 'Nível 1 · Erratas impressas', text: 'Erros tipográficos, algébricos ou de unidades, referências quebradas e definições inconsistentes que um comitê pode corrigir diretamente.' },
  tier2: { name: 'Nível 2 · Saltos e inversões', text: 'Descontinuidades reais ou comportamentos não monótonos de fórmulas simplificadas que mudam as demandas de projeto, em que o comitê precisa confirmar a intenção ou calibrar uma correção.' },
  controlsWhy: 'Também listamos as verificações sem discrepâncias e as lacunas fechadas por edições posteriores.',
  audit: {
    heading: 'Achados por norma',
    intro: 'Uma testemunha modelada é um contraexemplo calculado com a fórmula impressa e provado em Lean. Uma leitura editorial é verificada no texto impresso. As notas para os comitês são rascunhos.',
    region: 'Região',
    tier: 'Nível',
    all: 'Todas as regiões',
    regions: { americas: 'Estados Unidos e Américas', europe: 'Europa', asia: 'Ásia, Eurásia e Oriente Médio', argentina: 'Argentina' },
    scopes: { upstream: 'Norma de origem · vários países', local: 'Local · norma nacional ou adaptação' },
    sources: { codecheck: 'Verificação cláusula por cláusula', paper: 'Levantamento de 69 normas' },
    survey: 'Verificado no levantamento de 69 normas',
    tierAll: 'Todos os níveis',
    tier1: 'Nível 1 · Erratas impressas',
    tier2: 'Nível 2 · Saltos e inversões',
    badges: { tier1: 'Nível 1 · Errata', tier2: 'Nível 2 · Salto / inversão', mitigated: 'Mitigado em edição mais nova', observation: 'Observação do levantamento · arredondamento SI' },
    magnitude: 'Quanto',
    what: 'O que acontece',
    fix: 'Correção proposta e situação por edição',
    theorem: 'Teorema em Lean 4',
    noTheorem: 'Verificado no texto impresso.',
    examples: '{n} exemplos resolvidos reproduzidos',
    noExamples: 'Cláusula comparada com o ACI 318',
    contradictions: '{n} contradições',
    proofs: '{n} provas em Lean 4',
    handProofs: '{n} provas geradas + {m} feitas à mão em Lean 4',
    dossier: 'Nota para o comitê, rascunho',
    dossierLang: { es: 'em espanhol', en: 'em inglês' },
    module: 'Ver código Lean',
    shown: '{n} achados exibidos',
    shared: 'Compartilhado com {code}',
    expandAll: 'Expandir todas',
    collapseAll: 'Recolher todas',
    findingOne: '{n} achado',
    findingMany: '{n} achados',
    searchLabel: 'Buscar achados',
    searchPlaceholder: 'Buscar por norma, cláusula, teorema ou palavra-chave (ex. CIRSOC, cisalhamento, neve, 6.62)…',
    clearSearch: 'Limpar busca',
    noMatches: 'Nenhum achado corresponde à busca e aos filtros atuais.',
    resetFilters: 'Redefinir busca e filtros',
  },
  codes: {
    cirsoc301: 'Argentina · estruturas de aço',
    cirsoc201: 'Argentina · estruturas de concreto',
    cirsoc103: 'Argentina · construções sismorresistentes',
    aci318: 'Estados Unidos · concreto estrutural',
    aisc360: 'Estados Unidos · aço estrutural',
    ec3: 'Europa · aço, primeira geração',
    ec8: 'Europa · resistência sísmica, primeira geração',
    asce7: 'Estados Unidos · cargas mínimas de projeto, mãe da maioria das normas de cargas das Américas',
    partitions6: 'Seis normas em quatro regiões · carga de divisórias com corte',
    nse: 'Guatemala · projeto de concreto com cargas nacionais',
    tbdy: 'Turquia · projeto sismorresistente',
    sp20: 'Rússia · cargas e ações',
    gb55001: 'China · norma geral de segurança estrutural',
  },
  findings: {
    'aci-017': {
      clause: 'Tabela 22.5.5.1, coeficiente SI 0,17',
      magnitude: '+2,4% (arredondamento SI, contra a segurança)',
      what: 'A edição SI converte 2·√f′c em psi para 0,17·√f′c em MPa; o fator exato é 0,16606, então ela credita 2,4% a mais de cisalhamento do concreto. Os fatores 0,66 e 0,33 arredondam para baixo, a favor da segurança. O CIRSOC 201-2025 herda o 0,17; o CIRSOC 201-2005 imprimia 1/6, que fica mais perto (+0,36%).',
      fix: 'Usar 1/6, como fazia o CIRSOC 201-2005. A nota para o ACI deixa isso de fora por ser arredondamento; listamos como observação do levantamento porque o arredondamento vai contra a segurança.',
    },
    'aci14-phi': {
      clause: 'ACI 318-02 a 318-14, φ dependente da deformação (εt ≥ 0,004)',
      magnitude: '−2,2%',
      what: 'Enquanto as vigas podiam ficar na faixa de transição até εt = 0,004, uma barra mais resistente de mesma área aprofundava a linha neutra mais depressa do que aumentava Mn: com f′c = 25 MPa e ρ = 1,4%, passar de 500 para 550 MPa reduz φMn em 2,2%, com as duas vigas permitidas. As 12 normas derivadas fixadas entre o ACI 318-02 e o 318-14 ainda carregam isso.',
      fix: 'O ACI 318-19 exige que vigas e lajes sejam controladas por tração (9.3.3.1, 8.3.3.1, lido no CIRSOC 201-2025), e o Lean prova que então o momento de projeto cresce com a classe do aço. As normas derivadas de edições anteriores podem adotar a mesma regra.',
    },
    'asce-partition': {
      clause: '§4.3.2, carga de divisórias',
      magnitude: '−16%',
      what: 'A carga de divisórias de 0,72 kN/m² vale só enquanto a sobrecarga for menor que 3,83 kN/m²; a partir de 3,83 kN/m² ela não é exigida. Subir L0 de 3,80 para 4,00 kN/m² reduz L0 + divisórias de 4,52 para 4,00 kN/m², e no corte o total cai 16%.',
      fix: 'Aplicar uma rampa: min(0,75, max(0, 4,60 − L0)) mantém o valor completo até 3,85 e o zera até 4,60 kN/m². O Lean prova que ela é monótona e nunca fica abaixo do CIRSOC 101-2025; só acrescenta carga entre 3,85 e 4,60.',
    },
    'asce-snow': {
      clause: '§7.3.3, mínimo, e §7.4, carga em coberturas inclinadas',
      magnitude: '−30% (−37% com Ce = 0,9)',
      what: 'O mínimo do §7.3.3 para coberturas de baixa inclinação vale abaixo de 15°. Neste exemplo (pg = 1 kN/m², Ce = Ct = Cs = 1, Categoria de Risco II, com o mínimo limitado a 1,44 kN/m²), uma cobertura de duas águas a 14,9° recebe 1,00 kN/m² e uma a 15° recebe a carga inclinada do §7.4, 0,70. Coberturas curvas usam outro limite. O CIRSOC 104-2005 herda o salto, com um limite mais antigo para coberturas de duas águas de 21/W + 0,5 graus.',
      fix: 'Manter o mínimo até 15° e reduzi-lo linearmente a zero em 20°. O Lean prova que a rampa nunca fica abaixo do ASCE 7-22, e o Z3 não encontra nenhum passo de 0,1° que reduza a carga em 20%.',
    },
    'partition-cutoff': {
      clause: 'Cargas de divisórias que desaparecem acima de um corte',
      magnitude: 'Até a carga inteira',
      what: 'ASCE 7-22 (0,72 até 3,83 kN/m²), CIRSOC 101-2025 (0,75 até 3,85), NCh 1537 (0,7 até 4,0), KDS 41 12 00 (1,0 até 4,0), REP-2021 (0,75 até 4,0) e o anexo alemão (até 5,0) eliminam a carga acima de um corte, então logo acima dele a carga total é menor do que no corte. Um único teorema em Lean cobre toda carga p > 0 que desaparece acima de um corte.',
      fix: 'Uma rampa como a provada para o CIRSOC 101-2025 elimina o salto, com cada norma fixando sua própria faixa. O custo é local: só se acrescenta carga onde a carga de divisórias se desfaz.',
    },
    'nse-wind': {
      clause: 'NSE 7.1-2024 §4.1.3 com o vento da NSE 2-2024',
      magnitude: '0,74× (−23%)',
      what: 'A NSE 7.1 substitui o Capítulo 5 do ACI 318S-19 pelas cargas e combinações da NSE 2 e depois permite, como opção, as combinações do ASCE 7-22. O seu 1,0·W foi pensado para mapas em nível de resistência; sobre as pressões de 50 anos e UBC 1997 da NSE 2 ele corta o vento em 23% em relação ao 1,3·W da própria NSE, e o leva a 0,74 do formato de serviço do ASCE 7-05 (1,6·W com Kd = 0,85).',
      fix: 'Uma frase resolve: a opção se aplica com as cargas de vento do ASCE 7-22, ou com W multiplicado por 1,3. O texto oficial foi lido; a leitura do §4.1.3 é nossa.',
    },
    'tbdy-torsion': {
      clause: '§4.7.4, amplificação torcional',
      magnitude: '−64% no efeito do multiplicador (2,78× → 1,0×)',
      what: 'Onde o método das forças laterais equivalentes é permitido (Tabela 4.4), a excentricidade acidental de 5% é multiplicada por (ηbi/1,2)², que chega a 2,78 em ηbi = 2,0. A fórmula termina aí e acima disso a excentricidade não é amplificada, então no edifício mais irregular o efeito do multiplicador cai 64%. Não é uma queda medida da torção total do edifício.',
      fix: 'Relatado para revisão do comitê; o levantamento não propõe reparo. O Lean certifica a testemunha.',
    },
    'sp20-step': {
      clause: 'Fator de sobrecarga γf: 1,3 abaixo de 2,0 kPa, 1,2 a partir de 2,0',
      magnitude: '−7,7% em 2,0 kPa',
      what: 'Um piso de 1,99 kPa é projetado para 1,99 × 1,3 = 2,59 kPa, mais do que um de 2,10 kPa com 2,10 × 1,2 = 2,52. A TCVN 2737:2023 do Vietnã, derivada do SP 20, elimina o salto aplicando 1,3 a toda carga de piso.',
      fix: 'A TCVN 2737:2023 mostra o reparo: um único fator para toda carga uniforme de piso. Cargas normativas, γn e fatores de condição podem compensar em outro ponto; só uma leitura completa do SP 20 e do SP 63 vai resolver.',
    },
    'gb-step': {
      clause: 'γQ = 1,5, e 1,4 para pisos industriais acima de 4 kN/m²',
      magnitude: '−6,7% em 4,0 kN/m²',
      what: 'Um piso de 4,00 kN/m² é projetado para 4,00 × 1,5 = 6,00, mais do que um de 4,25 kN/m² com 4,25 × 1,4 = 5,95.',
      fix: 'Relatado para revisão do comitê; o levantamento não propõe reparo. O Lean certifica a testemunha.',
    },
    'c103-drift': {
      clause: '§7.3.4, Eq. [7.7]',
      magnitude: '−85,7% (7×)',
      what: 'A seção 7.3.4 define de como o deslocamento elástico já reduzido por R, e o próprio texto indica du = Cd·de/γr, mas a Eq. [7.7] impressa divide por R de novo. Para um pórtico dúctil (R = 7, Cd = 5,5, γr = 1,5), a equação literal devolve um sétimo do deslocamento entre pavimentos prescrito, contra a segurança.',
      fix: 'Retirar R do denominador, du = Cd·de/γr, como no §6.4 Eq. [6.17] e no §7.2.7 Eq. [7.3], ou definir de no §7.3.4 sem a redução por R.',
    },
    'c103-zones': {
      clause: '§6.2.2, Eqs. [6.5]–[6.6]',
      magnitude: '−30,7% (Zona 3) · −3,0% (Zona 4)',
      what: 'As Zonas 3 e 4 usam 0,8·as·Nv/R, que omite γr e divide por R; as Zonas 0 a 2 usam 0,11·Ca·γr. Para áreas essenciais de hospitais (Grupo Ao, γr = 1,5) com R = 7 em sítio tipo SE, o piso da Zona 3 é 0,0343 e o da Zona 4 é 0,0480, ambos abaixo do 0,0495 da Zona 2.',
      fix: 'Provavelmente uma transcrição do UBC-97 §1630.2.1, em que 0,11·Ca·I governa em todas as zonas. Incluir γr em [6.5] e aplicar [6.6] em todas as zonas eleva as forças de projeto, então o comitê precisa confirmar a intenção ou emendar a cláusula.',
    },
    'c103-pdelta': {
      clause: '§8.4.4, Eqs. [8.3], [8.5], [8.6]',
      magnitude: 'Intervalo vazio · +11,1%',
      what: 'CEMÁX = mín(0,5/(β·Cd); 0,25). Com β = 1,0, Cd = 5,5 dá 0,0909 e Cd = 7 dá 0,0714, ambos abaixo de 0,10, então nesses casos o intervalo simplificado 0,10 < CE ≤ CEMÁX é vazio; a exigência de reprojeto acima de CEMÁX continua valendo. Quando β·Cd < 5, Ψ salta de 1,00 para 1,111 em CE = 0,10.',
      fix: 'Esclarecer a redação do intervalo simplificado e alinhar [8.3] (CE ≥ 0,10) com o limite inferior estrito de [8.6] (CE > 0,10).',
    },
    'c103-roof': {
      clause: '§6.2.4.1, Eqs. [6.11]–[6.13]',
      magnitude: '+9,2 pontos de Vo (0,08 → 0,172, +115%)',
      what: 'Ao cruzar T = 2·T2, a força do último nível passa de αn·Vo para (0,9·αn + 0,1)·Vo: soma-se 0,10·Vo na cobertura e a parcela original da cobertura é multiplicada por 0,90. Para αn = 0,08 a parcela da cobertura sobe de 0,08 para 0,172 de Vo, 9,2 pontos percentuais ou 115% a mais que a parcela original, e cada nível intermediário perde 10,0%.',
      fix: 'Relatado ao comitê como salto de fórmula simplificada; nenhuma correção é proposta.',
    },
    'c103-tables': {
      clause: 'Tabelas 2.3, 2.4, 10.1 e 10.2',
      magnitude: 'Editorial',
      what: 'As linhas 1b (≤ 1,4, ≤ 1,7) e 1c (≥ 1,4, ≥ 1,7) das Tabelas 2.3 e 2.4 se sobrepõem exatamente no limite de irregularidade que pode exigir reprojeto pelo §8.3.1.1. As Tabelas 10.1 e 10.2 chamam de fator de risco a coluna de ap, o fator de amplificação dinâmica.',
      fix: 'Tornar estrito um dos limites em cada tabela e renomear a coluna como o §10.2.2 a define.',
    },
    'c301-pole': {
      clause: 'F.7.4, Eq. (F.7.16)',
      magnitude: 'Mn = −1,26 × 10⁶ kNm',
      what: 'O denominador impresso é λrw − λ em vez de λrw − λpw. Ele tem um polo em λrw e, com λrw da Tabela B.4.1b caso 21, devolve um momento nominal negativo em λw = 168; o limite Mp não o corrige.',
      fix: 'Escrever λrw − λpw no denominador. A AISC 360-22 o imprime corretamente.',
    },
    'c301-lr': {
      clause: 'F.5.2, Eqs. (F.5.3)–(F.5.5)',
      magnitude: '+451,1% (80,73 → 444,88 MPa)',
      what: 'A interpolação impressa usa (Fyf − Fr) como inclinação e chega ao extremo errado em Lr, então Fcr cresce quando o comprimento destravado cresce. Com Cb = 1,17, Fyf = 450 MPa e Fr = 69 MPa, Fcr salta em Lr de 80,73 para 444,88 MPa, um aumento de 451,1% (a diferença é 81,9% do valor maior). Uma testemunha de monotonicidade separada encontra Fcr subindo 410,5% entre Lb = 1080 e 1084 mm. O Exemplo 15 oficial do INTI usa a fórmula impressa.',
      fix: 'Usar a forma do AISC Fcr = Cb·[Fyf − Fr·(Lb − Lp)/(Lr − Lp)]. Ela encontra a F.5.4 em Lr com diferença de cerca de 0,20%, que vem do coeficiente elástico arredondado do CIRSOC. Os ramos da AISC 360-22 são contínuos ali (Z3 unsat a 1e-9).',
    },
    'c301-f46': {
      clause: 'F.4.6a/b',
      magnitude: '−26,4%',
      what: 'Para Sxt/Sxc ≥ 0,7, FL = mín(Fyf − Fr, Fyw) não coincide com Fyf·Sxt/Sxc em 0,7: em uma seção soldada de F-24, FL cai de 164,5 para 121 MPa.',
      fix: 'Corrigido na AISC 360-22, onde o Z3 não encontra lacunas acima de 1e-9.',
    },
    'c301-fl': {
      clause: 'Tabela B.4.1b nota (b) em relação a F.2 / F.3',
      magnitude: '17,3%',
      what: 'Os perfis laminados recebem duas definições não coordenadas de FL, 0,7·Fy e Fyf − 69 MPa, justamente onde a Tabela B.4.1b encontra a F.3; o momento nominal da F.3 difere em 17,2%. Além disso, a F.3.2 rotula Mr em MPa embora sua fórmula dê kNm.',
      fix: 'Manter uma só definição, 0,7·Fy, como faz a AISC 360-22, e corrigir o rótulo de unidades.',
    },
    'c301-case21': {
      clause: 'Tabela B.4.1b caso 21 em relação ao Exemplo 16 do INTI',
      magnitude: '−28,2%',
      what: 'A tabela dá λrw = 5,70·√(E/FL) ≈ 231,7 para um caixão soldado de F-24, enquanto o Exemplo 16 oficial do INTI usa 2550/√Fy ≈ 166,3. A alma do Exemplo 16 é compacta com ambos, então sua resistência não muda, mas os dois documentos divergem.',
      fix: 'Basear o limite em Fy nos dois documentos, como faz a AISC 360-22.',
    },
    'c301-g22': {
      clause: 'G.2.2',
      magnitude: 'Referência quebrada',
      what: 'A G.2.2 cita a Seção G.2.1 (b), que não existe: o CIRSOC eliminou o item (a) da AISC 360-05 e deixou solto o ponteiro para kv = 5 em vigas compostas enrijecidas.',
      fix: 'Apontar a G.2.2 para a regra kv = 5 da G.2.1.',
    },
    'c301-kv': {
      clause: 'G.2.1, Eq. (G.2.6)',
      magnitude: '−72,7%',
      what: 'A regra herdada da AISC 360-05 para almas enrijecidas fixa kv = 5 quando a/h > [260/(h/tw)]². Com h/tw = 332,1 o coeficiente de cisalhamento da alma Cv cai de 0,211 para 0,0576 ao cruzar esse limite.',
      fix: 'A AISC 360-22 eliminou o limite [260/(h/tw)]²; convém verificar também as disposições de campo de tração aplicáveis.',
    },
    'c301-f6f9': {
      clause: 'F.6.2 e F.9.3',
      magnitude: '1,4% – 1,6%',
      what: 'A flambagem local da mesa no eixo de menor inércia (F.6) e a flambagem local da mesa em perfis T (F.9) saltam 1,43% e 1,59% onde seus ramos se encontram em λrf.',
      fix: 'Corrigido na AISC 360-22: a Eq. (F6-4) passou de 0,69 para 0,70, e o Z3 não encontra lacunas acima de 1e-9 em F6 nem em F9.',
    },
    'c201-wall': {
      clause: '§11.6.1, §11.6.2',
      magnitude: '−92% (12,5×)',
      what: 'O limite de cisalhamento no plano para a armadura mínima de paredes imprime 0,04·φ·αc·λ·√f′c·Acv, com αc já em unidades SI. O ACI 318 usa 0,5, um fator adimensional que continua 0,5 em SI porque αc absorve a conversão; 0,04 ≈ 0,5/12 converte duas vezes, então o limite fica 12,5 vezes menor e paredes comuns caem cedo demais no detalhamento mínimo mais exigente.',
      fix: 'Restituir o multiplicador 0,5. O ACI 318-25 o manteve.',
    },
    'aci-shear': {
      clause: 'Tabela 22.5.5.1 e §9.6.3.4',
      magnitude: '−51,8% → −37,5%',
      what: 'Com os estribos fixos em Av = Av,mín, um f′c um pouco maior ou uma alma mais larga leva a seção à linha (c) com efeito de escala, e o Vn = Vc + Vs calculado cai até 51,8% (d = 1500 mm, Nu = 0). O ACI 318-25 §22.5.5.1.1 acrescenta um piso de 0,083·λ·√f′c·bw·d que deixa uma queda de 37,5%; o CIRSOC 201-2025 manteve a redação de 2019 sem esse piso.',
      fix: 'Onde o §9.6.3.1 exige Av ≥ Av,mín, uma disposição abaixo já não atende à norma. Qualquer suavização abaixo de Av,mín precisa de calibração de confiabilidade, não de uma mistura ad hoc, por isso o dossiê não propõe nenhuma.',
    },
    'aisc-e72': {
      clause: '§E7.2, Eqs. (E7-6), (E7-7)',
      magnitude: 'Ae = 1,01212·Ag (+1,21%)',
      what: 'Logo dentro da faixa da E7.2 para tubos circulares, onde D/t passa de 0,11·E/Fy, a Eq. (E7-7) dá uma área efetiva maior que a área bruta: 0,038/0,11 + 2/3 = 1,01212. Com Fy = 325 MPa e D/t = 67,7, Ae = 1,01208·Ag.',
      fix: 'Limitar a Eq. (E7-7) a Ag, o que mantém inalterado o limite de classificação do caso 9 da Tabela B4.1a. Candidato de Nível 1 de baixa severidade.',
    },
    'aisc-f32': {
      clause: '§F3.2, Tabela B4.1b caso 10',
      magnitude: '−50,7%',
      what: 'Para perfis I laminados, λrf = 1,0·√(E/Fy) não leva kc, enquanto a Eq. (F3-2) mantém kc = 4/√(h/tw). Na emenda, a Eq. (F3-1) dá 0,70·Fy·Sx e a Eq. (F3-2) dá 0,9·kc·Fy·Sx: uma queda de 50,7% com kc = 0,383.',
      fix: 'Uma emenda de fórmulas, não uma falha de projeto demonstrada: os perfis W laminados A992 usuais têm bf/2tf ≤ 11,5, muito abaixo de λrf = 24,1.',
    },
    'aisc-g21': {
      clause: '§G2.1(b)(2)',
      magnitude: '−3,88%',
      what: 'Para almas enrijecidas, kv = 5 + 5/(a/h)² com a/h ≤ 3,0 cai para 5,34 acima disso, de 5,5556 para 5,34, o que equivale a −1,96% em Cv1 onde governa a flambagem da alma.',
      fix: 'Um salto de fórmula simplificada. O §G2.2 só se aplica até a/h = 3,0, então nenhuma comparação de campo de tração o cruza.',
    },
    'ec3-662': {
      clause: 'Eq. (6.62) + Anexo B, Tabela B.2',
      magnitude: '1,034 NÃO ATENDE vs 0,994 ATENDE',
      what: 'Em um HEB 400 Classe 1 de S460 (ψ = −0,5, NEd/Npl,Rd = 0,35, My,Ed/Mpl,y,Rd = 0,74), kzy cai à medida que λ̄z cresce. Com 1,80 m o pilar não atende à Eq. (6.62), com 1,034; o mesmo pilar com 3,60 m atende às Eqs. (6.61) e (6.62), com 0,994.',
      fix: 'A EN 1993-1-1:2022 mantém o Método 2 no §8.3.3 com regras revisadas de curvas de flambagem, então a testemunha precisa ser avaliada de novo ali. Nenhuma correção é proposta.',
    },
    'ec3-b1b2': {
      clause: 'Anexo B, Tabela B.1 em relação à Tabela B.2',
      magnitude: '+17,3% / +31,1%',
      what: 'Com χLT = 1,000 igual nas duas e as razões estipuladas, o kzy da Tabela B.1 supera o da Tabela B.2 em 17,3% (0,880 → 1,032, Classe 1/2) e em 31,1% (0,940 → 1,232, Classe 3/4).',
      fix: 'Uma comparação no nível do modelo: dizer que uma barra atende ou não exige uma seção concreta, restrições coerentes e, com a EN 1993-1-1:2022, o §8.3.3(8).',
    },
    'ec3-42e': {
      clause: 'Tabela 5.2 em relação à EN 1993-1-5 Eq. (4.2)',
      magnitude: '−5,0%',
      what: 'O limite de Classe 3 c/t = 42ε corresponde a λ̄p = 0,7394 > 0,673 na EN 1993-1-5, então o fator de redução de placa cai de 1,000 para 0,950 logo depois dele (−1,82% para almas em flexão com 124ε).',
      fix: 'Resolvido na EN 1993-1-1:2022, que baixa o limite para 38ε.',
    },
    'ec3-class23': {
      clause: 'Tabela 5.2 e §6.2.5',
      magnitude: '−13% a −33%',
      what: 'Um aço de classe mais alta reduz ε = √(235/fy) e pode levar uma aba de Classe 2 para a Classe 3, trocando Wpl por Wel e reduzindo a resistência à flexão entre 13% e 33%, conforme o fator de forma.',
      fix: 'Resolvido na EN 1993-1-1:2022, cujo Anexo B dá um método elastoplástico para as seções de Classe 3 que abrange.',
    },
    'ec8-lambda': {
      clause: '§4.3.3.2.2(1)',
      magnitude: '+17,65%',
      what: 'Em edifícios de mais de dois pavimentos que podem usar o método das forças laterais, o fator de correção λ salta de 0,85 para 1,00 em T1 = 2·TC, então o cortante basal sobe 17,65% quando o período cruza essa linha.',
      fix: 'Uma rampa contínua é provada monótona como referência matemática, mas adotá-la muda as demandas de projeto e exige calibração. Os registros de redação da EN 1998-1-2:2026 descrevem uma mudança discreta com um limite revisado; não verificamos a cláusula publicada.',
    },
    'ec8-theta': {
      clause: '§4.4.2.2(2)',
      magnitude: '+11,1%',
      what: 'Os efeitos de segunda ordem podem ser desprezados até θ = 0,10; logo acima se aplica o multiplicador aproximado opcional 1/(1 − θ) = 1,111, um salto de 11,1% nos efeitos da ação sísmica correspondentes.',
      fix: 'Relatado como salto de fórmula simplificada; nenhuma correção é proposta.',
    },
  },
  controls: {
    heading: 'Verificações sem discrepâncias',
    intro: 'Nas faixas de parâmetros codificadas, o Z3 não encontra lacunas acima de 1e-9 (unsat) em seis disposições da AISC 360-22 que tinham descontinuidades em edições ou adaptações anteriores:',
    items: {
      F4: '§F4 (F4-6a/b): FL ao cruzar Sxt/Sxc = 0,7',
      'F5.2': '§F5.2 (F5-3 a F5-5): vigas de alma esbelta em Lp e Lr',
      'F6.2': '§F6.2 (F6-2/F6-4): passar de 0,69 para 0,70 eliminou a lacuna anterior de 1,43%',
      'F9.3': '§F9.3 (F9-14/F9-15): flambagem local da mesa em perfis T em λrf',
      'G2.1': '§G2.1 (G2-3/G2-4): Cv1 em dois ramos, sem o limite [260/(h/tw)]²',
      'H1.1': '§H1.1 (H1-1a/b): os dois ramos dão Mr/Mc = 0,90 em Pr/Pc = 0,2',
    },
    surveyHeading: 'Sem discrepâncias no levantamento de 69 normas',
    survey: {
      'tcvn': 'TCVN 2737:2023: um único fator de sobrecarga, 1,3, para toda carga de piso; o salto do SP 20 desaparece.',
      'en1991-3': 'EN 1991-1-3: o coeficiente de forma de neve μ1 é contínuo na inclinação da cobertura (o Z3 não encontra violação).',
      'en1992': 'EN 1992-1-1: com x/d ≤ 0,45, o momento de projeto cresce com a classe do aço para qualquer dado.',
      'aci19': 'ACI 318-19 e CIRSOC 201-2025: com vigas e lajes controladas por tração, o momento de projeto cresce com a classe do aço.',
    },
    laterHeading: 'Mudanças em edições posteriores',
    later: [
      'A EN 1993-1-1:2022 baixa o limite de Classe 3 para 38ε e acrescenta um Anexo B elastoplástico, fechando dois saltos da primeira geração.',
      'O ACI 318-25 §22.5.5.1.1 acrescenta um piso positivo que reduz a queda do cisalhamento unidirecional de 51,8% para 37,5%.',
      'A AISC 360-22 já corrige as cláusulas do CIRSOC 301 herdadas da AISC 360-05: F.4.6, F.7.16, FL e G.2.1. A F.5.3 é diferente: o CIRSOC mudou localmente uma forma contínua do AISC.',
    ],
  },
  cross: {
    heading: 'Estudos de mecânica estrutural',
    intro: 'Algumas lacunas não estão em uma equação, mas nas regras de modelagem em que a prática sísmica e a de alvenaria se apoiam. Cada estudo tem sua própria página interativa.',
    paper: 'Artigo {n}',
    open: 'Abrir o artigo {n}',
    cards: {
      envelopes: { rule: 'Perfil de cortante em altura do método das forças laterais', title: 'Menos colapsos nos pavimentos superiores do modelo de oito andares', value: '73,2% → 3,4%', text: 'No pórtico de aço de oito andares com amortecimento modal, redistribuir o cortante de andar segundo uma envoltória de Legendre, com 1,3% menos aço modelado, reduz os colapsos localizados na metade superior de 73,2% para 3,4% de 149 registros sísmicos (109/149 → 5/149).' },
      masonry: { rule: 'Avaliação por limite inferior de alvenaria seca', title: 'Mais atrito, um limite seguro mais baixo', value: '≥ 0,3685', text: 'Em um pilar de dois blocos, o limite inferior convexo padrão da carga de colapso cai pelo menos 0,3685 onde o atrito chega a 1/√2, embora mais atrito só possa deixar o pilar mais resistente. Uma condição de deslizamento por junta elimina a queda.' },
      separation: { rule: 'Separação SRSS da ASCE 7-22 §12.12.2 e da EN 1998-1 §4.4.2.7', title: 'Juntas entre edifícios vizinhos', value: '1,31 × SRSS', text: 'Um movimento certificado compatível com o espectro afasta dois edifícios lineares em 1,31 vez a SRSS. Quando um dos edifícios escoa, entre 55,7% e 63,1% de 149 registros superam a SRSS mesmo com períodos iguais de 1,0 s.' },
      biaxial: { rule: 'Regra dos 100%–30% e a reserva de ductilidade', title: 'Sismo em duas direções e primeiro escoamento', value: '2× · α* ≈ 0,41421', text: 'Com uma superfície de escoamento circular, verificar cada direção separadamente superestima em 2× a energia elástica até o primeiro escoamento na diagonal, e o octógono dos 30% precisa de α ≥ √2 − 1 ≈ 0,41421 para ficar dentro dela (o artigo 18 é um rascunho de trabalho inicial). Sob um sismo aleatório fraco com gravidade, o tempo até o colapso depende do primeiro escoamento, não da ductilidade.' },
    },
  },
  reproduce: {
    heading: 'Compile as provas e execute a auditoria novamente',
    intro: 'Você precisa do Lean (via elan) e do Python 3 com z3-solver e mpmath.',
    root: 'Na raiz do repositório:',
    dossiers: 'Notas para comitês (rascunhos)',
    names: { inti: 'INTI-CIRSOC (em espanhol)', aisc: 'AISC Committee on Specifications', aci: 'ACI Committee 318 e INTI-CIRSOC 201', cen: 'CEN/TC 250, Eurocódigos 3 e 8' },
    report: 'Resultados completos',
    lean: 'Provas em Lean',
    codecheck: 'Especificações de cláusulas',
    cite: 'Citar esta página',
    citation: 'Stabileo Research (2026). Autoresearch: verificação de fórmulas de normas estruturais e problemas em aberto de mecânica estrutural.',
  },
};

export const AUDIT_STRINGS: Record<AuditLocale, AuditStrings> = { en, es, pt };

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));
}
