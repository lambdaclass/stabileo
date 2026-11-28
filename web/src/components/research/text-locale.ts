import { EXPERIMENTS } from './experiments';
import { researchLocales } from '../../lib/i18n/research-routes';
import { publicI18n } from '../../lib/i18n/store.svelte';

function paperLanguages(paperId: string): readonly string[] {
  const path = EXPERIMENTS.find((e) => e.paperId === paperId)?.path;
  return path ? researchLocales(path) : ['en'];
}

export function paperTextLocale(paperId: string): string {
  return paperLanguages(paperId).includes(publicI18n.locale) ? publicI18n.locale : 'en';
}

export function paperLanguageNotice(paperId: string, template: string): string {
  const locale = paperTextLocale(paperId);
  const names = new Intl.DisplayNames(locale, { type: 'language' });
  const languages = paperLanguages(paperId).map(code => names.of(code === 'zh' ? 'zh-Hans' : code) ?? code);
  return template.replace('{languages}', new Intl.ListFormat(locale).format(languages));
}
