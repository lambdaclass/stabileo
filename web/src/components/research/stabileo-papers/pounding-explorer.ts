import { CHRISTCHURCH } from './pounding-trace';
import type { PaperLocale } from './types';

export type PoundingModel = 'epp' | 'bilinear' | 'clough' | 'scpt';
export type PoundingCase = 'twin' | 'yielding';

export const POUNDING_MODELS: readonly PoundingModel[] = ['epp', 'bilinear', 'clough', 'scpt'];
export const POUNDING_RECORDS = 149;

export const POUNDING_STATS: Record<PoundingModel, { exceed: number; median: number; max: number; overDdc: number }> = {
  epp: { exceed: 83, median: 1.023, max: 1.37, overDdc: 139 },
  bilinear: { exceed: 67, median: 0.973, max: 1.367, overDdc: 127 },
  clough: { exceed: 91, median: 1.054, max: 1.383, overDdc: 124 },
  scpt: { exceed: 94, median: 1.039, max: 1.371, overDdc: 131 },
};

export const PLAY_CHECKS = { study1: 2384, study2: 1043, violations: 0 } as const;

export function poundingTrace(model: PoundingModel, which: PoundingCase) {
  const sc = model === 'scpt';
  const second = which === 'twin' ? CHRISTCHURCH.elastic : sc ? CHRISTCHURCH.sc : CHRISTCHURCH.epp;
  const d2 = which === 'twin' ? 1 : sc ? CHRISTCHURCH.d2Sc : CHRISTCHURCH.d2Epp;
  return { first: CHRISTCHURCH.elastic, second, srss: Math.sqrt(1 + d2 * d2), peak: which === 'twin' ? 0 : sc ? CHRISTCHURCH.peakSc : CHRISTCHURCH.peakEpp, traced: sc ? 'scpt' : 'epp' } as const;
}

export function poundingReadout(model: PoundingModel, which: PoundingCase) {
  const s = POUNDING_STATS[model];
  return which === 'twin' ? { exceed: 0, share: 0, median: 0, overDdc: 0 } : { exceed: s.exceed, share: (s.exceed / POUNDING_RECORDS) * 100, median: s.median, overDdc: s.overDdc };
}

export type PoundingStrings = {
  building: string;
  cases: Record<PoundingCase, string>;
  model: string;
  models: Record<PoundingModel, string>;
  short: Record<PoundingModel, string>;
  peak: string;
  play: string;
  pause: string;
  time: string;
  sketchLabel: string;
  buildingA: string;
  buildingB: string;
  historyLabel: string;
  timeAxis: string;
  gapAxis: string;
  srssBand: string;
  traced: string;
  barsLabel: string;
  barsAxis: string;
  exceed: string;
  median: string;
  overDdc: string;
  play2: string;
  lockstep: string;
  breaks: string;
  note: string;
};

