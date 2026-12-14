import type { PaperLocale } from './types';

export type SensorMode = 'base' | 'roof' | 'ends';

export const SENSOR_MODES: readonly SensorMode[] = ['base', 'roof', 'ends'];

export const MIN_STORIES = 4;
export const MAX_STORIES = 10;

export const baseThreshold = (n: number) => Math.max(2, Math.floor(n / 2));
export const roofThreshold = (n: number) => Math.floor(n / 2) + 1;

export function sensorFloors(mode: SensorMode, n: number, k: number): number[] {
  if (mode === 'ends') return [1, n];
  const count = Math.min(Math.max(k, 2), n);
  return Array.from({ length: count }, (_, i) => (mode === 'base' ? i + 1 : n - count + 1 + i));
}

export function recoverability(mode: SensorMode, n: number, k: number): { recoverable: boolean; threshold: number; freeDimensions: number } {
  if (mode === 'ends') return { recoverable: true, threshold: 2, freeDimensions: 0 };
  const threshold = mode === 'base' ? baseThreshold(n) : roofThreshold(n);
  const recoverable = k >= threshold;
  return { recoverable, threshold, freeDimensions: recoverable ? 0 : mode === 'base' ? n - 2 * k - 1 : n - 2 * k + 1 };
}

export type SensorsCopy = {
  title: string;
  lead: string;
  stories: string;
  sensors: string;
  modes: Record<SensorMode, string>;
  formula: Record<SensorMode, string>;
  prior: Record<SensorMode, string>;
  priorLabel: string;
  thresholdLabel: string;
  sensorsAlways: string;
  ok: string;
  okEnds: string;
  familyOne: string;
  familyMany: string;
  floor: string;
  ground: string;
  aria: string;
  caveat: string;
};

