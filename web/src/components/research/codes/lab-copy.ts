import type { LedgerId } from './autoresearch';
import type { AuditLocale } from './i18n';
import type { FrontierId, Layer, LibraryId, ReleaseId } from './progress';

export type PillKind = 'proved' | 'defect' | 'consistent' | 'ready' | 'spec' | 'observation';
export type NodeId = LibraryId | 'mathlib' | 'certify' | FrontierId;

export type LabStrings = {
  pills: Record<PillKind, string>;
  prompt: { copy: string; copied: string; failed: string; label: string };
  quick: { toggle: string; heading: string; text: string; link: string };
  ledgers: { heading: string; items: Record<LedgerId, { name: string; text: string }> };
  progress: {
    heading: string;
    intro: string;
    label: string;
    declarations: string;
    findings: string;
    solver: string;
    tally: string;
    added: string;
    addedFindings: string;
    libraries: string;
    table: string;
    date: string;
    release: string;
    note: string;
    notes: string;
    notesFor: [string, string];
    releases: Record<ReleaseId, string>;
  };
  blueprint: {
    heading: string;
    intro: string;
    label: string;
    hint: string;
    declarations: string;
    open: string;
    names: Record<'certify' | FrontierId, string>;
    layers: Record<Layer, string>;
    topics: Record<NodeId, string>;
  };
};

