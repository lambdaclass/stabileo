// A language still being translated renders English for what it lacks, so nothing at runtime
// notices a translation that stops half way; this gate does. A value equal to the English counts
// as translated only when listed in `same-as-english/<code>.ts`.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_DICTS, completeLocales, partialLocales } from '../locales/all';
import { OFFERED_LOCALES } from '../store.svelte';
import { SAME_AS_ENGLISH as deSame } from '../locales/same-as-english/de';
import { SAME_AS_ENGLISH as frSame } from '../locales/same-as-english/fr';
import { SAME_AS_ENGLISH as huSame } from '../locales/same-as-english/hu';
import { SAME_AS_ENGLISH as trSame } from '../locales/same-as-english/tr';
import { SAME_AS_ENGLISH as nlSame } from '../locales/same-as-english/nl';
import { SAME_AS_ENGLISH as itSame } from '../locales/same-as-english/it';
import { withSteelSame } from '../locales/same-as-english/steel';
import { POSTS } from '../../blog';
import { STANDING_PAGES } from '../../blog/pages';

const en = ALL_DICTS.en;
const enKeys = Object.keys(en);
const SAME: Record<string, readonly string[]> = { de: withSteelSame(deSame, 'de'), fr: withSteelSame(frSame, 'fr'), tr: withSteelSame(trSame, 'tr'), hu: withSteelSame(huSame, 'hu'), it: withSteelSame(itSame, 'it'), nl: withSteelSame(nlSame, 'nl') };
const BASELINE: Record<string, number> = JSON.parse(
  readFileSync(join(import.meta.dirname, 'coverage-baseline.json'), 'utf8'),
);

const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);

/** A placeholder glued to a word ("mode{s}") is a plural ending: a language whose plural is not a suffix leaves it out. */
const pluralEndings = (s: string) => new Set([...s.matchAll(/[\p{L})]\{(\w+)\}/gu)].map((m) => m[1]));

function placeholderMismatch(key: string, value: string): string | null {
  const optional = new Set([...pluralEndings(en[key]), ...pluralEndings(value)]);
  const want = names(en[key]).filter((n) => !optional.has(n)).sort().join(',');
  const got = names(value).filter((n) => !optional.has(n)).sort().join(',');
  return want === got ? null : `{${got}} vs en {${want}}`;
}

function translated(code: string): string[] {
  const dict = ALL_DICTS[code];
  const same = new Set(SAME[code] ?? []);
  return enKeys.filter(key => {
    if (!(key in dict)) return false;
    if (key === 'adv.failed' && dict[key] === '{analysis}: {error}') return en[key] === dict[key];
    return dict[key] !== en[key] || same.has(key) || !SAME[code];
  });
}

/** Published in English, Spanish and Portuguese; readers of the other languages get the English pages. */
const isWorkbook = (path: string) => path === '/learn' || path.startsWith('/learn/');

describe('the languages offered', () => {
  it('are each either complete or being translated, never neither', () => {
    const complete = completeLocales();
    const partial = partialLocales();
    for (const code of OFFERED_LOCALES) {
      expect(complete.includes(code) !== partial.includes(code), `${code}`).toBe(true);
    }
  });

  it('report how far each translation is', () => {
    const lines = partialLocales().map((code) => {
      const n = translated(code).length;
      return `${code}: ${n} of ${enKeys.length} keys (${((100 * n) / enKeys.length).toFixed(1)} %)`;
    });
    if (lines.length) console.info(`Translations in progress:\n  ${lines.join('\n  ')}`);
    expect(enKeys.length).toBeGreaterThan(10000);
  });
});

