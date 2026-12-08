import type { AuditLocale } from './i18n';
import type {
  CertifyItemId,
  CodeBrowserTab,
  DiscoveryFilter,
  DiscoveryId,
  DiscoveryPillar,
  EvidenceTier,
  FeaturedPaperId,
  LookupStatus,
  RoleTabId,
  SubmissionCategory,
  TopCliffId,
} from './engineer-data';

export type EngineerCopy = {
  nav: {
    label: string;
    discoveries: string;
    mechanics: string;
    software: string;
    checkCode: string;
    howWeCheck: string;
    help: string;
    proofLab: string;
  };
  liveEngine: {
    ariaLabel: string;
    stateActive: string;
    stateStandby: string;
    workersOnline: string;
    workersIdle: string;
    refresh: string;
    refreshing: string;
    runningLabel: string;
    queuedLabel: string;
    provedLabel: string;
    reportsLabel: string;
    runningTag: string;
    queuedTag: string;
    provedTag: string;
    inspectLabCta: string;
    submitReportCta: string;
  };
  hero: {
    eyebrow: string;
    h1: string;
    lead: string;
    discoveriesCta: string;
    checkCodeCta: string;
    reportCta: string;
    proofLabLink: string;
    statsLabel: string;
    stats: {
      mechanics: { label: string; note: string };
      ai: { label: string; note: string };
      software: { label: string; note: string };
      codes: { label: string; note: string };
    };
  };
  discoveries: {
    eyebrow: string;
    heading: string;
    intro: string;
    filterLabel: string;
    listLabel: string;
    shown: string;
    fullTimelineCta: string;
    filters: Record<DiscoveryFilter, string>;
    pillars: Record<DiscoveryPillar, string>;
    items: Record<DiscoveryId, { target: string; title: string; why: string; metric: string; cta: string; secondaryCta?: string }>;
  };
  checkSheet: {
    badge: string;
    spec: string;
    subtitle: string;
    colLength: string;
    colUtil: string;
    colOutcome: string;
    fails: string;
    passes: string;
    sliderLabel: string;
    currentLabel: string;
    limitLabel: string;
    punchline: string;
    calcToggle: string;
    calcSummary: string;
    calcRows: {
      lambdaZ: string;
      chiZ: string;
      lambdaLT: string;
      chiLT: string;
      eq661: string;
      eq662: string;
    };
    copyBtn: string;
    copiedBtn: string;
    copyFailed: string;
    exploreAll: string;
    jumpShort: string;
    jumpLong: string;
  };
  lookup: {
    label: string;
    placeholder: string;
    quickLabel: string;
    clear: string;
    noMatches: string;
    requestUnlisted: string;
    status: Record<LookupStatus, string>;
    counts: string;
    surveyedFindings: string;
    lineage: string;
    lineageCaution: string;
    dossierDrafted: string;
    viewFindings: string;
    openDemo: string;
    requestAudit: string;
    all69Note: string;
  };
  sections: {
    checkCode: {
      eyebrow: string;
      heading: string;
      intro: string;
      topCliffsHeading: string;
      explorerHeading: string;
      explorerIntro: string;
      jumpToCliff: string;
      browserLabel: string;
      tabs: Record<CodeBrowserTab, string>;
      studiesHeading: string;
    };
    software: {
      eyebrow: string;
      heading: string;
      intro: string;
      opensees: {
        tag: string;
        title: string;
        question: string;
        summary: string;
        impact: string;
        statusBadge: string;
        cta: string;
      };
      certify: {
        tag: string;
        title: string;
        question: string;
        summary: string;
        certifiedLabel: string;
        openLabel: string;
        cta: string;
        items: Record<CertifyItemId, string>;
      };
      disagreePrompt: string;
      disagreeCta: string;
      disagreePrefix: string;
    };
    howWeCheck: {
      eyebrow: string;
      heading: string;
      intro: string;
      sheetCode: string;
      sheetTitle: string;
      steps: {
        searched: { title: string; text: string; sub: string };
        checked: { title: string; text: string; sub: string };
        proved: { title: string; text: string; sub: string };
        issued: { title: string; text: string; sub: string };
      };
      aiContrast: {
        heading: string;
        chatbotTitle: string;
        chatbotText: string;
        kernelTitle: string;
        kernelText: string;
      };
      whyMatters: {
        heading: string;
        items: {
          sheets: { title: string; text: string };
          software: { title: string; text: string };
          committees: { title: string; text: string };
          stabileo: { title: string; text: string };
        };
      };
      evidenceHeading: string;
      evidenceIntentNote: string;
      underHoodToggle: string;
      glossary: {
        z3: string;
        lean: string;
        sorry: string;
        axioms: string;
      };
    };
    mechanics: {
      eyebrow: string;
      heading: string;
      intro: string;
      milestone: {
        tag: string;
        title: string;
        body: string;
        honestScope: string;
        proofLink: string;
        prLink: string;
        openLink: string;
      };
      papersHeading: string;
      papersCta: string;
      papers: Record<FeaturedPaperId, { title: string; value: string; text: string }>;
      openHeading: string;
      openIntro: string;
      openCta: string;
      op9Badge: string;
      opQuestions: Record<'OP-04' | 'OP-06' | 'OP-07' | 'OP-09', { tag: string; question: string; formalTitle: string }>;
    };
    help: {
      eyebrow: string;
      heading: string;
      intro: string;
      tabsLabel: string;
      tabs: Record<RoleTabId, { label: string; time: string }>;
      engineer: {
        title: string;
        summary: string;
        noGithubNote: string;
        categoryLabel: string;
        categories: Record<SubmissionCategory, string>;
        targetLabel: string;
        targetPlaceholder: string;
        inputsLabel: string;
        inputsPlaceholder: string;
        expectedLabel: string;
        expectedPlaceholder: string;
        emailLabel: string;
        emailPlaceholder: string;
        submitBtn: string;
        submittingBtn: string;
        submitSuccess: string;
        submitValidation: string;
        submitRateLimited: string;
        submitOffline: string;
        copyBtn: string;
        copiedBtn: string;
        copyFailed: string;
        githubBtn: string;
        issuePrefix: string;
      };
      committee: {
        title: string;
        summary: string;
        dossierNote: string;
        replyCta: string;
      };
      researcher: {
        title: string;
        summary: string;
        bullets: [string, string, string];
        labCta: string;
        citeCta: string;
      };
      ai: {
        title: string;
        summary: string;
      };
    };
    proofLab: {
      eyebrow: string;
      summaryTitle: string;
      summaryNote: string;
      leaderboardHeading: string;
      boardHeading: string;
      blueprintHeading: string;
      progressHeading: string;
      timelineHeading: string;
    };
    footer: {
      recentHeading: string;
      showAllTimeline: string;
    };
  };
  evidence: Record<EvidenceTier, { label: string; detail: string }>;
  printedDiff: {
    printedLabel: string;
    correctedLabel: string;
    note: string;
  };
  topCliffs: Record<
    TopCliffId,
    {
      code: string;
      clause: string;
      headline: string;
      delta: string;
      intent: string;
      arithmetic: string;
      exploreLabel?: string;
    }
  >;
};

