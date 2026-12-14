import type { PaperLocale } from './types';

export type Regime = 'conservative' | 'exact' | 'unconservative';

export const NUMBER_LOCALE: Record<PaperLocale, string> = { en: 'en', es: 'es', pt: 'pt-BR' };

export const ALPHA_MIN = 0;
export const ALPHA_MAX = 3;
export const KAPPA_MAX = 2.2;

export function kappa(alpha: number): number {
  return 2 / (alpha + 1);
}

export function regime(alpha: number): Regime {
  if (Math.abs(alpha - 1) < 1e-9) return 'exact';
  return alpha < 1 ? 'conservative' : 'unconservative';
}

export const PLOT = { w: 560, h: 300, left: 52, right: 16, top: 16, bottom: 46 } as const;

export function xOf(alpha: number): number {
  return PLOT.left + ((alpha - ALPHA_MIN) / (ALPHA_MAX - ALPHA_MIN)) * (PLOT.w - PLOT.left - PLOT.right);
}

export function yOf(k: number): number {
  return PLOT.h - PLOT.bottom - (k / KAPPA_MAX) * (PLOT.h - PLOT.top - PLOT.bottom);
}

export function curvePath(samples = 120): string {
  return Array.from({ length: samples + 1 }, (_, i) => {
    const alpha = ALPHA_MIN + ((ALPHA_MAX - ALPHA_MIN) * i) / samples;
    return `${i ? 'L' : 'M'}${xOf(alpha).toFixed(2)} ${yOf(kappa(alpha)).toFixed(2)}`;
  }).join(' ');
}

export type PresetKey = 'coulomb' | 'fluid' | 'linear' | 'drag';

export const PRESETS: readonly { key: PresetKey; alpha: number }[] = [
  { key: 'coulomb', alpha: 0 },
  { key: 'fluid', alpha: 0.5 },
  { key: 'linear', alpha: 1 },
  { key: 'drag', alpha: 2 },
];

export type PowerLawCopy = {
  title: string;
  lead: string;
  slider: string;
  presets: string;
  preset: Record<PresetKey, string>;
  ratio: string;
  regime: Record<Regime, string>;
  verdict: Record<Regime, string>;
  axisX: string;
  axisY: string;
  above: string;
  below: string;
  aria: string;
  caveat: string;
};

export const POWER_LAW_COPY: Record<PaperLocale, PowerLawCopy> = {
  en: {
    title: 'Try the breakdown law',
    lead: 'Move the damper exponent α and watch how far equivalent linearization drifts from the true worst-case energy, κ = 2/(α + 1).',
    slider: 'Damper velocity exponent α',
    presets: 'Damper types',
    preset: { coulomb: 'Coulomb friction (α = 0)', fluid: 'Sub-linear fluid (α = 0.5)', linear: 'Linear viscous (α = 1.0)', drag: 'Quadratic drag (α = 2.0)' },
    ratio: 'True energy ÷ linearized estimate',
    regime: { conservative: 'Conservative', exact: 'Exact', unconservative: 'Unconservative' },
    verdict: {
      conservative: 'Conservative: failure really needs {k} times the energy the linearized model predicts, so the estimate errs on the safe side.',
      exact: 'Exact: for linear viscous damping the linearized estimate equals the true worst-case energy.',
      unconservative: 'Unconservative: failure needs only {k} times the energy the linearized model predicts, so the estimate overstates the safety margin.',
    },
    axisX: 'Velocity exponent α',
    axisY: 'κ = E* / E_EL',
    above: 'Conservative (κ > 1)',
    below: 'Unconservative (κ < 1)',
    aria: 'Plot of κ = 2/(α + 1) for α from 0 to 3, with a marker at the selected exponent.',
    caveat: 'The law is a theorem of the paper in the weak-dissipation limit (damping coefficient c → 0) for single oscillators with dampers whose force grows like |velocity|^α.',
  },
  es: {
    title: 'Probá la ley de quiebre',
    lead: 'Mové el exponente α del amortiguador y mirá cuánto se aparta la linealización equivalente de la verdadera energía del peor caso, κ = 2/(α + 1).',
    slider: 'Exponente de velocidad del amortiguador α',
    presets: 'Tipos de amortiguador',
    preset: { coulomb: 'Fricción de Coulomb (α = 0)', fluid: 'Fluido sublineal (α = 0,5)', linear: 'Viscoso lineal (α = 1,0)', drag: 'Arrastre cuadrático (α = 2,0)' },
    ratio: 'Energía real ÷ estimación linealizada',
    regime: { conservative: 'Conservadora', exact: 'Exacta', unconservative: 'No conservadora' },
    verdict: {
      conservative: 'Conservadora: la falla necesita en realidad {k} veces la energía que predice el modelo linealizado, así que la estimación queda del lado seguro.',
      exact: 'Exacta: con amortiguamiento viscoso lineal, la estimación linealizada coincide con la verdadera energía del peor caso.',
      unconservative: 'No conservadora: la falla necesita solo {k} veces la energía que predice el modelo linealizado, así que la estimación exagera el margen de seguridad.',
    },
    axisX: 'Exponente de velocidad α',
    axisY: 'κ = E* / E_EL',
    above: 'Conservadora (κ > 1)',
    below: 'No conservadora (κ < 1)',
    aria: 'Gráfico de κ = 2/(α + 1) para α de 0 a 3, con un marcador en el exponente elegido.',
    caveat: 'La ley es un teorema del artículo en el límite de disipación débil (coeficiente de amortiguamiento c → 0) para osciladores simples con amortiguadores cuya fuerza crece como |velocidad|^α.',
  },
  pt: {
    title: 'Experimente a lei de quebra',
    lead: 'Mova o expoente α do amortecedor e veja quanto a linearização equivalente se afasta da verdadeira energia do pior caso, κ = 2/(α + 1).',
    slider: 'Expoente de velocidade do amortecedor α',
    presets: 'Tipos de amortecedor',
    preset: { coulomb: 'Atrito de Coulomb (α = 0)', fluid: 'Fluido sublinear (α = 0,5)', linear: 'Viscoso linear (α = 1,0)', drag: 'Arrasto quadrático (α = 2,0)' },
    ratio: 'Energia real ÷ estimativa linearizada',
    regime: { conservative: 'Conservadora', exact: 'Exata', unconservative: 'Não conservadora' },
    verdict: {
      conservative: 'Conservadora: a falha precisa na verdade de {k} vezes a energia que o modelo linearizado prevê, então a estimativa fica do lado seguro.',
      exact: 'Exata: com amortecimento viscoso linear, a estimativa linearizada coincide com a verdadeira energia do pior caso.',
      unconservative: 'Não conservadora: a falha precisa de apenas {k} vezes a energia que o modelo linearizado prevê, então a estimativa exagera a margem de segurança.',
    },
    axisX: 'Expoente de velocidade α',
    axisY: 'κ = E* / E_EL',
    above: 'Conservadora (κ > 1)',
    below: 'Não conservadora (κ < 1)',
    aria: 'Gráfico de κ = 2/(α + 1) para α de 0 a 3, com um marcador no expoente escolhido.',
    caveat: 'A lei é um teorema do artigo no limite de dissipação fraca (coeficiente de amortecimento c → 0) para osciladores simples com amortecedores cuja força cresce como |velocidade|^α.',
  },
};