for (const code of OFFERED_LOCALES) {
  if (code === 'en') continue;
  describe(`${code}`, () => {
    const dict = ALL_DICTS[code];

    it('has no key the English no longer has', () => {
      const stale = Object.keys(dict).filter((k) => !(k in en));
      expect(stale, `${stale.length} stale key(s)`).toEqual([]);
    });

    it('keeps the English placeholders in every value', () => {
      const wrong = Object.keys(dict)
        .filter((k) => k in en && placeholderMismatch(k, dict[k]))
        .map((k) => `${k}: ${placeholderMismatch(k, dict[k])}`);
      expect(wrong).toEqual([]);
    });

    if (SAME[code]) {
      it('lists as same-as-English only keys whose value is the English', () => {
        const wrong = SAME[code].filter((k) => !(k in dict) || dict[k] !== en[k]);
        expect(wrong).toEqual([]);
      });
    }

    if (completeLocales().includes(code)) {
      it('has every key, and nothing left in English that is not meant to be', () => {
        const missing = enKeys.filter((k) => !(k in dict));
        expect(missing, `${missing.length} key(s) missing`).toEqual([]);
        if (SAME[code]) {
          const done = new Set(translated(code));
          const left = enKeys.filter((k) => !done.has(k));
          expect(left.length, `left as English: ${left.slice(0, 20).join(', ')}`).toBe(0);
        }
      });

      it('has every blog post and standing page written in it', () => {
        const posts = POSTS.filter((p) => !(p.i18n as Record<string, unknown>)[code]).map((p) => p.slug);
        const pages = STANDING_PAGES.filter((p) => !isWorkbook(p.path) && !(p.i18n as Record<string, unknown>)[code]).map((p) => p.path);
        expect({ posts, pages }).toEqual({ posts: [], pages: [] });
      });

      it('has the whole workbook written in it, or none of it', () => {
        const workbook = STANDING_PAGES.filter((p) => isWorkbook(p.path));
        const written = workbook.filter((p) => (p.i18n as Record<string, unknown>)[code]);
        expect(workbook.length).toBeGreaterThan(1);
        expect([0, workbook.length]).toContain(written.length);
      });
    } else {
      it('does not go backwards', () => {
        expect(BASELINE[code], `no baseline for ${code} in coverage-baseline.json`).toBeTypeOf('number');
        expect(translated(code).length).toBeGreaterThanOrEqual(BASELINE[code]);
      });

      it('is marked complete once it is', () => {
        expect(
          translated(code).length,
          `${code} translates every key: set COMPLETE = true in locales/full/${code}.ts`,
        ).toBeLessThan(enKeys.length);
      });
    }
  });
}

it('#2532 translates the discarded session history warning in every locale dictionary', () => {
  for (const [code, dict] of Object.entries(ALL_DICTS)) {
    expect.soft(dict['file.sessionHistoryDiscarded'], code).toContain('{names}');
  }
});

it.each([
  ['en', 'transverse component', 'point couple', 'upper extreme fiber', 'every attempt', 'independently'],
  ['es', 'componente transversal', 'par puntual', 'fibra extrema superior', 'todos los intentos', 'independiente'],
  ['pt', 'componente transversal', 'binário pontual', 'fibra extrema superior', 'todas as tentativas', 'independente'],
  ['de', 'Querkomponente', 'Einzelmoment', 'oberen Randfaser', 'alle Bearbeitungs-', 'unabhängig'],
  ['fr', 'composante transversale', 'couple ponctuel', 'fibre extrême supérieure', 'chaque tentative', 'indépendamment'],
  ['tr', 'enine bileşen', 'Tekil moment', 'en üst lif', 'tüm denemelerin', 'bağımsız'],
  ['hu', 'keresztirányú összetevő', 'Pontszerű nyomaték', 'felső szélső szál', 'valamennyi kitöltési', 'önállóan'],
  ['zh', '横向分量', '集中力偶', '上缘纤维', '每次作答', '独立'],
])('known wrong result: #1927 — %s distinguishes point forces from couples and names the grading conditions', (locale, transverse, couple, fiber, attempts, grading) => {
  const dict = ALL_DICTS[locale];
  const shape = dict['exam.explain.shape'].toLowerCase();
  expect(shape).toContain(transverse.toLowerCase());
  expect(shape).toContain(couple.toLowerCase());
  for (const key of ['edu.ex11Desc', 'edu.ex11DescP']) expect(dict[key]).toContain(fiber);
  for (const key of ['exam.revealAfterClose', 'exam.resultsLater']) expect(dict[key]).toContain(attempts);
  expect(dict['exam.gradedHere']).toContain(grading);
});

it('states the factor units, the modal estimate assumptions and the scope of explained methods', () => {
  const { hu, zh } = ALL_DICTS;
  expect(zh['course.plastic.limitOnly']).toMatch(/荷载系数[^。]*λ = \{history\}[^。]*。[^。]*倒塌荷载系数[^。]*λc = \{lambda\}/);
  expect(hu['course.plastic.limitOnly']).toMatch(/teherszorzó[^.]*λc = \{lambda\}/);
  expect(zh['knownIssue.NL-DYNAMIC-GAPS']).toContain('一阶瑞利估算适用于均匀的简支直梁');
  const notice = JSON.parse(readFileSync(join(import.meta.dirname, '../../provenance/result-changes/basic-plastic-2d-certified-limit.json'), 'utf8'));
  expect(notice.explanation.hu).toMatch(/lépésenkénti statikai és kinematikai módszer.*teherszorzó közölhető/i);
});

