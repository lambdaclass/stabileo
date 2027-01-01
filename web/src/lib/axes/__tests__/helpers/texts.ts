/** Every text of the application by key and language, and the source that shows it. */
type Dict = Record<string, string>;
const files = import.meta.glob<Record<string, unknown>>(['../../../i18n/locales/**/*.ts', '!../../../i18n/locales/{browser,complete,full,same-as-english}/**'], { eager: true });
const TOPIC: Record<string, string> = { es: 'es', en: 'en', pt: 'pt', courseEs: 'es', courseEn: 'en', coursePt: 'pt', stepsEs: 'es', stepsEn: 'en', stepsPt: 'pt' };

export const TEXTS: Map<string, Map<string, string>> = (() => {
  const by = new Map<string, Map<string, string>>();
  const add = (lang: string, d: unknown) => {
    if (d && typeof d === 'object') for (const [k, v] of Object.entries(d as Dict)) if (typeof v === 'string') (by.get(k) ?? by.set(k, new Map()).get(k)!).set(lang, v);
  };
  for (const [f, m] of Object.entries(files)) {
    const lang = /\/([a-z]{2}(?:-[A-Z]{2})?)\.ts$/.exec(f)?.[1];
    if (lang) { for (const d of Object.values(m)) add(lang, d); continue; }
    for (const [name, d] of Object.entries(m)) if (TOPIC[name]) add(TOPIC[name]!, d);
  }
  return by;
})();
export const english = (key: string): string => TEXTS.get(key)?.get('en') ?? '';

export const SOURCES: ReadonlyArray<readonly [string, string]> = Object.entries(import.meta.glob<string>(
  ['/src/**/*.svelte', '/src/**/*.ts', '!/src/**/__tests__/**', '!/src/lib/i18n/locales/**', '!/src/lib/i18n/variants/**', '!/src/**/*.generated.ts'],
  { eager: true, query: '?raw', import: 'default' },
)).map(([f, s]) => [f.replace('/src/', ''), s] as const);

/** The lines that name a key whole. */
export function usesOf(key: string): Array<{ file: string; line: string }> {
  const out: Array<{ file: string; line: string }> = [];
  for (const [file, s] of SOURCES) {
    if (!s.includes(key)) continue;
    for (const line of s.split('\n')) if ([`'${key}'`, `"${key}"`, `\`${key}\``].some((q) => line.includes(q))) out.push({ file, line });
  }
  return out;
}
const opened = new Set(SOURCES.flatMap(([, s]) => [...s.matchAll(/`([\w.+-]*)\$\{/g)].map((m) => m[1]!)).filter((p) => p.includes('.')));
/** Whether some source builds the key from a part of it. */
export const builtFrom = (key: string): string[] => [...opened].filter((p) => key.startsWith(p));
