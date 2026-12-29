const compact = (text: string) => text.replace(/\s+/g, '').toLowerCase();
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function partsOf(iso: string, locale: string): Intl.DateTimeFormatPart[] {
  const parts = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' })
    .formatToParts(new Date(`${iso}T12:00:00Z`))
    .map((part) => (locale === 'vi' && part.type === 'literal' && part.value === ', ' ? { ...part, value: ' năm ' } : part));
  const isDate = (part: Intl.DateTimeFormatPart) => part.type !== 'literal';
  return parts.slice(parts.findIndex(isDate), parts.findLastIndex(isDate) + 1);
}

export function longDate(iso: string, locale: string): string {
  return partsOf(iso, locale).map((part) => part.value).join('');
}

/** Every full date written in `text` the way `locale` writes them, as ISO dates. */
export function datesIn(text: string, locale: string): string[] {
  const months = Array.from({ length: 12 }, (_, i) => compact(partsOf(`2000-${String(i + 1).padStart(2, '0')}-15`, locale).find((p) => p.type === 'month')!.value));
  const pattern = partsOf('2000-01-15', locale)
    .map(({ type, value }) => {
      if (type === 'day') return '(?<day>\\d{1,2})(?:er|º|°)?';
      if (type === 'month') return `(?<month>${months.map(escaped).join('|')})`;
      if (type === 'year') return '(?<year>\\d{4})';
      return escaped(compact(value));
    })
    .join('');
  return [...compact(text).matchAll(new RegExp(`(?<!\\d)${pattern}(?!\\d)`, 'gu'))].map(({ groups }) =>
    [groups!.year, String(months.indexOf(groups!.month) + 1).padStart(2, '0'), groups!.day.padStart(2, '0')].join('-'),
  );
}

export interface DatedPage {
  path: string;
  updated?: string;
  i18n: Partial<Record<string, { lead: string }>>;
}

/** Where the pages disagree with the date they take effect. Only the lead states it: a date anywhere else is history. */
export function staleEffectiveDates(date: string, dated: DatedPage[], stated: DatedPage[], locales: readonly string[]): string[] {
  return [
    ...dated.filter((page) => page.updated !== date).map((page) => `${page.path} updated: ${page.updated}`),
    ...stated.flatMap((page) =>
      locales.flatMap((locale) => {
        const found = datesIn(page.i18n[locale]?.lead ?? '', locale);
        return found.includes(date) ? [] : [`${page.path} ${locale}: ${found.join(', ') || 'no date'}`];
      }),
    ),
  ];
}
