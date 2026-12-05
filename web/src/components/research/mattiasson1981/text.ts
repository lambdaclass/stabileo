import type { strings } from './i18n';
type Templates = { modelDescription: string; solverDescription: string; momentDescription: string };
type Values = { tolerance: number; meshErrorCeilings: { relativeError: number }[]; axialExtensionBound: number; momentArea: number; first: number; last: number };

const referenceScope: Record<keyof typeof strings, string> = {
  en: 'For the checked cases only.',
  es: 'Solo para los casos comprobados.',
  pt: 'Apenas para os casos verificados.',
  de: 'Nur für die geprüften Referenzfälle.',
  fr: 'Pour les seuls cas vérifiés.',
  tr: 'Yalnızca kontrol edilen durumlar için.',
  hu: 'Csak az ellenőrzött esetekre.',
  it: 'Solo per i casi verificati.',
  nl: 'Alleen voor de gecontroleerde gevallen.',
  ru: 'Только для проверенных случаев.',
  id: 'Hanya untuk kasus yang diperiksa.',
  ja: '検証したケースにのみ適用されます。',
  vi: 'Chỉ cho các trường hợp đã kiểm tra.',
  ko: '검토한 사례에만 해당합니다.',
  pl: 'Tylko dla sprawdzonych przypadków.',
  zh: '以下误差仅适用于核验算例。',
};

export function describeCase(s: Templates, locale: string, v: Values): Templates {
  const number = (x: number) => new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 }).format(x);
  const percent = (x: number) => new Intl.NumberFormat(locale, { style: 'percent', maximumSignificantDigits: 3 }).format(x);
  const ceilings = v.meshErrorCeilings.map(c => c.relativeError);
  const values: Record<string, string> = {
    tolerance: percent(v.tolerance),
    ceilings: ceilings.map(percent).join('/'),
    extension: percent(v.axialExtensionBound),
    momentArea: number(v.momentArea),
    range: `${number(v.first)}…${number(v.last)}`,
  };
  const fill = (t: string) => t.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? `{${key}}`);
  return { modelDescription: fill(s.modelDescription), solverDescription: [(locale in referenceScope ? referenceScope[locale as keyof typeof strings] : referenceScope.en), fill(s.solverDescription)].join(' '), momentDescription: fill(s.momentDescription) };
}