const en: EngineerCopy = {
  nav: {
    label: 'Section navigation',
    discoveries: 'Discoveries',
    mechanics: 'Mechanics & AI',
    software: 'Software',
    checkCode: 'Building codes',
    howWeCheck: 'How we check',
    help: 'How to help',
    proofLab: 'Proofs & CLI',
  },
  liveEngine: {
    ariaLabel: 'Live Autoresearch prover engine status',
    stateActive: 'Prover loop active',
    stateStandby: 'Prover loop on standby',
    workersOnline: '{n} worker(s) connected',
    workersIdle: 'No GPU workers polling right now',
    refresh: 'Refresh',
    refreshing: 'Refreshing…',
    runningLabel: 'Running now',
    queuedLabel: 'In prover queue',
    provedLabel: 'Verified on loop',
    reportsLabel: 'Engineer reports in triage',
    runningTag: 'running',
    queuedTag: 'queued',
    provedTag: 'proved',
    inspectLabCta: 'Inspect open problems & Lean ledger',
    submitReportCta: 'Send a code clause or solver report',
  },
  hero: {
    eyebrow: 'Autoresearch · Stabileo Research',
    h1: 'Automated discovery and mathematical proof for structural engineering.',
    lead: 'Autoresearch pairs AI theorem provers and constraint solvers with strict verification to discover new seismic design methods, prove open mechanics theorems, catch bugs in analysis software, and audit building-code formulas — always with hand-checkable numbers and zero-gap proofs.',
    discoveriesCta: 'Browse all 12 discoveries',
    checkCodeCta: 'Check your building code',
    reportCta: 'Flag a formula or model (2 min)',
    proofLabLink: 'Researchers, Lean proofs & CLI',
    statsLabel: 'Key autoresearch totals across all four pillars',
    stats: {
      mechanics: { label: 'verified theorems & 19 papers', note: '19 open Lean 4 libraries · 0 gaps' },
      ai: { label: 'AI-proved open lemma (OP-09)', note: 'Goedel-Prover-V3 · 12 open problems' },
      software: { label: 'solver certificates & 1 bug found', note: 'OpenSees 3.8.0 rollback witness' },
      codes: { label: 'building-code proofs (69 mapped)', note: '7 audited · 57 contradictions' },
    },
  },
  discoveries: {
    eyebrow: 'Section 1 · List of discoveries',
    heading: 'What Autoresearch has already discovered and proved',
    intro: 'Autoresearch is not only about building-code errata. Filter below across new structural mechanics & seismic design methods, AI-proved theorems, software bugs, and national building-code audits.',
    filterLabel: 'Filter discoveries by pillar',
    listLabel: 'Curated list of Autoresearch discoveries across mechanics, AI proofs, software, and building codes',
    shown: 'Showing {n} of {m} headline discoveries.',
    fullTimelineCta: 'View full chronological release timeline (9 milestones)',
    filters: {
      all: 'All discoveries ({n})',
      mechanics: 'Mechanics & design ({n})',
      ai: 'AI proofs ({n})',
      software: 'Software & solvers ({n})',
      codes: 'Building codes ({n})',
    },
    pillars: {
      mechanics: 'Mechanics & design',
      ai: 'AI-proved theorem',
      software: 'Software & solver',
      codes: 'Building code',
    },
    items: {
      op09Ai: {
        target: 'OP-09 · 3D dry-joint masonry · Goedel-Prover-V3-FP8',
        title: 'First AI-proved open mechanics lemma (PR #2797)',
        why: 'Proved automatically on GPU and checked with 0 gaps in Lean 4: nonzero slips confined to an acute sector cannot cancel on 3D polyhedral joints (full cone classification remains open).',
        metric: 'OP-09 draft · 0 sorry',
        cta: 'Inspect proof',
        secondaryCta: 'PR #2797',
      },
      legendreFrame: {
        target: 'Paper 04 · 8-storey steel moment frame · 149 earthquakes',
        title: 'Legendre story-shear envelope slashes upper-half seismic collapses',
        why: 'Redistributing lateral design shear along a Legendre envelope lowers upper-half collapses from 109/149 to 5/149 ground motions while using 1.3% less modeled steel.',
        metric: '73.2% → 3.4% collapse',
        cta: 'Read Paper 04',
      },
      openseesRollback: {
        target: 'OpenSees 3.8.0 · IMKBilin · revertToLastCommit()',
        title: 'Failed trial-step rollback corrupts nonlinear hinge tangent stiffness',
        why: 'In two minimal hinge witnesses, reverting a failed step returns 1/11.4 and 1/12.4 of the committed tangent stiffness — affecting nonlinear step cutbacks.',
        metric: '1/11.4 & 1/12.4 stiffness',
        cta: 'Read bug report',
      },
      ec3Column: {
        target: 'EN 1993-1-1:2005 §6.3.3 Method 2 · HEB 400 S460',
        title: 'Making a steel column twice as tall flips it from FAIL to PASS',
        why: 'Under identical loads, the 1.80 m column fails at 1.034 while the 3.60 m column passes at 0.994 because the printed kzy branch switches at λ̄z = 0.40.',
        metric: '1.034 FAIL → 0.994 PASS',
        cta: 'Try live slider',
      },
      aciShear: {
        target: 'ACI 318-19 / 318-25 · Table 22.5.5.1 · §22.5.5.1.1',
        title: 'Stronger concrete causes calculated beam shear capacity to plunge',
        why: 'Holding stirrups at Av,min as f′c crosses f′c,crit drops nominal shear Vn by 51.8% in ACI 318-19 (narrowed to 37.5% in ACI 318-25).',
        metric: '−51.8% / −37.5% Vn',
        cta: 'Try live slider',
      },
      cirsocDriftZones: {
        target: 'INPRES-CIRSOC 103-I (2018) · §7.3.4 Eq. [7.7] & §6.2.2',
        title: 'Seismic drift divided by R twice, and Zone 3 hospital below Zone 2',
        why: 'Printed Eq. [7.7] returns 1/7th of story drift at R = 7 (−85.7%), while missing γr makes a Zone 3 hospital minimum base shear 30.7% below Zone 2.',
        metric: '−85.7% drift · −30.7% Cmin',
        cta: 'Explore zone inversion',
      },
      masonryDuality: {
        target: 'Paper 10 · 3D dry-stone masonry limit analysis',
        title: 'Standard convex masonry lower bound drops when friction increases',
        why: 'Proves a ≥ 0.3685 paradoxical drop in collapse-load lower bound at friction μ = 1/√2 on a two-block pier, and gives the per-joint slip cut that removes it.',
        metric: '≥ 0.3685 bound gap fixed',
        cta: 'Read Paper 10',
      },
      seismicPounding: {
        target: 'Papers 17 & 19 · ASCE 7-22 & EN 1998-1 building separation',
        title: 'Certified ground motion separates linear buildings by 1.31 × SRSS',
        why: 'Proves exact worst-case separation exceeding code SRSS, and shows 55.7% to 63.1% of 149 records exceed SRSS once one building yields.',
        metric: '1.31 × SRSS gap',
        cta: 'Read Paper 17',
      },
      certifyEngine: {
        target: 'Stabileo verify/Certify · independent mathematical certificates',
        title: '184 verified certificate theorems checking solver outputs independently',
        why: 'Certifies static, elastic buckling, modal, plastic collapse, and load-combination outputs without trusting solver internals; P–Δ, shells, and dynamics remain open.',
        metric: '184 theorems · 5 regimes',
        cta: 'Inspect coverage matrix',
      },
      aiscHss: {
        target: 'ANSI/AISC 360-22 · §E7.2 & §F3.2',
        title: 'Round HSS effective area exceeds gross area; flange Mn drops 50.7%',
        why: 'Modeled §E7.2 yields Ae = 1.0121·Ag (+1.21% above gross area) and §F3.2 jumps −50.7% in nominal moment across λrf.',
        metric: 'Ae = 1.0121·Ag · −50.7%',
        cta: 'Jump to AISC findings',
      },
      biaxialYield: {
        target: 'Papers 01 & 18 · Biaxial 100%–30% rule & collapse clock',
        title: 'Orthogonal checks overestimate diagonal first-yield energy by 2×',
        why: 'Proves circular yield energy is overstated by 2× on the diagonal (requiring α ≥ √2 − 1 ≈ 0.41421) and shows weak-noise collapse is governed by first yield.',
        metric: '2× diagonal error · α* = 0.414',
        cta: 'Read Paper 01',
      },
      globalReliability: {
        target: '69 structural codes across 28 jurisdictions · 13 gravity formats',
        title: 'Same member designed to 13 gravity codes spans β = 2.10 to 4.54',
        why: 'Quantifies huge cross-country safety gaps, including a 5.21× deep-member shear gap (d = 3 m) and 1.88× short-period seismic gap.',
        metric: 'β 2.10–4.54 · 5.21× shear',
        cta: 'Compare codes',
      },
    },
  },
  checkSheet: {
    badge: 'Live check sheet · EN 1993-1-1:2005 §6.3.3 M2',
    spec: 'HEB 400 · S460 · Same axial and bending loads',
    subtitle: 'Same load, same steel section. Double the column length.',
    colLength: 'Column length',
    colUtil: 'Eq. (6.62) utilization',
    colOutcome: 'Formula outcome',
    fails: 'FAILS',
    passes: 'PASSES',
    sliderLabel: 'Change column length L',
    currentLabel: 'Current check',
    limitLabel: 'Utilization limit 1.000',
    punchline: 'Make the column twice as tall and the printed interaction formula flips from FAIL to PASS.',
    calcToggle: 'Check the arithmetic',
    calcSummary: 'Fixed demand ratios n = 0.35, m = 0.74, Cm = 0.40, α = 0.13, αLT = 0.34. At λ̄z = 0.40 the printed kzy branch switches and lowers the combined utilization below 1.000.',
    calcRows: {
      lambdaZ: 'Minor-axis slenderness λ̄z',
      chiZ: 'Flexural buckling factor χz',
      lambdaLT: 'LTB slenderness λ̄LT',
      chiLT: 'LTB reduction factor χLT',
      eq661: 'Eq. (6.61) utilization',
      eq662: 'Eq. (6.62) utilization',
    },
    copyBtn: 'Copy worked check',
    copiedBtn: 'Copied ✓',
    copyFailed: 'Copy failed',
    exploreAll: 'Explore all 8 live code cliffs',
    jumpShort: '1.80 m (FAILS)',
    jumpLong: '3.60 m (PASSES)',
  },
  lookup: {
    label: 'Check your building code',
    placeholder: 'Search a code, country, or clause (e.g. ACI 318, CIRSOC, Eurocode, NBR 6118)…',
    quickLabel: 'Quick picks',
    clear: 'Clear code search',
    noMatches: 'No listed code matches that search yet.',
    requestUnlisted: 'Request an audit for this code',
    status: {
      audited: 'Audited clause-by-clause',
      surveyed: 'Surveyed in 69-code study',
      queued: 'Surveyed · queued for clause audit',
    },
    counts: '{c} contradictions · {p} computer-checked proofs',
    surveyedFindings: '{n} survey finding(s) documented',
    lineage: 'Lineage',
    lineageCaution: 'Shared lineage does not automatically mean the same findings apply to every national edition.',
    dossierDrafted: 'Committee dossier drafted',
    viewFindings: 'Jump to findings',
    openDemo: 'Open live cliff demo',
    requestAudit: 'Request an audit of this code',
    all69Note: 'Showing the 19 primary audited, surveyed, and queued standards from our 69-code survey.',
  },
  sections: {
    checkCode: {
      eyebrow: 'Section 4 · Building codes',
      heading: 'Check your code for printed errors and formula cliffs',
      intro: 'Pick your standard above, inspect the five sharpest discoveries below, or drag the live sliders to watch printed design equations jump across threshold values.',
      topCliffsHeading: 'Five sharpest findings engineers check first',
      explorerHeading: 'Try the formulas yourself: 8 live interactive cliffs',
      explorerIntro: 'Drag any parameter across a code threshold and compare the printed equation against the continuous or corrected reference.',
      jumpToCliff: 'Jump to cliff',
      browserLabel: 'Browse code evidence',
      tabs: {
        findings: 'All findings by code',
        map: 'World map (69 codes)',
        charts: 'Across codes & studies',
      },
      studiesHeading: 'Cross-code engineering studies',
    },
    software: {
      eyebrow: 'Section 3 · Structural software',
      heading: 'Check the analysis software behind your numbers',
      intro: 'Building codes are only half the calculation chain. We also cross-check open-source structural solvers and generate independently checkable certificates for Stabileo’s own engine.',
      opensees: {
        tag: 'Upstream differential check · OpenSees 3.8.0',
        title: 'Rollback leaves IMKBilin with the wrong tangent stiffness',
        question: 'Does a nonlinear hinge return to its true committed stiffness after a failed trial step?',
        summary: 'In two reproducible hinge cases, calling revertToLastCommit() returns 1/11.4 and 1/12.4 of the true committed tangent stiffness. Nonlinear analyses that cut back time steps can restart from the wrong stiffness.',
        impact: '1/11.4 and 1/12.4 of committed tangent stiffness after rollback',
        statusBadge: 'Submitted upstream · OpenSees#1874',
        cta: 'Read full reproducible report',
      },
      certify: {
        tag: 'Independent solver certificates · Stabileo',
        title: 'Analysis outputs that carry their own mathematical check',
        question: 'Can you verify equilibrium, buckling factors, and combinations without trusting the solver’s internals?',
        summary: 'Stabileo’s certificate checker verifies static, buckling, modal, plastic, and load-combination outputs independently (184 verified certificate declarations). Three advanced regimes remain open for contribution.',
        certifiedLabel: 'Certified today',
        openLabel: 'Open solver targets',
        cta: 'Inspect open solver targets',
        items: {
          static: 'Linear static',
          buckling: 'Elastic buckling',
          modal: 'Modal analysis',
          plastic: 'Plastic collapse',
          combinations: 'Load combinations',
          pdelta: 'Second-order P–Δ',
          shells: 'Nonlinear shells',
          timeHistory: 'Time-history dynamics',
        },
      },
      disagreePrompt: 'Two structural analysis programs disagree on your model?',
      disagreeCta: 'Send the model details (2 min)',
      disagreePrefix: 'Software disagreement: ',
    },
    howWeCheck: {
      eyebrow: 'Section 5 · Verification method',
      heading: 'How results are checked — and why AI cannot hallucinate here',
      intro: 'Every structural drawing has a Designed / Checked / Approved title block. Autoresearch applies that same independent-check discipline to code formulas, solvers, and mechanics theorems.',
      sheetCode: 'SHEET AR-01',
      sheetTitle: 'STABILEO AUTORESEARCH · INDEPENDENT CHECK PIPELINE',
      steps: {
        searched: { title: '1. Searched', text: 'Engineers and AI models read official clauses and flag suspect jumps, typos, or unit mismatches.', sub: 'Code specs & AI search' },
        checked: { title: '2. Checked', text: 'A constraint solver sweeps the valid parameter range to find exact numbers you can redo on a calculator.', sub: 'Z3 solver' },
        proved: { title: '3. Proved', text: 'A mathematical proof checker verifies every step from the stated formula with zero gaps.', sub: 'Lean 4 · 0 sorry' },
        issued: { title: '4. Issued', text: 'We draft an errata dossier for the code committee or software team and track status publicly.', sub: 'Public tracker' },
      },
      aiContrast: {
        heading: 'Why AI cannot sneak a hallucination into published findings',
        chatbotTitle: 'Ordinary AI chatbot',
        chatbotText: 'Writes plausible-looking engineering math, can invent a factor or drop a minus sign, and leaves the engineer to catch subtle errors.',
        kernelTitle: 'Stabileo Autoresearch loop',
        kernelText: 'Open-weight provers only propose candidate counterexamples or proofs. Independent mathematical checkers reject 100% of flawed steps automatically — only hand-checkable numbers and zero-gap proofs are kept.',
      },
      whyMatters: {
        heading: 'Why it is useful in daily practice and inside Stabileo',
        items: {
          sheets: { title: 'Your design sheets', text: 'Know where code thresholds jump before a 1 mm or 1 MPa change flips a member from pass to fail.' },
          software: { title: 'Your analysis software', text: 'Spot solver regressions like OpenSees rollback drift using minimal, reproducible test cases.' },
          committees: { title: 'Your code committees', text: 'Errata backed by exact worked numbers and independent proofs are far faster for committees to evaluate.' },
          stabileo: { title: 'Inside Stabileo', text: 'Every verified check improves Stabileo’s own structural design checks and solver certificates.' },
        },
      },
      evidenceHeading: 'How to read our evidence labels',
      evidenceIntentNote: 'A computer-checked proof covers the formula as printed and modeled, not the committee’s intent. Every finding states the likely intent we considered.',
      underHoodToggle: 'Under the hood: Lean 4, Mathlib, Z3, and the 6-step technical pipeline',
      glossary: {
        z3: 'Z3: an automated constraint solver that searches millions of valid input combinations to find exact counterexamples (or prove none exist).',
        lean: 'Lean 4 & Mathlib: a mathematical proof checker that verifies every algebraic step from first principles — impossible to bluff.',
        sorry: '0 sorry: in Lean, sorry marks an unproven step. Every published proof in Stabileo has zero.',
        axioms: 'Standard axioms: every proof relies only on propext, Classical.choice, and Quot.sound — standard classical mathematics.',
      },
    },
    mechanics: {
      eyebrow: 'Section 2 · Verified mechanics & AI proving',
      heading: 'New structural mechanics, seismic methods & first AI-proved lemma',
      intro: 'Alongside building-code checks, Stabileo maintains 19 open-source verified structural mechanics libraries (1,676 declarations, 0 gaps), 19 research papers, and an autonomous GPU theorem-proving loop.',
      milestone: {
        tag: 'First AI-proved milestone · Dec 7, 2026',
        title: 'AI proved the draft lemma for OP-09 (3D dry-joint masonry)',
        body: 'Running on Stabileo’s automated Vast.ai GPU loop, the open-weight prover Goedel-Prover-V3-FP8 found a complete Lean 4 proof of op09_3d_polyhedral_discontinuity_classification — checked with 0 gaps and standard axioms, and merged in PR #2797.',
        honestScope: 'Honest scope: this proves the acute-sector non-cancellation draft statement. The full 3D frictional cone classification and exact polyhedral limit-load theorem remain open.',
        proofLink: 'Inspect verified proof',
        prLink: 'View PR #2797',
        openLink: 'See what remains open',
      },
      papersHeading: 'Four engineering research highlights',
      papersCta: 'Browse all 19 libraries & proofs below',
      papers: {
        p04: { title: 'Legendre story-shear envelope for 8-storey steel frames', value: '73.2% → 3.4%', text: 'Cut upper-half localized collapses across 149 earthquake records from 109/149 to 5/149 with 1.3% less modeled steel.' },
        p06: { title: 'Overturning energy floor for rocking blocks', value: 'Sharp barrier', text: 'Proves the exact worst-case seismic energy needed to overturn freestanding blocks, equipment, and unanchored piers.' },
        p07: { title: 'Worst-case earthquake bound for friction-pendulum isolators', value: 'Global optimum', text: 'Proves the exact minimum ground-motion energy required to reach any isolator displacement target.' },
        p10: { title: 'Exact collapse bounds for 3D dry-joint stone masonry', value: '0.3685 gap fixed', text: 'Shows where standard convex friction bounds paradoxically drop when friction rises, and how per-joint cuts fix it.' },
      },
      openHeading: 'Open structural mechanics questions (4 of 12)',
      openIntro: 'Plain-language engineering questions backed by formal targets. Click below to open all 12 problems and copy agent prompts.',
      openCta: 'Open all 12 problems & proof ledger',
      op9Badge: 'Draft lemma proved by AI · Full theorem open',
      opQuestions: {
        'OP-04': { tag: 'Blast design', question: 'What is the worst-case damage curve when you do not know an explosion’s exact pressure-wave shape?', formalTitle: 'Waveform-free blast pressure–impulse curves' },
        'OP-06': { tag: 'Gravity dams', question: 'How much collapse safety remains when reservoir water pressurizes an opening heel crack?', formalTitle: 'Pressurized heel-crack hydro-fracture bound' },
        'OP-07': { tag: 'High-speed rail bridges', question: 'At which exact train speeds do moving axle impacts cancel out versus resonate?', formalTitle: 'HSR moving-load resonance and cancellation' },
        'OP-09': { tag: '3D masonry', question: 'How many sector cuts stop a 3D masonry model from faking zero-net slip in circles?', formalTitle: '3D polyhedral frictional discontinuity classification' },
      },
    },
    help: {
      eyebrow: 'Section 6 · How to help',
      heading: 'Four concrete ways to contribute',
      intro: 'You do not need to write Lean code or use a terminal to help make structural design safer. Choose the role that fits your work.',
      tabsLabel: 'Choose your contribution role',
      tabs: {
        engineer: { label: 'Practicing engineer', time: '2 min · no coding' },
        committee: { label: 'Code committee / reviewer', time: '15 min' },
        researcher: { label: 'Researcher / professor', time: 'Paper or thesis' },
        ai: { label: 'AI agent / GPU / Lean', time: 'CLI & prompts' },
      },
      engineer: {
        title: 'Flag a suspect code clause, request an audit, or report a solver mismatch',
        summary: 'Fill in the engineering details below and send your report straight to Stabileo’s triage queue (no account needed), copy it for your team, or open a pre-filled public GitHub issue in one click.',
        noGithubNote: 'No coding, Lean, or GitHub account required — reports go straight into our audit queue.',
        categoryLabel: 'Report type',
        categories: {
          code_clause: 'Building code clause or audit request',
          solver_disagreement: 'Disagreement between two structural programs',
          open_problem: 'Open structural mechanics question',
          committee_reply: 'Code committee / peer review note',
        },
        targetLabel: 'Code, edition & clause — or solver & version',
        targetPlaceholder: 'e.g. NBR 6118:2023 §17.4.2 or ETABS vs OpenSees hinge check',
        inputsLabel: 'Inputs someone needs to repeat the check (with units)',
        inputsPlaceholder: 'e.g. bw = 300 mm, d = 600 mm, fck = 35 MPa, stirrups at Av,min',
        expectedLabel: 'What you expected vs. what the formula or solver returned',
        expectedPlaceholder: 'e.g. Expected shear resistance to increase with fck; formula dropped by 35%',
        emailLabel: 'Optional email (only if you want a reply)',
        emailPlaceholder: 'name@firm.com (optional)',
        submitBtn: 'Send to Stabileo audit queue',
        submittingBtn: 'Sending…',
        submitSuccess: 'Report received in our triage queue (ref #{ref}). Thank you!',
        submitValidation: 'Please include the standard/solver target and either worked inputs or expected vs. observed output (plus a valid email if entered).',
        submitRateLimited: 'Hourly submission limit reached from this network — you can copy the report or open a GitHub issue instead.',
        submitOffline: 'Queue intake is temporarily unreachable — copy the structured report or open a pre-filled GitHub issue below.',
        copyBtn: 'Copy structured report',
        copiedBtn: 'Report copied ✓',
        copyFailed: 'Copy failed — select and copy manually',
        githubBtn: 'Open pre-filled GitHub issue',
        issuePrefix: 'Code / solver check request: ',
      },
      committee: {
        title: 'Review a drafted errata dossier or clarify committee intent',
        summary: 'All four drafted committee notes (INTI-CIRSOC, ACI 318, AISC 360, CEN/TC 250) are open for peer review before formal submission. Tell us if an edge case was intentional or if a later erratum already resolved it.',
        dossierNote: 'Every dossier stays marked Drafted until formally transmitted to the committee.',
        replyCta: 'Draft a committee review note',
      },
      researcher: {
        title: 'Adopt a national code audit or open mechanics problem',
        summary: 'Assign one of our 8 queued national codes or 12 open mechanics theorems as a graduate project, extend one of the 19 StructLean libraries, or cite our reproducible datasets.',
        bullets: [
          'Every library builds on Lean 4.34.1 + Mathlib v4.34.1 with 0 sorry and standard axioms.',
          '8 queued national codes (NBR, NCh, NTC, NSR-10, CSA, IS, AIJ, ASCE 7) include starter specs and worked-example gates.',
          'All datasets, witnesses, and errata notes are open source and citable directly.',
        ],
        labCta: 'Open Proof Lab, Blueprint & 12 problems',
        citeCta: 'Jump to citation & data downloads',
      },
      ai: {
        title: 'Point a coding agent or run the local Lean 4 prover loop',
        summary: 'Use Claude Code, Codex, or Cursor with 1-click prompts from the Open Problems board, or run Stabileo’s open-source prover harness on OpenRouter, local vLLM, or Vast.ai GPUs with hard spend and time caps.',
      },
    },
    proofLab: {
      eyebrow: 'Deep technical workspace',
      summaryTitle: 'Researcher & Proof Lab: Verified Ledger, 12 Open Problems, 19 Lean Libraries & Release History',
      summaryNote: 'Collapsed by default so practicing engineers get a clean page — open to inspect every Lean library, copy 1-click AI agent prompts, or browse the full verification ledger.',
      leaderboardHeading: 'Verified results ledger & AI milestones',
      boardHeading: 'Open problems board (12 theorems · 8 national codes · 4 solver targets)',
      blueprintHeading: 'Lean 4 library dependency blueprint (19 libraries · 1,676 declarations)',
      progressHeading: 'Verification progress by release',
      timelineHeading: 'Full discovery timeline',
    },
    footer: {
      recentHeading: 'Latest 3 milestones & revisions',
      showAllTimeline: 'Open full 9-entry timeline in Proof Lab',
    },
  },
  evidence: {
    proved: { label: 'Proved', detail: 'Computer-checked proof that the printed formula, as modeled, behaves this way (0 gaps).' },
    counterexample: { label: 'Counterexample', detail: 'Exact valid inputs found by solver; reproducible with a calculator.' },
    editorial: { label: 'Editorial reading', detail: 'Reading of printed standard text; reasonable engineers may interpret intent differently.' },
    simulation: { label: 'Simulation', detail: 'Numerical ground-motion study under stated modeling assumptions, not a closed-form proof.' },
    repro: { label: 'Solver reproduction', detail: 'Minimal executable script reproducing the software output.' },
  },
  printedDiff: {
    printedLabel: 'As printed · Eq. [7.7]',
    correctedLabel: 'Text-implied · divides by R once',
    note: 'Elastic displacement de is already R-reduced, so dividing by R again returns 1/7th of story drift at R = 7 (−85.7%).',
  },
  topCliffs: {
    aciShear: {
      code: 'ACI 318-19 / 318-25',
      clause: 'Table 22.5.5.1 · §22.5.5.1.1',
      headline: 'Stronger concrete drops calculated beam shear capacity',
      delta: '−51.8% (318-19) · −37.5% (318-25)',
      intent: 'Intended to enforce Av,min for higher f′c; holding Av fixed at Av,min across f′c,crit switches branches abruptly.',
      arithmetic: 'bw = 606.3 mm, d = 1500 mm, Av = 97.2 mm², s = 177.7 mm, fyt = 420 MPa: at f′c = 37.32 MPa, Vn drops from 1288.2 kN to 620.9 kN (318-19) or 808.9 kN (318-25).',
      exploreLabel: 'Explore live shear cliff',
    },
    cirsocDrift: {
      code: 'INPRES-CIRSOC 103-I (2018)',
      clause: '§7.3.4 Eq. [7.7]',
      headline: 'Printed seismic drift formula divides by R twice',
      delta: '−85.7% (1/7th at R = 7)',
      intent: 'Printed transcription error: surrounding clause text states de is already reduced by R.',
      arithmetic: 'With R = 7, Cd = 5.5, γr = 1.0: printed Cd·de/(R·γr) = 0.786·de versus intended Cd·de/γr = 5.50·de.',
    },
    cirsocHospital: {
      code: 'INPRES-CIRSOC 103-I (2018)',
      clause: '§6.2.2',
      headline: 'Zone 3 hospital gets lower minimum base shear than Zone 2',
      delta: '−30.7% in higher seismic zone',
      intent: 'Missing importance factor γr in the Zone 3/4 floor formula makes higher-hazard hospitals drop below Zone 2.',
      arithmetic: 'Group Ao hospital (γr = 1.5, R = 7, site SE): Zone 2 Cmin = 0.0495 vs. Zone 3 Cmin = 0.0343 (−30.7%).',
      exploreLabel: 'Explore live zone inversion',
    },
    aiscHss: {
      code: 'ANSI/AISC 360-22',
      clause: '§E7.2 & §F3.2',
      headline: 'Round HSS effective area exceeds gross area; flange Mn drops at λrf',
      delta: 'Ae = 1.0121·Ag (+1.21%) · −50.7% Mn step',
      intent: '§E7.2 omits a min(Ae, Ag) cap near D/t = 0.11·E/Fy; §F3.2 jumps between inelastic and slender flange branches.',
      arithmetic: 'At D/t = 0.11·E/Fy, 0.038·E/(Fy·D/t) + 2/3 = 1.0121 > 1.0000, giving Ae > Ag.',
    },
    asceLoads: {
      code: 'ASCE 7-22',
      clause: '§4.3.2 & §7.3.3–§7.4',
      headline: 'More live load drops total floor load; 15° roof drops snow load',
      delta: '−16% floor load · −30% roof snow',
      intent: 'Hard step cutoffs replace tapered transitions at L = 3.83 kN/m² (80 psf) and roof slope = 15°.',
      arithmetic: 'Office live load 3.82 → 3.83 kN/m² drops L + partition from 4.54 to 3.83 kN/m²; slope 14.9° → 15.0° drops snow 1.00 → 0.70 kN/m².',
      exploreLabel: 'Explore live load cliff',
    },
  },
};

