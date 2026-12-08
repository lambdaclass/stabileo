import es from '../locales/es';
import en from '../locales/en';
import pt from '../locales/pt';
import steelEs from '../locales/steel/es';
import steelEn from '../locales/steel/en';
import steelPt from '../locales/steel/pt';
import { buildOverlay } from './apply';
import { VARIANT_RULES } from './rules';

const BASE: Record<string, Record<string, string>> = {
  es: { ...es, ...steelEs } as Record<string, string>,
  en: { ...en, ...steelEn } as Record<string, string>,
  pt: { ...pt, ...steelPt } as Record<string, string>,
};

/** Every variant's overlay, generated from its rules and its language's whole dictionary. */
export function variantOverlays(): Record<string, Record<string, string>> {
  return Object.fromEntries(
    Object.entries(VARIANT_RULES).map(([id, rules]) => [id, buildOverlay(BASE[id.split('-')[0]], rules)]),
  );
}

export function overlaySource(overlay: Record<string, string>): string {
  const lines = Object.entries(overlay).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
  return `const overlay: Record<string, string> = {\n${lines.join('\n')}\n};\n\nexport default overlay;\n`;
}
