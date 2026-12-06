import type { PaperLocale } from './types';

export type FirstYieldState = { theta: number; alpha: number; offset: number };

export const FIRST_YIELD_DEFAULTS: FirstYieldState = { theta: 0.2, alpha: 0, offset: 0.35 };

export function backbone(q: number, { theta, alpha }: FirstYieldState): number {
  if (q >= 1) return 1 - alpha - (theta - alpha) * q;
  if (q <= -1) return -(1 - alpha) - (theta - alpha) * q;
  return (1 - theta) * q;
}

export function shiftedBranch(q: number, { theta, alpha, offset }: FirstYieldState): number {
  return (1 - theta) * q - (1 - alpha) * offset;
}

export function firstYield(s: FirstYieldState) {
  const softening = s.alpha < s.theta;
  const lambda = softening ? (1 - s.theta) / (s.theta - s.alpha) : Infinity;
  return {
    softening,
    exponent: 1 - s.theta,
    collapse: softening ? (1 - s.alpha) / (s.theta - s.alpha) : null,
    rest: ((1 - s.alpha) / (1 - s.theta)) * s.offset,
    forward: softening ? (1 - s.offset / lambda) ** 2 : null,
    reverse: softening ? (1 + s.offset / lambda) ** 2 : null,
  };
}

export type FirstYieldStrings = {
  label: string;
  theta: string;
  alpha: string;
  offset: string;
  xAxis: string;
  yAxis: string;
  virgin: string;
  post: string;
  shifted: string;
  rest: string;
  collapse: string;
  barrier: string;
  clock: string;
  transition: string;
  exponent: string;
  deterministic: string;
  noCollapse: string;
  forward: string;
  reverse: string;
  ratchetOff: string;
  note: string;
};

export const firstYieldStrings: Record<PaperLocale, FirstYieldStrings> = {
  en: {
    label: 'Restoring force of a frame softened by gravity, in units of the yield force, against drift in units of the yield drift',
    theta: 'Gravity stiffness ratio θ',
    alpha: 'Kinematic hardening ratio α',
    offset: 'Plastic offset p/qy',
    xAxis: 'Drift q/qy',
    yAxis: 'Force g/Fy',
    virgin: 'Backbone: elastic (1 − θ)q, then slope α − θ',
    post: 'Area to collapse',
    shifted: 'Elastic branch after yielding by p',
    rest: 'Resting position',
    collapse: 'Collapse',
    barrier: 'First-yield barrier',
    clock: 'First-yield clock: α < θ',
    transition: 'Phase transition: α ≥ θ',
    exponent: 'Collapse exponent S/(c·Fy·qy)',
    deterministic: 'One deterministic push to collapse costs at least',
    noCollapse: 'no collapse point: hardening beats gravity',
    forward: 'Next push forward, relative to the first yield',
    reverse: 'Push back, relative to the first yield',
    ratchetOff: 'no ratchet',
    note: 'Normalized single-oscillator model of the paper. The exponent 1 − θ is proved for α < θ; at α ≥ θ the collapse rate jumps and follows its own scaling.',
  },
  es: {
    label: 'Fuerza restitutiva de un pórtico ablandado por la gravedad, en unidades de la fuerza de fluencia, contra el desplazamiento en unidades del desplazamiento de fluencia',
    theta: 'Cociente de rigidez gravitatoria θ',
    alpha: 'Cociente de endurecimiento cinemático α',
    offset: 'Corrimiento plástico p/qy',
    xAxis: 'Desplazamiento q/qy',
    yAxis: 'Fuerza g/Fy',
    virgin: 'Curva envolvente: elástica (1 − θ)q, después pendiente α − θ',
    post: 'Área hasta el colapso',
    shifted: 'Rama elástica después de fluir p',
    rest: 'Posición de reposo',
    collapse: 'Colapso',
    barrier: 'Barrera de la primera fluencia',
    clock: 'Reloj de la primera fluencia: α < θ',
    transition: 'Transición de fase: α ≥ θ',
    exponent: 'Exponente de colapso S/(c·Fy·qy)',
    deterministic: 'Un único empujón determinista hasta el colapso cuesta al menos',
    noCollapse: 'sin punto de colapso: el endurecimiento le gana a la gravedad',
    forward: 'Próximo empujón hacia adelante, respecto de la primera fluencia',
    reverse: 'Empujón de vuelta, respecto de la primera fluencia',
    ratchetOff: 'sin trinquete',
    note: 'Modelo normalizado de un oscilador simple, como en el artículo. El exponente 1 − θ está demostrado para α < θ; con α ≥ θ la tasa de colapso salta y sigue su propia ley de escala.',
  },
  pt: {
    label: 'Força restauradora de um pórtico amolecido pela gravidade, em unidades da força de escoamento, contra o deslocamento em unidades do deslocamento de escoamento',
    theta: 'Razão de rigidez gravitacional θ',
    alpha: 'Razão de endurecimento cinemático α',
    offset: 'Deslocamento plástico p/qy',
    xAxis: 'Deslocamento q/qy',
    yAxis: 'Força g/Fy',
    virgin: 'Curva envoltória: elástica (1 − θ)q, depois inclinação α − θ',
    post: 'Área até o colapso',
    shifted: 'Ramo elástico após escoar p',
    rest: 'Posição de repouso',
    collapse: 'Colapso',
    barrier: 'Barreira do primeiro escoamento',
    clock: 'Relógio do primeiro escoamento: α < θ',
    transition: 'Transição de fase: α ≥ θ',
    exponent: 'Expoente de colapso S/(c·Fy·qy)',
    deterministic: 'Um único empurrão determinístico até o colapso custa pelo menos',
    noCollapse: 'sem ponto de colapso: o endurecimento vence a gravidade',
    forward: 'Próximo empurrão para a frente, relativo ao primeiro escoamento',
    reverse: 'Empurrão de volta, relativo ao primeiro escoamento',
    ratchetOff: 'sem catraca',
    note: 'Modelo normalizado de um oscilador simples, como no artigo. O expoente 1 − θ é provado para α < θ; com α ≥ θ a taxa de colapso salta e segue sua própria lei de escala.',
  },
};
