/**
 * The gates that keep engine output translatable.
 *
 * The PR16 audit found Spanish sentences hardcoded inside pure modules: a Spanish-speaking
 * developer's defaults leaking into an app that ships fourteen locales. Fixing the strings
 * once is easy; keeping them fixed needs a test, because the natural way to add a new
 * warning is to type it.
 *
 * Four gates:
 *
 *   1. PURITY      — no module under lib/codes/ or lib/engine/loads/ imports the i18n store.
 *   2. NO PROSE    — no long user-facing literal survives in those modules.
 *   3. PARITY      — every key an engine can emit exists in en AND es, with the same
 *                    placeholders, and no locale has duplicate keys.
 *   4. NO BARE KEY — rendering every engine key in every locale never returns the key
 *                    itself, which is what `t()` does when a translation is missing.
 */
import { describe, it, expect } from 'vitest';
import { SOURCE_ROOT as SRC, profileSourceFiles, readProfileSource } from './profile-sources';
import { join, relative } from 'node:path';
import { tAt } from '../store.svelte';
import { allShippedLocales as shippedLocales, allDictFor as dictFor, completeLocales } from '../locales/all';
import { OCCUPANCY_TABLE_2025 } from '../../codes/cirsoc101/live-loads';
import { DEAD_TABLE_2025 } from '../../codes/cirsoc101/dead-loads';
import { BEHAVIOUR_TABLE_2018 } from '../../codes/cirsoc103/behaviour';
import { REGULATION_ROLES, optionsForRole } from '../../codes/roles';
import { KLL_REASONS } from '../../codes/families/kll-reduction';
import { BD_REDUCTION } from '../../codes/bangladesh/bnbc-loads';
import { PK_REDUCTION } from '../../codes/pakistan/bcp-loads';
import { CL_REDUCTION } from '../../codes/chile/nch1537-loads';
import { BO_REDUCTION } from '../../codes/bolivia/nb-loads';
import { ID_REDUCTION } from '../../codes/indonesia/sni-loads';

/** Directories that must stay free of i18n imports and of prose. */
const PURE_DIRS = ['lib/codes', 'lib/engine/loads'];

const pureFiles = profileSourceFiles(PURE_DIRS, /\.ts$/);

/**
 * Strip everything that is legitimately not a translatable string.
 *
 * Three exemptions, each narrow and each justified:
 *
 *   - Comments. Obviously.
 *   - `clause(...)` annotation arguments — never rendered, see `ClauseRef.label`.
 *   - The `REGULATIONS` registry's `title`, `instrument` and `published` fields. These are
 *     the official titles of Argentine legal instruments ("Reglamento Argentino de
 *     Estructuras de Hormigón", "Boletín Oficial de la República Argentina"). Translating
 *     the name of a law misidentifies it; a citation has to read as the thing being cited.
 *     The regulation's *short name* is separately keyed and localisable.
 *   - Messages inside `throw new Error(...)`, which are for developers reading a stack
 *     trace, not users.
 */
