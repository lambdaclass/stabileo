import type { PaperLocale } from './types';

export type PaperUi = {
  research: string;
  own: string;
  paperOf: string;
  license: string;
  officialTitle: string;
  zenodo: string;
  codeLean: string;
  code: string;
  copyBibtex: string;
  copied: string;
  copyFailed: string;
  bibtex: string;
  overview: string;
  idea: string;
  explore: string;
  exploreNote: string;
  findings: string;
  figure: string;
  figureInEnglish: string;
  checked: string;
  machine: string;
  leanLibrary: string;
  numerical: string;
  scope: string;
  notDesign: string;
  previous: string;
  next: string;
  allPapers: string;
  autoresearch: string;
  leanVerified: string;
  tryModel: string;
  tocLabel: string;
  tocSummary: string;
  tocExplore: string;
  tocFindings: string;
  tocFigure: string;
  tocChecked: string;
  workingLabel: string;
  workingNote: string;
};

export const paperUi: Record<PaperLocale, PaperUi> = {
  en: {
    research: 'Research',
    own: 'Original research by Stabileo',
    paperOf: 'Paper {n} of 19',
    license: 'Preprint · CC BY 4.0',
    officialTitle: 'Paper',
    zenodo: 'Read the PDF and data on Zenodo',
    codeLean: 'Code and Lean 4 proofs on GitHub',
    code: 'Code and data on GitHub',
    copyBibtex: 'Copy BibTeX',
    copied: 'Copied',
    copyFailed: 'Could not copy: select the BibTeX below',
    bibtex: 'Show BibTeX',
    overview: 'Overview of the 19 papers',
    idea: 'The idea in plain words',
    explore: 'Try it yourself',
    exploreNote: 'A live sketch built from the paper’s formulas and audited numbers. Move the controls and watch the result change.',
    findings: 'Key findings',
    figure: 'A figure from the paper',
    figureInEnglish: '',
    checked: 'How it was checked, and what it is not',
    machine: 'Machine-checked',
    leanLibrary: 'Lean 4 library on GitHub',
    numerical: 'Independent numerical checks',
    scope: 'Scope and caveats',
    notDesign: 'Open preprint (not yet peer-reviewed). The models are idealized and separate from Stabileo’s design engine.',
    previous: 'Previous: Paper {n}',
    next: 'Next: Paper {n}',
    allPapers: 'All 19 papers',
    autoresearch: 'Autoresearch',
    leanVerified: 'Lean 4 · 0 sorry',
    tryModel: 'Try interactive model',
    tocLabel: 'On this page',
    tocSummary: 'Summary',
    tocExplore: 'Interactive model',
    tocFindings: 'Key findings',
    tocFigure: 'Figure',
    tocChecked: 'Verification',
    workingLabel: 'Early working preprint.',
    workingNote: 'This paper has not been through our internal blind audit yet: read its results as a draft.',
  },
  es: {
    research: 'Investigación',
    own: 'Investigación original de Stabileo',
    paperOf: 'Artículo {n} de 19',
    license: 'Preprint · CC BY 4.0',
    officialTitle: 'Artículo',
    zenodo: 'Leer el PDF y los datos en Zenodo',
    codeLean: 'Código y demostraciones en Lean 4 en GitHub',
    code: 'Código y datos en GitHub',
    copyBibtex: 'Copiar BibTeX',
    copied: 'Copiado',
    copyFailed: 'No se pudo copiar: seleccioná el BibTeX de abajo',
    bibtex: 'Ver BibTeX',
    overview: 'Panorama de los 19 artículos',
    idea: 'La idea en pocas palabras',
    explore: 'Probalo vos mismo',
    exploreNote: 'Un esquema en vivo armado con las fórmulas y los números auditados del artículo. Mové los controles y mirá cómo cambia el resultado.',
    findings: 'Resultados principales',
    figure: 'Una figura del artículo',
    figureInEnglish: 'Los rótulos de la figura están en inglés, como en el artículo.',
    checked: 'Cómo se verificó y qué no es',
    machine: 'Verificado por máquina',
    leanLibrary: 'Biblioteca de Lean 4 en GitHub',
    numerical: 'Comprobaciones numéricas independientes',
    scope: 'Alcance y advertencias',
    notDesign: 'Preprint abierto (todavía sin revisión por pares). Los modelos son idealizados y están separados del motor de diseño de Stabileo.',
    previous: 'Anterior: artículo {n}',
    next: 'Siguiente: artículo {n}',
    allPapers: 'Los 19 artículos',
    autoresearch: 'Autoresearch',
    leanVerified: 'Lean 4 · 0 sorry',
    tryModel: 'Probar modelo interactivo',
    tocLabel: 'En esta página',
    tocSummary: 'Resumen',
    tocExplore: 'Modelo interactivo',
    tocFindings: 'Resultados',
    tocFigure: 'Figura',
    tocChecked: 'Verificación',
    workingLabel: 'Preprint de trabajo, en etapa temprana.',
    workingNote: 'Este artículo todavía no pasó por nuestra auditoría ciega interna: sus resultados deben leerse como un borrador.',
  },
  pt: {
    research: 'Pesquisa',
    own: 'Pesquisa original do Stabileo',
    paperOf: 'Artigo {n} de 19',
    license: 'Preprint · CC BY 4.0',
    officialTitle: 'Artigo',
    zenodo: 'Ler o PDF e os dados no Zenodo',
    codeLean: 'Código e provas em Lean 4 no GitHub',
    code: 'Código e dados no GitHub',
    copyBibtex: 'Copiar BibTeX',
    copied: 'Copiado',
    copyFailed: 'Não foi possível copiar: selecione o BibTeX abaixo',
    bibtex: 'Ver BibTeX',
    overview: 'Panorama dos 19 artigos',
    idea: 'A ideia em poucas palavras',
    explore: 'Experimente você mesmo',
    exploreNote: 'Um esquema ao vivo montado com as fórmulas e os números auditados do artigo. Mova os controles e veja o resultado mudar.',
    findings: 'Principais resultados',
    figure: 'Uma figura do artigo',
    figureInEnglish: 'Os rótulos da figura estão em inglês, como no artigo.',
    checked: 'Como foi verificado e o que não é',
    machine: 'Verificado por máquina',
    leanLibrary: 'Biblioteca em Lean 4 no GitHub',
    numerical: 'Verificações numéricas independentes',
    scope: 'Escopo e ressalvas',
    notDesign: 'Preprint aberto (ainda sem revisão por pares). Os modelos são idealizados e separados do motor de cálculo do Stabileo.',
    previous: 'Anterior: artigo {n}',
    next: 'Próximo: artigo {n}',
    allPapers: 'Os 19 artigos',
    autoresearch: 'Autoresearch',
    leanVerified: 'Lean 4 · 0 sorry',
    tryModel: 'Testar modelo interativo',
    tocLabel: 'Nesta página',
    tocSummary: 'Resumo',
    tocExplore: 'Modelo interativo',
    tocFindings: 'Resultados',
    tocFigure: 'Figura',
    tocChecked: 'Verificação',
    workingLabel: 'Preprint de trabalho, em fase inicial.',
    workingNote: 'Este artigo ainda não passou pela nossa auditoria cega interna: seus resultados devem ser lidos como um rascunho.',
  },
};
