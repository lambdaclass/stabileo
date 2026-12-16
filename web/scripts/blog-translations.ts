import { readdirSync } from 'node:fs';
import { join } from 'node:path';

export type PublicationGroup = { locales: string[]; pages: string[] };

export function blogTranslations(webRoot: string): PublicationGroup[] {
  const dir = join(webRoot, 'src/lib/blog/translations');
  const byPage = new Map<string, string[]>();
  for (const locale of readdirSync(dir).sort()) {
    for (const file of readdirSync(join(dir, locale))) {
      if (!file.endsWith('.ts')) continue;
      const page = file.slice(0, -3);
      const locales = byPage.get(page) ?? [];
      locales.push(locale);
      byPage.set(page, locales);
    }
  }
  const groups = new Map<string, PublicationGroup>();
  for (const page of [...byPage.keys()].sort()) {
    const locales = byPage.get(page)!;
    const key = JSON.stringify(locales);
    const group = groups.get(key) ?? { locales, pages: [] };
    group.pages.push(page);
    groups.set(key, group);
  }
  return [...groups.values()];
}

const MODULE = 'virtual:blog-translations';

function translationFiles(webRoot: string, locale: string): string[] {
  return readdirSync(join(webRoot, 'src/lib/blog/translations', locale)).filter((file) => file.endsWith('.ts')).sort();
}

export function blogTranslationLocales(webRoot: string, research: boolean): string[] {
  return readdirSync(join(webRoot, 'src/lib/blog/translations'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && (research || entry.name !== 'hu')).map((entry) => entry.name).sort();
}

export function blogLocaleModule(webRoot: string, locale: string): string {
  const files = translationFiles(webRoot, locale);
  const imports = files.map((file, i) => `import m${i} from ${JSON.stringify(join(webRoot, 'src/lib/blog/translations', locale, file))};`);
  const entries = files.map((file, i) => `${JSON.stringify(file.slice(0, -3))}: m${i}`);
  return `${imports.join('\n')}\nexport default {${entries.join(', ')}};\n`;
}

export function blogTranslationsIndex(webRoot: string, locales: string[], eager: boolean): string {
  const names = locales.map((locale) => `${JSON.stringify(locale)}: ${JSON.stringify(translationFiles(webRoot, locale).map((file) => file.slice(0, -3)))}`);
  const specifier = (locale: string) => JSON.stringify(`${MODULE}/${locale}`);
  const imports = eager ? locales.map((locale, i) => `import l${i} from ${specifier(locale)};`) : [];
  const bodies = eager ? locales.map((locale, i) => `${JSON.stringify(locale)}: l${i}`) : [];
  const loaders = eager ? [] : locales.map((locale) => `${JSON.stringify(locale)}: () => import(${specifier(locale)})`);
  return `${imports.join('\n')}\nexport const names = {${names.join(', ')}};\nexport const bodies = {${bodies.join(', ')}};\nexport const loaders = {${loaders.join(', ')}};\n`;
}

export function blogTranslationsPlugin(webRoot: string, research: () => boolean, eager: () => boolean) {
  return {
    name: 'blog-translations',
    resolveId(source: string) {
      return source === MODULE || source.startsWith(`${MODULE}/`) ? '\0' + source : null;
    },
    load(this: { addWatchFile(file: string): void }, resolved: string) {
      if (resolved === '\0' + MODULE) return blogTranslationsIndex(webRoot, blogTranslationLocales(webRoot, research()), eager());
      if (!resolved.startsWith(`\0${MODULE}/`)) return null;
      const locale = resolved.slice(MODULE.length + 2);
      for (const file of translationFiles(webRoot, locale)) this.addWatchFile(join(webRoot, 'src/lib/blog/translations', locale, file));
      return blogLocaleModule(webRoot, locale);
    },
  };
}
