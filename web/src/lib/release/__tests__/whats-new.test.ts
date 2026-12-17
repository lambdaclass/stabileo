import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { RESULTS_CHANGED_IN, WHATS_NEW_STORAGE_KEY, shouldShowWhatsNew, dismissWhatsNew, isFirstVisit, releaseNotesUrl } from '../whats-new';
import { buildPublicLocales } from '../../i18n/offered-research';
import { APP_VERSION } from '../../build-info';

function memoryStore(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

const repo = resolve(__dirname, '../../../../..');

describe("what's-new notice", () => {
  it('shows until dismissed, then stays dismissed for this release', () => {
    const s = memoryStore();
    expect(shouldShowWhatsNew(s)).toBe(true);
    dismissWhatsNew(s);
    expect(s.getItem(WHATS_NEW_STORAGE_KEY)).toBe(RESULTS_CHANGED_IN);
    expect(shouldShowWhatsNew(s)).toBe(false);
  });

  it('comes back when a later release changes results', () => {
    expect(shouldShowWhatsNew(memoryStore({ [WHATS_NEW_STORAGE_KEY]: '0.1.0' }))).toBe(true);
  });

  it('is not shown without storage (it would reappear on every open)', () => {
    expect(shouldShowWhatsNew(null)).toBe(false);
    const throwing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(shouldShowWhatsNew(throwing)).toBe(false);
    expect(() => dismissWhatsNew(throwing)).not.toThrow();
  });

  it('is for someone who was here before: the public site alone leaves no result that could have changed', () => {
    const keys = (...names: string[]) => ({ length: names.length, key: (i: number) => names[i] ?? null });
    expect(isFirstVisit(keys())).toBe(true);
    expect(isFirstVisit(keys('stabileo-lang', 'stabileo-lang-manual', 'stabileo-theme', 'unrelated'))).toBe(true);
    for (const used of ['stabileo-workspace', 'stabileo-autosave', 'dedaliano-autosave', 'stabileo-results-disclaimer', WHATS_NEW_STORAGE_KEY, 'liveCalc']) {
      expect(isFirstVisit(keys('stabileo-lang', used)), used).toBe(false);
    }
    expect(isFirstVisit(null)).toBe(false);
  });

  it('links notes that exist in the repository, in each offered language', () => {
    for (const [locale, file] of [['en', ''], ['es', '.es'], ['pt', '.pt'], ['de', '.de'], ['fr', '.fr'], ['tr', '.tr'], ['it', '.it']] as const) {
      const url = releaseNotesUrl(locale);
      expect(url).toBe(`https://github.com/lambdaclass/stabileo/blob/main/docs/releases/v${RESULTS_CHANGED_IN}${file}.md`);
      expect(existsSync(resolve(repo, `docs/releases/v${RESULTS_CHANGED_IN}${file}.md`))).toBe(true);
    }
  });

  it('preserves the English fallback for older releases without a translation', () => {
    for (const locale of ['de', 'fr', 'tr']) {
      for (const version of ['0.2.0', '0.3.0', '0.5.0']) {
        expect(releaseNotesUrl(locale, version)).toBe(`https://github.com/lambdaclass/stabileo/blob/main/docs/releases/v${version}.md`);
      }
    }
    for (const locale of ['de', 'fr', 'tr']) {
      expect(releaseNotesUrl(locale, '0.4.0')).toBe(`https://github.com/lambdaclass/stabileo/blob/main/docs/releases/v0.4.0.${locale}.md`);
      expect(releaseNotesUrl(locale, '0.6.0')).toBe(`https://github.com/lambdaclass/stabileo/blob/main/docs/releases/v0.6.0.${locale}.md`);
    }
    expect(RESULTS_CHANGED_IN).toBe('0.6.2');
    expect(shouldShowWhatsNew(memoryStore({ [WHATS_NEW_STORAGE_KEY]: '0.6.1' }))).toBe(true);
  });

  it('the app version is package.json\'s, and the notice is not for a future release', () => {
    const pkg = JSON.parse(readFileSync(resolve(repo, 'web/package.json'), 'utf8'));
    expect(APP_VERSION).toBe(pkg.version);
    const cmp = (a: string, b: string) => a.split('.').map(Number).reduce((r, x, i) => r || x - Number(b.split('.')[i]), 0);
    expect(cmp(RESULTS_CHANGED_IN, pkg.version)).toBeLessThanOrEqual(0);
  });
});


it('links Hungarian release notes that exist in the repository', () => {
  expect(releaseNotesUrl('hu')).toBe(`https://github.com/lambdaclass/stabileo/blob/main/docs/releases/v${RESULTS_CHANGED_IN}.hu.md`);
  expect(existsSync(resolve(repo, `docs/releases/v${RESULTS_CHANGED_IN}.hu.md`))).toBe(true);
});

it('links Chinese release notes that exist in the repository', () => {
  expect(releaseNotesUrl('zh')).toBe(`https://github.com/lambdaclass/stabileo/blob/main/docs/releases/v${RESULTS_CHANGED_IN}.zh.md`);
  expect(existsSync(resolve(repo, `docs/releases/v${RESULTS_CHANGED_IN}.zh.md`))).toBe(true);
});

it.each(['nl', 'it', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'])('links %s release notes that exist in the repository', locale => {
  expect(releaseNotesUrl(locale)).toBe(`https://github.com/lambdaclass/stabileo/blob/main/docs/releases/v${RESULTS_CHANGED_IN}.${locale}.md`);
  expect(existsSync(resolve(repo, `docs/releases/v${RESULTS_CHANGED_IN}.${locale}.md`))).toBe(true);
});

it.each(['nl', 'it'])('uses %s only when that earlier release has translated notes', locale => {
  expect(releaseNotesUrl(locale, '0.4.0')).toMatch(new RegExp('v0\\.4\\.0\\.' + locale + '\\.md$'));
  expect(existsSync(resolve(repo, `docs/releases/v0.4.0.${locale}.md`))).toBe(true);
  expect(releaseNotesUrl(locale, '0.5.0')).toMatch(/v0\.5\.0\.md$/);
});

it.each(buildPublicLocales(true))('known wrong result: #2613 — release links follow the actual %s publications', locale => {
  const versions = readdirSync(resolve(repo, 'docs/releases')).flatMap(name => /^v(\d+\.\d+\.\d+)\.md$/.exec(name)?.slice(1) ?? []);
  expect(versions).toContain(RESULTS_CHANGED_IN);
  for (const version of [...versions, '0.6.99', '1.0.0']) {
    const translated = `v${version}.${locale}.md`;
    const file = existsSync(resolve(repo, 'docs/releases', translated)) ? translated : `v${version}.md`;
    expect(releaseNotesUrl(locale, version).split('/').at(-1)).toBe(file);
  }
});
