import type { PaperLocale } from './types';

export function detuning(periodRatio: number, damping: number): number {
  return (periodRatio - 1) / (damping * (periodRatio + 1));
}

export function worstSeparation(delta: number, rho: number): number {
  const big = 1;
  const small = rho;
  if (4 * delta * delta * small * small <= big * big - small * small) return 2 * delta * small;
  const inner = 4 * big * big * small * small - (big * big - small * small) ** 2 / (delta * delta);
  return (delta / Math.sqrt(1 + delta * delta)) * Math.sqrt(big * big + small * small + Math.sqrt(Math.max(0, inner)));
}

export function midpointTone(delta: number): number {
  return (2 * delta) / (1 + delta * delta);
}

export function srssCrossing(rho: number): number {
  return (1 + rho * rho) / (2 * rho);
}

export function separationReadout(periodRatio: number, damping: number, rho: number) {
  const delta = detuning(periodRatio, damping);
  const worst = worstSeparation(delta, rho);
  const srss = Math.sqrt(1 + rho * rho);
  const abs = 1 + rho;
  return { delta, worst, srss, abs, crossing: srssCrossing(rho), overSrss: worst / srss, overAbs: worst / abs, exceeds: worst > srss + 1e-12 };
}

export type SeparationStrings = {
  label: string;
  periodRatio: string;
  damping: string;
  rho: string;
  xAxis: string;
  yAxis: string;
  worst: string;
  srss: string;
  abs: string;
  ec8: string;
  tone: string;
  crossing: string;
  delta: string;
  worstValue: string;
  overSrss: string;
  overAbs: string;
  below: string;
  above: string;
  equal: string;
  note: string;
};

export const separationStrings: Record<PaperLocale, SeparationStrings> = {
  en: {
    label: 'Worst peak separation of two buildings under a common response spectrum against their detuning, compared with the SRSS and ABS code rules',
    periodRatio: 'Period ratio T₂/T₁',
    damping: 'Damping ratio ζ',
    rho: 'Spectral displacement ratio d₋/d₊',
    xAxis: 'Detuning δ = |T₁ − T₂|/(ζ(T₁ + T₂))',
    yAxis: 'Peak separation / d₊',
    worst: 'Exact worst case, two oscillators M₂(δ)',
    srss: 'SRSS (ASCE 7-22 §12.12.2)',
    abs: 'ABS, sum of displacements',
    ec8: 'EN 1998-1 §4.4.2.7, 0.7 × SRSS',
    tone: 'Midpoint tone, a lower bound',
    crossing: 'SRSS crossover',
    delta: 'Detuning δ',
    worstValue: 'Worst separation M₂',
    overSrss: 'Against SRSS',
    overAbs: 'Against ABS',
    below: 'SRSS still covers the worst case',
    above: 'The worst case exceeds SRSS',
    equal: 'Equal spectral displacements: M₂ = 2δ/√(1 + δ²) = √2 × DDC, and SRSS is crossed exactly at δ = 1.',
    note: 'Light-damping limit of two linear oscillators whose response spectra share one bound; displacements are in units of the larger spectral displacement d₊. The full-spectrum crossover for equal ordinates is certified between δ = 1.20 and 1.24.',
  },
  es: {
    label: 'Peor separación pico de dos edificios bajo un espectro de respuesta común contra su desintonía, comparada con las reglas SRSS y ABS de los reglamentos',
    periodRatio: 'Cociente de períodos T₂/T₁',
    damping: 'Razón de amortiguamiento ζ',
    rho: 'Cociente de desplazamientos espectrales d₋/d₊',
    xAxis: 'Desintonía δ = |T₁ − T₂|/(ζ(T₁ + T₂))',
    yAxis: 'Separación pico / d₊',
    worst: 'Peor caso exacto, dos osciladores M₂(δ)',
    srss: 'SRSS (ASCE 7-22 §12.12.2)',
    abs: 'ABS, suma de desplazamientos',
    ec8: 'EN 1998-1 §4.4.2.7, 0,7 × SRSS',
    tone: 'Tono del punto medio, una cota inferior',
    crossing: 'Cruce con SRSS',
    delta: 'Desintonía δ',
    worstValue: 'Peor separación M₂',
    overSrss: 'Respecto de SRSS',
    overAbs: 'Respecto de ABS',
    below: 'SRSS todavía cubre el peor caso',
    above: 'El peor caso supera a SRSS',
    equal: 'Desplazamientos espectrales iguales: M₂ = 2δ/√(1 + δ²) = √2 × DDC, y SRSS se cruza exactamente en δ = 1.',
    note: 'Límite de amortiguamiento bajo de dos osciladores lineales cuyos espectros de respuesta comparten una misma cota; los desplazamientos están en unidades del mayor desplazamiento espectral d₊. Con ordenadas iguales, el cruce con el espectro completo está certificado entre δ = 1,20 y 1,24.',
  },
  pt: {
    label: 'Pior separação de pico de dois edifícios sob um espectro de resposta comum contra sua dessintonia, comparada com as regras SRSS e ABS das normas',
    periodRatio: 'Razão de períodos T₂/T₁',
    damping: 'Razão de amortecimento ζ',
    rho: 'Razão de deslocamentos espectrais d₋/d₊',
    xAxis: 'Dessintonia δ = |T₁ − T₂|/(ζ(T₁ + T₂))',
    yAxis: 'Separação de pico / d₊',
    worst: 'Pior caso exato, dois osciladores M₂(δ)',
    srss: 'SRSS (ASCE 7-22 §12.12.2)',
    abs: 'ABS, soma dos deslocamentos',
    ec8: 'EN 1998-1 §4.4.2.7, 0,7 × SRSS',
    tone: 'Tom do ponto médio, um limite inferior',
    crossing: 'Cruzamento com SRSS',
    delta: 'Dessintonia δ',
    worstValue: 'Pior separação M₂',
    overSrss: 'Em relação à SRSS',
    overAbs: 'Em relação à ABS',
    below: 'A SRSS ainda cobre o pior caso',
    above: 'O pior caso supera a SRSS',
    equal: 'Deslocamentos espectrais iguais: M₂ = 2δ/√(1 + δ²) = √2 × DDC, e a SRSS é cruzada exatamente em δ = 1.',
    note: 'Limite de amortecimento leve de dois osciladores lineares cujos espectros de resposta compartilham um mesmo limite; os deslocamentos estão em unidades do maior deslocamento espectral d₊. Com ordenadas iguais, o cruzamento com o espectro completo é certificado entre δ = 1,20 e 1,24.',
  },
};
