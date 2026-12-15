import type { PaperLocale } from './types';

export const ROCKING_BRACKETS = [
  { r: 0.6, low: 1.86472, high: 1.90764 },
  { r: 0.7, low: 1.52008, high: 1.60813 },
  { r: 0.75, low: 1.29439, high: 1.39123 },
  { r: 0.8, low: 1.04629, high: 1.14196 },
  { r: 0.85, low: 0.78497, high: 0.87242 },
  { r: 0.9, low: 0.51896, high: 0.58343 },
  { r: 0.95, low: 0.25499, high: 0.28416 },
] as const;

export function witnessBound(r: number): number {
  return r <= 0.5 ? 2 : 2 - (15 / 98) * (2 * r - 1) ** 2;
}

export function linearFloor(r: number): number {
  const k = r >= Math.SQRT2 - 1 ? (8 * (1 - r)) / (1 + r * r) : (4 * (Math.SQRT2 - 1)) / r;
  return k <= 4 ? k - (k * k) / 8 : 2;
}

function impactCost(r: number, L: number): number {
  const sh = Math.sinh(L);
  const ch = Math.cosh(L);
  const A = (ch * ch) / (sh * ch + L);
  const B = (sh * sh) / (sh * ch - L);
  const t = Math.tanh(L);
  const y = Math.min(1 / r, Math.max(0, (2 * A * t + 2 * r) / (A + B + 2 * r * r)));
  return A * (y - 2 * t) ** 2 + B * y * y + 2 * (1 - r * y) ** 2;
}

export function singleImpact(r: number): number {
  let best = 2;
  for (let i = 1; i <= 400; i++) best = Math.min(best, impactCost(r, 0.02 + i * 0.015));
  let lo = 0.02;
  let hi = 6.02;
  for (let i = 0; i < 80; i++) {
    const a = lo + (hi - lo) / 3;
    const b = hi - (hi - lo) / 3;
    if (impactCost(r, a) <= impactCost(r, b)) hi = b;
    else lo = a;
  }
  return Math.min(best, impactCost(r, (lo + hi) / 2));
}

export function nearestBracket(r: number) {
  return ROCKING_BRACKETS.reduce((a, b) => (Math.abs(b.r - r) < Math.abs(a.r - r) ? b : a));
}

export function rockingReadout(r: number) {
  return { overturning: r <= 0.5, witness: witnessBound(r), floor: linearFloor(r), impact: r <= 0.5 ? 2 : singleImpact(r), bracket: r > 0.5 ? nearestBracket(r) : null };
}

export type RockingStrings = {
  label: string;
  restitution: string;
  presets: string;
  xAxis: string;
  yAxis: string;
  flat: string;
  bracket: string;
  impact: string;
  floor: string;
  monotone: string;
  breaks: string;
  exact: string;
  witness: string;
  computed: string;
  certified: string;
  proved: string;
  note: string;
};

export const rockingStrings: Record<PaperLocale, RockingStrings> = {
  en: {
    label: 'Minimum dimensionless Arias energy needed to overturn a rocking block against the coefficient of restitution r',
    restitution: 'Coefficient of restitution r',
    presets: 'Jump to',
    xAxis: 'Coefficient of restitution r',
    yAxis: 'Minimum Arias energy ℰ*',
    flat: 'Exactly 2 (proved, r ≤ 1/2)',
    bracket: 'Certified bracket for r > 1/2',
    impact: 'Best single impact (computed)',
    floor: 'Proved linear floor',
    monotone: 'Overturning without impacts is optimal: ℰ* = 2',
    breaks: 'An impact makes overturning cheaper: ℰ* < 2',
    exact: 'Minimum Arias energy ℰ*',
    witness: 'Proved single-impact bound 2 − (15/98)(2r − 1)²',
    computed: 'Best single impact, computed',
    certified: 'Certified bracket at r =',
    proved: 'Proved floor',
    note: 'ℰ is the Arias intensity in units of πgα²/(2p), for a slender rigid block. For r > 1/2 the exact value is not known; it lies inside the certified bracket.',
  },
  es: {
    label: 'Energía de Arias adimensional mínima para volcar un bloque que cabecea, contra el coeficiente de restitución r',
    restitution: 'Coeficiente de restitución r',
    presets: 'Ir a',
    xAxis: 'Coeficiente de restitución r',
    yAxis: 'Energía de Arias mínima ℰ*',
    flat: 'Exactamente 2 (demostrado, r ≤ 1/2)',
    bracket: 'Intervalo certificado para r > 1/2',
    impact: 'Mejor impacto único (calculado)',
    floor: 'Piso lineal demostrado',
    monotone: 'Volcar sin impactos es óptimo: ℰ* = 2',
    breaks: 'Un impacto abarata el vuelco: ℰ* < 2',
    exact: 'Energía de Arias mínima ℰ*',
    witness: 'Cota demostrada con un impacto 2 − (15/98)(2r − 1)²',
    computed: 'Mejor impacto único, calculado',
    certified: 'Intervalo certificado en r =',
    proved: 'Piso demostrado',
    note: 'ℰ es la intensidad de Arias en unidades de πgα²/(2p), para un bloque rígido esbelto. Para r > 1/2 el valor exacto no se conoce; está dentro del intervalo certificado.',
  },
  pt: {
    label: 'Energia de Arias adimensional mínima para tombar um bloco em balanço, contra o coeficiente de restituição r',
    restitution: 'Coeficiente de restituição r',
    presets: 'Ir para',
    xAxis: 'Coeficiente de restituição r',
    yAxis: 'Energia de Arias mínima ℰ*',
    flat: 'Exatamente 2 (provado, r ≤ 1/2)',
    bracket: 'Intervalo certificado para r > 1/2',
    impact: 'Melhor impacto único (calculado)',
    floor: 'Piso linear provado',
    monotone: 'Tombar sem impactos é ótimo: ℰ* = 2',
    breaks: 'Um impacto barateia o tombamento: ℰ* < 2',
    exact: 'Energia de Arias mínima ℰ*',
    witness: 'Limite provado com um impacto 2 − (15/98)(2r − 1)²',
    computed: 'Melhor impacto único, calculado',
    certified: 'Intervalo certificado em r =',
    proved: 'Piso provado',
    note: 'ℰ é a intensidade de Arias em unidades de πgα²/(2p), para um bloco rígido esbelto. Para r > 1/2 o valor exato não é conhecido; ele fica dentro do intervalo certificado.',
  },
};
