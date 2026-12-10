import * as built from 'virtual:blog-translations';
import { buildFeatures } from '../../../config/public-features.mjs';
import { BASE_LOCALES } from './base-locales';

type Texts = Record<string, unknown>;

const researchBuilt = typeof __PUBLIC_FEATURES_COMPILED__ === 'undefined' ? buildFeatures().research : __PUBLIC_FEATURES__.research;
const published = <T>(byLocale: Record<string, T>): Record<string, T> =>
  Object.fromEntries(Object.entries(byLocale).filter(([locale]) => researchBuilt || locale !== 'hu'));
const names = published(built.names);
const loaders = published(built.loaders);

const registered = new Map<string, Texts>();
const nameOf = new Map<Texts, string>();
const arrived = new Map<string, Record<string, unknown>>(Object.entries(published(built.bodies)));
const requests = new Map<string, Promise<void>>();
const failed = new Set<string>();
const arrivals = $state({ count: 0 });

function attach(locale: string, name: string, texts: Texts): void {
  const body = arrived.get(locale)?.[name];
  if (body !== undefined) texts[locale] = body;
}

/** Names the `translations/<locale>/<id>.ts` bodies of each item; a language's bodies are attached when it arrives (`ensureBlogLocale`). */
export function addTranslations<T extends { i18n: object }>(items: T[], id: (item: T) => string): void {
  for (const item of items) {
    const name = id(item);
    const texts = item.i18n as Texts;
    for (const locale of Object.keys(texts)) {
      if (!BASE_LOCALES.some((base) => base === locale) && !names[locale]?.includes(name)) {
        throw new Error(`inline blog translation must be a file: ${locale}/${name}`);
      }
    }
    registered.set(name, texts);
    nameOf.set(texts, name);
    for (const locale of arrived.keys()) attach(locale, name, texts);
  }
}

export function offersTranslation(texts: object, locale: string): boolean {
  const name = nameOf.get(texts as Texts);
  return name !== undefined && !!names[locale]?.includes(name);
}

export function unmatchedTranslations(): string[] {
  return Object.entries(names).flatMap(([locale, files]) => files.filter((file) => !registered.has(file)).map((file) => `${locale}/${file}`));
}

export function blogLocaleArrived(locale: string): boolean {
  void arrivals.count;
  return !loaders[locale] || arrived.has(locale);
}

/** True once `locale` needs no waiting: its bodies arrived, or their download failed and English stands in. */
export function blogLocaleSettled(locale: string): boolean {
  return blogLocaleArrived(locale) || failed.has(locale);
}

export function ensureBlogLocale(locale: string): Promise<void> {
  const load = loaders[locale];
  if (!load || arrived.has(locale)) return Promise.resolve();
  let request = requests.get(locale);
  if (!request) {
    failed.delete(locale);
    request = load().then((module) => {
      arrived.set(locale, module.default);
      for (const [name, texts] of registered) attach(locale, name, texts);
      arrivals.count += 1;
    }, (error) => {
      failed.add(locale);
      arrivals.count += 1;
      throw error;
    }).finally(() => requests.delete(locale));
    requests.set(locale, request);
  }
  return request;
}