const es: EngineerCopy = {
  nav: {
    label: 'Navegación por secciones',
    discoveries: 'Descubrimientos',
    mechanics: 'Mecánica e IA',
    software: 'Software',
    checkCode: 'Reglamentos',
    howWeCheck: 'Cómo verificamos',
    help: 'Cómo ayudar',
    proofLab: 'Pruebas y CLI',
  },
  liveEngine: {
    ariaLabel: 'Estado en vivo del motor de demostración de Autoresearch',
    stateActive: 'Motor de pruebas activo',
    stateStandby: 'Motor de pruebas en espera',
    workersOnline: '{n} worker(s) conectado(s)',
    workersIdle: 'Sin workers GPU activos en este momento',
    refresh: 'Actualizar',
    refreshing: 'Actualizando…',
    runningLabel: 'En ejecución',
    queuedLabel: 'En cola de pruebas',
    provedLabel: 'Verificados en el bucle',
    reportsLabel: 'Reportes en triaje',
    runningTag: 'corriendo',
    queuedTag: 'en cola',
    provedTag: 'demostrado',
    inspectLabCta: 'Inspeccionar problemas abiertos y registro Lean',
    submitReportCta: 'Enviar cláusula o reporte de software',
  },
  hero: {
    eyebrow: 'Autoresearch · Investigación Stabileo',
    h1: 'Descubrimiento automatizado y demostración matemática para ingeniería estructural.',
    lead: 'Autoresearch combina demostradores de teoremas con IA y solvers de restricciones bajo verificación estricta para descubrir nuevos métodos sísmicos, demostrar teoremas abiertos de mecánica, detectar errores en software de cálculo y auditar reglamentos — siempre con cuentas verificables a mano y pruebas sin huecos.',
    discoveriesCta: 'Ver los 12 descubrimientos',
    checkCodeCta: 'Revisar tu reglamento',
    reportCta: 'Reportar fórmula o modelo (2 min)',
    proofLabLink: 'Investigadores, pruebas Lean y CLI',
    statsLabel: 'Totales clave de Autoresearch en sus cuatro pilares',
    stats: {
      mechanics: { label: 'teoremas verificados y 19 artículos', note: '19 bibliotecas Lean 4 · 0 huecos' },
      ai: { label: 'lema abierto probado por IA (OP-09)', note: 'Goedel-Prover-V3 · 12 problemas abiertos' },
      software: { label: 'certificados de solver y 1 error hallado', note: 'Testigo de rollback OpenSees 3.8.0' },
      codes: { label: 'pruebas normativas (69 relevadas)', note: '7 auditados · 57 contradicciones' },
    },
  },
  discoveries: {
    eyebrow: 'Sección 1 · Lista de descubrimientos',
    heading: 'Qué ya descubrió y demostró Autoresearch',
    intro: 'Autoresearch no se limita a erratas en reglamentos. Filtrá abajo entre nuevos métodos de mecánica y diseño sísmico, teoremas probados por IA, errores de software y auditorías de códigos nacionales.',
    filterLabel: 'Filtrar descubrimientos por área',
    listLabel: 'Lista curada de descubrimientos de Autoresearch en mecánica, pruebas con IA, software y reglamentos',
    shown: 'Mostrando {n} de {m} descubrimientos principales.',
    fullTimelineCta: 'Ver línea de tiempo cronológica completa (9 hitos)',
    filters: {
      all: 'Todos ({n})',
      mechanics: 'Mecánica y diseño ({n})',
      ai: 'Pruebas con IA ({n})',
      software: 'Software y solvers ({n})',
      codes: 'Reglamentos ({n})',
    },
    pillars: {
      mechanics: 'Mecánica y diseño',
      ai: 'Teorema probado por IA',
      software: 'Software y solver',
      codes: 'Reglamento',
    },
    items: {
      op09Ai: {
        target: 'OP-09 · Mampostería en seco 3D · Goedel-Prover-V3-FP8',
        title: 'Primer lema abierto de mecánica probado por IA (PR #2797)',
        why: 'Demostrado automáticamente en GPU y verificado con 0 huecos en Lean 4: deslizamientos no nulos dentro de un sector agudo no pueden cancelarse en juntas poliédricas 3D (la clasificación completa del cono sigue abierta).',
        metric: 'Borrador OP-09 · 0 sorry',
        cta: 'Inspeccionar prueba',
        secondaryCta: 'PR #2797',
      },
      legendreFrame: {
        target: 'Artículo 04 · Pórtico de acero de 8 pisos · 149 sismos',
        title: 'La envolvente de corte de Legendre reduce drásticamente colapsos en pisos altos',
        why: 'Redistribuir el corte lateral con una envolvente de Legendre baja los colapsos superiores de 109/149 a 5/149 registros usando 1,3% menos de acero modelado.',
        metric: '73,2% → 3,4% colapso',
        cta: 'Leer Artículo 04',
      },
      openseesRollback: {
        target: 'OpenSees 3.8.0 · IMKBilin · revertToLastCommit()',
        title: 'El retroceso de un paso fallido corrompe la rigidez tangente de la rótula',
        why: 'En dos testigos mínimos de rótulas, revertir un paso fallido devuelve 1/11,4 y 1/12,4 de la rigidez tangente comprometida, afectando subdivisiones de paso no lineales.',
        metric: '1/11,4 y 1/12,4 rigidez',
        cta: 'Leer informe',
      },
      ec3Column: {
        target: 'EN 1993-1-1:2005 §6.3.3 Método 2 · HEB 400 S460',
        title: 'Duplicar la altura de una columna de acero la cambia de NO VERIFICA a VERIFICA',
        why: 'Bajo cargas idénticas, la columna de 1,80 m falla con 1,034 mientras la de 3,60 m pasa con 0,994 porque la rama impresa de kzy cambia en λ̄z = 0,40.',
        metric: '1,034 FALLA → 0,994 PASA',
        cta: 'Probar deslizador',
      },
      aciShear: {
        target: 'ACI 318-19 / 318-25 · Tabla 22.5.5.1 · §22.5.5.1.1',
        title: 'Hormigón más resistente hace caer abruptamente el corte calculado en vigas',
        why: 'Con estribos en Av,min al cruzar f′c,crit, la resistencia nominal Vn cae 51,8% en ACI 318-19 (atenuado a 37,5% en ACI 318-25).',
        metric: '−51,8% / −37,5% Vn',
        cta: 'Probar deslizador',
      },
      cirsocDriftZones: {
        target: 'INPRES-CIRSOC 103-I (2018) · §7.3.4 Ec. [7.7] y §6.2.2',
        title: 'Deriva sísmica dividida dos veces por R y hospital en Zona 3 debajo de Zona 2',
        why: 'La Ec. [7.7] impresa devuelve 1/7 de la deriva con R = 7 (−85,7%), y omitir γr deja el corte mínimo de un hospital en Zona 3 un 30,7% por debajo de Zona 2.',
        metric: '−85,7% deriva · −30,7% Cmin',
        cta: 'Explorar zonas',
      },
      masonryDuality: {
        target: 'Artículo 10 · Análisis límite de mampostería en seco 3D',
        title: 'La cota inferior convexa estándar cae paradójicamente cuando sube la fricción',
        why: 'Demuestra una caída ≥ 0,3685 en la cota de colapso en μ = 1/√2 sobre una pila de dos bloques, y aporta el corte por junta que la elimina.',
        metric: 'Salto ≥ 0,3685 resuelto',
        cta: 'Leer Artículo 10',
      },
      seismicPounding: {
        target: 'Artículos 17 y 19 · Separación entre edificios ASCE 7-22 y EN 1998-1',
        title: 'Un registro certificado separa edificios lineales 1,31 × SRSS',
        why: 'Demuestra la separación máxima exacta por encima de SRSS y muestra que entre 55,7% y 63,1% de 149 sismos superan SRSS cuando un edificio fluye.',
        metric: '1,31 × brecha SRSS',
        cta: 'Leer Artículo 17',
      },
      certifyEngine: {
        target: 'Stabileo verify/Certify · certificados matemáticos independientes',
        title: '184 teoremas de certificación que controlan salidas del solver independientemente',
        why: 'Certifica análisis estático, pandeo elástico, modal, colapso plástico y combinaciones sin confiar en el código interno; P–Δ, cáscaras y dinámica siguen abiertos.',
        metric: '184 teoremas · 5 regímenes',
        cta: 'Ver matriz de cobertura',
      },
      aiscHss: {
        target: 'ANSI/AISC 360-22 · §E7.2 y §F3.2',
        title: 'El área efectiva de HSS redondo supera el área bruta; Mn cae 50,7%',
        why: 'El modelo de §E7.2 da Ae = 1,0121·Ag (+1,21% sobre el área bruta) y §F3.2 salta −50,7% en momento nominal al cruzar λrf.',
        metric: 'Ae = 1,0121·Ag · −50,7%',
        cta: 'Ir a hallazgos AISC',
      },
      biaxialYield: {
        target: 'Artículos 01 y 18 · Regla 100%–30% biaxial y tiempo al colapso',
        title: 'Los chequeos ortogonales sobrestiman 2× la energía hasta primera fluencia diagonal',
        why: 'Demuestra una sobrestimación de 2× en la diagonal (exigiendo α ≥ √2 − 1 ≈ 0,41421) y muestra que bajo ruido débil el colapso depende de la primera fluencia.',
        metric: 'Error 2× diagonal · α* = 0,414',
        cta: 'Leer Artículo 01',
      },
      globalReliability: {
        target: '69 reglamentos en 28 jurisdicciones · 13 formatos gravitatorios',
        title: 'El mismo elemento diseñado con 13 normas abarca β de 2,10 a 4,54',
        why: 'Cuantifica brechas enormes entre países, incluyendo un factor 5,21× en corte de elementos altos (d = 3 m) y 1,88× en sismo de período corto.',
        metric: 'β 2,10–4,54 · 5,21× corte',
        cta: 'Comparar normas',
      },
    },
  },
  checkSheet: {
    badge: 'Hoja de cálculo viva · EN 1993-1-1:2005 §6.3.3 M2',
    spec: 'HEB 400 · S460 · Misma carga axil y momento',
    subtitle: 'Misma carga, mismo perfil de acero. Duplicá la altura de la columna.',
    colLength: 'Altura de columna',
    colUtil: 'Utilización Ec. (6.62)',
    colOutcome: 'Resultado de la fórmula',
    fails: 'NO VERIFICA',
    passes: 'VERIFICA',
    sliderLabel: 'Cambiar altura de columna L',
    currentLabel: 'Chequeo actual',
    limitLabel: 'Límite de utilización 1,000',
    punchline: 'Al hacer la columna el doble de alta, la fórmula impresa pasa de NO VERIFICAR a VERIFICAR.',
    calcToggle: 'Ver las cuentas paso a paso',
    calcSummary: 'Solicitaciones fijas n = 0,35, m = 0,74, Cm = 0,40, α = 0,13, αLT = 0,34. En λ̄z = 0,40 cambia la rama impresa de kzy y baja la utilización por debajo de 1,000.',
    calcRows: {
      lambdaZ: 'Esbeltez eje débil λ̄z',
      chiZ: 'Factor de pandeo por flexión χz',
      lambdaLT: 'Esbeltez lateral-torsional λ̄LT',
      chiLT: 'Factor lateral-torsional χLT',
      eq661: 'Utilización Ec. (6.61)',
      eq662: 'Utilización Ec. (6.62)',
    },
    copyBtn: 'Copiar verificación',
    copiedBtn: 'Copiado ✓',
    copyFailed: 'Error al copiar',
    exploreAll: 'Explorar los 8 saltos interactivos',
    jumpShort: '1,80 m (NO VERIFICA)',
    jumpLong: '3,60 m (VERIFICA)',
  },
  lookup: {
    label: 'Buscá tu reglamento estructural',
    placeholder: 'Buscá un reglamento, país o cláusula (ej. CIRSOC, ACI 318, Eurocódigo, NBR 6118)…',
    quickLabel: 'Accesos rápidos',
    clear: 'Limpiar búsqueda de reglamento',
    noMatches: 'Ningún reglamento listado coincide todavía con esa búsqueda.',
    requestUnlisted: 'Pedir auditoría de este reglamento',
    status: {
      audited: 'Auditado cláusula por cláusula',
      surveyed: 'Relevado en el estudio de 69 normas',
      queued: 'Relevado · en cola para auditoría',
    },
    counts: '{c} contradicciones · {p} pruebas verificadas',
    surveyedFindings: '{n} hallazgo(s) relevado(s)',
    lineage: 'Linaje',
    lineageCaution: 'Compartir linaje no garantiza automáticamente que los mismos hallazgos apliquen a cada edición nacional.',
    dossierDrafted: 'Nota técnica en borrador',
    viewFindings: 'Ir a los hallazgos',
    openDemo: 'Abrir simulador en vivo',
    requestAudit: 'Pedir auditoría de esta norma',
    all69Note: 'Mostrando las 19 normas principales auditadas, relevadas y en cola de nuestro relevamiento de 69 reglamentos.',
  },
  sections: {
    checkCode: {
      eyebrow: 'Sección 4 · Reglamentos estructurales',
      heading: 'Revisá tu reglamento en busca de erratas y saltos bruscos',
      intro: 'Elegí tu norma arriba, mirá los cinco hallazgos más claros abajo o mové los deslizadores para ver cómo saltan las fórmulas impresas al cruzar un umbral.',
      topCliffsHeading: 'Cinco hallazgos clave que los ingenieros revisan primero',
      explorerHeading: 'Probalo vos mismo: 8 saltos interactivos en vivo',
      explorerIntro: 'Mové cada parámetro a través del umbral normativo y compará la fórmula impresa contra la referencia continua o corregida.',
      jumpToCliff: 'Ir al salto',
      browserLabel: 'Explorar evidencia por reglamento',
      tabs: {
        findings: 'Todos los hallazgos',
        map: 'Mapa mundial (69 normas)',
        charts: 'Entre normas y estudios',
      },
      studiesHeading: 'Estudios comparativos entre normas',
    },
    software: {
      eyebrow: 'Sección 3 · Software estructural',
      heading: 'Verificamos los programas de cálculo detrás de tus números',
      intro: 'Los reglamentos son solo la mitad de la cadena de cálculo. También cruzamos solvers estructurales abiertos y generamos certificados verificables de forma independiente para el motor de Stabileo.',
      opensees: {
        tag: 'Chequeo diferencial · OpenSees 3.8.0',
        title: 'El retroceso de paso deja a IMKBilin con rigidez tangente errónea',
        question: '¿Recupera una rótula no lineal su rigidez comprometida tras un paso de prueba fallido?',
        summary: 'En dos casos reproducibles de rótulas, revertToLastCommit() devuelve 1/11,4 y 1/12,4 de la rigidez tangente comprometida real. Los análisis no lineales que subdividen pasos pueden retomar desde una rigidez incorrecta.',
        impact: '1/11,4 y 1/12,4 de la rigidez tangente comprometida tras el retroceso',
        statusBadge: 'Enviado upstream · OpenSees#1874',
        cta: 'Leer reporte reproducible completo',
      },
      certify: {
        tag: 'Certificados independientes · Stabileo',
        title: 'Resultados de análisis con su propio certificado matemático',
        question: '¿Podés verificar equilibrio, pandeo y combinaciones sin confiar a ciegas en el solver?',
        summary: 'El verificador de certificados de Stabileo comprueba de forma independiente resultados estáticos, de pandeo, modales, plásticos y combinaciones (184 declaraciones verificadas). Tres regímenes avanzados siguen abiertos.',
        certifiedLabel: 'Certificado hoy',
        openLabel: 'Objetivos abiertos',
        cta: 'Ver objetivos abiertos de solver',
        items: {
          static: 'Estático lineal',
          buckling: 'Pandeo elástico',
          modal: 'Análisis modal',
          plastic: 'Colapso plástico',
          combinations: 'Combinaciones de carga',
          pdelta: 'Segundo orden P–Δ',
          shells: 'Cáscaras no lineales',
          timeHistory: 'Dinámica paso a paso',
        },
      },
      disagreePrompt: '¿Dos programas estructurales dan resultados distintos en tu modelo?',
      disagreeCta: 'Enviar datos del modelo (2 min)',
      disagreePrefix: 'Diferencia de software: ',
    },
    howWeCheck: {
      eyebrow: 'Sección 5 · Método de verificación',
      heading: 'Cómo verificamos los resultados — y por qué la IA no puede alucinar acá',
      intro: 'Todo plano estructural tiene un rótulo con Proyectó / Verificó / Aprobó. Autoresearch aplica esa misma disciplina de control independiente a fórmulas normativas, solvers y teoremas.',
      sheetCode: 'PLANO AR-01',
      sheetTitle: 'STABILEO AUTORESEARCH · CADENA DE VERIFICACIÓN INDEPENDIENTE',
      steps: {
        searched: { title: '1. Búsqueda', text: 'Ingenieros y modelos de IA leen cláusulas oficiales y señalan saltos, erratas o choques de unidades.', sub: 'Specs e IA' },
        checked: { title: '2. Chequeo', text: 'Un solver de restricciones barre el rango válido para hallar números exactos verificables con calculadora.', sub: 'Solver Z3' },
        proved: { title: '3. Demostración', text: 'Un verificador matemático comprueba cada paso algebraico desde la fórmula declarada sin huecos.', sub: 'Lean 4 · 0 sorry' },
        issued: { title: '4. Emisión', text: 'Redactamos la nota técnica para el comité o el reporte para el software y seguimos su estado en público.', sub: 'Seguimiento público' },
      },
      aiContrast: {
        heading: 'Por qué una IA no puede colar alucinaciones en los hallazgos publicados',
        chatbotTitle: 'Chatbot de IA común',
        chatbotText: 'Escribe matemática verosímil, puede inventar un coeficiente o perder un signo y deja al ingeniero detectar errores sutiles.',
        kernelTitle: 'Bucle Autoresearch de Stabileo',
        kernelText: 'Los demostradores abiertos solo proponen candidatos. Verificadores matemáticos independientes rechazan automáticamente el 100% de los pasos erróneos: solo se publican números comprobables y pruebas sin huecos.',
      },
      whyMatters: {
        heading: 'Por qué sirve en tu estudio diario y dentro de Stabileo',
        items: {
          sheets: { title: 'Tus planillas de cálculo', text: 'Sabé dónde saltan los umbrales antes de que 1 mm o 1 MPa cambie un elemento de verifica a no verifica.' },
          software: { title: 'Tu software de análisis', text: 'Detectá fallas de solvers como el retroceso en OpenSees con testigos mínimos reproducibles.' },
          committees: { title: 'Los comités normativos', text: 'Las erratas respaldadas por números exactos y pruebas independientes son mucho más rápidas de evaluar.' },
          stabileo: { title: 'Dentro de Stabileo', text: 'Cada verificación fortalece las comprobaciones normativas y los certificados propios de Stabileo.' },
        },
      },
      evidenceHeading: 'Cómo leer nuestras etiquetas de evidencia',
      evidenceIntentNote: 'Una prueba verificada cubre la fórmula tal como fue impresa y modelada, no la intención del comité. Cada hallazgo aclara la intención probable considerada.',
      underHoodToggle: 'Por debajo: Lean 4, Mathlib, Z3 y el flujo técnico de 6 etapas',
      glossary: {
        z3: 'Z3: solver automático de restricciones que recorre millones de combinaciones válidas para hallar contraejemplos exactos (o probar que no existen).',
        lean: 'Lean 4 y Mathlib: verificador matemático que controla cada paso algebraico desde primeros principios; imposible de engañar.',
        sorry: '0 sorry: en Lean, sorry marca un paso sin demostrar. Toda prueba publicada en Stabileo tiene cero.',
        axioms: 'Axiomas estándar: cada prueba usa solo propext, Classical.choice y Quot.sound — matemática clásica estándar.',
      },
    },
    mechanics: {
      eyebrow: 'Sección 2 · Mecánica verificada e IA',
      heading: 'Nueva mecánica estructural, diseño sísmico y primer lema probado por IA',
      intro: 'Junto con los chequeos normativos, Stabileo mantiene 19 bibliotecas abiertas de mecánica estructural verificada (1.676 declaraciones, 0 huecos), 19 artículos técnicos y un bucle autónomo de demostración en GPU.',
      milestone: {
        tag: 'Primer hito demostrado por IA · 7 dic 2026',
        title: 'Una IA demostró el lema borrador de OP-09 (mampostería en seco 3D)',
        body: 'Corriendo en el bucle GPU automatizado de Stabileo en Vast.ai, el modelo abierto Goedel-Prover-V3-FP8 halló una demostración completa en Lean 4 de op09_3d_polyhedral_discontinuity_classification — verificada con 0 huecos y axiomas estándar, integrada en el PR #2797.',
        honestScope: 'Alcance honesto: esto demuestra el enunciado borrador de no cancelación en sectores agudos. La clasificación completa del cono friccional 3D y el teorema exacto de carga límite siguen abiertos.',
        proofLink: 'Inspeccionar prueba verificada',
        prLink: 'Ver PR #2797',
        openLink: 'Ver qué sigue abierto',
      },
      papersHeading: 'Cuatro resultados destacados de investigación',
      papersCta: 'Ver las 19 bibliotecas y pruebas abajo',
      papers: {
        p04: { title: 'Envolvente de corte de Legendre en pórticos de acero de 8 pisos', value: '73,2% → 3,4%', text: 'Redujo los colapsos en pisos superiores en 149 registros sísmicos de 109/149 a 5/149 con 1,3% menos de acero modelado.' },
        p06: { title: 'Piso energético de vuelco para bloques en balanceo', value: 'Barrera exacta', text: 'Demuestra la energía sísmica mínima exacta necesaria para volcar bloques libres, equipos y pilas sin anclaje.' },
        p07: { title: 'Cota sísmica óptima para aisladores de péndulo de fricción', value: 'Óptimo global', text: 'Demuestra la energía mínima de movimiento del suelo requerida para alcanzar cualquier desplazamiento objetivo.' },
        p10: { title: 'Cotas exactas de colapso para mampostería en seco 3D', value: 'Salto 0,3685 resuelto', text: 'Muestra dónde la cota convexa estándar cae paradójicamente al subir la fricción, y cómo la corrigen cortes por junta.' },
      },
      openHeading: 'Preguntas abiertas de mecánica estructural (4 de 12)',
      openIntro: 'Preguntas de ingeniería en lenguaje llano respaldadas por enunciados formales. Abrí abajo el tablero completo de 12 problemas y prompts.',
      openCta: 'Abrir los 12 problemas y el registro de pruebas',
      op9Badge: 'Lema borrador probado por IA · Teorema completo abierto',
      opQuestions: {
        'OP-04': { tag: 'Diseño frente a explosiones', question: '¿Cuál es la curva de daño más desfavorable si desconocés la forma exacta del pulso de presión?', formalTitle: 'Curvas presión–impulso independientes de la forma de onda' },
        'OP-06': { tag: 'Presas de gravedad', question: '¿Cuánto margen de colapso queda cuando el agua del embalse presuriza una fisura abierta en el pie?', formalTitle: 'Cota de hidrofractura con fisura presurizada' },
        'OP-07': { tag: 'Puentes de alta velocidad', question: '¿A qué velocidades exactas del tren los ejes se cancelan en lugar de entrar en resonancia?', formalTitle: 'Resonancia y cancelación por cargas móviles ferroviarias' },
        'OP-09': { tag: 'Mampostería 3D', question: '¿Cuántos cortes de sector impiden que un modelo 3D simule deslizamientos nulos en círculo?', formalTitle: 'Clasificación de discontinuidades friccionales poliédricas 3D' },
      },
    },
    help: {
      eyebrow: 'Sección 6 · Cómo ayudar',
      heading: 'Cuatro formas concretas de participar',
      intro: 'No necesitás saber Lean ni usar una terminal para ayudar a mejorar la seguridad estructural. Elegí el perfil que mejor se ajuste a tu trabajo.',
      tabsLabel: 'Elegí tu perfil de colaboración',
      tabs: {
        engineer: { label: 'Ingeniero en práctica', time: '2 min · sin programar' },
        committee: { label: 'Comité / revisor', time: '15 min' },
        researcher: { label: 'Investigador / docente', time: 'Paper o tesis' },
        ai: { label: 'Agente IA / GPU / Lean', time: 'CLI y prompts' },
      },
      engineer: {
        title: 'Reportá una cláusula dudosa, pedí una auditoría o señalá diferencias entre programas',
        summary: 'Completá los datos de ingeniería abajo y enviá tu reporte directo a la cola de triaje de Stabileo (sin crear cuentas), copialo para tu equipo o abrí un issue prellenado en GitHub con un clic.',
        noGithubNote: 'No requiere programar, instalar Lean ni tener cuenta de GitHub — los reportes entran directo a nuestra cola de auditoría.',
        categoryLabel: 'Tipo de reporte',
        categories: {
          code_clause: 'Cláusula de reglamento o pedido de auditoría',
          solver_disagreement: 'Diferencia entre dos programas estructurales',
          open_problem: 'Pregunta abierta de mecánica estructural',
          committee_reply: 'Observación de comité / revisión entre pares',
        },
        targetLabel: 'Reglamento, edición y cláusula — o software y versión',
        targetPlaceholder: 'ej. NBR 6118:2023 §17.4.2 o diferencia de rótula entre ETABS y OpenSees',
        inputsLabel: 'Datos de entrada para repetir el cálculo (con unidades)',
        inputsPlaceholder: 'ej. bw = 300 mm, d = 600 mm, f′c = 35 MPa, estribos en Av,min',
        expectedLabel: 'Qué esperabas frente a qué devolvió la fórmula o el programa',
        expectedPlaceholder: 'ej. Esperaba mayor resistencia al corte al subir f′c; la fórmula bajó 35%',
        emailLabel: 'Correo opcional (solo si querés respuesta)',
        emailPlaceholder: 'nombre@estudio.com (opcional)',
        submitBtn: 'Enviar a la cola de auditoría de Stabileo',
        submittingBtn: 'Enviando…',
        submitSuccess: 'Reporte recibido en nuestra cola de triaje (ref #{ref}). ¡Gracias!',
        submitValidation: 'Incluí el reglamento o programa y los datos de entrada o el resultado esperado vs. observado (y un correo válido si lo completás).',
        submitRateLimited: 'Se alcanzó el límite horario desde esta red — podés copiar el reporte o abrir un issue en GitHub.',
        submitOffline: 'La cola no responde en este momento — copiá el reporte estructurado o abrí un issue prellenado en GitHub.',
        copyBtn: 'Copiar reporte estructurado',
        copiedBtn: 'Reporte copiado ✓',
        copyFailed: 'No se pudo copiar — seleccionalo manualmente',
        githubBtn: 'Abrir issue prellenado en GitHub',
        issuePrefix: 'Solicitud de chequeo de reglamento / software: ',
      },
      committee: {
        title: 'Revisá una nota técnica en borrador o aclará la intención normativa',
        summary: 'Las cuatro notas a comités en borrador (INTI-CIRSOC, ACI 318, AISC 360, CEN/TC 250) están abiertas a revisión antes de su envío formal. Avisanos si un salto fue intencional o ya fue corregido.',
        dossierNote: 'Cada nota figura como Borrador hasta su envío formal al comité correspondiente.',
        replyCta: 'Redactar observación de comité',
      },
      researcher: {
        title: 'Adoptá la auditoría de un reglamento o un problema abierto de mecánica',
        summary: 'Proponé una de las 8 normas en cola o uno de los 12 teoremas abiertos como tema de tesis o artículo, extendé alguna de las 19 bibliotecas StructLean o citá nuestros datos reproducibles.',
        bullets: [
          'Cada biblioteca compila en Lean 4.34.1 + Mathlib v4.34.1 con 0 sorry y axiomas estándar.',
          'Las 8 normas en cola (NBR, NCh, NTC, NSR-10, CSA, IS, AIJ, ASCE 7) incluyen guía de especificación y validación con ejemplos oficiales.',
          'Todos los conjuntos de datos, testigos y notas técnicas son abiertos y citables.',
        ],
        labCta: 'Abrir Laboratorio de pruebas, mapa y 12 problemas',
        citeCta: 'Ir a citación y descargas de datos',
      },
      ai: {
        title: 'Apuntá un agente de código o corré el bucle local en Lean 4',
        summary: 'Usá Claude Code, Codex o Cursor con prompts de 1 clic desde el tablero de problemas abiertos, o ejecutá el bucle abierto de Stabileo con OpenRouter, vLLM local o GPUs en Vast.ai con topes estrictos de gasto y tiempo.',
      },
    },
    proofLab: {
      eyebrow: 'Espacio técnico avanzado',
      summaryTitle: 'Laboratorio de pruebas: Registro verificado, 12 problemas abiertos, 19 bibliotecas Lean e historial',
      summaryNote: 'Plegado por defecto para que los ingenieros vean una página clara — abrilo para inspeccionar cada biblioteca Lean, copiar prompts de IA en 1 clic o consultar el registro completo.',
      leaderboardHeading: 'Registro de resultados verificados e hitos de IA',
      boardHeading: 'Tablero de problemas abiertos (12 teoremas · 8 normas nacionales · 4 objetivos de solver)',
      blueprintHeading: 'Mapa de dependencias en Lean 4 (19 bibliotecas · 1.676 declaraciones)',
      progressHeading: 'Avance de verificación por versión',
      timelineHeading: 'Línea de tiempo completa de hallazgos',
    },
    footer: {
      recentHeading: 'Últimos 3 hitos y revisiones',
      showAllTimeline: 'Ver la línea de tiempo completa de 9 entradas en el Laboratorio',
    },
  },
  evidence: {
    proved: { label: 'Demostrado', detail: 'Prueba chequeada por computadora de que la fórmula impresa, tal como se modeló, se comporta así (0 huecos).' },
    counterexample: { label: 'Contraejemplo', detail: 'Entradas válidas exactas halladas por el solver; reproducible con calculadora.' },
    editorial: { label: 'Lectura editorial', detail: 'Lectura del texto normativo impreso; distintos ingenieros pueden interpretar la intención de otra forma.' },
    simulation: { label: 'Simulación', detail: 'Estudio numérico con registros sísmicos bajo hipótesis declaradas, no una prueba cerrada.' },
    repro: { label: 'Testigo de software', detail: 'Script mínimo ejecutable que reproduce la salida del programa.' },
  },
  printedDiff: {
    printedLabel: 'Impreso · Ec. [7.7]',
    correctedLabel: 'Según el texto · divide por R una vez',
    note: 'El desplazamiento elástico de ya está reducido por R, por lo que volver a dividir por R da 1/7 de la distorsión con R = 7 (−85,7%).',
  },
  topCliffs: {
    aciShear: {
      code: 'ACI 318-19 / 318-25',
      clause: 'Tabla 22.5.5.1 · §22.5.5.1.1',
      headline: 'Más resistencia de hormigón reduce el corte calculado en vigas',
      delta: '−51,8% (318-19) · −37,5% (318-25)',
      intent: 'Busca exigir Av,min para f′c mayor; al fijar Av en Av,min al cruzar f′c,crit la fórmula cambia de rama de golpe.',
      arithmetic: 'bw = 606,3 mm, d = 1500 mm, Av = 97,2 mm², s = 177,7 mm, fyt = 420 MPa: en f′c = 37,32 MPa, Vn cae de 1288,2 kN a 620,9 kN (318-19) o 808,9 kN (318-25).',
      exploreLabel: 'Explorar salto de corte en vivo',
    },
    cirsocDrift: {
      code: 'INPRES-CIRSOC 103-I (2018)',
      clause: '§7.3.4 Ec. [7.7]',
      headline: 'La fórmula impresa de deriva sísmica divide por R dos veces',
      delta: '−85,7% (1/7 con R = 7)',
      intent: 'Errata impresa de transcripción: el texto de la cláusula aclara que de ya está reducido por R.',
      arithmetic: 'Con R = 7, Cd = 5,5, γr = 1,0: lo impreso Cd·de/(R·γr) = 0,786·de frente a Cd·de/γr = 5,50·de.',
    },
    cirsocHospital: {
      code: 'INPRES-CIRSOC 103-I (2018)',
      clause: '§6.2.2',
      headline: 'Un hospital en Zona 3 obtiene menor corte basal mínimo que en Zona 2',
      delta: '−30,7% en zona de mayor sismicidad',
      intent: 'Al omitirse el factor de riesgo γr en la cota de Zonas 3 y 4, un hospital en mayor amenaza queda debajo de Zona 2.',
      arithmetic: 'Hospital Grupo Ao (γr = 1,5, R = 7, suelo SE): Zona 2 Cmin = 0,0495 frente a Zona 3 Cmin = 0,0343 (−30,7%).',
      exploreLabel: 'Explorar inversión de zonas en vivo',
    },
    aiscHss: {
      code: 'ANSI/AISC 360-22',
      clause: '§E7.2 y §F3.2',
      headline: 'El área efectiva de HSS redondo supera el área bruta; Mn cae en λrf',
      delta: 'Ae = 1,0121·Ag (+1,21%) · salto −50,7% en Mn',
      intent: '§E7.2 omite el tope min(Ae, Ag) cerca de D/t = 0,11·E/Fy; §F3.2 salta entre ramas inelástica y esbelta.',
      arithmetic: 'En D/t = 0,11·E/Fy, 0,038·E/(Fy·D/t) + 2/3 = 1,0121 > 1,0000, resultando Ae > Ag.',
    },
    asceLoads: {
      code: 'ASCE 7-22',
      clause: '§4.3.2 y §7.3.3–§7.4',
      headline: 'Más sobrecarga baja la carga total de piso; pendiente de 15° baja la nieve',
      delta: '−16% carga de piso · −30% nieve en techo',
      intent: 'Cortes escalonados abruptos reemplazan transiciones suaves en L = 3,83 kN/m² (80 psf) y pendiente de 15°.',
      arithmetic: 'Sobrecarga de oficina 3,82 → 3,83 kN/m² baja L + tabiques de 4,54 a 3,83 kN/m²; pendiente 14,9° → 15,0° baja nieve 1,00 → 0,70 kN/m².',
      exploreLabel: 'Explorar salto de cargas en vivo',
    },
  },
};

