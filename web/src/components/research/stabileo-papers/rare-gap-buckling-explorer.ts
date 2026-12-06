import type { PaperLocale } from './types';

export const GAP_RATE = 0.5;
export const C_MIN = 1;
export const C_MAX = 1.435359;
export const BENDING = 1;
export const PAD = 0.6;

export type Regime = 'soft' | 'strong';

export const REGIMES: Record<Regime, { alpha: number; lambda: number; mc: number }> = {
  soft: { alpha: 0.6, lambda: 0.4, mc: 1.74468 },
  strong: { alpha: 1.5, lambda: 0.5, mc: 1.731751 },
};

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleGaps(seed: number, n: number, rate = GAP_RATE): number[] {
  const random = mulberry32(seed);
  return Array.from({ length: n }, () => -Math.log(1 - random()) / rate);
}

export function endCompliance(neighbourGap: number | undefined, spread: number): number {
  return neighbourGap === undefined ? C_MIN : C_MIN + spread * (C_MAX - C_MIN) * (1 - Math.exp(-neighbourGap));
}

export function effectiveLengths(gaps: readonly number[], spread: number): number[] {
  return gaps.map((g, i) => g + BENDING * (endCompliance(gaps[i - 1], spread) + endCompliance(gaps[i + 1], spread)));
}

export function argmax(values: readonly number[]): number {
  let best = 0;
  for (let i = 1; i < values.length; i++) if (values[i] > values[best]) best = i;
  return best;
}

export const naiveGumbel = (x: number) => Math.exp(-Math.exp(-x));

export const shiftedGumbel = (x: number, mc: number) => Math.exp(-Math.exp(-x) * mc * mc);

export const gumbelShift = (mc: number) => 2 * Math.log(mc);

export const GUMBEL_MEDIAN = -Math.log(Math.log(2));

export function numberLocale(locale: PaperLocale): string {
  return locale === 'pt' ? 'pt-BR' : locale;
}

type RareGapCopy = {
  title: string;
  lead: string;
  gaps: string;
  spread: string;
  resample: string;
  beam: string;
  site: string;
  longest: string;
  same: (bay: number) => string;
  different: (site: number, longest: number) => string;
  gumbelTitle: string;
  gumbelChart: string;
  regime: string;
  regimes: Record<Regime, string>;
  naive: string;
  shifted: string;
  axisX: string;
  caveat: string;
};

export const rareGapCopy: Record<PaperLocale, RareGapCopy> = {
  en: {
    title: 'Find the buckling site yourself',
    lead: 'Random gaps between equal pads: the beam buckles in the bay with the largest effective length, the gap plus its end compliances.',
    gaps: 'Number of gaps',
    spread: 'Compliance spread',
    resample: 'Resample random gaps',
    beam: 'Beam on pads with random gaps; the buckling bay and the longest raw gap are marked',
    site: 'buckling site',
    longest: 'longest gap',
    same: (bay) => `The longest gap, bay ${bay}, is also the buckling site.`,
    different: (site, longest) => `The beam buckles in bay ${site}, not in the longest gap (bay ${longest}): wider neighbours make its ends more flexible.`,
    gumbelTitle: 'The shifted extreme-value law',
    gumbelChart: 'Cumulative distribution of the centered effective buckling length: naive Gumbel law against the compliance-shifted Gumbel law',
    regime: 'Pads',
    regimes: { soft: 'Soft pads (α = 0.6, λ = 0.4)', strong: 'Strong pads (α = 1.5, λ = 0.5)' },
    naive: 'naive longest gap',
    shifted: 'compliance-shifted',
    axisX: 'centered effective length',
    caveat: 'Illustrative compliance model: each end compliance rises from 1 to 1.435359 (the paper’s strong-pad bounds, B = 1) as the neighbouring gap widens; the paper computes it exactly with a Riccati recursion. The Gumbel curves use the paper’s values of M_C.',
  },
  es: {
    title: 'Encontrá vos el lugar donde pandea',
    lead: 'Huecos al azar entre almohadillas iguales: la viga pandea en el tramo con mayor longitud efectiva, el hueco más la flexibilidad de sus extremos.',
    gaps: 'Cantidad de huecos',
    spread: 'Rango de flexibilidad',
    resample: 'Sortear otros huecos',
    beam: 'Viga sobre almohadillas con huecos al azar; se marcan el tramo que pandea y el hueco crudo más largo',
    site: 'lugar de pandeo',
    longest: 'hueco más largo',
    same: (bay) => `El hueco más largo, el tramo ${bay}, es también donde pandea.`,
    different: (site, longest) => `La viga pandea en el tramo ${site}, no en el hueco más largo (tramo ${longest}): sus vecinos más anchos vuelven más flexibles sus extremos.`,
    gumbelTitle: 'La ley de valores extremos corrida',
    gumbelChart: 'Distribución acumulada de la longitud efectiva de pandeo centrada: ley de Gumbel ingenua contra la ley de Gumbel corrida por flexibilidad',
    regime: 'Almohadillas',
    regimes: { soft: 'Blandas (α = 0,6, λ = 0,4)', strong: 'Rígidas (α = 1,5, λ = 0,5)' },
    naive: 'hueco más largo, ingenua',
    shifted: 'corrida por flexibilidad',
    axisX: 'longitud efectiva centrada',
    caveat: 'Modelo ilustrativo de flexibilidad: cada flexibilidad de extremo sube de 1 a 1,435359 (las cotas del artículo para almohadillas rígidas, B = 1) a medida que se ensancha el hueco vecino; el artículo la calcula exactamente con una recursión de Riccati. Las curvas de Gumbel usan los valores de M_C del artículo.',
  },
  pt: {
    title: 'Encontre você o lugar da flambagem',
    lead: 'Vãos aleatórios entre sapatas iguais: a viga flamba no vão de maior comprimento efetivo, o vão mais a flexibilidade de suas extremidades.',
    gaps: 'Número de vãos',
    spread: 'Faixa de flexibilidade',
    resample: 'Sortear outros vãos',
    beam: 'Viga sobre sapatas com vãos aleatórios; o vão que flamba e o vão bruto mais longo estão marcados',
    site: 'local da flambagem',
    longest: 'vão mais longo',
    same: (bay) => `O vão mais longo, o vão ${bay}, é também onde a viga flamba.`,
    different: (site, longest) => `A viga flamba no vão ${site}, não no vão mais longo (vão ${longest}): os vizinhos mais largos deixam suas extremidades mais flexíveis.`,
    gumbelTitle: 'A lei de valores extremos deslocada',
    gumbelChart: 'Distribuição acumulada do comprimento efetivo de flambagem centrado: lei de Gumbel ingênua contra a lei de Gumbel deslocada pela flexibilidade',
    regime: 'Sapatas',
    regimes: { soft: 'Macias (α = 0,6, λ = 0,4)', strong: 'Rígidas (α = 1,5, λ = 0,5)' },
    naive: 'vão mais longo, ingênua',
    shifted: 'deslocada pela flexibilidade',
    axisX: 'comprimento efetivo centrado',
    caveat: 'Modelo ilustrativo de flexibilidade: cada flexibilidade de extremidade sobe de 1 a 1,435359 (os limites do artigo para sapatas rígidas, B = 1) à medida que o vão vizinho se alarga; o artigo a calcula exatamente com uma recursão de Riccati. As curvas de Gumbel usam os valores de M_C do artigo.',
  },
};