const en: LabStrings = {
  pills: { proved: 'PROVED (0 sorry)', defect: 'DEFECT FOUND', consistent: 'CONSISTENT (Z3 UNSAT)', ready: 'OPEN · DRAFT STATEMENT', spec: 'OPEN · NEEDS SPEC', observation: 'SURVEY NOTE' },
  prompt: { copy: 'Copy agent prompt', copied: 'Copied ✓', failed: 'Copy failed', label: 'Copy agent prompt: {target}' },
  quick: { toggle: 'Local setup & Lean 4 import commands', heading: 'Run the checks locally', text: 'Pick one problem and include the proof, worked example, or smallest model that reproduces the issue.', link: 'Contribution guide' },
  ledgers: {
    heading: 'Data and downloads',
    items: {
      findings: { name: 'Audit results', text: '248 clause checks with status, gap and witness' },
      axioms: { name: 'Counterexamples', text: 'Witnesses from the 69-code survey' },
      benchmark: { name: 'Theorem catalog', text: 'StructLean theorems and benchmark' },
      hard: { name: 'Advanced proof benchmark', text: 'Harder StructLean targets' },
      loop: { name: 'Contribution guide', text: 'Setup, steps and rules' },
    },
  },

  progress: {
    heading: 'Results by release',
    intro: 'Current proof counts are shown at each library’s first release.',
    label: 'Step charts of proved Lean 4 declarations and verified findings from 28 November to 6 December 2026',
    declarations: 'Proved Lean 4 declarations',
    findings: 'Check results',
    solver: 'solver bug',
    tally: '{n} declarations · {m} check results · {k} solver bug',
    added: '+{n} declarations',
    addedFindings: '+{n} check results',
    libraries: '{n} libraries',
    table: 'Milestones',
    date: 'Date',
    release: 'Release',
    note: 'Each library appears at its first release with today’s count of top-level theorem and lemma declarations. Each check result appears at the date of the specification that found it, and is counted once: CIRSOC 301 F.5.3 and the AISC F3 flange drop appear in both the survey and the clause-by-clause check.',
    notes: 'Release notes',
    notesFor: ['research papers', 'clause checks'],
    releases: {
      v4: 'v2.0.0–v4.1.0 · eight certified-mechanics libraries',
      codecheck: 'codecheck reads CIRSOC 301 and 201 from the official PDFs',
      lineage: 'Lineage and axiom audit: 69 codes, AX1–AX9',
      v6: 'v6.0.0 · three new libraries for Papers 14–16',
      v7: 'v7.0.0 · seismic joint separation and biaxial torsion',
      v8: 'v8.0.0 · pounding, CIRSOC 103-I, AISC 360-22, OpenSees bug',
      v82: 'v8.2 · ACI 318, Eurocodes 3 and 8, audit corrections',
      structlean: 'StructLean: 19 libraries in one Lake package',
    },
  },
  blueprint: {
    heading: 'Lean libraries and open problems',
    intro: 'Every library builds on Mathlib and uses only the three standard axioms. Dashed boxes are open work.',
    label: 'Dependency blueprint of the 19 Lean 4 libraries, the solver certificates and the open frontier',
    hint: 'Choose a node to see its status.',
    declarations: '{n} declarations',
    open: 'Open on GitHub',
    names: { certify: 'Solver certificates', codes: 'NBR · NCh · NTC · CSA · IS · AIJ', problems: 'Open mechanics theorems', shells: 'Nonlinear shells · P–Δ' },
    layers: { 0: 'Foundation', 1: 'Core mechanics, duality & optimization', 2: 'Seismic dynamics, control & fragility', 3: 'Normative codes & solver soundness' },
    topics: {
      mathlib: 'Mathlib v4.34.1; propext, Classical.choice and Quot.sound only',
      FrictionalDuality: 'Dry-joint masonry limit analysis (Paper 10)',
      GeomechanicsLimit: 'Non-associative geomechanics duality (Paper 11)',
      CertifiedTrussOpt: 'Buckling-constrained truss bounds (Paper 12)',
      TensegrityCables: 'Tensegrity superstability and cable snap-back (Paper 13)',
      RareGapBuckling: 'Rare-gap buckling (Paper 14)',
      ContinuumFEM: '3D Prager–Synge finite-element bounds (Paper 08)',
      UnifiedContinuum: 'Unified continuum mechanics and limit duality',
      RockingOverturning: 'Rocking block overturning (Paper 06)',
      FrictionIsolator: 'Friction pendulum isolators (Paper 07)',
      NoPreviewIsolation: 'Minimax isolation without preview (Paper 16)',
      SpectralLoadCapacity: 'Inverse spectral limit-load bounds (Paper 15)',
      SeismicJointSeparation: 'Seismic joint separation (Paper 17)',
      BiaxialTorsion: 'Biaxial and torsional duality (Paper 18)',
      NonlinearPounding: 'Inelastic seismic pounding (Paper 19)',
      BiaxialCollapse: 'Biaxial Lp yield and collapse screening',
      FirstYieldCollapseClock: 'Time to collapse after first yield (Paper 01)',
      StochasticFragility: 'Fragility bounds with Gaussian ground motion (Paper 09)',
      CodeContradictions: '61 proofs across 7 building codes',
      BuildingCodes: '71 proofs: 69-code lineage and axioms AX1–AX9',
      certify: 'Solver result certificates: static, buckling, modal, plastic, combinations',
      codes: 'Codes with lineage mapped and no clause audit yet',
      problems: '12 open problems with draft Lean statements',
      shells: 'Nonlinear shells and second-order P–Δ without a certificate',
    },
  },
};

