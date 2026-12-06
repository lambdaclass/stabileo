import type { PaperLocale } from './types';

export const NUMBER_LOCALE: Record<PaperLocale, string> = { en: 'en', es: 'es', pt: 'pt-BR' };

export type Bound = '≤' | '≈';

export type FicheraLevel = {
  level: string;
  subTets: number;
  dofs: number;
  primal: number;
  primalBound: Bound;
  midpoint: number;
  midpointBound: Bound;
  check: number;
};

export const FICHERA: readonly FicheraLevel[] = [
  { level: 'L0', subTets: 168, dofs: 981, primal: 51.39, primalBound: '≤', midpoint: 25.69, midpointBound: '≈', check: 0.124 },
  { level: 'L2', subTets: 320, dofs: 1752, primal: 34.34, primalBound: '≈', midpoint: 17.17, midpointBound: '≈', check: 0.21 },
  { level: 'L4', subTets: 752, dofs: 3930, primal: 25.39, primalBound: '≈', midpoint: 12.69, midpointBound: '≈', check: 0.463 },
  { level: 'L5', subTets: 1048, dofs: 5484, primal: 21.38, primalBound: '≤', midpoint: 10.69, midpointBound: '≤', check: 0.63 },
];

export type ScalingRow = { subTets: number; dofs: number; check: number; primal: number; midpoint: number };

export const CANTILEVER: readonly ScalingRow[] = [
  { subTets: 384, dofs: 2115, check: 0.288, primal: 45.42, midpoint: 22.71 },
  { subTets: 1296, dofs: 6771, check: 0.95, primal: 30.99, midpoint: 15.5 },
  { subTets: 3072, dofs: 15651, check: 2.174, primal: 24.37, midpoint: 12.19 },
  { subTets: 10368, dofs: 51555, check: 7.181, primal: 17.97, midpoint: 8.99 },
  { subTets: 50400, dofs: 245889, check: 33.93, primal: 12.1, midpoint: 6.05 },
];

export const GAUGE_MAX = 60;

export const SCALE = { w: 560, h: 220, left: 56, right: 18, top: 14, bottom: 42, logXMin: 2.5, logXMax: 4.8, logYMin: -0.7, logYMax: 1.6 } as const;

export function scaleX(subTets: number): number {
  const t = (Math.log10(subTets) - SCALE.logXMin) / (SCALE.logXMax - SCALE.logXMin);
  return SCALE.left + t * (SCALE.w - SCALE.left - SCALE.right);
}

export function scaleY(seconds: number): number {
  const t = (Math.log10(seconds) - SCALE.logYMin) / (SCALE.logYMax - SCALE.logYMin);
  return SCALE.h - SCALE.bottom - t * (SCALE.h - SCALE.top - SCALE.bottom);
}

export function scalingPath(rows: readonly ScalingRow[] = CANTILEVER): string {
  return rows.map((r, i) => `${i ? 'L' : 'M'}${scaleX(r.subTets).toFixed(2)} ${scaleY(r.check).toFixed(2)}`).join(' ');
}

export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
}

export type PragerCopy = {
  title: string;
  lead: string;
  fichera: string;
  ficheraSlider: string;
  subTets: string;
  dofs: string;
  primal: string;
  midpoint: string;
  check: string;
  boundNote: string;
  ficheraAria: string;
  ficheraStatus: string;
  scaling: string;
  scalingSlider: string;
  scalingAria: string;
  scalingStatus: string;
  axisSubTets: string;
  axisCheck: string;
  pipeline: string;
  pipelineAria: string;
  solver: [string, string];
  exact: [string, string];
  checker: [string, string];
  accept: [string, string];
  reject: [string, string];
  caveat: string;
};

