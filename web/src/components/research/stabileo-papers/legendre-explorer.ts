import type { PaperLocale } from './types';

export type LegendreDesign = 'elf' | 'iso' | 'upper';
export type LegendreHeight = 4 | 8 | 12 | 20;

export const LEGENDRE_DESIGNS: readonly LegendreDesign[] = ['elf', 'iso', 'upper'];
export const LEGENDRE_HEIGHTS: readonly LegendreHeight[] = [4, 8, 12, 20];
export const RECORDS = 149;

type Result = { storyHist: readonly number[]; steel: number; intensity: number };

export const LEGENDRE_RESULTS: Record<LegendreHeight, Record<LegendreDesign, Result>> = {
  4: {
    elf: { storyHist: [104, 0, 0, 45], steel: 19.67, intensity: 0 },
    iso: { storyHist: [136, 1, 0, 12], steel: 1.8, intensity: 10.0 },
    upper: { storyHist: [136, 1, 0, 12], steel: 1.8, intensity: 10.0 },
  },
  8: {
    elf: { storyHist: [39, 0, 0, 1, 0, 1, 0, 108], steel: 44.84, intensity: 0 },
    iso: { storyHist: [142, 2, 0, 0, 1, 4, 0, 0], steel: -1.3, intensity: 24.4 },
    upper: { storyHist: [128, 4, 3, 3, 7, 0, 4, 0], steel: 4.8, intensity: 48.1 },
  },
  12: {
    elf: { storyHist: [52, 0, 11, 4, 0, 0, 1, 0, 0, 0, 25, 56], steel: 73.37, intensity: 0 },
    iso: { storyHist: [139, 7, 0, 0, 0, 0, 1, 0, 2, 0, 0, 0], steel: 0.8, intensity: 3.6 },
    upper: { storyHist: [97, 0, 44, 1, 0, 0, 0, 0, 4, 2, 1, 0], steel: 3.3, intensity: 18.6 },
  },
  20: {
    elf: { storyHist: [29, 13, 0, 2, 1, 1, 1, 0, 0, 0, 0, 0, 0, 2, 1, 0, 0, 2, 40, 57], steel: 133.9, intensity: 0 },
    iso: { storyHist: [94, 30, 15, 4, 1, 0, 0, 0, 0, 0, 0, 0, 2, 1, 0, 2, 0, 0, 0, 0], steel: 0.4, intensity: 27.6 },
    upper: { storyHist: [94, 15, 12, 6, 1, 2, 2, 0, 0, 0, 0, 0, 1, 1, 0, 14, 0, 0, 1, 0], steel: 3.8, intensity: 38.7 },
  },
};

export const LEVERAGE: readonly ((z: number) => number)[] = [() => 1, (z) => Math.abs(1 - 5 * z * z), (z) => Math.abs(21 * z ** 4 - 14 * z * z + 1)];

export function legendreReadout(height: LegendreHeight, design: LegendreDesign) {
  const r = LEGENDRE_RESULTS[height][design];
  const upper = r.storyHist.slice(height / 2).reduce((a, b) => a + b, 0);
  return { ...r, top: r.storyHist[height - 1], upperShare: (upper / RECORDS) * 100 };
}

export type LegendreStrings = {
  designs: Record<LegendreDesign, string>;
  design: string;
  height: string;
  stories: string;
  leverageLabel: string;
  leverageAxis: string;
  heightAxis: string;
  modes: readonly string[];
  collapseLabel: string;
  collapseAxis: string;
  storyAxis: string;
  top: string;
  upperShare: string;
  steel: string;
  intensity: string;
  baseline: string;
  same: string;
  note: string;
};

