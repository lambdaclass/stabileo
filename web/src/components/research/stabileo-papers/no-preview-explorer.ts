import type { PaperLocale } from './types';

export const STROKES = [0.22, 0.25, 0.3, 0.34] as const;
export type Stroke = (typeof STROKES)[number];
export const PREVIEWS = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4] as const;

export const FRONTIER: Record<Stroke, readonly number[]> = {
  0.22: [1.616875, 1.506372, 1.408594, 1.321532, 1.24358, 1.173433, 1.11002, 1.052456, 1],
  0.25: [1.595885, 1.49019, 1.396289, 1.312381, 1.237011, 1.16899, 1.107337, 1.051235, 1],
  0.3: [1.562875, 1.464593, 1.376725, 1.297764, 1.226473, 1.161836, 1.103001, 1.049257, 1],
  0.34: [1.538037, 1.445213, 1.361832, 1.28658, 1.218375, 1.156315, 1.099643, 1.04772, 1],
};

export const THREE_PULSES = 1.9118793735;
export const PAIR_AT_QUARTER = 1.5958851;

export function frontier(stroke: Stroke, preview: number): number {
  const i = Math.round(preview / 0.05);
  return FRONTIER[stroke][Math.min(PREVIEWS.length - 1, Math.max(0, i))];
}

export const DELAY = { v: 0.515018, threshold: 0.011107 };
export const DELAY_POINTS = [
  { delta: 0.0111074, pair: [3.4045, 7.3509], continuum: 10.47 },
  { delta: 0.0033322, pair: [9.2233, 14.3588], continuum: 24.3508 },
  { delta: 0.0011107, pair: [29.1233, 34.2727], continuum: 64.1366 },
  { delta: 0.00055537, pair: [58.9731, 64.1261], continuum: 123.8328 },
  { delta: 0.00022215, pair: [148.5227, 153.6778], continuum: 302.9299 },
  { delta: 0.000055537, pair: [596.2707, 601.4268], continuum: 1198.4249 },
] as const;

export type Family = 'pair' | 'continuum';

export function delayEffort(family: Family, delta: number): number {
  return (DELAY.v * DELAY.v) / ((family === 'pair' ? 8 : 4) * delta);
}

export const HELD_OUT = [
  { preview: 0, low: 8.58, high: 8.65 },
  { preview: 0.1, low: 10.06, high: 10.13 },
  { preview: 0.25, low: 4.61, high: 4.66 },
  { preview: 0.5, low: 3.25, high: 3.29 },
  { preview: 1, low: 2.39, high: 2.42 },
  { preview: 2, low: 1.53, high: 1.56 },
] as const;

export type NoPreviewStrings = {
  frontierTitle: string;
  frontierLabel: string;
  stroke: string;
  preview: string;
  previewAxis: string;
  ratioAxis: string;
  pairRatio: string;
  threePulses: string;
  threeNote: string;
  delayTitle: string;
  delayLabel: string;
  family: string;
  families: Record<Family, string>;
  margin: string;
  marginAxis: string;
  effortAxis: string;
  effort: string;
  certified: string;
  delayNote: string;
  quakesTitle: string;
  quakesLabel: string;
  quakePreview: string;
  quakeRatio: string;
  quakeNote: string;
};

