import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { loadFile, serializeProject } from '../../store/file';
import { setWorkingCountry } from '../../store/working-country';
import { siteData } from '../../store/site.svelte';
import { addColumn } from '../edit-structure';
import { exampleWorks } from '../examples';
import { currentBuilding, startBuilding } from '../project';
import { worksListing } from '../works/listings';
import { projectCountry, ruleFor, ruleName, verdictOf, whyNot } from '../works/project-rule';
import { recordPour, recordTest, setCriterion, today, works } from '../works/records';
import { concretingReport } from '../works/report';
import { countriesJudged, ruleOf } from '../works/rules';
import { periodTo } from '../works/measure';
import { inForce, statusOf, summaryOf } from '../works/state';
import { lotOf, testResult } from '../works/strength';
import type { ControlMode, Pour, SpecimenSize, StrengthTest } from '../works/types';

const day = (n: number) => new Date(Date.parse(`${today()}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const by = { name: 'Ana', role: 'Dirección de obra' };
const tr = (k: string, p?: Record<string, string | number>) => (p ? `${k} ${Object.values(p).join(' ')}` : k);
const test = (size: SpecimenSize, v: number[], i = 0): StrengthTest => ({ id: `t${i}`, sampleId: `s${i}`, date: `2026-02-${String(i + 1).padStart(2, '0')}`, size, specimens: v.map((strength, k) => ({ mark: String(k), strength })), at: '', by: '' });
const pour = (fc: number, i = 0) => ({ id: `p${i}`, kind: 'pour', number: i + 1, date: `2026-01-${String(i + 1).padStart(2, '0')}`, fc, age: 28, samples: [{ id: `s${i}`, mark: `M${i}` }], deliveries: [], elements: [], at: '', by: '' }) as unknown as Pour;
const verdict = (country: string, fc: number, value: number, mode: ControlMode = 'mode1') => { const rule = ruleOf({ mode }, country); return verdictOf(testResult(test('150x300', [value, value]), '2026-01-01', rule), { fc, age: 28 }, rule); };
const series = (country: string, fc: number, values: number[], mode: ControlMode = 'mode1') => lotOf(values.map((_, i) => pour(fc, i)), values.map((v, i) => test('150x300', [v, v], i)), ruleOf({ mode }, country))[0]!;

afterAll(() => setWorkingCountry(null));

describe('the least a test may give, by country, on both sides', () => {
  it.each<[string, string, number, number, ControlMode?]>([
    ['AR', 'CIRSOC 200-2024, 6.2.3.7', 30, 26.5], ['AR', 'CIRSOC 200-2024, 6.2.3.7', 40, 36], ['AR', 'CIRSOC 200-2024, 6.2.4', 30, 30, 'mode2'],
    ['CO', 'NSR-10, C.5.6.3.3', 21, 17.5], ['CO', 'NSR-10, C.5.6.3.3', 35, 31.5], ['CO', 'NSR-10, C.5.6.3.3', 42, 37.8],
    ['PE', 'E.060, 5.6.3.3', 21, 17.5], ['PE', 'E.060, 5.6.3.3', 35, 31.5], ['PE', 'E.060, 5.6.3.3', 42, 37.8],
    ['EC', 'NEC-SE-HM, 9.7.4', 24, 20.5], ['EC', 'NEC-SE-HM, 9.7.4', 35, 31.5], ['EC', 'NEC-SE-HM, 9.7.4', 40, 36],
    ['ID', 'SNI 2847:2019, 26.12.3.1', 25, 21.5], ['ID', 'SNI 2847:2019, 26.12.3.1', 35, 31.5], ['ID', 'SNI 2847:2019, 26.12.3.1', 50, 45],
    ['BD', 'BNBC 2020, 5.12.3.3', 20, 16.5], ['BD', 'BNBC 2020, 5.12.3.3', 50, 46.5],
    ['MX', 'NTC-Concreto 2023, 16.7.2.2', 25, 21.5], ['MX', 'NTC-Concreto 2023, 16.7.2.2', 40, 36.5], ['MX', 'NTC-Concreto 2023, 16.7.2.2', 50, 45], ['MX', 'NTC-Concreto 2023, 16.7.2.2', 25, 20, 'mode2'],
  ])('%s (%s), %d MPa: %d MPa', (country, _clause, fc, least, mode) => {
    expect(verdict(country, fc, least, mode)).toBe('ok');
    expect(verdict(country, fc, least - 0.01, mode)).toBe('low');
  });
  it('the mean of three is asked for what is specified, 5 MPa more in mode 2 and 1.7 less in the Mexican class 2', () => {
    for (const country of countriesJudged()) {
      expect([country, series(country, 30, [30, 30, 30]).state]).toEqual([country, 'meets']);
      expect([country, series(country, 30, [30, 30, 29.9]).state]).toEqual([country, 'fails']);
    }
    expect([series('AR', 30, [35, 35, 35], 'mode2').state, series('AR', 30, [35, 35, 34.9], 'mode2').state]).toEqual(['meets', 'fails']);
    expect([series('MX', 30, [28.3, 28.3, 28.3], 'mode2').state, series('MX', 30, [28.3, 28.3, 28.2], 'mode2').state]).toEqual(['meets', 'fails']);
  });
  it('a second mode a country does not have is its only one', () => {
    expect(ruleOf({ mode: 'mode2' }, 'PE').limits(30)).toEqual(ruleOf({ mode: 'mode1' }, 'PE').limits(30));
  });
  it('the Mexican classes end where the text ends them, in MPa or in kg/cm²', () => {
    const one = ruleOf({ mode: 'mode1' }, 'MX'), two = ruleOf({ mode: 'mode2' }, 'MX');
    expect([24.4, 24.5166, 25, 70, 70.1].map((f) => one.limits(f) !== null)).toEqual([false, true, true, true, false]);
    expect([19.5, 19.6133, 35, 35.1].map((f) => two.limits(f) !== null)).toEqual([false, true, true, false]);
    expect(whyNot(one, 20, tr)).toBe('works.why.range NTC-Concreto 2023, 16.7.2.2');
    expect(whyNot(one, 25, tr)).toBe('');
  });
});

describe('what a test is, by country', () => {
  const state = (country: string, size: SpecimenSize, v: number[]) => testResult(test(size, v), '2026-01-01', ruleOf({ mode: 'mode1' }, country)).state;
  it('two large cylinders everywhere; of the small ones three, two or none', () => {
    for (const country of countriesJudged()) expect([country, state(country, '150x300', [30]), state(country, '150x300', [30, 30])]).toEqual([country, 'few', 'valid']);
    for (const country of ['AR', 'CO', 'ID', 'BD']) expect([country, state(country, '100x200', [30, 30]), state(country, '100x200', [30, 30, 30])]).toEqual([country, 'few', 'valid']);
    for (const country of ['PE', 'EC']) expect([country, state(country, '100x200', [30]), state(country, '100x200', [30, 30])]).toEqual([country, 'few', 'valid']);
    expect(state('MX', '100x200', [30, 30, 30])).toBe('size');
  });
  it('only CIRSOC 200 corrects the small cylinder and voids for spread', () => {
    const mean = (country: string) => testResult(test('100x200', [30, 30, 30]), '2026-01-01', ruleOf({ mode: 'mode1' }, country)).mean;
    expect(mean('AR')).toBeCloseTo(28.5, 9);
    expect(['CO', 'PE', 'EC', 'ID', 'BD'].map(mean)).toEqual([30, 30, 30, 30, 30]);
    expect([state('AR', '150x300', [25, 35]), state('CO', '150x300', [25, 35])]).toEqual(['spread', 'valid']);
  });
});

describe('a country whose criterion is not held', () => {
  it.each([['US', 'unread'], ['BR', 'unread'], ['CL', 'unread'], ['GB', 'unread'], ['TR', 'unread'], ['ES', 'lots'], ['IT', 'lots'], ['IN', 'lots']])('%s gives the result without a verdict and says why: %s', (country, why) => {
    expect(verdict(country, 30, 5)).toBe('unjudged');
    expect(series(country, 30, [5, 50, 30])).toMatchObject({ state: 'unjudged', limits: null, points: [{ value: 5, lowEach: false, runningMean: null }, { value: 50 }, { value: 30, runningMean: null }] });
    const rule = ruleOf({ mode: 'mode1' }, country);
    expect([whyNot(rule, 30, tr), ruleName({ criterion: { mode: 'mode1' } }, rule, tr)]).toEqual([`works.why.${why} `, 'works.rule.none']);
  });
  it('a criterion of the project\'s own judges anywhere, on both sides', () => {
    const rule = ruleOf({ mode: 'own', ownMean: 1, ownEach: 4 }, 'US'), at = (v: number) => verdictOf(testResult(test('150x300', [v]), '2026-01-01', rule), { fc: 30, age: 28 }, rule);
    expect([at(26), at(25.9)]).toEqual(['ok', 'low']);
    expect(whyNot(rule, 30, tr)).toBe('');
  });
});

describe('the country of the project', () => {
  beforeEach(() => { historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro'; });
  const build = (country: string) => {
    setWorkingCountry(country); modelStore.clear();
    modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
    startBuilding({ storeys: 1, height: 3, baseName: 'PB', storeyName: (n) => `P${n}` }, (k) => k);
    addColumn({ x: 0, y: 0 }, currentBuilding().levels[0]!.id, 0.3, 0.3);
    return currentBuilding().elements.find((e) => e.kind === 'column')!.uid;
  };
  const break_ = (uid: string, v: number) => {
    const p = recordPour({ elements: [uid], date: day(-40), fc: 30, age: 28, deliveries: [{ ticket: '1', volume: 1 }], samples: [{ mark: 'M1', delivery: 0 }] }, by);
    if ('problem' in p) throw new Error(p.problem);
    const x = recordTest({ sampleId: (works().records.find((r) => r.id === p.id) as Pour).samples[0]!.id, date: day(-12), size: '150x300', specimens: [{ mark: '1', strength: v }, { mark: '2', strength: v }] }, by);
    if ('problem' in x) throw new Error(x.problem);
  };
  it('comes from its codes, for every country with a criterion and the ones without', () => {
    for (const c of [...countriesJudged(), 'US', 'ES', 'IT', 'IN', 'CL', 'DE']) { build(c); expect([c, projectCountry()]).toEqual([c, c]); }
    for (const c of ['UY', 'JP', 'NG']) { build(c); expect([c, ruleFor(works()).limits(30)]).toEqual([c, null]); }
  });
  it('travels in the file: the same project gives the same verdict to a reader anywhere', async () => {
    const uid = build('CO'); break_(uid, 26);
    const file = serializeProject(), seen = () => [projectCountry(), statusOf(currentBuilding().elements.find((e) => e.kind === 'column')!.uid, works(), currentBuilding(), today()).state];
    expect(seen()).toEqual(['CO', 'low']);
    setWorkingCountry('US'); modelStore.clear();
    await loadFile(new File([file], 'site.ded'));
    expect(seen()).toEqual(['CO', 'low']);
  });
  it('without a criterion the element stays poured, nothing is held, and the record, the lists and the board say why', () => {
    const uid = build('US'); break_(uid, 5);
    const d = works(), b = currentBuilding();
    expect(statusOf(uid, d, b, today())).toMatchObject({ state: 'poured', samples: [{ status: { state: 'measured', result: { mean: 5 } } }] });
    expect(summaryOf(d, b, today()).toBreak).toEqual([]);
    expect(periodTo(today(), d, b).built.map((x) => x.hold)).toEqual([null]);
    const page = concretingReport(d, b, { project: 'P', tr, locale: 'en', volume: String, length: String, stress: (v) => `${v} MPa`, date: (x) => x });
    expect(page).toContain('works.test.unjudged'); expect(page).toContain('works.why.unread'); expect(page).not.toContain('CIRSOC'); expect(page).not.toContain('works.mode.mode1');
    const rows = () => worksListing('tests', works(), b, null, { tr, date: (x) => x, today: today() }).rows;
    expect(rows()).toMatchObject([{ least: null, state: 'works.test.unjudged' }]);
    setCriterion({ mode: 'own', ownMean: 0, ownEach: 3.5 });
    expect(statusOf(uid, works(), b, today()).state).toBe('low');
    expect(rows()).toMatchObject([{ state: 'works.test.low' }]); expect(rows()[0]!.least).not.toBeNull();
  });
  it('the example shows its low sample in any country', () => {
    for (const c of ['AR', 'MX', 'US', 'ES']) { setWorkingCountry(c); modelStore.clear(); exampleWorks((k) => k); expect([c, summaryOf(works(), currentBuilding(), today()).counts.low]).toEqual([c, 12]); }
    expect(siteData().works?.criterion.mode).toBe('own');
    expect(inForce(works().tests, []).length).toBe(3);
  });
});
