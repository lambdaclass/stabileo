import type { PaperLocale } from './types';

export type TrussKind = 'kirsch' | 'strut' | 'cantilever' | 'cantileverMod' | 'cantileverSlender' | 'michell' | 'warren' | 'pratt';

export type TrussSeries = 'michell' | 'certLb' | 'exactUb' | 'naive' | 'nlp';

export type TrussBenchmark = { id: string; kind: TrussKind; bars: number; elastic: boolean } & Record<TrussSeries, number>;

const row = (id: string, kind: TrussKind, bars: number, michell: number, certLb: number, exactUb: number, naive: number, nlp: number, elastic = false): TrussBenchmark => ({ id, kind, bars, elastic, michell, certLb, exactUb, naive, nlp });

export const TRUSS_BENCHMARKS: readonly TrussBenchmark[] = [
  row('kirsch_3bar_345', 'kirsch', 3, 50.0, 50.0, 50.0, 81.57, 81.57, true),
  row('strut_buckling_1bar', 'strut', 1, 4.0, 5.058, 5.06, 5.06, 5.06),
  row('truss_3bar_cant', 'cantilever', 3, 10.0, 11.449, 11.455, 11.45, 11.45),
  row('truss_5bar_cant', 'cantilever', 5, 13.67, 17.026, 17.043, 17.04, 24.7),
  row('truss_10bar_mod', 'cantileverMod', 10, 22.0, 24.151, 24.2, 24.2, 27.75),
  row('truss_10bar_slend', 'cantileverSlender', 10, 22.0, 28.092, 28.162, 30.19, 33.57),
  row('michell_15bar', 'michell', 15, 22.5, 24.308, 24.381, 24.38, 28.35),
  row('michell_25bar', 'michell', 25, 12.5, 14.893, 14.953, 17.47, 26.29),
  row('michell_36bar', 'michell', 36, 20.0, 22.729, 22.82, 31.87, 49.43),
  row('bridge_warren_11', 'warren', 11, 25.78, 30.479, 30.541, 30.54, 30.54),
  row('bridge_pratt_17', 'pratt', 17, 31.62, 35.647, 35.736, 35.74, 45.59),
];

export const TRUSS_SERIES: readonly TrussSeries[] = ['michell', 'certLb', 'exactUb', 'naive', 'nlp'];

export const TRUSS_DEFAULT = 'michell_36bar';

export const KIRSCH = { optimum: 4, interior: 40 / 7, distance: Math.sqrt(6) };

export function ratio(bench: TrussBenchmark, series: TrussSeries): number {
  return bench[series] / bench.exactUb;
}

export function overCertified(bench: TrussBenchmark, series: TrussSeries): number {
  return (ratio(bench, series) - 1) * 100;
}

export function kirschGap(): number {
  return (KIRSCH.interior / KIRSCH.optimum - 1) * 100;
}

export function numberLocale(locale: PaperLocale): string {
  return locale === 'pt' ? 'pt-BR' : locale;
}

type TrussCopy = {
  title: string;
  lead: string;
  benchmark: string;
  bars: (n: number) => string;
  kinds: Record<TrussKind, string>;
  series: Record<TrussSeries, string>;
  chart: string;
  reference: string;
  weight: string;
  naiveHeavier: (pct: string) => string;
  naiveMatches: string;
  elasticNote: string;
  kirschTitle: string;
  kirschLead: string;
  kirschChart: string;
  whisker: string;
  interior: string;
  distance: string;
  axis: string;
  caveat: string;
};