export const noPreviewStrings: Record<PaperLocale, NoPreviewStrings> = {
  en: {
    frontierTitle: 'Preview against no preview',
    frontierLabel: 'Competitive ratio of the best causal controller on two extreme pulses against the preview horizon, for the chosen moat half-width',
    stroke: 'Moat half-width D',
    preview: 'Preview horizon τp',
    previewAxis: 'Preview horizon τp (s)',
    ratioAxis: 'Peak force / oracle',
    pairRatio: 'Extreme-pair ratio γ₂',
    threePulses: 'Three pulses, no preview',
    threeNote: 'Exact rational certificate at D = 0.25 m: three pulses cost at least 1.9119 against 1.5959 for the extreme pair, +19.80%.',
    delayTitle: 'Late information: the 1/δ blow-up',
    delayLabel: 'Worst-case peak actuator effort against the clearance margin above the blind threshold, on logarithmic axes',
    family: 'Pulse family',
    families: { pair: 'Two extreme pulses, v²/(8δ)', continuum: 'Continuum of pulses, v²/(4δ)' },
    margin: 'Clearance margin δ',
    marginAxis: 'Clearance margin δ (m)',
    effortAxis: 'Peak effort (m/s²)',
    effort: 'Leading-order peak effort',
    certified: 'Certified values',
    delayNote: 'Isolator with a 2.5 s period, 5% damping and 0.15 s observation delay. The continuum constant v²/4 is exactly twice the two-pulse v²/8; the curves are the leading-order asymptotes, exact as δ → 0.',
    quakesTitle: '83 held-out earthquake records',
    quakesLabel: 'Median ratio of peak force to the oracle on 83 held-out records, for each supplied preview',
    quakePreview: 'Supplied preview',
    quakeRatio: 'Median force ratio',
    quakeNote: 'Numerical and conditional, not a theorem: D = 0.30 m, model-predictive control fed the exact future record; horizon and tuning change with the preview.',
  },
  es: {
    frontierTitle: 'Con anticipación y sin anticipación',
    frontierLabel: 'Cociente competitivo del mejor controlador causal ante dos pulsos extremos contra el horizonte de anticipación, para el semiancho de foso elegido',
    stroke: 'Semiancho del foso D',
    preview: 'Horizonte de anticipación τp',
    previewAxis: 'Horizonte de anticipación τp (s)',
    ratioAxis: 'Fuerza pico / oráculo',
    pairRatio: 'Cociente del par extremo γ₂',
    threePulses: 'Tres pulsos, sin anticipación',
    threeNote: 'Certificado racional exacto con D = 0,25 m: tres pulsos cuestan al menos 1,9119 contra 1,5959 del par extremo, +19,80%.',
    delayTitle: 'Información tardía: el estallido 1/δ',
    delayLabel: 'Esfuerzo pico del actuador en el peor caso contra el margen sobre el umbral ciego, en ejes logarítmicos',
    family: 'Familia de pulsos',
    families: { pair: 'Dos pulsos extremos, v²/(8δ)', continuum: 'Continuo de pulsos, v²/(4δ)' },
    margin: 'Margen libre δ',
    marginAxis: 'Margen libre δ (m)',
    effortAxis: 'Esfuerzo pico (m/s²)',
    effort: 'Esfuerzo pico de primer orden',
    certified: 'Valores certificados',
    delayNote: 'Aislador con período de 2,5 s, 5% de amortiguamiento y 0,15 s de demora en la observación. La constante del continuo, v²/4, es exactamente el doble de la de dos pulsos, v²/8; las curvas son las asíntotas de primer orden, exactas cuando δ → 0.',
    quakesTitle: '83 registros sísmicos reservados',
    quakesLabel: 'Mediana del cociente entre la fuerza pico y el oráculo en 83 registros reservados, para cada anticipación provista',
    quakePreview: 'Anticipación provista',
    quakeRatio: 'Mediana del cociente de fuerza',
    quakeNote: 'Numérico y condicional, no un teorema: D = 0,30 m, control predictivo alimentado con el registro futuro exacto; el horizonte y el ajuste cambian junto con la anticipación.',
  },
  pt: {
    frontierTitle: 'Com antecipação e sem antecipação',
    frontierLabel: 'Razão competitiva do melhor controlador causal diante de dois pulsos extremos contra o horizonte de antecipação, para a semilargura de fosso escolhida',
    stroke: 'Semilargura do fosso D',
    preview: 'Horizonte de antecipação τp',
    previewAxis: 'Horizonte de antecipação τp (s)',
    ratioAxis: 'Força de pico / oráculo',
    pairRatio: 'Razão do par extremo γ₂',
    threePulses: 'Três pulsos, sem antecipação',
    threeNote: 'Certificado racional exato com D = 0,25 m: três pulsos custam pelo menos 1,9119 contra 1,5959 do par extremo, +19,80%.',
    delayTitle: 'Informação atrasada: a explosão 1/δ',
    delayLabel: 'Esforço de pico do atuador no pior caso contra a folga acima do limiar cego, em eixos logarítmicos',
    family: 'Família de pulsos',
    families: { pair: 'Dois pulsos extremos, v²/(8δ)', continuum: 'Contínuo de pulsos, v²/(4δ)' },
    margin: 'Folga δ',
    marginAxis: 'Folga δ (m)',
    effortAxis: 'Esforço de pico (m/s²)',
    effort: 'Esforço de pico de primeira ordem',
    certified: 'Valores certificados',
    delayNote: 'Isolador com período de 2,5 s, 5% de amortecimento e 0,15 s de atraso na observação. A constante do contínuo, v²/4, é exatamente o dobro da de dois pulsos, v²/8; as curvas são as assíntotas de primeira ordem, exatas quando δ → 0.',
    quakesTitle: '83 registros sísmicos reservados',
    quakesLabel: 'Mediana da razão entre a força de pico e o oráculo em 83 registros reservados, para cada antecipação fornecida',
    quakePreview: 'Antecipação fornecida',
    quakeRatio: 'Mediana da razão de força',
    quakeNote: 'Numérico e condicional, não um teorema: D = 0,30 m, controle preditivo alimentado com o registro futuro exato; o horizonte e o ajuste mudam junto com a antecipação.',
  },
};