export const poundingStrings: Record<PaperLocale, PoundingStrings> = {
  en: {
    building: 'Building B',
    cases: { twin: 'Elastic twin (R = 1)', yielding: 'Yielding (R = 6)' },
    model: 'Hysteretic model',
    models: { epp: 'Elastic-perfectly plastic', bilinear: 'Bilinear, α = 0.05', clough: 'Modified Clough', scpt: 'Self-centering flag' },
    short: { epp: 'EPP', bilinear: 'Bilinear', clough: 'Clough', scpt: 'SC-PT' },
    peak: 'peak gap / SRSS on this record',
    play: 'Play',
    pause: 'Pause',
    time: 'Time',
    sketchLabel: 'Two buildings with the same 1.0 s period swaying side by side',
    buildingA: 'A, elastic',
    buildingB: 'B',
    historyLabel: 'Relative displacement of the two buildings during the 2011 Christchurch record, against the SRSS separation',
    timeAxis: 'Time (s)',
    gapAxis: 'uA − uB, in units of A’s peak',
    srssBand: 'SRSS separation',
    traced: 'Time history shown: 2011 Christchurch, NZ.CCCC',
    barsLabel: 'Share of 149 records whose peak separation exceeds SRSS, for each hysteretic model',
    barsAxis: 'Records above SRSS (%)',
    exceed: 'Records above SRSS',
    median: 'Median gap / SRSS',
    overDdc: 'Records above equivalent-linear DDC',
    play2: 'Universal play-operator bound',
    lockstep: 'Same period, no yielding: the buildings move in lockstep and never approach',
    breaks: 'Yielding breaks the lockstep: plastic drift opens a gap SRSS misses',
    note: 'Both buildings have T = 1.0 s and 5% damping; R is the elastic demand over the yield displacement, set record by record. Equivalent-linear DDC is always below SRSS, so it misses the same cases.',
  },
  es: {
    building: 'Edificio B',
    cases: { twin: 'Gemelo elástico (R = 1)', yielding: 'Con fluencia (R = 6)' },
    model: 'Modelo histerético',
    models: { epp: 'Elastoplástico perfecto', bilinear: 'Bilineal, α = 0,05', clough: 'Clough modificado', scpt: 'Bandera autocentrante' },
    short: { epp: 'EPP', bilinear: 'Bilineal', clough: 'Clough', scpt: 'SC-PT' },
    peak: 'separación pico / SRSS en este registro',
    play: 'Reproducir',
    pause: 'Pausa',
    time: 'Tiempo',
    sketchLabel: 'Dos edificios con el mismo período de 1,0 s que oscilan uno al lado del otro',
    buildingA: 'A, elástico',
    buildingB: 'B',
    historyLabel: 'Desplazamiento relativo de los dos edificios durante el registro de Christchurch 2011, contra la separación SRSS',
    timeAxis: 'Tiempo (s)',
    gapAxis: 'uA − uB, en unidades del pico de A',
    srssBand: 'Separación SRSS',
    traced: 'Historia temporal mostrada: Christchurch 2011, NZ.CCCC',
    barsLabel: 'Porcentaje de los 149 registros cuya separación pico supera a SRSS, para cada modelo histerético',
    barsAxis: 'Registros por encima de SRSS (%)',
    exceed: 'Registros por encima de SRSS',
    median: 'Mediana separación / SRSS',
    overDdc: 'Registros por encima del DDC lineal equivalente',
    play2: 'Cota universal del operador play',
    lockstep: 'Mismo período y sin fluencia: los edificios se mueven al unísono y nunca se acercan',
    breaks: 'La fluencia rompe el unísono: la deriva plástica abre una brecha que SRSS no ve',
    note: 'Ambos edificios tienen T = 1,0 s y 5% de amortiguamiento; R es la demanda elástica sobre el desplazamiento de fluencia, fijada registro por registro. El DDC lineal equivalente siempre queda por debajo de SRSS, así que falla en los mismos casos.',
  },
  pt: {
    building: 'Edifício B',
    cases: { twin: 'Gêmeo elástico (R = 1)', yielding: 'Com escoamento (R = 6)' },
    model: 'Modelo histerético',
    models: { epp: 'Elastoplástico perfeito', bilinear: 'Bilinear, α = 0,05', clough: 'Clough modificado', scpt: 'Bandeira autocentrante' },
    short: { epp: 'EPP', bilinear: 'Bilinear', clough: 'Clough', scpt: 'SC-PT' },
    peak: 'separação de pico / SRSS neste registro',
    play: 'Reproduzir',
    pause: 'Pausar',
    time: 'Tempo',
    sketchLabel: 'Dois edifícios com o mesmo período de 1,0 s oscilando lado a lado',
    buildingA: 'A, elástico',
    buildingB: 'B',
    historyLabel: 'Deslocamento relativo dos dois edifícios durante o registro de Christchurch 2011, contra a separação SRSS',
    timeAxis: 'Tempo (s)',
    gapAxis: 'uA − uB, em unidades do pico de A',
    srssBand: 'Separação SRSS',
    traced: 'Histórico temporal mostrado: Christchurch 2011, NZ.CCCC',
    barsLabel: 'Porcentagem dos 149 registros cuja separação de pico supera a SRSS, para cada modelo histerético',
    barsAxis: 'Registros acima da SRSS (%)',
    exceed: 'Registros acima da SRSS',
    median: 'Mediana separação / SRSS',
    overDdc: 'Registros acima do DDC linear equivalente',
    play2: 'Limite universal do operador play',
    lockstep: 'Mesmo período e sem escoamento: os edifícios se movem em uníssono e nunca se aproximam',
    breaks: 'O escoamento quebra o uníssono: a deriva plástica abre uma separação que a SRSS não vê',
    note: 'Os dois edifícios têm T = 1,0 s e 5% de amortecimento; R é a demanda elástica sobre o deslocamento de escoamento, fixada registro a registro. O DDC linear equivalente fica sempre abaixo da SRSS, então falha nos mesmos casos.',
  },
};