it('known wrong result: #1927 — review checks exam attempts, determinacy and rotary-inertia assumptions', () => {
  for (const key of ['exam.revealAfterClose', 'exam.resultsLater']) {
    expect.soft(ALL_DICTS.fr[key]).toContain('chaque tentative');
    expect.soft(ALL_DICTS.zh[key]).toContain('每次作答');
  }
  expect.soft(ALL_DICTS.de['edu.ex14Desc']).toContain('Klassifizieren Sie das Tragwerk');
  for (const locale of ['pt', 'tr']) expect.soft(ALL_DICTS[locale]['knownIssue.NL-DYNAMIC-GAPS']).toContain('Rayleigh');
});

it('known wrong result: #1551 — review publishes the continuous bound and combination warning in each translation', () => {
  const change = JSON.parse(readFileSync(join(import.meta.dirname, '../../provenance/result-changes/linear-second-order-critical-factor-2d.json'), 'utf8'));
  for (const [lang, bound, combination] of [
    ['es', 'continuas', 'combinaciones'], ['pt', 'contínuas', 'combinações'], ['de', 'kontinuierliche', 'Lastkombinationen'],
    ['fr', 'continues', 'combinaisons'], ['tr', 'sürekli', 'birleşim'], ['hu', 'folytonos', 'teherkombináció'], ['zh', '连续', '荷载组合'],
  ]) {
    expect.soft(change.explanation[lang], lang).toContain(bound);
    expect.soft(change.explanation[lang], lang).toContain(combination);
  }
});

it.each([
  ['en', 'uniform transverse load', 'normal stress at the upper', 'absolute', 'hinge history'],
  ['es', 'carga transversal uniforme', 'normal en la fibra extrema superior', 'absolutos', 'historial de rótulas'],
  ['pt', 'carga transversal uniforme', 'normal na fibra extrema superior', 'absolutos', 'histórico de rótulas'],
  ['de', 'quer zur stabachse', 'normalspannung in der oberen randfaser', 'beträge', 'gelenkverlauf'],
  ['fr', 'charge transversale uniforme', 'normale en fibre extrême supérieure', 'valeurs absolues', 'historique des rotules'],
  ['tr', 'düzgün yayılı enine yük', 'üst lifteki normal gerilme', 'mutlak', 'mafsal geçmişi'],
  ['hu', 'egyenletes keresztirányú', 'normálfeszültséget a felső szélső szálban', 'abszolút', 'csuklók kialakulása'],
  ['zh', '横向均布荷载', '上缘纤维的正应力', '绝对值', '塑性铰形成过程'],
] as const)('known wrong result: #1927 — %s identifies the load direction, stress fiber and magnitude convention', (lang, transverse, fiber, magnitude, history) => {
  const d = ALL_DICTS[lang];
  expect.soft(d['exam.explain.shape']!.toLowerCase()).toContain(transverse);
  for (const k of ['edu.ex11Desc', 'edu.ex11DescP']) expect.soft(d[k]!.toLowerCase()).toContain(fiber);
  expect.soft(d['edu.ex4DescP']!.toLowerCase()).toContain(magnitude);
  const notice = JSON.parse(readFileSync(join(import.meta.dirname, '../../provenance/result-changes/basic-plastic-2d-certified-limit.json'), 'utf8'));
  expect(notice.explanation[lang].toLowerCase()).toContain(history);
});