export const legendreStrings: Record<PaperLocale, LegendreStrings> = {
  en: {
    designs: { elf: 'ASCE 7-22 ELF', iso: 'Legendre Ω (iso)', upper: 'Legendre Ω (upper)' },
    design: 'Design profile',
    height: 'Frame height',
    stories: 'stories',
    leverageLabel: 'Story-shear leverage of the first three modes against height: mode 1 stays at 1, mode 2 reaches 4 at the roof and mode 3 reaches 8',
    leverageAxis: 'Shear relative to mode 1, base = 1',
    heightAxis: 'Height z/H',
    modes: ['Mode 1: 1×', 'Mode 2 (P₃): 4×', 'Mode 3 (P₅): 8×'],
    collapseLabel: 'Number of the 149 earthquake records whose collapse is governed by each story',
    collapseAxis: 'Records of 149',
    storyAxis: 'Story',
    top: 'Collapses at the top story',
    upperShare: 'Collapses in the upper half',
    steel: 'Steel',
    intensity: 'Collapse intensity',
    baseline: 'baseline',
    same: 'At 4 stories Ω (iso) and Ω (upper) give the same discrete design.',
    note: 'Steel moment frames with modal damping, 149 recorded ground motions. Collapse intensity is the geometric-mean Sa at the fixed base-design period, against ELF.',
  },
  es: {
    designs: { elf: 'ASCE 7-22 ELF', iso: 'Legendre Ω (iso)', upper: 'Legendre Ω (upper)' },
    design: 'Perfil de diseño',
    height: 'Altura del pórtico',
    stories: 'pisos',
    leverageLabel: 'Palanca del corte de piso de los tres primeros modos según la altura: el modo 1 se queda en 1, el modo 2 llega a 4 en la azotea y el modo 3 llega a 8',
    leverageAxis: 'Corte relativo al modo 1, base = 1',
    heightAxis: 'Altura z/H',
    modes: ['Modo 1: 1×', 'Modo 2 (P₃): 4×', 'Modo 3 (P₅): 8×'],
    collapseLabel: 'Cantidad de los 149 registros sísmicos cuyo colapso gobierna cada piso',
    collapseAxis: 'Registros de 149',
    storyAxis: 'Piso',
    top: 'Colapsos en el último piso',
    upperShare: 'Colapsos en la mitad superior',
    steel: 'Acero',
    intensity: 'Intensidad de colapso',
    baseline: 'referencia',
    same: 'Con 4 pisos, Ω (iso) y Ω (upper) dan el mismo diseño discreto.',
    note: 'Pórticos de acero resistentes a momento con amortiguamiento modal, 149 movimientos sísmicos registrados. La intensidad de colapso es el Sa de media geométrica en el período fijo del diseño base, respecto de ELF.',
  },
  pt: {
    designs: { elf: 'ASCE 7-22 ELF', iso: 'Legendre Ω (iso)', upper: 'Legendre Ω (upper)' },
    design: 'Perfil de projeto',
    height: 'Altura do pórtico',
    stories: 'andares',
    leverageLabel: 'Alavanca do cortante de andar dos três primeiros modos ao longo da altura: o modo 1 fica em 1, o modo 2 chega a 4 na cobertura e o modo 3 chega a 8',
    leverageAxis: 'Cortante relativo ao modo 1, base = 1',
    heightAxis: 'Altura z/H',
    modes: ['Modo 1: 1×', 'Modo 2 (P₃): 4×', 'Modo 3 (P₅): 8×'],
    collapseLabel: 'Quantidade dos 149 registros sísmicos cujo colapso é governado por cada andar',
    collapseAxis: 'Registros de 149',
    storyAxis: 'Andar',
    top: 'Colapsos no último andar',
    upperShare: 'Colapsos na metade superior',
    steel: 'Aço',
    intensity: 'Intensidade de colapso',
    baseline: 'referência',
    same: 'Com 4 andares, Ω (iso) e Ω (upper) dão o mesmo projeto discreto.',
    note: 'Pórticos de aço resistentes a momento com amortecimento modal, 149 movimentos sísmicos registrados. A intensidade de colapso é o Sa de média geométrica no período fixo do projeto base, em relação ao ELF.',
  },
};