function strippedSource(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    // Tolerant of non-literal arguments: `clause('cirsoc-201', edition, 'Tabla 25.3.1', …)`
    // passes the edition as a variable, which a literals-only pattern would miss.
    .replace(/clause\((?:[^()']|'(?:[^'\\]|\\.)*')*\)/g, 'clause()')
    .replace(/^\s*(?:title|instrument|published):\s*'(?:[^'\\]|\\.)*',?$/gm, '')
    .replace(/throw new Error\(\s*(?:'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)(?:\s*\+\s*(?:'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`))*\s*,?\s*\)/g, 'throw new Error()');
}

describe('engine purity — pure modules never reach the i18n store', () => {
  it('finds the modules it is supposed to be guarding', () => {
    // A gate that silently guards nothing is worse than no gate.
    expect(pureFiles.length).toBeGreaterThan(10);
  });

  it('never imports from lib/i18n', () => {
    const offenders: string[] = [];
    for (const file of pureFiles) {
      const src = readProfileSource(file);
      if (/from\s+'[^']*i18n[^']*'/.test(src)) offenders.push(relative(SRC, file));
    }
    expect(offenders, 'pure modules must return { key, params }, not translated text')
      .toEqual([]);
  });

  it('holds no long user-facing prose literal', () => {
    // 45 characters is past any identifier, unit, clause number or CSS class and well into
    // sentence territory. Accents are the other tell: an engine has no business typing "ó".
    const offenders: Array<{ file: string; text: string }> = [];
    for (const file of pureFiles) {
      const src = strippedSource(readProfileSource(file));
      for (const m of src.matchAll(/'((?:[^'\\\n]|\\.){45,})'/g)) {
        const text = m[1];
        if (/[áéíóúñÁÉÍÓÚÑ¿¡]/.test(text) || /\s\w+\s\w+\s\w+\s/.test(text)) {
          offenders.push({ file: relative(SRC, file), text: text.slice(0, 70) });
        }
      }
    }
    expect(offenders, 'move this text to the locale files and emit msg(key, params)')
      .toEqual([]);
  });
});

// ─── Key inventory ───────────────────────────────────────────────

/** Every key any engine can emit, harvested from the sources. */
function engineKeys(): string[] {
  const keys = new Set<string>();
  for (const file of pureFiles) {
    const src = readProfileSource(file);
    for (const m of src.matchAll(/msg\(\s*'([\w.]+)'/g)) keys.add(m[1]);
    // Keys carried as plain fields: labelKey, noteKey, explanationKey, nameKey.
    for (const m of src.matchAll(/(?:labelKey|noteKey|nameKey|explanationKey):\s*'([\w.]+)'/g)) {
      keys.add(m[1]);
    }
    // Template-built keys such as `loads.occupancy.${key}` cannot be harvested this way;
    // they are covered by the table-driven test below.
    for (const m of src.matchAll(/key:\s*'((?:loadPlan|regulations|revisions|codes|loads|maturity)\.[\w.]+)'/g)) {
      keys.add(m[1]);
    }
  }
  return [...keys].sort();
}

/**
 * The locales an engine key MUST be defined in.
 *
 * Was `['en', 'es']`, which was right while those were the two the picker offered. PR20 narrowed
 * the picker to English, Español and Português (`OFFERED_LOCALES`), and this list is what makes
 * that a promise rather than a label: a Portuguese reader was getting the load derivations, the
 * CIRSOC refusals and the provisional-drawing note in English, and no gate said so.
 *
 * Derived from `OFFERED_LOCALES` rather than restated, so narrowing or widening the picker moves
 * this with it and cannot leave a language offered but unguarded.
 */
const REQUIRED_LOCALES = completeLocales();

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

describe('locale parity for engine keys', () => {
  const keys = engineKeys();

  it('harvested a meaningful number of keys', () => {
    expect(keys.length).toBeGreaterThan(40);
  });

  it('defines every engine key in English and Spanish', () => {
    const missing: string[] = [];
    for (const locale of REQUIRED_LOCALES) {
      const dict = dictFor(locale);
      for (const k of keys) if (dict[k] === undefined) missing.push(`${locale}: ${k}`);
    }
    expect(missing).toEqual([]);
  });

  it('uses the same placeholders in every locale that defines the key', () => {
    // A translation that drops {edition} reintroduces the duplicate-label defect; one that
    // invents {level} renders a literal brace to the user.
    const mismatched: string[] = [];
    for (const k of keys) {
      const reference = placeholders(dictFor('en')[k] ?? '');
      for (const locale of shippedLocales()) {
        const text = dictFor(locale)[k];
        if (text === undefined) continue;
        const got = placeholders(text);
        if (got.join(',') !== reference.join(',')) {
          mismatched.push(`${k} [${locale}]: {${got}} vs en {${reference}}`);
        }
      }
    }
    expect(mismatched).toEqual([]);
  });

  it('never renders an engine key as its own text', () => {
    // `t()` returns the key when a translation is missing — that is how `maturity.validated`
    // once appeared in a badge. This catches it for every key in every shipped locale.
    const bare: string[] = [];
    for (const locale of shippedLocales()) {
      for (const k of keys) {
        if (tAt(k, locale) === k) bare.push(`${locale}: ${k}`);
      }
    }
    expect(bare).toEqual([]);
  });

  it('has no duplicate key in any locale file', () => {
    // Two entries for one key is a silent overwrite: the later wins and the earlier
    // translation is dead text nobody notices.
    const dups: string[] = [];
    for (const locale of shippedLocales()) {
      const src = readProfileSource(join(SRC, `lib/i18n/locales/${locale}.ts`));
      const seen = new Set<string>();
      for (const m of src.matchAll(/^\s*'([\w.]+)':/gm)) {
        if (seen.has(m[1])) dups.push(`${locale}: ${m[1]}`);
        seen.add(m[1]);
      }
    }
    expect(dups).toEqual([]);
  });
});

// ─── Table-driven keys the source harvester cannot see ───────────

describe('keys built from data rather than written out', () => {
  it('translates every reason of the shared live load reduction, for each code that uses it, in every shipped locale', () => {
    const missing: string[] = [];
    for (const rule of [BD_REDUCTION, PK_REDUCTION, CL_REDUCTION, BO_REDUCTION, ID_REDUCTION]) {
      for (const reason of KLL_REASONS) {
        const k = `${rule.prefix}.${reason}`;
        for (const locale of shippedLocales()) if (tAt(k, locale) === k) missing.push(`${locale}: ${k}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('translates every message the shared ASCE 7-16 code and panels build from a prefix, for each code on them, in every shipped locale', () => {
    const src = ['combinations.ts', 'imposed.ts', 'wind.ts', 'seismic.ts'].map((f) => join('lib/codes/asce7-16', f))
      .concat(['Risk716.svelte', 'Wind716.svelte', 'Seismic716.svelte'].map((f) => join('components/pro/load-codes/asce7-16', f)));
    const suffixes = new Set<string>(['combo.exception1', 'combo.exception1Not', 'seismic.derivation.site', 'seismic.derivation.ev', 'seismic.derivation.evZero', 'seismic.assumption.site',
      ...['I', 'II', 'III', 'IV'].map((c) => `risk.${c}`), ...['B', 'C', 'D'].map((x) => `wind.exposure.${x}`), ...['A', 'B', 'C', 'D', 'E', 'F'].map((c) => `seismic.site.${c}`)]);
    for (const f of src) {
      for (const m of readProfileSource(join(SRC, f)).matchAll(/`\$\{(code\.prefix|prefix|p)\}\.([\w.]+)`/g)) {
        if (m[2] === 'seismic' || m[2] === 'seismic.derivation' || m[2] === 'evZero' || m[2] === 'ev') continue;
        suffixes.add(m[1] === 'p' ? `seismic.${m[2]}` : m[2]!);
      }
    }
    expect(suffixes.size).toBeGreaterThan(60);
    const missing: string[] = [];
    for (const prefix of ['loads.pk', 'loads.id']) {
      for (const s of suffixes) {
        // Only Pakistan keeps the soft-ground rule that refuses class E past Ts.
        if (prefix === 'loads.id' && s === 'seismic.blocked.siteE') continue;
        for (const locale of shippedLocales()) if (tAt(`${prefix}.${s}`, locale) === `${prefix}.${s}`) missing.push(`${locale}: ${prefix}.${s}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('translates every Table 4.1 occupancy row in English and Spanish', () => {
    // `labelKey` is built as `loads.occupancy.${key}`, so a new table row ships with a
    // silently untranslated label unless something checks the whole table.
    const missing: string[] = [];
    for (const entry of OCCUPANCY_TABLE_2025) {
      for (const locale of REQUIRED_LOCALES) {
        if (tAt(entry.labelKey, locale) === entry.labelKey) {
          missing.push(`${locale}: ${entry.labelKey}`);
        }
      }
    }
    expect(missing).toEqual([]);
    expect(OCCUPANCY_TABLE_2025.length).toBeGreaterThan(50);
  });

  it('translates every Tabla 3.1 dead-load row in English and Spanish', () => {
    // Same shape as the occupancy table and the same failure: `loads.dead.${key}` is
    // built, so a row added without its label ships as the raw key in a selector.
    const missing: string[] = [];
    for (const entry of DEAD_TABLE_2025) {
      for (const locale of REQUIRED_LOCALES) {
        if (tAt(entry.labelKey, locale) === entry.labelKey) {
          missing.push(`${locale}: ${entry.labelKey}`);
        }
      }
    }
    expect(missing).toEqual([]);
    expect(DEAD_TABLE_2025.length).toBeGreaterThan(50);
  });

  it('translates every Tabla 5.1 structural system in English and Spanish', () => {
    // R divides the whole spectrum, so picking the wrong row is the most expensive
    // mistake available in the seismic workflow — the labels have to be readable.
    const missing: string[] = [];
    for (const entry of BEHAVIOUR_TABLE_2018) {
      for (const locale of REQUIRED_LOCALES) {
        if (tAt(entry.labelKey, locale) === entry.labelKey) {
          missing.push(`${locale}: ${entry.labelKey}`);
        }
      }
    }
    expect(missing).toEqual([]);
    expect(BEHAVIOUR_TABLE_2018.length).toBe(36);
  });

  it('translates every regulation option name in English and Spanish', () => {
    const missing: string[] = [];
    for (const role of REGULATION_ROLES) {
      for (const option of optionsForRole(role)) {
        for (const locale of REQUIRED_LOCALES) {
          if (tAt(option.nameKey, locale) === option.nameKey) {
            missing.push(`${locale}: ${option.nameKey}`);
          }
          // A name template that lost {edition} makes two editions indistinguishable.
          expect(dictFor(locale)[option.nameKey], `${option.nameKey} [${locale}]`)
            .toContain('{edition}');
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('translates every occupancy label distinctly, so the selector is usable', () => {
    for (const locale of REQUIRED_LOCALES) {
      const labels = OCCUPANCY_TABLE_2025.map((e) => tAt(e.labelKey, locale));
      const dup = labels.find((l, i) => labels.indexOf(l) !== i);
      expect(dup, `${locale}: two occupancy rows read identically`).toBeUndefined();
    }
  });
});