export const PRAGER_COPY: Record<PaperLocale, PragerCopy> = {
  en: {
    title: 'Watch the certified bound shrink',
    lead: 'Step through the paper’s audited runs: adaptive refinement on the Fichera corner, then a cantilever scaled up to 50,400 sub-tetrahedra.',
    fichera: 'Fichera corner, adaptive refinement',
    ficheraSlider: 'Refinement level',
    subTets: 'Sub-tetrahedra',
    dofs: 'Degrees of freedom',
    primal: 'Certified relative error bound',
    midpoint: 'Midpoint error bound',
    check: 'Lean check',
    boundNote: '≤ marks a literal upward-rounded bound; ≈ marks the paper’s two-decimal reading of the certified bound.',
    ficheraAria: 'Bars comparing the certified relative error bound and the midpoint bound at the selected refinement level.',
    ficheraStatus: 'Level {level}: {subTets} sub-tetrahedra, certified error bound {bound} {primal}%, checked in {check} s.',
    scaling: 'Clamped cantilever, scaling the mesh',
    scalingSlider: 'Mesh size',
    scalingAria: 'Log-log plot of Lean check time against the number of sub-tetrahedra, with the selected mesh highlighted.',
    scalingStatus: '{subTets} sub-tetrahedra ({dofs} degrees of freedom) checked in {check} s; certified error bound ≈ {primal}%.',
    axisSubTets: 'Sub-tetrahedra (log scale)',
    axisCheck: 'Check time, s',
    pipeline: 'Who has to be trusted',
    pipelineAria: 'Pipeline: an untrusted floating-point solver, then exact rational Alfeld stresses with zero residuals, then a Lean 4 checker proved sound, which accepts or rejects.',
    solver: ['Untrusted solver', 'floating point'],
    exact: ['Exact ℚ Alfeld stress', 'every residual = 0'],
    checker: ['Lean 4 checker', 'proved sound'],
    accept: ['Accept', 'guaranteed bound'],
    reject: ['Reject', 'no claim'],
    caveat: 'Numbers are copied from the paper’s tables; the explorer runs no solver. The bounds hold under the paper’s continuum hypotheses (external polyhedral realization, Korn/Sobolev lifting).',
  },
  es: {
    title: 'Mirá cómo se achica la cota certificada',
    lead: 'Recorré las corridas auditadas del artículo: refinamiento adaptativo en la esquina de Fichera y una ménsula escalada hasta 50.400 subtetraedros.',
    fichera: 'Esquina de Fichera, refinamiento adaptativo',
    ficheraSlider: 'Nivel de refinamiento',
    subTets: 'Subtetraedros',
    dofs: 'Grados de libertad',
    primal: 'Cota certificada de error relativo',
    midpoint: 'Cota de error del punto medio',
    check: 'Verificación en Lean',
    boundNote: '≤ indica una cota literal redondeada hacia arriba; ≈ indica la lectura con dos decimales que da el artículo de la cota certificada.',
    ficheraAria: 'Barras que comparan la cota certificada de error relativo y la cota del punto medio en el nivel de refinamiento elegido.',
    ficheraStatus: 'Nivel {level}: {subTets} subtetraedros, cota certificada de error {bound} {primal}%, verificada en {check} s.',
    scaling: 'Ménsula empotrada, escalando la malla',
    scalingSlider: 'Tamaño de la malla',
    scalingAria: 'Gráfico log-log del tiempo de verificación en Lean contra la cantidad de subtetraedros, con la malla elegida resaltada.',
    scalingStatus: '{subTets} subtetraedros ({dofs} grados de libertad) verificados en {check} s; cota certificada de error ≈ {primal}%.',
    axisSubTets: 'Subtetraedros (escala logarítmica)',
    axisCheck: 'Tiempo de verificación, s',
    pipeline: 'En quién hay que confiar',
    pipelineAria: 'Proceso: un solver de punto flotante no confiable, después tensiones de Alfeld racionales exactas con residuos nulos, después un verificador de Lean 4 demostrado correcto, que acepta o rechaza.',
    solver: ['Solver no confiable', 'punto flotante'],
    exact: ['Tensión Alfeld en ℚ', 'cada residuo = 0'],
    checker: ['Verificador en Lean 4', 'demostrado correcto'],
    accept: ['Acepta', 'cota garantizada'],
    reject: ['Rechaza', 'sin afirmación'],
    caveat: 'Los números se copian de las tablas del artículo; el explorador no corre ningún solver. Las cotas valen bajo las hipótesis del continuo del artículo (realización poliédrica externa, levantamiento de Korn/Sobolev).',
  },
  pt: {
    title: 'Veja o limite certificado encolher',
    lead: 'Percorra as execuções auditadas do artigo: refinamento adaptativo no canto de Fichera e uma viga em balanço escalada até 50.400 subtetraedros.',
    fichera: 'Canto de Fichera, refinamento adaptativo',
    ficheraSlider: 'Nível de refinamento',
    subTets: 'Subtetraedros',
    dofs: 'Graus de liberdade',
    primal: 'Limite certificado de erro relativo',
    midpoint: 'Limite de erro do ponto médio',
    check: 'Verificação em Lean',
    boundNote: '≤ indica um limite literal arredondado para cima; ≈ indica a leitura com duas casas decimais que o artigo dá do limite certificado.',
    ficheraAria: 'Barras que comparam o limite certificado de erro relativo e o limite do ponto médio no nível de refinamento escolhido.',
    ficheraStatus: 'Nível {level}: {subTets} subtetraedros, limite certificado de erro {bound} {primal}%, verificado em {check} s.',
    scaling: 'Viga em balanço engastada, escalando a malha',
    scalingSlider: 'Tamanho da malha',
    scalingAria: 'Gráfico log-log do tempo de verificação em Lean contra o número de subtetraedros, com a malha escolhida destacada.',
    scalingStatus: '{subTets} subtetraedros ({dofs} graus de liberdade) verificados em {check} s; limite certificado de erro ≈ {primal}%.',
    axisSubTets: 'Subtetraedros (escala logarítmica)',
    axisCheck: 'Tempo de verificação, s',
    pipeline: 'Em quem é preciso confiar',
    pipelineAria: 'Processo: um solver de ponto flutuante não confiável, depois tensões de Alfeld racionais exatas com resíduos nulos, depois um verificador em Lean 4 provado correto, que aceita ou rejeita.',
    solver: ['Solver não confiável', 'ponto flutuante'],
    exact: ['Tensão Alfeld em ℚ', 'cada resíduo = 0'],
    checker: ['Verificador em Lean 4', 'provado correto'],
    accept: ['Aceita', 'limite garantido'],
    reject: ['Rejeita', 'sem afirmação'],
    caveat: 'Os números são copiados das tabelas do artigo; o explorador não executa nenhum solver. Os limites valem sob as hipóteses do contínuo do artigo (realização poliédrica externa, levantamento de Korn/Sobolev).',
  },
};