const es: LabStrings = {
  pills: { proved: 'DEMOSTRADO (0 sorry)', defect: 'DEFECTO HALLADO', consistent: 'CONSISTENTE (Z3 UNSAT)', ready: 'ABIERTO · ENUNCIADO EN BORRADOR', spec: 'ABIERTO · FALTA ESPECIFICAR', observation: 'NOTA DEL RELEVAMIENTO' },
  prompt: { copy: 'Copiar prompt para agente', copied: 'Copiado ✓', failed: 'No se pudo copiar', label: 'Copiar prompt para agente: {target}' },
  quick: { toggle: 'Instalación local y comandos para importar Lean 4', heading: 'Ejecutá las comprobaciones en local', text: 'Elegí un problema y adjuntá la demostración, el ejemplo resuelto o el modelo mínimo que reproduce el error.', link: 'Guía para contribuir' },
  ledgers: {
    heading: 'Datos y descargas',
    items: {
      findings: { name: 'Resultados', text: '248 comprobaciones de cláusulas con estado, salto y testigo' },
      axioms: { name: 'Contraejemplos', text: 'Testigos del relevamiento de 69 reglamentos' },
      benchmark: { name: 'Catálogo de teoremas', text: 'Teoremas y casos de prueba de StructLean' },
      hard: { name: 'Pruebas avanzadas', text: 'Objetivos más difíciles de StructLean' },
      loop: { name: 'Guía para contribuir', text: 'Preparación, pasos y reglas' },
    },
  },

  progress: {
    heading: 'Resultados por versión',
    intro: 'Cada biblioteca aparece en su primera versión con el total actual de demostraciones.',
    label: 'Gráficos escalonados de declaraciones demostradas en Lean 4 y hallazgos verificados del 28 de noviembre al 6 de diciembre de 2026',
    declarations: 'Declaraciones demostradas en Lean 4',
    findings: 'Resultados de comprobaciones',
    solver: 'error de solver',
    tally: '{n} declaraciones · {m} resultados de comprobaciones · {k} error de solver',
    added: '+{n} declaraciones',
    addedFindings: '+{n} resultados',
    libraries: '{n} bibliotecas',
    table: 'Hitos',
    date: 'Fecha',
    release: 'Versión',
    note: 'Cada biblioteca aparece en su primera versión con el total actual de declaraciones de teoremas y lemas de primer nivel. Cada resultado aparece en la fecha de la especificación que lo encontró y se cuenta una sola vez: la F.5.3 del CIRSOC 301 y la caída de ala F3 de AISC aparecen tanto en el relevamiento como en la revisión cláusula por cláusula.',
    notes: 'Notas de versión',
    notesFor: ['artículos de investigación', 'revisión de cláusulas'],
    releases: {
      v4: 'v2.0.0–v4.1.0 · ocho bibliotecas de mecánica certificada',
      codecheck: 'codecheck lee CIRSOC 301 y 201 de los PDF oficiales',
      lineage: 'Auditoría de linaje y axiomas: 69 reglamentos, AX1–AX9',
      v6: 'v6.0.0 · tres bibliotecas nuevas para los artículos 14–16',
      v7: 'v7.0.0 · separación sísmica de juntas y torsión biaxial',
      v8: 'v8.0.0 · golpeteo, CIRSOC 103-I, AISC 360-22, error de OpenSees',
      v82: 'v8.2 · ACI 318, Eurocódigos 3 y 8, correcciones de la auditoría',
      structlean: 'StructLean: 19 bibliotecas en un paquete Lake',
    },
  },
  blueprint: {
    heading: 'Bibliotecas de Lean y problemas abiertos',
    intro: 'Cada biblioteca se apoya en Mathlib y usa solo los tres axiomas estándar. Los recuadros punteados son trabajo abierto.',
    label: 'Plano de dependencias de las 19 bibliotecas de Lean 4, los certificados del solver y la frontera abierta',
    hint: 'Elegí un nodo para ver su estado.',
    declarations: '{n} declaraciones',
    open: 'Abrir en GitHub',
    names: { certify: 'Certificados del solver', codes: 'NBR · NCh · NTC · CSA · IS · AIJ', problems: 'Teoremas abiertos de mecánica', shells: 'Cáscaras no lineales · P–Δ' },
    layers: { 0: 'Base', 1: 'Mecánica, dualidad y optimización', 2: 'Dinámica sísmica, control y fragilidad', 3: 'Reglamentos y solidez del solver' },
    topics: {
      mathlib: 'Mathlib v4.34.1; solo propext, Classical.choice y Quot.sound',
      FrictionalDuality: 'Análisis límite de mampostería a junta seca (artículo 10)',
      GeomechanicsLimit: 'Dualidad no asociada en geomecánica (artículo 11)',
      CertifiedTrussOpt: 'Cotas de reticulados con pandeo (artículo 12)',
      TensegrityCables: 'Superestabilidad de tensegridades y rebote de cables (artículo 13)',
      RareGapBuckling: 'Pandeo con brecha rara (artículo 14)',
      ContinuumFEM: 'Cotas de elementos finitos Prager–Synge en 3D (artículo 08)',
      UnifiedContinuum: 'Mecánica del continuo unificada y dualidad límite',
      RockingOverturning: 'Vuelco de bloques en balanceo (artículo 06)',
      FrictionIsolator: 'Aisladores de péndulo friccional (artículo 07)',
      NoPreviewIsolation: 'Aislamiento minimax sin previsión (artículo 16)',
      SpectralLoadCapacity: 'Cotas espectrales inversas de carga límite (artículo 15)',
      SeismicJointSeparation: 'Separación sísmica de juntas (artículo 17)',
      BiaxialTorsion: 'Dualidad biaxial y torsional (artículo 18)',
      NonlinearPounding: 'Golpeteo sísmico inelástico (artículo 19)',
      BiaxialCollapse: 'Fluencia Lp biaxial y detección de colapso',
      FirstYieldCollapseClock: 'Tiempo hasta el colapso después de la primera fluencia (artículo 01)',
      StochasticFragility: 'Cotas de fragilidad con movimiento sísmico gaussiano (artículo 09)',
      CodeContradictions: '61 demostraciones en 7 reglamentos',
      BuildingCodes: '71 demostraciones: linaje de 69 reglamentos y axiomas AX1–AX9',
      certify: 'Certificados de resultados del solver: estático, pandeo, modal, plástico, combinaciones',
      codes: 'Reglamentos con linaje mapeado y sin auditoría de cláusulas',
      problems: '12 problemas abiertos con enunciados en Lean en borrador',
      shells: 'Cáscaras no lineales y P–Δ de segundo orden sin certificado',
    },
  },
};

