import type { PaperLocale } from './types';

export const MU_DROP = Math.SQRT1_2;
export const MU_MATCH = (21 + 3 * Math.sqrt(17)) / 36;

export function exactCollapse(mu: number): number {
  if (mu <= 0.5) return (1 + 3 * mu + mu * mu) / (1 + mu * mu);
  if (mu <= MU_MATCH) return (4 + 3 * mu) / (4 - 3 * mu);
  return Math.min(6 * mu, 7);
}

export function escapeBound(mu: number): number {
  return (21 + 37 * mu + 18 * mu * mu) / (15 + 19 * mu - 18 * mu * mu);
}

export function levelOne(mu: number): number {
  if (mu <= MU_DROP) return exactCollapse(mu);
  return mu >= 7 / 6 ? 7 : escapeBound(mu);
}

export function associative(mu: number): number {
  return Math.min(6 * mu, 7);
}

export function pierReadout(mu: number) {
  const exact = exactCollapse(mu);
  const level = levelOne(mu);
  const assoc = associative(mu);
  return { exact, level, assoc, gap: exact - level, unsafe: ((assoc - exact) / exact) * 100, split: mu > MU_DROP, hanging: mu >= MU_DROP ? ([3 / mu, Math.min(6 * mu, 7)] as const) : null };
}

export type PierStrings = {
  friction: string;
  presets: string;
  sketchLabel: string;
  pier: string;
  buttress: string;
  joint: string;
  unloads: string;
  split: string;
  curveLabel: string;
  xAxis: string;
  yAxis: string;
  exact: string;
  level: string;
  assoc: string;
  drop: string;
  exactValue: string;
  levelValue: string;
  gap: string;
  assocValue: string;
  safe: string;
  broken: string;
  note: string;
};

export const pierStrings: Record<PaperLocale, PierStrings> = {
  en: {
    friction: 'Friction coefficient μ',
    presets: 'Jump to',
    sketchLabel: 'A tall stone pier leaning on a lower buttress, pushed sideways by a load λ',
    pier: 'Block 0',
    buttress: 'Block 1',
    joint: 'Joint 0',
    unloads: 'N₀ = 0: the pier can hang on the buttress',
    split: 'free split slip',
    curveLabel: 'Collapse multiplier against the friction coefficient: exact curve, Level-1 convex lower bound and associative bound',
    xAxis: 'Friction coefficient μ',
    yAxis: 'Collapse multiplier λ',
    exact: 'Exact collapse λ*(μ)',
    level: 'Level-1 convex lower bound',
    assoc: 'Associative bound (unsafe)',
    drop: 'drop ≥ 0.3685',
    exactValue: 'Exact collapse λ*',
    levelValue: 'Level-1 lower bound',
    gap: 'Lost by the relaxation',
    assocValue: 'Associative, above exact',
    safe: 'Below 1/√2 the Level-1 bound is exact',
    broken: 'Above 1/√2 Joint 0 can unload, the relaxation slips both ways for free, and the bound drops',
    note: 'Two rigid blocks of weight 3, dry Coulomb friction on every joint, no tension. λ = 1 is a horizontal load equal to one third of the pier’s weight.',
  },
  es: {
    friction: 'Coeficiente de fricción μ',
    presets: 'Ir a',
    sketchLabel: 'Un pilar de piedra alto apoyado en un contrafuerte más bajo, empujado de costado por una carga λ',
    pier: 'Bloque 0',
    buttress: 'Bloque 1',
    joint: 'Junta 0',
    unloads: 'N₀ = 0: el pilar puede quedar colgado del contrafuerte',
    split: 'deslizamiento dividido gratis',
    curveLabel: 'Multiplicador de colapso contra el coeficiente de fricción: curva exacta, cota inferior convexa de Nivel 1 y cota asociada',
    xAxis: 'Coeficiente de fricción μ',
    yAxis: 'Multiplicador de colapso λ',
    exact: 'Colapso exacto λ*(μ)',
    level: 'Cota inferior convexa de Nivel 1',
    assoc: 'Cota asociada (insegura)',
    drop: 'caída ≥ 0,3685',
    exactValue: 'Colapso exacto λ*',
    levelValue: 'Cota inferior de Nivel 1',
    gap: 'Lo que pierde la relajación',
    assocValue: 'Asociada, por encima del exacto',
    safe: 'Por debajo de 1/√2 la cota de Nivel 1 es exacta',
    broken: 'Por encima de 1/√2 la junta 0 puede descargarse, la relajación desliza hacia los dos lados sin costo y la cota cae',
    note: 'Dos bloques rígidos de peso 3, fricción seca de Coulomb en todas las juntas, sin tracción. λ = 1 es una carga horizontal igual a un tercio del peso del pilar.',
  },
  pt: {
    friction: 'Coeficiente de atrito μ',
    presets: 'Ir para',
    sketchLabel: 'Um pilar de pedra alto apoiado num contraforte mais baixo, empurrado de lado por uma carga λ',
    pier: 'Bloco 0',
    buttress: 'Bloco 1',
    joint: 'Junta 0',
    unloads: 'N₀ = 0: o pilar pode ficar pendurado no contraforte',
    split: 'deslizamento dividido grátis',
    curveLabel: 'Multiplicador de colapso contra o coeficiente de atrito: curva exata, limite inferior convexo de Nível 1 e limite associado',
    xAxis: 'Coeficiente de atrito μ',
    yAxis: 'Multiplicador de colapso λ',
    exact: 'Colapso exato λ*(μ)',
    level: 'Limite inferior convexo de Nível 1',
    assoc: 'Limite associado (inseguro)',
    drop: 'queda ≥ 0,3685',
    exactValue: 'Colapso exato λ*',
    levelValue: 'Limite inferior de Nível 1',
    gap: 'O que a relaxação perde',
    assocValue: 'Associado, acima do exato',
    safe: 'Abaixo de 1/√2 o limite de Nível 1 é exato',
    broken: 'Acima de 1/√2 a junta 0 pode descarregar, a relaxação desliza para os dois lados sem custo e o limite cai',
    note: 'Dois blocos rígidos de peso 3, atrito seco de Coulomb em todas as juntas, sem tração. λ = 1 é uma carga horizontal igual a um terço do peso do pilar.',
  },
};