it('known wrong result: #1927 — free-body instructions and timed writing and hand-in messages preserve their placeholders', () => {
  const freeBody = Object.keys(en).filter(k => k === 'edu.signs' || k.startsWith('edu.fb.'));
  const timed = ['refresh', 'loading', 'duration', 'minutes', 'opens', 'closes', 'noClose', 'notYetOpen', 'start', 'startNow', 'revealOnSubmit', 'revealAfterClose', 'conflictingSave', 'startWarning', 'timeLeft', 'saving', 'saved', 'unsaved', 'saveFailed', 'submit', 'submitWarning', 'submitNow', 'keepAnswering', 'submitFailed', 'autoSubmitted', 'lateSubmit', 'submittedAt', 'resultsLater', 'resultsLaterNoDate'].map(k => 'exam.' + k);
  for (const code of ['ar', 'hi', 'id', 'it', 'ja', 'ko', 'ru']) {
    for (const key of [...freeBody, ...timed, 'exam.privacy', 'exam.score', 'exam.cannotGrade', 'plastic.uncertified', 'plastic.uncertifiedToast', 'knownIssue.NL-DYNAMIC-MODES', 'knownIssue.NL-UNCONVERGED-INCREMENT']) {
      const value = ALL_DICTS[code]![key];
      expect(value, code + ' ' + key).toBeTruthy();
      expect(names(value).sort()).toEqual(names(en[key]).sort());
    }
  }
});

it('known wrong result: #1927 — localized questions identify magnitude, station and room lifetime', () => {
  for (const [lang, axial, moment] of [['de', 'max |N|', 'max |M|'], ['zh', '轴力的最大绝对值', '弯矩的最大绝对值']]) {
    for (const suffix of ['', 'P']) {
      expect.soft(ALL_DICTS[lang]![`edu.ex7Desc${suffix}`]).toContain(axial);
      expect.soft(ALL_DICTS[lang]![`edu.ex11Desc${suffix}`]).toContain(moment);
    }
  }
  for (const lang of ['pt', 'tr', 'hu', 'zh']) {
    expect.soft(ALL_DICTS[lang]!['edu.dq.momentUnderLoad']).toContain('P');
    expect.soft(ALL_DICTS[lang]!['edu.ex12Desc']!.replaceAll('{P}', '')).toContain('P');
  }
  for (const lang of ['en', 'fr', 'de', 'pt', 'tr', 'hu', 'zh']) {
    expect.soft(ALL_DICTS[lang]!['edu.fb.reactionKnown']).not.toMatch(/1/);
  }
  for (const [lang, room] of [['es', 'sala'], ['de', 'Prüfungsraum'], ['fr', 'salle']]) {
    expect.soft(ALL_DICTS[lang]!['exam.startWarning']).toContain(room);
  }
});

it('known wrong result: #1927 — exam explanations and parameterized statements stay in the student language', () => {
  const keys = Object.keys(en).filter(k => /^exam\.(?:signin|unavailable\.|explain\.|force\.|measure\.)/.test(k) || /^edu\.ex\d+DescP$/.test(k));
  for (const locale of ['ar', 'id', 'it', 'ja', 'ko', 'ru']) {
    const dict = ALL_DICTS[locale]!;
    for (const key of keys) expect.soft(dict[key], locale + ' ' + key).toBeTruthy();
    expect.soft(dict['knownIssue.NL-DYNAMIC-GAPS']).toMatch(/r\/L > 0[.,]045/);
  }
  for (const [locale, dict] of Object.entries(ALL_DICTS)) {
    if (dict['edu.ex7Nmax']) expect.soft(dict['edu.ex7Nmax'], locale).toContain('max |N|');
    if (dict['edu.ex12Desc']) for (const key of ['edu.ex12Desc', 'edu.dq.momentUnderLoad']) {
      expect.soft(dict[key], locale).toContain('{a}');
      expect.soft(dict[key], locale).toContain('{P}');
    }
  }
  expect(ALL_DICTS.hi!['exam.explain.kinematic']).toContain('स्थैतिक अनिर्धार्यता की कोटि {degree}');
  for (const key of keys.filter(k => /^exam\.(?:force|measure)\./.test(k))) expect(ALL_DICTS.hi![key]).toMatch(/[ऀ-ॿ]/);
});

it('known wrong result: #1927 fixed truss prompts name the absolute axial force', () => {
  for (const [lang, magnitude] of Object.entries({ ar: 'المطلقة', hi: 'निरपेक्ष', id: 'mutlak', it: 'assoluto', ja: '絶対値', ko: '절댓값', ru: 'абсолютн' })) {
    expect.soft(ALL_DICTS[lang]!['edu.ex7Desc'], lang).toContain(magnitude);
  }
});

it('known wrong result: #1927 shared supports and grading labels are explained in the student language', () => {
  for (const lang of ['id', 'it', 'ja', 'ko', 'ru']) {
    const dict = ALL_DICTS[lang]!;
    expect.soft(dict['exam.explain.freeBody'], lang).toContain('{node}');
    for (const key of ['exam.yours', 'exam.correct', 'exam.notAnswered', 'exam.stepByStep']) expect.soft(dict[key], lang + ' ' + key).toBeTruthy();
  }
});