export const trussCopy: Record<PaperLocale, TrussCopy> = {
  en: {
    title: 'Compare the certified truss with the shortcuts',
    lead: 'Pick one of the paper’s 11 benchmarks and see every weight relative to the certified feasible design.',
    benchmark: 'Benchmark',
    bars: (n) => (n === 1 ? '1 bar' : `${n} bars`),
    kinds: {
      kirsch: 'Kirsch elastic truss (3-4-5)',
      strut: 'Single buckling strut',
      cantilever: 'Cantilever',
      cantileverMod: 'Cantilever, moderate',
      cantileverSlender: 'Cantilever, slender',
      michell: 'Michell cantilever',
      warren: 'Warren bridge',
      pratt: 'Pratt bridge',
    },
    series: {
      michell: 'Michell LP (ignores buckling)',
      certLb: 'Lean-certified lower bound',
      exactUb: 'Certified feasible design',
      naive: 'Naive Michell rescale',
      nlp: 'Optimizer started inside',
    },
    chart: 'Weights of one benchmark relative to its certified feasible design',
    reference: 'certified design',
    weight: 'weight',
    naiveHeavier: (pct) => `Naive rescaling is ${pct} heavier than the certified design here.`,
    naiveMatches: 'Here naive rescaling happens to land on the certified design; buckling does not reorganize this layout.',
    elasticNote: 'This is the elastic Kirsch truss (Model Class B): there is no buckling, and the shortcuts miss a singular optimum instead.',
    kirschTitle: 'A separate effect: the detached elastic optimum',
    kirschLead: 'In elastic trusses a stress limit applies only to bars that exist. In Kirsch’s 3-bar truss this, not buckling, puts the global optimum on a thin branch where the third bar vanishes.',
    kirschChart: 'Schematic of Kirsch’s design space: the optimum on the branch where the third bar vanishes, separated from the region where all bars are present',
    whisker: 'third bar removed: W* = 4',
    interior: 'all bars present: best W = 40/7',
    distance: 'distance ≥ √6',
    axis: 'area of the third bar',
    caveat: 'Weights are those of the paper’s benchmark table, in its normalized units. The Kirsch panel is a schematic, not to scale.',
  },
  es: {
    title: 'Compará el reticulado certificado con los atajos',
    lead: 'Elegí uno de los 11 casos de prueba del artículo y mirá cada peso relativo al diseño factible certificado.',
    benchmark: 'Caso de prueba',
    bars: (n) => (n === 1 ? '1 barra' : `${n} barras`),
    kinds: {
      kirsch: 'Reticulado elástico de Kirsch (3-4-5)',
      strut: 'Puntal único que pandea',
      cantilever: 'Voladizo',
      cantileverMod: 'Voladizo moderado',
      cantileverSlender: 'Voladizo esbelto',
      michell: 'Voladizo de Michell',
      warren: 'Puente Warren',
      pratt: 'Puente Pratt',
    },
    series: {
      michell: 'PL de Michell (sin pandeo)',
      certLb: 'Cota inferior certificada en Lean',
      exactUb: 'Diseño factible certificado',
      naive: 'Michell reescalado sin más',
      nlp: 'Optimizador que arranca adentro',
    },
    chart: 'Pesos de un caso de prueba relativos a su diseño factible certificado',
    reference: 'diseño certificado',
    weight: 'peso',
    naiveHeavier: (pct) => `Acá el reescalado sin más resulta ${pct} más pesado que el diseño certificado.`,
    naiveMatches: 'Acá el reescalado sin más cae justo en el diseño certificado: el pandeo no reorganiza este trazado.',
    elasticNote: 'Este es el reticulado elástico de Kirsch (clase de modelos B): no hay pandeo, y los atajos pierden en cambio un óptimo singular.',
    kirschTitle: 'Otro efecto, aparte: el óptimo elástico separado',
    kirschLead: 'En los reticulados elásticos, un límite de tensión solo se aplica a las barras que existen. En el reticulado de 3 barras de Kirsch, eso, y no el pandeo, pone el óptimo global en una rama delgada donde la tercera barra desaparece.',
    kirschChart: 'Esquema del espacio de diseño de Kirsch: el óptimo en la rama donde la tercera barra desaparece, separado de la región donde están todas las barras',
    whisker: 'sin la tercera barra: W* = 4',
    interior: 'con todas las barras: mejor W = 40/7',
    distance: 'distancia ≥ √6',
    axis: 'área de la tercera barra',
    caveat: 'Los pesos son los de la tabla de casos de prueba del artículo, en sus unidades normalizadas. El panel de Kirsch es un esquema, no está a escala.',
  },
  pt: {
    title: 'Compare a treliça certificada com os atalhos',
    lead: 'Escolha um dos 11 casos de teste do artigo e veja cada peso em relação ao projeto viável certificado.',
    benchmark: 'Caso de teste',
    bars: (n) => (n === 1 ? '1 barra' : `${n} barras`),
    kinds: {
      kirsch: 'Treliça elástica de Kirsch (3-4-5)',
      strut: 'Escora única que flamba',
      cantilever: 'Balanço',
      cantileverMod: 'Balanço moderado',
      cantileverSlender: 'Balanço esbelto',
      michell: 'Balanço de Michell',
      warren: 'Ponte Warren',
      pratt: 'Ponte Pratt',
    },
    series: {
      michell: 'PL de Michell (sem flambagem)',
      certLb: 'Limite inferior certificado em Lean',
      exactUb: 'Projeto viável certificado',
      naive: 'Michell simplesmente reescalonado',
      nlp: 'Otimizador que parte de dentro',
    },
    chart: 'Pesos de um caso de teste em relação ao seu projeto viável certificado',
    reference: 'projeto certificado',
    weight: 'peso',
    naiveHeavier: (pct) => `Aqui o reescalonamento simples fica ${pct} mais pesado que o projeto certificado.`,
    naiveMatches: 'Aqui o reescalonamento simples cai exatamente no projeto certificado: a flambagem não reorganiza este traçado.',
    elasticNote: 'Esta é a treliça elástica de Kirsch (classe de modelos B): não há flambagem, e os atalhos perdem em vez disso um ótimo singular.',
    kirschTitle: 'Outro efeito, à parte: o ótimo elástico separado',
    kirschLead: 'Em treliças elásticas, um limite de tensão só vale para as barras que existem. Na treliça de 3 barras de Kirsch, isso, e não a flambagem, coloca o ótimo global num ramo fino em que a terceira barra desaparece.',
    kirschChart: 'Esquema do espaço de projeto de Kirsch: o ótimo no ramo em que a terceira barra desaparece, separado da região com todas as barras',
    whisker: 'sem a terceira barra: W* = 4',
    interior: 'com todas as barras: melhor W = 40/7',
    distance: 'distância ≥ √6',
    axis: 'área da terceira barra',
    caveat: 'Os pesos são os da tabela de casos de teste do artigo, em suas unidades normalizadas. O painel de Kirsch é um esquema, fora de escala.',
  },
};