export const sensorsCopy: Record<PaperLocale, SensorsCopy> = {
  en: {
    title: 'Try it: where should the sensors go?',
    lead: 'Pick a building height and a sensor layout, then add instrumented floors and watch the building flip across the paper’s exact threshold.',
    stories: 'Stories N',
    sensors: 'Instrumented floors',
    modes: { base: 'Base contiguous array', roof: 'Roof contiguous array', ends: '1st + top floor (opposite ends)' },
    formula: { base: 'r* = max(2, ⌊N/2⌋)', roof: 't* = ⌊N/2⌋ + 1', ends: '|S| = 2' },
    prior: {
      base: 'Known masses of the instrumented floors and known total mass above the array; the individual upper masses are unknown.',
      roof: 'Only the masses of the instrumented roof floors are known; the lower masses are free.',
      ends: 'No mass prior: all stiffness and mass ratios are recovered up to one common scale, and one absolute mass fixes everything.',
    },
    priorLabel: 'Assumed masses',
    thresholdLabel: 'Threshold',
    sensorsAlways: '2 sensors for every N',
    ok: 'Recoverable: with {k} instrumented floors, every story stiffness is fixed by the measurements.',
    okEnds: 'Recoverable: two sensors at the opposite ends fix every story stiffness and mass ratio up to one common scale.',
    familyOne: 'Not recoverable: with {k} instrumented floors, a 1-parameter family of different buildings gives exactly the same measurements.',
    familyMany: 'Not recoverable: with {k} instrumented floors, a {d}-parameter family of different buildings gives exactly the same measurements.',
    floor: 'Floor',
    ground: 'Fixed base',
    aria: '{n}-story shear building with sensors on floors {floors}',
    caveat: 'Uncalibrated output-only mode shapes (model M3). The thresholds are for stiffness reconstruction under the stated mass priors, not for capacity itself; with every mass fixed, failure at the boundary is proved for even-N roof arrays and by 55-digit Krawczyk proofs up to N = 9.',
  },
  es: {
    title: 'Probalo: ¿dónde van los sensores?',
    lead: 'Elegí la altura del edificio y una disposición de sensores, agregá pisos instrumentados y mirá cómo el edificio cruza el umbral exacto del artículo.',
    stories: 'Pisos N',
    sensors: 'Pisos instrumentados',
    modes: { base: 'Arreglo contiguo en la base', roof: 'Arreglo contiguo en la azotea', ends: '1.º piso + último (extremos opuestos)' },
    formula: { base: 'r* = max(2, ⌊N/2⌋)', roof: 't* = ⌊N/2⌋ + 1', ends: '|S| = 2' },
    prior: {
      base: 'Masas conocidas de los pisos instrumentados y masa total conocida por encima del arreglo; las masas superiores individuales son desconocidas.',
      roof: 'Solo se conocen las masas de los pisos instrumentados de la azotea; las masas inferiores son libres.',
      ends: 'Sin datos previos de masas: se recuperan todos los cocientes de rigideces y de masas salvo una escala común, y una sola masa absoluta fija todo.',
    },
    priorLabel: 'Masas supuestas',
    thresholdLabel: 'Umbral',
    sensorsAlways: '2 sensores para cualquier N',
    ok: 'Recuperable: con {k} pisos instrumentados, las mediciones fijan la rigidez de cada piso.',
    okEnds: 'Recuperable: dos sensores en los extremos opuestos fijan cada cociente de rigideces y de masas salvo una escala común.',
    familyOne: 'No recuperable: con {k} pisos instrumentados, una familia de edificios distintos con 1 parámetro libre da exactamente las mismas mediciones.',
    familyMany: 'No recuperable: con {k} pisos instrumentados, una familia de edificios distintos con {d} parámetros libres da exactamente las mismas mediciones.',
    floor: 'Piso',
    ground: 'Base empotrada',
    aria: 'Edificio de corte de {n} pisos con sensores en los pisos {floors}',
    caveat: 'Formas modales de solo salida sin calibrar (modelo M3). Los umbrales valen para reconstruir rigideces con los supuestos de masas indicados, no para la capacidad en sí; con todas las masas fijas, la falla en el borde está demostrada para arreglos en la azotea con N par y con demostraciones de Krawczyk de 55 dígitos hasta N = 9.',
  },
  pt: {
    title: 'Experimente: onde colocar os sensores?',
    lead: 'Escolha a altura do edifício e um arranjo de sensores, acrescente andares instrumentados e veja o edifício cruzar o limiar exato do artigo.',
    stories: 'Andares N',
    sensors: 'Andares instrumentados',
    modes: { base: 'Arranjo contíguo na base', roof: 'Arranjo contíguo na cobertura', ends: '1º andar + último (extremidades opostas)' },
    formula: { base: 'r* = max(2, ⌊N/2⌋)', roof: 't* = ⌊N/2⌋ + 1', ends: '|S| = 2' },
    prior: {
      base: 'Massas conhecidas dos andares instrumentados e massa total conhecida acima do arranjo; as massas superiores individuais são desconhecidas.',
      roof: 'Só as massas dos andares instrumentados da cobertura são conhecidas; as massas inferiores são livres.',
      ends: 'Sem informação prévia de massas: todas as razões de rigidezes e de massas são recuperadas a menos de uma escala comum, e uma única massa absoluta fixa tudo.',
    },
    priorLabel: 'Massas supostas',
    thresholdLabel: 'Limiar',
    sensorsAlways: '2 sensores para qualquer N',
    ok: 'Recuperável: com {k} andares instrumentados, as medições fixam a rigidez de cada andar.',
    okEnds: 'Recuperável: dois sensores nas extremidades opostas fixam cada razão de rigidezes e de massas a menos de uma escala comum.',
    familyOne: 'Não recuperável: com {k} andares instrumentados, uma família de edifícios diferentes com 1 parâmetro livre dá exatamente as mesmas medições.',
    familyMany: 'Não recuperável: com {k} andares instrumentados, uma família de edifícios diferentes com {d} parâmetros livres dá exatamente as mesmas medições.',
    floor: 'Andar',
    ground: 'Base engastada',
    aria: 'Edifício de cisalhamento de {n} andares com sensores nos andares {floors}',
    caveat: 'Formas modais só de saída não calibradas (modelo M3). Os limiares valem para reconstruir rigidezes sob as hipóteses de massa indicadas, não para a capacidade em si; com todas as massas fixas, a falha na fronteira está provada para arranjos na cobertura com N par e por provas de Krawczyk de 55 dígitos até N = 9.',
  },
};