it('every locale translates the labels a student reads on the exam results page', () => {
  for (const [lang, dict] of Object.entries(ALL_DICTS)) {
    if (lang === 'en') continue;
    for (const key of ['exam.yours', 'exam.correct', 'exam.notAnswered', 'exam.stepByStep', 'exam.gradedHere', 'exam.yourDrawing']) {
      expect.soft(dict[key], lang + ' ' + key).toBeTruthy();
      expect.soft(dict[key], lang + ' ' + key).not.toBe(en[key]);
    }
  }
});

it('known wrong result: #1927 Arabic student prompts and the Arabic and Hindi teacher and admin controls are available', () => {
  const teacher = /^(exam\.assign\.|exam\.mine\.|admin\.settings\.assignments|edu\.author\.freeBody$)/;
  for (const [lang, pattern] of [['ar', /^exam\.(signin|unavailable\.|explain\.|force\.|measure\.)/], ['ar', teacher], ['hi', teacher]] as const) {
    const dict = ALL_DICTS[lang]!;
    for (const key of Object.keys(en).filter(k => pattern.test(k) || /^edu\.ex\d+DescP$/.test(k))) {
      expect.soft(dict[key], lang + ' ' + key).toMatch(lang === 'ar' ? /[\u0600-\u06ff]/ : /[\u0900-\u097f]/);
      expect.soft(dict[key]?.match(/\{\w+\}/g)?.sort() ?? []).toEqual(en[key]?.match(/\{\w+\}/g)?.sort() ?? []);
    }
    expect.soft(dict['knownIssue.NL-DYNAMIC-GAPS']).toContain('r/L > 0.045');
  }
});

it('known wrong result: #1927 the guide and hand-in window use the terms displayed to students', () => {
  for (const lang of ['en', 'es', 'fr']) expect.soft(ALL_DICTS[lang]!['edu.support.guidedZ']).toContain('Y');
  expect(en['exam.assign.revealAfterCloseHint']).toMatch(/hand-in/);
});

it('known wrong result: #1927 — review 02554e208: guided axis, signed upper-fiber stress, drawing label and Russian magnitudes', () => {
  for (const lang of ['de', 'hu']) {
    expect.soft(ALL_DICTS[lang]!['edu.support.guidedZ'], lang).toContain('Y');
    expect.soft(ALL_DICTS[lang]!['edu.support.guidedZ'], lang).not.toMatch(/\bZ\b/);
  }
  for (const [lang, signed] of [['de', 'mit Vorzeichen'], ['es', 'con signo'], ['fr', 'avec son signe']]) {
    for (const key of ['edu.ex11Desc', 'edu.ex11DescP']) expect.soft(ALL_DICTS[lang]![key], lang + ' ' + key).toContain(signed);
  }
  for (const lang of ['ar', 'id', 'it', 'ja', 'ko', 'ru']) expect.soft(ALL_DICTS[lang]!['exam.yourDrawing'], lang).toBeTruthy();
  const ru = ALL_DICTS.ru!;
  expect.soft(ru['edu.ex4Desc']).toContain('максимальные модули');
  expect.soft(ru['edu.ex11Desc']).toContain('со знаком');
  expect.soft(ru['edu.ex11Desc']).toContain('крайнем верхнем волокне');
  expect.soft(ru['edu.ex11Desc']).toContain('максимальный модуль изгибающего момента');
});

it('every locale that states Exercise 11 asks for the upper-fibre normal stress with its sign', () => {
  const signed: Record<string, string> = {
    en: 'signed normal stress', es: 'con signo', pt: 'com sinal', de: 'mit Vorzeichen', fr: 'avec son signe', tr: 'işaretiyle birlikte',
    hu: 'előjelével együtt', zh: '（带符号）', ru: 'со знаком', nl: 'met teken', ar: 'بإشارته', hi: 'चिह्न सहित', id: 'bertanda', it: 'con segno', ja: '符号付き', ko: '부호 있는',
    vi: 'có dấu',
    pl: 'ze znakiem',
  };
  for (const [lang, dict] of Object.entries(ALL_DICTS)) {
    for (const key of ['edu.ex11Desc', 'edu.ex11DescP']) {
      if (!dict[key] || (lang !== 'en' && dict[key] === en[key])) continue;
      expect.soft(signed[lang], lang).toBeDefined();
      expect.soft(dict[key], lang + ' ' + key).toContain(signed[lang]);
    }
  }
});