const pt: EngineerCopy = {
  nav: {
    label: 'Navegação por seções',
    discoveries: 'Descobertas',
    mechanics: 'Mecânica e IA',
    software: 'Programas',
    checkCode: 'Normas',
    howWeCheck: 'Como verificamos',
    help: 'Como ajudar',
    proofLab: 'Provas e CLI',
  },
  liveEngine: {
    ariaLabel: 'Status ao vivo do motor de provas do Autoresearch',
    stateActive: 'Motor de provas ativo',
    stateStandby: 'Motor de provas em espera',
    workersOnline: '{n} worker(s) conectado(s)',
    workersIdle: 'Nenhum worker GPU consultando agora',
    refresh: 'Atualizar',
    refreshing: 'Atualizando…',
    runningLabel: 'Em execução',
    queuedLabel: 'Na fila de provas',
    provedLabel: 'Verificados no loop',
    reportsLabel: 'Relatos em triagem',
    runningTag: 'rodando',
    queuedTag: 'na fila',
    provedTag: 'provado',
    inspectLabCta: 'Inspecionar problemas abertos e registro Lean',
    submitReportCta: 'Enviar cláusula ou relato de software',
  },
  hero: {
    eyebrow: 'Autoresearch · Pesquisa Stabileo',
    h1: 'Descoberta automatizada e prova matemática para engenharia estrutural.',
    lead: 'O Autoresearch combina provers de teoremas com IA e solvers de restrições sob verificação rigorosa para descobrir novos métodos sísmicos, provar teoremas abertos de mecânica, detectar falhas em programas de cálculo e auditar normas — sempre com contas conferíveis à mão e provas sem lacunas.',
    discoveriesCta: 'Ver todas as 12 descobertas',
    checkCodeCta: 'Consultar sua norma',
    reportCta: 'Relatar fórmula ou modelo (2 min)',
    proofLabLink: 'Pesquisadores, provas Lean e CLI',
    statsLabel: 'Totais principais do Autoresearch nos quatro pilares',
    stats: {
      mechanics: { label: 'teoremas verificados e 19 artigos', note: '19 bibliotecas Lean 4 · 0 lacunas' },
      ai: { label: 'lema aberto provado por IA (OP-09)', note: 'Goedel-Prover-V3 · 12 problemas abertos' },
      software: { label: 'certificados de solver e 1 erro achado', note: 'Testemunho rollback OpenSees 3.8.0' },
      codes: { label: 'provas normativas (69 mapeadas)', note: '7 auditadas · 57 contradições' },
    },
  },
  discoveries: {
    eyebrow: 'Seção 1 · Lista de descobertas',
    heading: 'O que o Autoresearch já descobriu e provou',
    intro: 'O Autoresearch vai muito além de erros em normas. Filtre abaixo entre novos métodos de mecânica e projeto sísmico, teoremas provados por IA, falhas de software e auditorias de normas nacionais.',
    filterLabel: 'Filtrar descobertas por área',
    listLabel: 'Lista selecionada de descobertas do Autoresearch em mecânica, provas com IA, software e normas',
    shown: 'Mostrando {n} de {m} descobertas principais.',
    fullTimelineCta: 'Ver linha do tempo cronológica completa (9 marcos)',
    filters: {
      all: 'Todas ({n})',
      mechanics: 'Mecânica e projeto ({n})',
      ai: 'Provas com IA ({n})',
      software: 'Software e solvers ({n})',
      codes: 'Normas ({n})',
    },
    pillars: {
      mechanics: 'Mecânica e projeto',
      ai: 'Teorema provado por IA',
      software: 'Software e solver',
      codes: 'Norma estrutural',
    },
    items: {
      op09Ai: {
        target: 'OP-09 · Alvenaria seca 3D · Goedel-Prover-V3-FP8',
        title: 'Primeiro lema aberto de mecânica provado por IA (PR #2797)',
        why: 'Provado automaticamente em GPU e conferido com 0 lacunas em Lean 4: deslizamentos não nulos confinados a um setor agudo não se cancelam em juntas poliédricas 3D (a classificação completa do cone segue aberta).',
        metric: 'Rascunho OP-09 · 0 sorry',
        cta: 'Inspecionar prova',
        secondaryCta: 'PR #2797',
      },
      legendreFrame: {
        target: 'Artigo 04 · Pórtico de aço de 8 andares · 149 terremotos',
        title: 'Envoltória de cortante de Legendre derruba colapsos nos pavimentos superiores',
        why: 'Redistribuir o cortante lateral segundo uma envoltória de Legendre reduz colapsos superiores de 109/149 para 5/149 registros usando 1,3% menos aço modelado.',
        metric: '73,2% → 3,4% colapso',
        cta: 'Ler Artigo 04',
      },
      openseesRollback: {
        target: 'OpenSees 3.8.0 · IMKBilin · revertToLastCommit()',
        title: 'Rollback após passo falho corrompe a rigidez tangente da rótula não linear',
        why: 'Em dois casos mínimos de rótulas, reverter um passo falho devolve 1/11,4 e 1/12,4 da rigidez tangente comprometida, afetando recortes de passo não lineares.',
        metric: '1/11,4 e 1/12,4 rigidez',
        cta: 'Ler relatório',
      },
      ec3Column: {
        target: 'EN 1993-1-1:2005 §6.3.3 Método 2 · HEB 400 S460',
        title: 'Dobrar a altura de um pilar de aço muda o resultado de REPROVA para PASSA',
        why: 'Sob cargas idênticas, o pilar de 1,80 m reprova com 1,034 enquanto o de 3,60 m passa com 0,994 porque o ramo impresso de kzy alterna em λ̄z = 0,40.',
        metric: '1,034 REPROVA → 0,994 PASSA',
        cta: 'Testar controle',
      },
      aciShear: {
        target: 'ACI 318-19 / 318-25 · Tabela 22.5.5.1 · §22.5.5.1.1',
        title: 'Concreto mais resistente faz o cisalhamento calculado em vigas despencar',
        why: 'Com estribos em Av,min ao cruzar f′c,crit, a resistência nominal Vn cai 51,8% no ACI 318-19 (reduzida para 37,5% no ACI 318-25).',
        metric: '−51,8% / −37,5% Vn',
        cta: 'Testar controle',
      },
      cirsocDriftZones: {
        target: 'INPRES-CIRSOC 103-I (2018) · §7.3.4 Eq. [7.7] e §6.2.2',
        title: 'Deslocamento sísmico dividido por R duas vezes e hospital na Zona 3 abaixo da Zona 2',
        why: 'A Eq. [7.7] impressa devolve 1/7 do deslocamento com R = 7 (−85,7%), e omitir γr deixa o cortante mínimo de hospital na Zona 3 30,7% abaixo da Zona 2.',
        metric: '−85,7% deriva · −30,7% Cmin',
        cta: 'Explorar zonas',
      },
      masonryDuality: {
        target: 'Artigo 10 · Análise limite de alvenaria seca 3D',
        title: 'Limite inferior convexo padrão cai paradoxalmente quando o atrito aumenta',
        why: 'Prova queda ≥ 0,3685 no limite de colapso em μ = 1/√2 em um pilar de dois blocos e apresenta o corte por junta que elimina a queda.',
        metric: 'Queda ≥ 0,3685 resolvida',
        cta: 'Ler Artigo 10',
      },
      seismicPounding: {
        target: 'Artigos 17 e 19 · Separação entre edifícios ASCE 7-22 e EN 1998-1',
        title: 'Registro certificado separa edifícios lineares em 1,31 × SRSS',
        why: 'Prova a separação exata acima do SRSS normativo e mostra que 55,7% a 63,1% de 149 terremotos excedem SRSS quando um edifício escoa.',
        metric: '1,31 × folga SRSS',
        cta: 'Ler Artigo 17',
      },
      certifyEngine: {
        target: 'Stabileo verify/Certify · certificados matemáticos independentes',
        title: '184 teoremas de certificação conferindo saídas do solver de forma independente',
        why: 'Certifica estática, flambagem elástica, modal, colapso plástico e combinações sem confiar no núcleo do solver; P–Δ, cascas e dinâmica seguem abertos.',
        metric: '184 teoremas · 5 regimes',
        cta: 'Ver matriz de cobertura',
      },
      aiscHss: {
        target: 'ANSI/AISC 360-22 · §E7.2 e §F3.2',
        title: 'Área efetiva de tubo circular excede área bruta; Mn cai 50,7%',
        why: 'O modelo da §E7.2 retorna Ae = 1,0121·Ag (+1,21% acima da área bruta) e §F3.2 salta −50,7% em momento nominal em λrf.',
        metric: 'Ae = 1,0121·Ag · −50,7%',
        cta: 'Ir aos achados AISC',
      },
      biaxialYield: {
        target: 'Artigos 01 e 18 · Regra biaxial 100%–30% e tempo até colapso',
        title: 'Checagens ortogonais superestimam em 2× a energia até o primeiro escoamento diagonal',
        why: 'Prova superestimação de 2× na diagonal (exigindo α ≥ √2 − 1 ≈ 0,41421) e mostra que sob ruído fraco o colapso é governado pelo primeiro escoamento.',
        metric: 'Erro 2× diagonal · α* = 0,414',
        cta: 'Ler Artigo 01',
      },
      globalReliability: {
        target: '69 normas em 28 jurisdições · 13 formatos gravitacionais',
        title: 'Mesmo elemento dimensionado em 13 normas varia de β = 2,10 a 4,54',
        why: 'Quantifica grandes diferenças de segurança entre países, incluindo fator 5,21× em cisalhamento de elementos altos (d = 3 m) e 1,88× em sismo curto.',
        metric: 'β 2,10–4,54 · 5,21× corte',
        cta: 'Comparar normas',
      },
    },
  },
  checkSheet: {
    badge: 'Folha de cálculo viva · EN 1993-1-1:2005 §6.3.3 M2',
    spec: 'HEB 400 · S460 · Mesma força axial e momento',
    subtitle: 'Mesma carga, mesma seção de aço. Dobre o comprimento do pilar.',
    colLength: 'Comprimento do pilar',
    colUtil: 'Utilização Eq. (6.62)',
    colOutcome: 'Resultado da fórmula',
    fails: 'REPROVA',
    passes: 'PASSA',
    sliderLabel: 'Alterar comprimento do pilar L',
    currentLabel: 'Verificação atual',
    limitLabel: 'Limite de utilização 1,000',
    punchline: 'Ao dobrar a altura do pilar, a fórmula impressa muda de REPROVA para PASSA.',
    calcToggle: 'Conferir as contas passo a passo',
    calcSummary: 'Solicitações fixas n = 0,35, m = 0,74, Cm = 0,40, α = 0,13, αLT = 0,34. Em λ̄z = 0,40 o ramo impresso de kzy muda e reduz a utilização abaixo de 1,000.',
    calcRows: {
      lambdaZ: 'Esbeltez eixo fraco λ̄z',
      chiZ: 'Fator de flambagem por flexão χz',
      lambdaLT: 'Esbeltez lateral-torcional λ̄LT',
      chiLT: 'Fator lateral-torcional χLT',
      eq661: 'Utilização Eq. (6.61)',
      eq662: 'Utilização Eq. (6.62)',
    },
    copyBtn: 'Copiar verificação',
    copiedBtn: 'Copiado ✓',
    copyFailed: 'Falha ao copiar',
    exploreAll: 'Explorar os 8 saltos interativos',
    jumpShort: '1,80 m (REPROVA)',
    jumpLong: '3,60 m (PASSA)',
  },
  lookup: {
    label: 'Consulte sua norma estrutural',
    placeholder: 'Busque uma norma, país ou cláusula (ex. NBR 6118, ACI 318, Eurocódigo, CIRSOC)…',
    quickLabel: 'Atalhos rápidos',
    clear: 'Limpar busca de norma',
    noMatches: 'Nenhuma norma listada corresponde a essa busca ainda.',
    requestUnlisted: 'Solicitar auditoria desta norma',
    status: {
      audited: 'Auditada cláusula a cláusula',
      surveyed: 'Mapeada no estudo de 69 normas',
      queued: 'Mapeada · na fila para auditoria',
    },
    counts: '{c} contradições · {p} provas verificadas',
    surveyedFindings: '{n} achado(s) mapeado(s)',
    lineage: 'Linhagem',
    lineageCaution: 'Compartilhar linhagem não garante automaticamente que os mesmos achados se apliquem a cada edição nacional.',
    dossierDrafted: 'Nota técnica em rascunho',
    viewFindings: 'Ir para os achados',
    openDemo: 'Abrir simulador ao vivo',
    requestAudit: 'Solicitar auditoria desta norma',
    all69Note: 'Mostrando as 19 normas principais auditadas, mapeadas e na fila do nosso levantamento de 69 normas.',
  },
  sections: {
    checkCode: {
      eyebrow: 'Seção 4 · Normas estruturais',
      heading: 'Verifique sua norma quanto a erros impressos e saltos bruscos',
      intro: 'Escolha sua norma acima, veja os cinco achados mais diretos abaixo ou arraste os controles para observar as equações impressas saltarem nos limites.',
      topCliffsHeading: 'Cinco achados principais que engenheiros verificam primeiro',
      explorerHeading: 'Teste você mesmo: 8 saltos interativos ao vivo',
      explorerIntro: 'Arraste cada parâmetro pelo limite normativo e compare a equação impressa com a referência contínua ou corrigida.',
      jumpToCliff: 'Ir ao salto',
      browserLabel: 'Explorar evidências por norma',
      tabs: {
        findings: 'Todos os achados',
        map: 'Mapa mundial (69 normas)',
        charts: 'Entre normas e estudos',
      },
      studiesHeading: 'Estudos comparativos entre normas',
    },
    software: {
      eyebrow: 'Seção 3 · Programas estruturais',
      heading: 'Verificamos os programas de cálculo por trás dos seus resultados',
      intro: 'As normas são só metade da cadeia de cálculo. Também comparamos solvers estruturais abertos e geramos certificados independentes para o motor do Stabileo.',
      opensees: {
        tag: 'Checagem diferencial · OpenSees 3.8.0',
        title: 'O rollback deixa o IMKBilin com rigidez tangente incorreta',
        question: 'Uma rótula não linear restaura sua rigidez comprometida após um passo de teste falho?',
        summary: 'Em dois casos reprodutíveis de rótulas, revertToLastCommit() retorna 1/11,4 e 1/12,4 da rigidez tangente comprometida real. Análises não lineares que recortam passos podem continuar com rigidez errada.',
        impact: '1/11,4 e 1/12,4 da rigidez tangente comprometida após rollback',
        statusBadge: 'Enviado upstream · OpenSees#1874',
        cta: 'Ler relatório reprodutível completo',
      },
      certify: {
        tag: 'Certificados independentes · Stabileo',
        title: 'Resultados de análise com verificação matemática própria',
        question: 'Você consegue conferir equilíbrio, flambagem e combinações sem confiar às cegas no solver?',
        summary: 'O verificador de certificados do Stabileo confere de forma independente resultados estáticos, de flambagem, modais, plásticos e combinações (184 declarações verificadas). Três regimes avançados seguem em aberto.',
        certifiedLabel: 'Certificado hoje',
        openLabel: 'Alvos em aberto',
        cta: 'Ver alvos abertos de solver',
        items: {
          static: 'Estática linear',
          buckling: 'Flambagem elástica',
          modal: 'Análise modal',
          plastic: 'Colapso plástico',
          combinations: 'Combinações de carga',
          pdelta: 'Segunda ordem P–Δ',
          shells: 'Cascas não lineares',
          timeHistory: 'Dinâmica no tempo',
        },
      },
      disagreePrompt: 'Dois programas estruturais divergem no seu modelo?',
      disagreeCta: 'Enviar dados do modelo (2 min)',
      disagreePrefix: 'Divergência de software: ',
    },
    howWeCheck: {
      eyebrow: 'Seção 5 · Método de verificação',
      heading: 'Como verificamos os resultados — e por que a IA não pode alucinar aqui',
      intro: 'Toda prancha estrutural tem um carimbo de Projetado / Verificado / Aprovado. O Autoresearch aplica essa mesma verificação independente a equações normativas, solvers e teoremas.',
      sheetCode: 'PRANCHA AR-01',
      sheetTitle: 'STABILEO AUTORESEARCH · FLUXO DE VERIFICAÇÃO INDEPENDENTE',
      steps: {
        searched: { title: '1. Busca', text: 'Engenheiros e modelos de IA leem cláusulas oficiais e apontam saltos, erros ou trocas de unidade.', sub: 'Specs e IA' },
        checked: { title: '2. Checagem', text: 'Um solver de restrições varre o domínio válido para encontrar números exatos conferíveis na calculadora.', sub: 'Solver Z3' },
        proved: { title: '3. Prova', text: 'Um verificador matemático confere cada passo algébrico a partir da fórmula declarada sem lacunas.', sub: 'Lean 4 · 0 sorry' },
        issued: { title: '4. Emissão', text: 'Redigimos uma nota técnica para o comitê ou relato para o programa e acompanhamos tudo em público.', sub: 'Rastreio público' },
      },
      aiContrast: {
        heading: 'Por que uma IA não consegue infiltrar alucinações nos achados publicados',
        chatbotTitle: 'Chatbot de IA comum',
        chatbotText: 'Escreve contas plausíveis, pode inventar um fator ou perder um sinal e deixa o engenheiro encontrar erros sutis.',
        kernelTitle: 'Loop Autoresearch do Stabileo',
        kernelText: 'Provers abertos apenas propõem candidatos. Verificadores matemáticos independentes rejeitam automaticamente 100% dos passos falhos — só números conferíveis e provas sem lacunas são publicados.',
      },
      whyMatters: {
        heading: 'Por que isso ajuda na prática diária e dentro do Stabileo',
        items: {
          sheets: { title: 'Suas planilhas de cálculo', text: 'Saiba onde os limites normativos saltam antes que 1 mm ou 1 MPa mude um elemento de passa para reprova.' },
          software: { title: 'Seu software de análise', text: 'Detecte regressões de solvers como o rollback do OpenSees com casos mínimos reprodutíveis.' },
          committees: { title: 'Os comitês de normas', text: 'Erratas apoiadas por números exatos e provas independentes são muito mais rápidas de avaliar.' },
          stabileo: { title: 'Dentro do Stabileo', text: 'Cada verificação aprimora as checagens de dimensionamento e os certificados do próprio Stabileo.' },
        },
      },
      evidenceHeading: 'Como ler nossos selos de evidência',
      evidenceIntentNote: 'Uma prova verificada cobre a fórmula conforme impressa e modelada, não a intenção do comitê. Cada achado registra a provável intenção considerada.',
      underHoodToggle: 'Nos bastidores: Lean 4, Mathlib, Z3 e o fluxo técnico de 6 etapas',
      glossary: {
        z3: 'Z3: solver automático de restrições que testa milhões de entradas válidas para encontrar contraexemplos exatos (ou provar que não existem).',
        lean: 'Lean 4 e Mathlib: verificador matemático que confere cada passo algébrico desde os fundamentos — impossível de enganar.',
        sorry: '0 sorry: no Lean, sorry indica um passo não provado. Toda prova publicada no Stabileo tem zero.',
        axioms: 'Axiomas padrão: cada prova usa apenas propext, Classical.choice e Quot.sound — matemática clássica padrão.',
      },
    },
    mechanics: {
      eyebrow: 'Seção 2 · Mecânica verificada e IA',
      heading: 'Nova mecânica estrutural, métodos sísmicos e primeiro lema provado por IA',
      intro: 'Além das auditorias normativas, o Stabileo mantém 19 bibliotecas abertas de mecânica estrutural verificada (1.676 declarações, 0 lacunas), 19 artigos técnicos e um loop autônomo de provas em GPU.',
      milestone: {
        tag: 'Primeiro marco provado por IA · 7 dez 2026',
        title: 'IA provou o lema rascunho de OP-09 (alvenaria seca 3D)',
        body: 'Rodando no loop GPU automatizado do Stabileo na Vast.ai, o modelo aberto Goedel-Prover-V3-FP8 encontrou uma prova completa em Lean 4 de op09_3d_polyhedral_discontinuity_classification — conferida com 0 lacunas e axiomas padrão, integrada no PR #2797.',
        honestScope: 'Escopo honesto: isso prova o enunciado rascunho de não cancelamento em setores agudos. A classificação completa do cone de atrito 3D e o teorema exato de carga limite continuam em aberto.',
        proofLink: 'Inspecionar prova verificada',
        prLink: 'Ver PR #2797',
        openLink: 'Ver o que segue em aberto',
      },
      papersHeading: 'Quatro resultados em destaque da pesquisa',
      papersCta: 'Explorar as 19 bibliotecas e provas abaixo',
      papers: {
        p04: { title: 'Envoltória de cortante de Legendre em pórticos de aço de 8 andares', value: '73,2% → 3,4%', text: 'Reduziu colapsos nos andares superiores em 149 registros sísmicos de 109/149 para 5/149 com 1,3% menos aço modelado.' },
        p06: { title: 'Piso energético de tombamento para blocos em balanço', value: 'Barreira exata', text: 'Prova a energia sísmica mínima exata necessária para tombar blocos livres, equipamentos e pilares sem ancoragem.' },
        p07: { title: 'Limite sísmico ótimo para isoladores de pêndulo de atrito', value: 'Ótimo global', text: 'Prova a energia mínima de movimento do solo necessária para atingir qualquer deslocamento alvo.' },
        p10: { title: 'Limites exatos de colapso para alvenaria seca 3D', value: 'Queda 0,3685 resolvida', text: 'Mostra onde o limite convexo padrão cai paradoxalmente quando o atrito sobe, e como cortes por junta corrigem o problema.' },
      },
      openHeading: 'Perguntas em aberto de mecânica estrutural (4 de 12)',
      openIntro: 'Perguntas de engenharia em linguagem direta apoiadas por alvos formais. Abra abaixo o painel completo com 12 problemas e prompts.',
      openCta: 'Abrir os 12 problemas e o registro de provas',
      op9Badge: 'Lema rascunho provado por IA · Teorema completo aberto',
      opQuestions: {
        'OP-04': { tag: 'Projeto contra explosões', question: 'Qual é a pior curva de dano quando você não conhece o formato exato da onda de pressão?', formalTitle: 'Curvas pressão–impulso independentes da forma de onda' },
        'OP-06': { tag: 'Barragens de gravidade', question: 'Quanta margem de segurança resta quando a água do reservatório pressuriza uma fissura na base?', formalTitle: 'Limite de hidrofratura com fissura pressurizada' },
        'OP-07': { tag: 'Pontes ferroviárias rápidas', question: 'Em quais velocidades exatas do trem os impactos dos eixos se cancelam em vez de ressoar?', formalTitle: 'Ressonância e cancelamento sob cargas móveis ferroviárias' },
        'OP-09': { tag: 'Alvenaria 3D', question: 'Quantos cortes de setor impedem um modelo 3D de simular deslizamento líquido nulo em círculos?', formalTitle: 'Classificação de descontinuidades friccionais poliédricas 3D' },
      },
    },
    help: {
      eyebrow: 'Seção 6 · Como ajudar',
      heading: 'Quatro formas concretas de contribuir',
      intro: 'Você não precisa programar em Lean nem abrir um terminal para tornar o projeto estrutural mais seguro. Escolha o perfil que combina com o seu trabalho.',
      tabsLabel: 'Escolha seu perfil de contribuição',
      tabs: {
        engineer: { label: 'Engenheiro atuante', time: '2 min · sem código' },
        committee: { label: 'Comitê / revisor', time: '15 min' },
        researcher: { label: 'Pesquisador / professor', time: 'Artigo ou tese' },
        ai: { label: 'Agente IA / GPU / Lean', time: 'CLI e prompts' },
      },
      engineer: {
        title: 'Relate uma cláusula suspeita, peça uma auditoria ou informe divergências entre programas',
        summary: 'Preencha os dados de engenharia abaixo e envie seu relato direto para a fila de triagem da Stabileo (sem criar conta), copie para sua equipe ou abra uma issue preenchida no GitHub com um clique.',
        noGithubNote: 'Não exige programar, instalar Lean nem ter conta no GitHub — os relatos entram direto na nossa fila de auditoria.',
        categoryLabel: 'Tipo de relato',
        categories: {
          code_clause: 'Cláusula de norma ou pedido de auditoria',
          solver_disagreement: 'Divergência entre dois programas estruturais',
          open_problem: 'Problema aberto de mecânica estrutural',
          committee_reply: 'Observação de comitê / revisão por pares',
        },
        targetLabel: 'Norma, edição e cláusula — ou software e versão',
        targetPlaceholder: 'ex. NBR 6118:2023 §17.4.2 ou divergência de rótula entre ETABS e OpenSees',
        inputsLabel: 'Dados de entrada para repetir o cálculo (com unidades)',
        inputsPlaceholder: 'ex. bw = 300 mm, d = 600 mm, fck = 35 MPa, estribos em Asw,min',
        expectedLabel: 'O que você esperava versus o que a fórmula ou programa retornou',
        expectedPlaceholder: 'ex. Esperava maior resistência ao cisalhamento com fck maior; a fórmula caiu 35%',
        emailLabel: 'E-mail opcional (somente se desejar retorno)',
        emailPlaceholder: 'nome@escritorio.com (opcional)',
        submitBtn: 'Enviar para a fila de auditoria da Stabileo',
        submittingBtn: 'Enviando…',
        submitSuccess: 'Relato recebido na nossa fila de triagem (ref #{ref}). Obrigado!',
        submitValidation: 'Informe a norma ou programa e os dados de entrada ou resultado esperado vs. observado (e um e-mail válido se preenchido).',
        submitRateLimited: 'Limite horário atingido para esta rede — você pode copiar o relato ou abrir uma issue no GitHub.',
        submitOffline: 'A fila está temporariamente indisponível — copie o relato estruturado ou abra uma issue preenchida no GitHub.',
        copyBtn: 'Copiar relato estruturado',
        copiedBtn: 'Relato copiado ✓',
        copyFailed: 'Falha ao copiar — selecione manualmente',
        githubBtn: 'Abrir issue preenchida no GitHub',
        issuePrefix: 'Solicitação de verificação de norma / software: ',
      },
      committee: {
        title: 'Revise uma nota técnica em rascunho ou esclareça a intenção normativa',
        summary: 'As quatro notas para comitês em rascunho (INTI-CIRSOC, ACI 318, AISC 360, CEN/TC 250) estão abertas à revisão antes do envio formal. Avise se um caso limite foi intencional ou já foi corrigido.',
        dossierNote: 'Cada nota permanece marcada como Rascunho até ser enviada formalmente ao comitê.',
        replyCta: 'Redigir observação de comitê',
      },
      researcher: {
        title: 'Adote uma auditoria normativa ou um problema aberto de mecânica',
        summary: 'Use uma das 8 normas na fila ou um dos 12 teoremas abertos como tema de artigo ou dissertação, estenda uma das 19 bibliotecas StructLean ou cite nossos dados reprodutíveis.',
        bullets: [
          'Cada biblioteca compila em Lean 4.34.1 + Mathlib v4.34.1 com 0 sorry e axiomas padrão.',
          'As 8 normas na fila (NBR, NCh, NTC, NSR-10, CSA, IS, AIJ, ASCE 7) incluem guia de especificação e validação com exemplos oficiais.',
          'Todos os dados, testemunhos e notas técnicas são abertos e citáveis diretamente.',
        ],
        labCta: 'Abrir Laboratório de provas, mapa e 12 problemas',
        citeCta: 'Ir para citação e downloads de dados',
      },
      ai: {
        title: 'Aponte um agente de código ou rode o loop local em Lean 4',
        summary: 'Use Claude Code, Codex ou Cursor com prompts de 1 clique no painel de problemas abertos, ou execute o loop aberto do Stabileo em OpenRouter, vLLM local ou GPUs Vast.ai com limites rígidos de gasto e tempo.',
      },
    },
    proofLab: {
      eyebrow: 'Área técnica avançada',
      summaryTitle: 'Laboratório de provas: Registro verificado, 12 problemas abertos, 19 bibliotecas Lean e histórico',
      summaryNote: 'Recolhido por padrão para manter a página limpa para engenheiros — abra para inspecionar cada biblioteca Lean, copiar prompts de IA em 1 clique ou ver o registro completo.',
      leaderboardHeading: 'Registro de resultados verificados e marcos de IA',
      boardHeading: 'Painel de problemas abertos (12 teoremas · 8 normas nacionais · 4 alvos de solver)',
      blueprintHeading: 'Mapa de dependências em Lean 4 (19 bibliotecas · 1.676 declarações)',
      progressHeading: 'Progresso de verificação por versão',
      timelineHeading: 'Linha do tempo completa de descobertas',
    },
    footer: {
      recentHeading: 'Últimos 3 marcos e revisões',
      showAllTimeline: 'Ver linha do tempo completa de 9 entradas no Laboratório',
    },
  },
  evidence: {
    proved: { label: 'Provado', detail: 'Prova verificada por computador de que a fórmula impressa, conforme modelada, comporta-se assim (0 lacunas).' },
    counterexample: { label: 'Contraexemplo', detail: 'Entradas válidas exatas achadas pelo solver; reprodutível na calculadora.' },
    editorial: { label: 'Leitura editorial', detail: 'Leitura do texto normativo impresso; engenheiros podem interpretar a intenção de forma diferente.' },
    simulation: { label: 'Simulação', detail: 'Estudo numérico com registros sísmicos sob hipóteses declaradas, não uma prova fechada.' },
    repro: { label: 'Reprodução de software', detail: 'Script mínimo executável que reproduz a saída do programa.' },
  },
  printedDiff: {
    printedLabel: 'Impresso · Eq. [7.7]',
    correctedLabel: 'Conforme texto · divide por R uma vez',
    note: 'O deslocamento elástico de já está reduzido por R, logo dividir por R novamente devolve 1/7 do deslocamento relativo com R = 7 (−85,7%).',
  },
  topCliffs: {
    aciShear: {
      code: 'ACI 318-19 / 318-25',
      clause: 'Tabela 22.5.5.1 · §22.5.5.1.1',
      headline: 'Concreto mais resistente reduz o cisalhamento calculado em vigas',
      delta: '−51,8% (318-19) · −37,5% (318-25)',
      intent: 'Visa exigir Av,min para f′c maior; mantendo Av fixo em Av,min ao cruzar f′c,crit, a fórmula muda de ramo bruscamente.',
      arithmetic: 'bw = 606,3 mm, d = 1500 mm, Av = 97,2 mm², s = 177,7 mm, fyt = 420 MPa: em f′c = 37,32 MPa, Vn cai de 1288,2 kN para 620,9 kN (318-19) ou 808,9 kN (318-25).',
      exploreLabel: 'Explorar salto de cisalhamento',
    },
    cirsocDrift: {
      code: 'INPRES-CIRSOC 103-I (2018)',
      clause: '§7.3.4 Eq. [7.7]',
      headline: 'Fórmula impressa de deslocamento sísmico divide por R duas vezes',
      delta: '−85,7% (1/7 com R = 7)',
      intent: 'Erro impresso de transcrição: o texto da cláusula afirma que de já está reduzido por R.',
      arithmetic: 'Com R = 7, Cd = 5,5, γr = 1,0: impresso Cd·de/(R·γr) = 0,786·de contra Cd·de/γr = 5,50·de.',
    },
    cirsocHospital: {
      code: 'INPRES-CIRSOC 103-I (2018)',
      clause: '§6.2.2',
      headline: 'Hospital na Zona 3 recebe cortante basal mínimo menor que na Zona 2',
      delta: '−30,7% em zona sísmica mais severa',
      intent: 'A omissão do fator de importância γr no piso das Zonas 3 e 4 faz hospitais em maior risco caírem abaixo da Zona 2.',
      arithmetic: 'Hospital Grupo Ao (γr = 1,5, R = 7, solo SE): Zona 2 Cmin = 0,0495 contra Zona 3 Cmin = 0,0343 (−30,7%).',
      exploreLabel: 'Explorar inversão de zonas',
    },
    aiscHss: {
      code: 'ANSI/AISC 360-22',
      clause: '§E7.2 e §F3.2',
      headline: 'Área efetiva de tubo circular excede a área bruta; Mn cai em λrf',
      delta: 'Ae = 1,0121·Ag (+1,21%) · salto −50,7% em Mn',
      intent: '§E7.2 omite o teto min(Ae, Ag) perto de D/t = 0,11·E/Fy; §F3.2 salta entre ramos inelástico e esbelto.',
      arithmetic: 'Em D/t = 0,11·E/Fy, 0,038·E/(Fy·D/t) + 2/3 = 1,0121 > 1,0000, resultando em Ae > Ag.',
    },
    asceLoads: {
      code: 'ASCE 7-22',
      clause: '§4.3.2 e §7.3.3–§7.4',
      headline: 'Mais carga variável reduz a carga total de piso; telhado de 15° reduz neve',
      delta: '−16% carga de piso · −30% neve no telhado',
      intent: 'Degraus abruptos substituem transições graduais em L = 3,83 kN/m² (80 psf) e inclinação de 15°.',
      arithmetic: 'Sobrecarga de escritório 3,82 → 3,83 kN/m² cai L + divisórias de 4,54 para 3,83 kN/m²; inclinação 14,9° → 15,0° cai neve 1,00 → 0,70 kN/m².',
      exploreLabel: 'Explorar salto de cargas',
    },
  },
};

export const ENGINEER_STRINGS: Record<AuditLocale, EngineerCopy> = { en, es, pt };
