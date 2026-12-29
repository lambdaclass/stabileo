import es from '../locales/es';
import en from '../locales/en';
import pt from '../locales/pt';
import steelEs from '../locales/steel/es';
import steelEn from '../locales/steel/en';
import steelPt from '../locales/steel/pt';
import { applyVariantRules, buildOverlay } from './apply';
import { applyTermRules } from './concepts';
import { VARIANT_KEY_RULES, VARIANT_RULES } from './rules';
import { TERM_FIXES, VARIANT_TERMS } from './terms';

const BASE: Record<string, Record<string, string>> = {
  es: { ...es, ...steelEs } as Record<string, string>,
  en: { ...en, ...steelEn } as Record<string, string>,
  pt: { ...pt, ...steelPt } as Record<string, string>,
};

const NOUNS = new Map(Object.keys(TERM_FIXES).map((noun) => [noun, new RegExp(`(?<![\\p{L}])${noun.replace('í', '[ií]')}(?:s|es)?(?![\\p{L}])`, 'iu')]));
const has = (text: string, noun: string) => NOUNS.get(noun)!.test(text);
const agree = (from: string, to: string) =>
  from === to ? to : Object.entries(TERM_FIXES)
    .filter(([noun]) => has(to, noun) && !has(from, noun))
    .flatMap(([, fixes]) => fixes)
    .reduce((text, [wrong, right]) => text.replaceAll(wrong, right), to);

const changedEntries = (from: Record<string, string>, to: Record<string, string>) =>
  Object.fromEntries(Object.entries(to).filter(([key, text]) => text !== from[key]));

/** Every variant's overlay, generated from its rules and its language's whole dictionary. */
export function variantOverlays(): Record<string, Record<string, string>> {
  return Object.fromEntries(
    Object.entries(VARIANT_RULES).map(([id, rules]) => {
      const base = BASE[id.split('-')[0]];
      const terms = VARIANT_TERMS[id] ?? [];
      const termed = Object.fromEntries(Object.entries(base).map(([key, text]) => [key, agree(text, applyTermRules(text, BASE.en[key] ?? '', terms))]));
      const overlay = { ...changedEntries(base, termed), ...buildOverlay(termed, rules) };
      for (const { keys, rules: own } of VARIANT_KEY_RULES[id] ?? []) {
        for (const key of keys) {
          const text = applyVariantRules(overlay[key] ?? base[key], own);
          if (text === base[key]) delete overlay[key];
          else overlay[key] = text;
        }
      }
      return [id, Object.fromEntries(Object.entries(overlay).sort(([a], [b]) => (a < b ? -1 : 1)))];
    }),
  );
}

export function overlaySource(overlay: Record<string, string>): string {
  const lines = Object.entries(overlay).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
  return `const overlay: Record<string, string> = {\n${lines.join('\n')}\n};\n\nexport default overlay;\n`;
}
