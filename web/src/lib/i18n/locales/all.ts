/**
 * Every dictionary on disk, including the ones the application does not offer.
 *
 * ── Why this file exists, and why nothing in `src/` may import it ──
 *
 * `store.svelte.ts` used to import all fourteen locales so that re-enabling
 * one would be a single edit. The cost of that convenience was not visible
 * until the landing and the blog were measured: the eleven locales the app
 * refuses to switch to were **2.0 MB of the 14.6 MB bundle** — the single
 * largest item in it, ahead of the solver and ahead of Three.js — and every
 * reader of a blog post downloaded all of them to read a page that exists in
 * three languages.
 *
 * They are unreachable at runtime, not merely unused: `setLocale` refuses a
 * code that is not offered, `detectBrowserLocale` only ever returns an offered
 * one, and no production caller passes a locale to `tAt`. Nothing but tests
 * ever read them.
 *
 * So the store now imports the three the app speaks, and the other eleven live
 * here. The translation work is kept — that was the point of holding on to
 * them — and the parity gates still read every one, because they import this
 * file. What changed is that a browser no longer does.
 *
 * Re-enabling a locale is still a single edit, just in the other direction:
 * add it to `dicts` in store.svelte.ts and to OFFERED_LOCALES.
 *
 * IMPORTANT: importing this from application code silently puts all fourteen
 * back into the bundle. `no-all-locales-in-app.test.ts` fails if anything
 * under `src/` outside `__tests__` does.
 */
import type { Translations } from '../types';
import es from './es';
import en from './en';
import pt from './pt';
import de from './full/de';
import fr from './full/fr';
import it from './full/it';
import tr from './full/tr';
import hu from './full/hu';
import hi from './hi';
import zh from './full/zh';
import nl from './full/nl';
import ru from './full/ru';
import id from './full/id';
import ja from './full/ja';
import vi from './full/vi';
import ko from './full/ko';
import pl from './full/pl';
import ar from './ar';
import steelEs from './steel/es';
import steelEn from './steel/en';
import steelPt from './steel/pt';
import { stepsEs, stepsEn, stepsPt } from './steps';
import stepsDe from './steps/de';
import stepsFr from './steps/fr';
import stepsTr from './steps/tr';
import stepsHu from './steps/hu';
import stepsIt from './steps/it';
import stepsZh from './steps/zh';
import stepsNl from './steps/nl';
import stepsRu from './steps/ru';
import stepsId from './steps/id';
import stepsJa from './steps/ja';
import stepsVi from './steps/vi';
import stepsKo from './steps/ko';
import stepsPl from './steps/pl';
import { isComplete } from '../offered';

/**
 * Every dictionary that exists, offered or not. Gates only.
 *
 * The steel spread mirrors `dicts` in store.svelte.ts, and it has to.
 *
 * The point of this module is that a gate reading it sees what the application
 * ships. #135 folded `locales/steel/*` into es/en/pt without touching `es.ts`
 * — those files hold zero `steel.*` keys — so listing the base dictionaries
 * alone would hand every gate that walks this file a view of the three offered
 * locales with an entire PRO namespace missing from it.
 *
 * Nothing reads a `steel.*` key through here today, so the divergence would
 * not have shown up as a failure. It would have shown up as a gate quietly
 * covering less than it claims, which is the failure mode this file was split
 * out to avoid rather than to introduce.
 */
export const ALL_DICTS: Record<string, Translations> = {
  es: { ...es, ...steelEs, ...stepsEs },
  en: { ...en, ...steelEn, ...stepsEn },
  pt: { ...pt, ...steelPt, ...stepsPt },
  de: { ...de, ...stepsDe }, fr: { ...fr, ...stepsFr }, tr: { ...tr, ...stepsTr }, hu: { ...hu, ...stepsHu }, it: { ...it, ...stepsIt }, zh: { ...zh, ...stepsZh }, nl: { ...nl, ...stepsNl }, ko: { ...ko, ...stepsKo }, pl: { ...pl, ...stepsPl }, vi: { ...vi, ...stepsVi }, ja: { ...ja, ...stepsJa }, id: { ...id, ...stepsId }, ru: { ...ru, ...stepsRu },
  hi, ar,
};

/** Every locale with a dictionary on disk. Gates only. */
export function allShippedLocales(): string[] {
  return Object.keys(ALL_DICTS);
}

/** One dictionary by code, offered or not. Gates only. */
export function allDictFor(locale: string): Record<string, string> {
  return (ALL_DICTS[locale] ?? {}) as Record<string, string>;
}

export function completeLocales(): string[] {
  return ['es', 'en', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'].filter(isComplete);
}

export function partialLocales(): string[] {
  const complete = completeLocales();
  return ['de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'].filter((l) => !complete.includes(l));
}