it.each([
  ['hi', 'निरपेक्ष', 'चिह्न सहित अभिलंब प्रतिबल'],
  ['id', 'nilai mutlak', 'tegangan normal bertanda di serat teratas'],
  ['it', 'valori assoluti', 'tensione normale con segno alla fibra superiore'],
  ['ja', '最大絶対値', '上縁の符号付き垂直応力'],
  ['ko', '최대 절댓값', '상연의 부호 있는 수직응력'],
  ['ru', 'максимальные модули', 'нормальное напряжение со знаком'],
] as const)('known wrong result: #1927 — %s asks the same Exercise 4 magnitude and Exercise 11 signed stress with and without parameters', (lang, magnitude, signedFiber) => {
  const d = ALL_DICTS[lang]!;
  for (const k of ['edu.ex4Desc', 'edu.ex4DescP']) expect.soft(d[k], `${lang} ${k}`).toContain(magnitude);
  for (const k of ['edu.ex11Desc', 'edu.ex11DescP']) expect.soft(d[k], `${lang} ${k}`).toContain(signedFiber);
});

it.each([
  ['id', null],
  ['it', null],
  ['ja', /[぀-ヿ一-鿿]/],
  ['ko', /[가-힯]/],
  ['ru', /[Ѐ-ӿ]/],
] as const)('known wrong result: #1927 — %s teacher and admin assignment controls are translated with their placeholders', (lang, script) => {
  const teacher = /^(exam\.assign\.|exam\.mine\.|admin\.settings\.assignments|edu\.author\.freeBody$)/;
  const dict = ALL_DICTS[lang]!;
  const keys = Object.keys(en).filter(k => teacher.test(k));
  expect(keys.length).toBeGreaterThan(40);
  for (const key of keys) {
    expect.soft(dict[key], lang + ' ' + key).toBeTruthy();
    if (script) expect.soft(dict[key], lang + ' ' + key).toMatch(script);
    expect.soft(dict[key]?.match(/\{\w+\}/g)?.sort() ?? [], lang + ' ' + key).toEqual(en[key]?.match(/\{\w+\}/g)?.sort() ?? []);
  }
  expect.soft(keys.filter(k => dict[k] === en[k] && en[k]!.length > 12), lang).toEqual([]);
});

it.each(['it', 'nl'])('#2613 — a changed English failure message needs review in %s', code => {
  const original = en['adv.failed'];
  const localized = ALL_DICTS[code]['adv.failed'];
  try {
    en['adv.failed'] = ALL_DICTS[code]['adv.failed'] = 'Analysis failed';
    expect(translated(code)).not.toContain('adv.failed');
  } finally {
    en['adv.failed'] = original;
    ALL_DICTS[code]['adv.failed'] = localized;
  }
});

it.each(['nl', 'it'])('known wrong result: #2613 — an English-only change invalidates the neutral %s template', code => {
  const original = en['adv.failed'];
  try {
    en['adv.failed'] = '{analysis} failed: {error}';
    expect(translated(code)).not.toContain('adv.failed');
  } finally {
    en['adv.failed'] = original;
  }
});

it('names the Z roller in every support dictionary', () => {
  for (const [locale, dict] of Object.entries(ALL_DICTS)) {
    expect(dict['pro.rollerZ'], locale).toBe(dict['pro.rollerY'].replace('Y', 'Z'));
  }
});