const pt: LabStrings = {
  pills: { proved: 'PROVADO (0 sorry)', defect: 'DEFEITO ENCONTRADO', consistent: 'CONSISTENTE (Z3 UNSAT)', ready: 'ABERTO · ENUNCIADO EM RASCUNHO', spec: 'ABERTO · FALTA ESPECIFICAR', observation: 'NOTA DO LEVANTAMENTO' },
  prompt: { copy: 'Copiar prompt para agente', copied: 'Copiado ✓', failed: 'Não foi possível copiar', label: 'Copiar prompt para agente: {target}' },
  quick: { toggle: 'Configuração local e comandos para importar Lean 4', heading: 'Rode as verificações localmente', text: 'Escolha um problema e inclua a prova, o exemplo resolvido ou o modelo mínimo que reproduz o erro.', link: 'Guia de contribuição' },
  ledgers: {
    heading: 'Dados e downloads',
    items: {
      findings: { name: 'Resultados', text: '248 verificações de cláusulas com status, salto e testemunha' },
      axioms: { name: 'Contraexemplos', text: 'Testemunhas do levantamento de 69 normas' },
      benchmark: { name: 'Catálogo de teoremas', text: 'Teoremas e casos de teste do StructLean' },
      hard: { name: 'Provas avançadas', text: 'Alvos mais difíceis do StructLean' },
      loop: { name: 'Guia de contribuição', text: 'Preparação, passos e regras' },
    },
  },

  progress: {
    heading: 'Resultados por versão',
    intro: 'Cada biblioteca aparece na primeira versão com o total atual de provas.',
    label: 'Gráficos em degraus de declarações provadas em Lean 4 e achados verificados de 28 de novembro a 6 de dezembro de 2026',
    declarations: 'Declarações provadas em Lean 4',
    findings: 'Resultados de verificações',
    solver: 'bug de solver',
    tally: '{n} declarações · {m} resultados de verificações · {k} bug de solver',
    added: '+{n} declarações',
    addedFindings: '+{n} resultados',
    libraries: '{n} bibliotecas',
    table: 'Marcos',
    date: 'Data',
    release: 'Versão',
    note: 'Cada biblioteca aparece na primeira versão com a contagem atual de declarações de teoremas e lemas de primeiro nível. Cada resultado aparece na data da especificação que o encontrou e é contado uma única vez: a F.5.3 do CIRSOC 301 e a queda de mesa F3 do AISC aparecem tanto no levantamento quanto na verificação cláusula por cláusula.',
    notes: 'Notas da versão',
    notesFor: ['artigos de pesquisa', 'verificação de cláusulas'],
    releases: {
      v4: 'v2.0.0–v4.1.0 · oito bibliotecas de mecânica certificada',
      codecheck: 'codecheck lê CIRSOC 301 e 201 dos PDFs oficiais',
      lineage: 'Auditoria de linhagem e axiomas: 69 normas, AX1–AX9',
      v6: 'v6.0.0 · três bibliotecas novas para os artigos 14–16',
      v7: 'v7.0.0 · separação sísmica de juntas e torção biaxial',
      v8: 'v8.0.0 · golpeamento, CIRSOC 103-I, AISC 360-22, bug do OpenSees',
      v82: 'v8.2 · ACI 318, Eurocódigos 3 e 8, correções da auditoria',
      structlean: 'StructLean: 19 bibliotecas em um pacote Lake',
    },
  },
  blueprint: {
    heading: 'Bibliotecas Lean e problemas em aberto',
    intro: 'Cada biblioteca se apoia no Mathlib e usa apenas os três axiomas padrão. Os quadros tracejados são trabalho em aberto.',
    label: 'Planta de dependências das 19 bibliotecas em Lean 4, dos certificados do solver e da fronteira aberta',
    hint: 'Escolha um nó para ver o seu status.',
    declarations: '{n} declarações',
    open: 'Abrir no GitHub',
    names: { certify: 'Certificados do solver', codes: 'NBR · NCh · NTC · CSA · IS · AIJ', problems: 'Teoremas em aberto de mecânica', shells: 'Cascas não lineares · P–Δ' },
    layers: { 0: 'Base', 1: 'Mecânica, dualidade e otimização', 2: 'Dinâmica sísmica, controle e fragilidade', 3: 'Normas e solidez do solver' },
    topics: {
      mathlib: 'Mathlib v4.34.1; apenas propext, Classical.choice e Quot.sound',
      FrictionalDuality: 'Análise limite de alvenaria de junta seca (artigo 10)',
      GeomechanicsLimit: 'Dualidade não associada em geomecânica (artigo 11)',
      CertifiedTrussOpt: 'Limites de treliças com flambagem (artigo 12)',
      TensegrityCables: 'Superestabilidade de tensegridades e ricochete de cabos (artigo 13)',
      RareGapBuckling: 'Flambagem com lacuna rara (artigo 14)',
      ContinuumFEM: 'Limites de elementos finitos Prager–Synge em 3D (artigo 08)',
      UnifiedContinuum: 'Mecânica do contínuo unificada e dualidade limite',
      RockingOverturning: 'Tombamento de blocos em balanço (artigo 06)',
      FrictionIsolator: 'Isoladores de pêndulo de atrito (artigo 07)',
      NoPreviewIsolation: 'Isolamento minimax sem previsão (artigo 16)',
      SpectralLoadCapacity: 'Limites espectrais inversos de carga limite (artigo 15)',
      SeismicJointSeparation: 'Separação sísmica de juntas (artigo 17)',
      BiaxialTorsion: 'Dualidade biaxial e torcional (artigo 18)',
      NonlinearPounding: 'Golpeamento sísmico inelástico (artigo 19)',
      BiaxialCollapse: 'Escoamento Lp biaxial e triagem de colapso',
      FirstYieldCollapseClock: 'Tempo até o colapso depois do primeiro escoamento (artigo 01)',
      StochasticFragility: 'Limites de fragilidade com movimento sísmico gaussiano (artigo 09)',
      CodeContradictions: '61 provas em 7 normas',
      BuildingCodes: '71 provas: linhagem de 69 normas e axiomas AX1–AX9',
      certify: 'Certificados de resultados do solver: estático, flambagem, modal, plástico, combinações',
      codes: 'Normas com linhagem mapeada e sem auditoria de cláusulas',
      problems: '12 problemas em aberto com enunciados em Lean em rascunho',
      shells: 'Cascas não lineares e P–Δ de segunda ordem sem certificado',
    },
  },
};

export const LAB_STRINGS: Record<AuditLocale, LabStrings> = { en, es, pt };
