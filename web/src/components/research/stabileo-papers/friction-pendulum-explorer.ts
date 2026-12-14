import type { PaperLocale } from './types';

export const MU_STAR = 0.3731513993546;
export const MU_THRESHOLDS = [0.3731513993546, 0.2105576619508, 0.1475305022322, 0.1137108926358, 0.0925551757119, 0.0780556563533, 0.0674923028171, 0.0594515202529, 0.0531250147372, 0.0480168319495] as const;
const T_STICK = 1.895494267033981;

function bisect(f: (t: number) => number, lo: number, hi: number): number {
  for (let i = 0; i < 70; i++) {
    const mid = (lo + hi) / 2;
    if (f(lo) * f(mid) <= 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

export function monotonePush(mu: number): number {
  const target = mu / (1 + mu);
  const T = bisect((t) => Math.sin(t) / t - target, 1e-9, Math.PI - 1e-12);
  return (2 * (1 + mu) * (1 + mu - mu * Math.cos(T))) / T;
}

const PUSH_AT_ONE = monotonePush(1);
const phi = (K: number, T: number) => (K * Math.PI + T) / Math.sin(T) - (2 * K + 1);
const psi = (K: number, T: number) => (2 * (K * Math.PI + T - Math.sin(T) * Math.cos(T))) / Math.sin(T) ** 2;

export function branch(K: number, mu: number): number {
  if (K === 0) return monotonePush(mu);
  if (mu <= 1 / phi(K, T_STICK)) {
    const T = bisect((t) => phi(K, t) - 1 / mu, T_STICK, Math.PI - 1e-12);
    return mu * mu * psi(K, T);
  }
  return mu * mu * PUSH_AT_ONE + (2 / (Math.PI * K)) * (1 - mu + 2 * K * mu) ** 2;
}

export function minimumEnergy(mu: number): { energy: number; reversals: number } {
  let best = { energy: Infinity, reversals: 0 };
  const top = Math.ceil(1 / (2 * mu)) + 3;
  for (let K = 0; K <= top; K++) {
    const energy = branch(K, mu);
    if (energy < best.energy) best = { energy, reversals: K };
  }
  return best;
}

export function denHartog(mu: number): number {
  return (8 * mu) / Math.PI;
}

export function frictionReadout(mu: number) {
  const monotone = mu >= MU_STAR - 1e-9;
  const { energy, reversals } = monotone ? { energy: monotonePush(mu), reversals: 0 } : minimumEnergy(mu);
  return { energy, reversals, push: monotonePush(mu), denHartog: denHartog(mu), ratio: energy / denHartog(mu), monotone };
}

export type FrictionStrings = {
  label: string;
  friction: string;
  presets: string;
  xAxis: string;
  yAxis: string;
  exact: string;
  push: string;
  weak: string;
  denHartog: string;
  thresholds: string;
  monotone: string;
  cascade: string;
  energy: string;
  reversals: string;
  dh: string;
  ratio: string;
  note: string;
};

export const frictionStrings: Record<PaperLocale, FrictionStrings> = {
  en: {
    label: 'Minimum Arias energy divided by friction, against the dimensionless friction of a friction-pendulum isolator, with Den Hartog’s equivalent-linear value',
    friction: 'Dimensionless friction μ',
    presets: 'Jump to',
    xAxis: 'Dimensionless friction μ',
    yAxis: 'ℰ*/μ',
    exact: 'Exact minimum ℰ*(μ)',
    push: 'One monotone push, no reversals',
    weak: 'Weak-friction limit 16/π',
    denHartog: 'Den Hartog 8/π',
    thresholds: 'A new reversal enters',
    monotone: 'Monotone pushing is optimal (μ ≥ 0.37315)',
    cascade: 'Cascade of reversals (μ < 0.37315)',
    energy: 'Minimum Arias energy ℰ*',
    reversals: 'Reversals in the optimal input',
    dh: 'Den Hartog, 8μ/π',
    ratio: 'Exact against Den Hartog',
    note: 'ℰ is the Arias intensity in units of 2R√R/(π·√g·D²). As μ → 0 the exact minimum tends to 16μ/π, twice Den Hartog’s equivalent-linear 8μ/π.',
  },
  es: {
    label: 'Energía de Arias mínima dividida por la fricción, contra la fricción adimensional de un aislador de péndulo friccional, con el valor lineal equivalente de Den Hartog',
    friction: 'Fricción adimensional μ',
    presets: 'Ir a',
    xAxis: 'Fricción adimensional μ',
    yAxis: 'ℰ*/μ',
    exact: 'Mínimo exacto ℰ*(μ)',
    push: 'Un empuje monótono, sin inversiones',
    weak: 'Límite de fricción débil 16/π',
    denHartog: 'Den Hartog 8/π',
    thresholds: 'Entra una nueva inversión',
    monotone: 'El empuje monótono es óptimo (μ ≥ 0,37315)',
    cascade: 'Cascada de inversiones (μ < 0,37315)',
    energy: 'Energía de Arias mínima ℰ*',
    reversals: 'Inversiones en la excitación óptima',
    dh: 'Den Hartog, 8μ/π',
    ratio: 'Exacto respecto de Den Hartog',
    note: 'ℰ es la intensidad de Arias en unidades de 2R√R/(π·√g·D²). Cuando μ → 0 el mínimo exacto tiende a 16μ/π, el doble del lineal equivalente de Den Hartog, 8μ/π.',
  },
  pt: {
    label: 'Energia de Arias mínima dividida pelo atrito, contra o atrito adimensional de um isolador de pêndulo de atrito, com o valor linear equivalente de Den Hartog',
    friction: 'Atrito adimensional μ',
    presets: 'Ir para',
    xAxis: 'Atrito adimensional μ',
    yAxis: 'ℰ*/μ',
    exact: 'Mínimo exato ℰ*(μ)',
    push: 'Um empurrão monótono, sem inversões',
    weak: 'Limite de atrito fraco 16/π',
    denHartog: 'Den Hartog 8/π',
    thresholds: 'Entra uma nova inversão',
    monotone: 'O empurrão monótono é ótimo (μ ≥ 0,37315)',
    cascade: 'Cascata de inversões (μ < 0,37315)',
    energy: 'Energia de Arias mínima ℰ*',
    reversals: 'Inversões na excitação ótima',
    dh: 'Den Hartog, 8μ/π',
    ratio: 'Exato em relação a Den Hartog',
    note: 'ℰ é a intensidade de Arias em unidades de 2R√R/(π·√g·D²). Quando μ → 0 o mínimo exato tende a 16μ/π, o dobro do linear equivalente de Den Hartog, 8μ/π.',
  },
};