it('translates Explore, launcher search, mobile tabs and the material form in every offered language', () => {
  const keys = [
    ...enKeys.filter(key => key.startsWith('advCat.')),
    'advCat.search.label', 'advCat.search.placeholder', 'advCat.search.clear', 'advCat.search.results',
    'advCat.search.empty', 'advCat.search.emptyHint', 'advCat.search.step', 'advCat.search.stepOf',
    'table.addMaterial', 'tabBar.tabs', 'tabBar.switcher', 'tabBar.renameTab',
    'tabBar.tabName', 'whatif.atPlace', 'whatif.alongMember', 'whatif.show',
    'whatif.node', 'whatif.member', 'whatif.elements', 'whatif.showResults', 'whatif.showLoads', 'whatif.nodes', 'whatif.noLoads',
    'whatif.noSupports', 'whatif.factor', 'whatif.position', 'whatif.atNode',
    'whatif.pickMember', 'whatif.pickNode', 'whatif.manyNodes', 'whatif.supportN',
    'whatif.supportType', 'whatif.paint', 'whatif.paint.axial', 'whatif.paint.moment',
    'whatif.paint.ratio', 'whatif.resp.delta', 'whatif.resp.momentResultant', 'whatif.resp.shearResultant',
    'whatif.invalidPlacement', 'whatif.resp.moment', 'whatif.resp.shear', 'whatif.resp.axial',
    'whatif.resp.reaction', 'whatif.resp.original', 'whatif.resp.now', 'matEdit.nameLabel',
    'matEdit.e', 'matEdit.nu', 'matEdit.gamma', 'matEdit.fy',
    'matEdit.alpha', 'matEdit.extra', 'matEdit.fyHelp', 'matEdit.save',
    'matEdit.delete', 'matEdit.invent', 'materials.alphaInvalid',
    'materials.workbookAlphaInvalid', 'whatif.nodeTag', 'whatif.memberTag', 'whatif.thermalTerm',
    'materials.alphaHelp', 'whatif.paint.axialUnavailable', 'whatif.resp.momentBound', 'whatif.resp.shearBound',
  ];
  for (const [locale, dict] of Object.entries(ALL_DICTS)) {
    for (const key of keys) expect.soft(dict[key]?.trim(), locale + ' ' + key).toBeTruthy();
    expect.soft(dict['materials.alphaHelp'], locale).toMatch(/12.*12/);
  }
});

it('keeps the mode count and hidden-mechanism degree in both forms in every dictionary', () => {
  for (const [locale, dict] of Object.entries(ALL_DICTS)) {
    for (const suffix of ['', 'Plural']) {
      expect(names(dict['kinematic.mechanismDetected' + suffix]).sort(), locale).toEqual(['n']);
      expect(names(dict['kinematic.hiddenMechanism' + suffix]).sort(), locale).toEqual(['degree', 'n']);
    }
  }
});

it('counts mechanism modes in Chinese without a Latin plural suffix', () => {
  for (const key of ['kinematic.hiddenMechanism','kinematic.mechanismDetected']) expect(ALL_DICTS.zh[key]).not.toContain('{s}');
});

it.each(['custom-thermal-family', 'signed-thermal-expansion', 'invalid-thermal-coefficient'])('explains %s in every dictionary language', id => {
  const entry = JSON.parse(readFileSync(join(import.meta.dirname, '../../provenance/result-changes', id + '.json'), 'utf8'));
  for (const locale of Object.keys(ALL_DICTS)) for (const field of ['title', 'explanation']) {
    expect.soft(entry[field][locale]?.trim(), locale + ' ' + field).toBeTruthy();
    if (locale !== 'en') expect.soft(entry[field][locale]).not.toBe(entry[field].en);
  }
});

it('names the placement modes, groups and numbered destinations in every language', () => {
  for (const [locale, dict] of Object.entries(ALL_DICTS)) {
    expect.soft(dict['whatif.elements']?.trim(), locale).toBeTruthy();
    for (const key of ['whatif.node', 'whatif.member']) expect.soft(dict[key], locale + key).toContain('{n}');
    expect.soft(dict['whatif.atPlace'], locale).not.toBe(dict['whatif.position']);
  }
});

it('known wrong result: #2491 explains the stress comparison using the yield strength', () => {
  for (const [locale, dict] of Object.entries(ALL_DICTS)) expect.soft(dict['matEdit.fyHelp'], locale).toContain('σ/fy');
});

it('known wrong result: #2491 describes effective lengths for compression members and redundant forces in Korean', () => {
  const compression = { en: 'compression', es: 'comprimid', pt: 'comprimid', fr: 'comprim', de: 'Druck', hu: 'nyomott',
    tr: 'basınç', zh: '受压', ar: 'المضغوط', hi: 'संपीड़', id: 'tekan', it: 'compress', ja: '圧縮', ko: '압축', ru: 'сжат' };
  for (const [locale, term] of Object.entries(compression)) {
    expect.soft(ALL_DICTS[locale as keyof typeof compression]['advCat.fn.buckling.desc'], locale).toContain(term);
  }
  expect(Object.values(ALL_DICTS.ko).some(value => value.includes('여력') && value.includes('선택'))).toBe(false);
});
