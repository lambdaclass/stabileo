import { expect, it } from 'vitest';
import { render } from 'svelte/server';
import { asymmetry, decodeRun, displacementOf, envelopeCurve, logStep, logValue, parseFigure, RATE_RANGE, restGeometry, sameSettings, snapFrame, thetaPeaks } from '../protocol';
import { summaryIn } from '../../summaries';
import papers from '../../../../../../research/papers.json';
import SnapChecks from '../SnapChecks.svelte';
import replay from '../../../../../../research/mechanics/vella-2024/reference-results/replay.json';
import study from '../../../../../../research/mechanics/vella-2024/reference-results/study.json';
import published from '../../../../../../research/mechanics/vella-2024/reference-results/published.json';
import comparison from '../../../../../../research/mechanics/vella-2024/reference-results/published_comparison.json';
import validation from '../../../../../../research/mechanics/vella-2024/VALIDATION.json';
import figureCsv from '../../../../../../research/mechanics/vella-2024/reference-results/fig2c_digitized.csv?raw';
import { paperClaims, snapStrings, translations } from '../strings';
import { snapCard } from '../card';
import { setLocale } from '../../../../lib/i18n/store.svelte';
import { PUBLIC_LOCALES } from '../../../../lib/i18n/offered';

it('replays a seeded run that snaps asymmetrically with the start branch’s critical points', () => {
  const run = decodeRun(replay);
  expect(run.outcome.snapped).toBe(true);
  expect(run.outcome.amplification).toBeGreaterThan(2);
  expect(run.critical.muA).toBeGreaterThan(run.critical.muStar);
  expect(run.critical.muA).toBeCloseTo(study.dynamics.critical.muA, 12);
  const k = snapFrame(run)!;
  expect(k).not.toBeNull();
  const delta = run.frames.map(f => Math.abs(f.t - run.outcome.tSnap!));
  expect(delta[k]).toBe(Math.min(...delta));
  expect(run.frames[0].x[0]).toBeCloseTo(0.5 - run.frames[0].x[run.settings.n] + 0.5, 12);
  expect(() => decodeRun({ ...replay, frames: [] })).toThrow();
  expect(() => decodeRun({ ...replay, critical: { ...replay.critical, muA: 0 } })).toThrow();
  expect(() => decodeRun({ ...replay, settings: { ...replay.settings, rate: Number.NaN } })).toThrow();
});

const JUMP = ['tSnap', 'muSnap', 'tEnd', 'thetaDuring', 'thetaDuringMuA', 'amplification', 'amplificationFromMuA'] as const;
const noSnap = () => {
  const times = new Set(replay.trace.t);
  const last = replay.frames.filter(f => f.t < replay.outcome.tSnap && times.has(f.t)).at(-1)!;
  const end = replay.trace.t.indexOf(last.t) + 1;
  return {
    ...replay,
    frames: replay.frames.filter(f => f.t <= last.t),
    trace: { t: replay.trace.t.slice(0, end), mu: replay.trace.mu.slice(0, end), height: replay.trace.height.slice(0, end),
      thetaMin: replay.trace.thetaMin.slice(0, end), thetaMax: replay.trace.thetaMax.slice(0, end) },
    outcome: { ...replay.outcome, snapped: false, ...Object.fromEntries(JUMP.map(k => [k, null])) },
  };
};

it('decodes a run without a snap as an explicit no-snap outcome, with no snap frame', () => {
  const run = decodeRun(noSnap());
  expect(run.outcome.snapped).toBe(false);
  expect(run.outcome.amplification).toBeNull();
  expect(snapFrame(run)).toBeNull();
  expect(Number.isFinite(run.outcome.thetaBefore)).toBe(true);
});

it('refuses a snap without finite snap values, and snap values without a snap', () => {
  for (const key of JUMP) {
    expect(() => decodeRun({ ...replay, outcome: { ...replay.outcome, [key]: null } }), key).toThrow('Invalid outcome');
    expect(() => decodeRun({ ...replay, outcome: { ...replay.outcome, [key]: Number.NaN } }), key).toThrow('Invalid outcome');
    expect(() => decodeRun({ ...noSnap(), outcome: { ...noSnap().outcome, [key]: 1 } }), key).toThrow('Invalid outcome');
  }
});

it('keeps every positive peak of |θ| on the logarithmic trace and counts the exact zeros', () => {
  const { points, zeros } = thetaPeaks({ t: [0, 1, 2, 3], thetaMin: [0, -3e-12, -1e-9, 0], thetaMax: [0, 2e-12, 4e-3, 0] });
  expect(points).toEqual([[1, 3e-12], [2, 4e-3]]);
  expect(zeros).toBe(2);
});

it('shows a failed row’s difference and tolerance with the same relative default when the flag is omitted', () => {
  const html = (relative?: boolean) => render(SnapChecks, { props: { s: translations.en, rows: [{ id: 'x', reference: 1, computed: 1.5, relative, observed: 0.5, tolerance: 0.25, passed: false, source: 'p. 1' }] } }).body.replace(/<!--[^>]*-->/g, '');
  expect(html()).toContain('✗ 50 % (not reproduced, tolerance 25 %)');
  expect(html(true)).toContain('✗ 50 % (not reproduced, tolerance 25 %)');
  expect(html(false)).toContain('✗ 0.5 abs. (not reproduced, tolerance 0.25 abs.)');
});

it('draws the stability diagram’s markers from the same study as its curves, in the curves’ height units', () => {
  const branch = study.diagram.inverted;
  const crossing = (value: (p: (typeof branch)[number]) => number) => {
    const k = branch.findIndex((p, i) => i > 0 && value(branch[i - 1]) > 0 && value(p) <= 0);
    const [a, b] = [value(branch[k - 1]), value(branch[k])];
    return branch[k - 1].height + ((branch[k].height - branch[k - 1].height) * a) / (a - b);
  };
  expect(Math.abs(crossing(p => p.spectrum.omega2_antisymmetric) - study.diagram.critical.heightA)).toBeLessThan(1e-4);
  expect(Math.abs(crossing(p => p.spectrum.omega2_symmetric) - study.diagram.critical.heightStar)).toBeLessThan(1e-4);
  expect(decodeRun(replay).critical.heightA).toBeCloseTo(study.diagram.critical.heightA, 9);
});

it('draws a strip that is mirror-symmetric when its heights are', () => {
  const { xy, cells } = restGeometry(4);
  expect(xy).toEqual([0, 0, 0.25, 0, 0.5, 0, 0.75, 0, 1, 0]);
  expect(cells).toEqual([0, 1, 1, 2, 2, 3, 3, 4]);
  expect(asymmetry([0, 1, 2, 1, 0])).toEqual([0, 0, 0, 0, 0]);
  expect(asymmetry([0, 1, 2, 3, 0])).toEqual([0, -2, 0, 2, 0]);
  expect(displacementOf([0, 0.5, 1], [0, 0.1, 0])).toEqual([0, 0, 0, 0.1, 0, 0]);
});

it('maps the logarithmic sliders to and from rates', () => {
  expect(logValue(RATE_RANGE, 60, 0)).toBe(0.005);
  expect(logValue(RATE_RANGE, 60, 60)).toBe(0.7);
  for (const r of [0.005, 0.03, 0.3, 0.7]) expect(Math.abs(logValue(RATE_RANGE, 60, logStep(RATE_RANGE, 60, r)) / r - 1)).toBeLessThan(0.05);
  const run = decodeRun(replay);
  expect(sameSettings(run.settings, { ...run.settings })).toBe(true);
  expect(sameSettings(run.settings, { ...run.settings, rate: run.settings.rate * 1.01 })).toBe(false);
});

it('keeps the evidence consistent with what the page states', () => {
  for (const c of validation.checks) expect(c.passed).toBe(c.observed <= c.tolerance);
  expect(comparison.checks.length).toBeGreaterThan(5);
  for (const c of comparison.checks) {
    expect(c.passed).toBe(c.observed <= c.tolerance);
    if (c.reference === undefined || c.computed === undefined) {
      expect(['fig2c-amplitude', 'fig2c-amplitude-one-end']).toContain(c.id);
      const rows = validation.differences.figure_2c.rows.filter(r => r.rate >= 0.04 && r.rate <= 0.1);
      const errors = rows.map(r => Math.abs(c.id === 'fig2c-amplitude' ? r.envelope_error : r.one_end_error)).sort((a, b) => a - b);
      expect(c.observed).toBeCloseTo((errors[Math.floor((errors.length - 1) / 2)] + errors[Math.floor(errors.length / 2)]) / 2, 12);
      continue;
    }
    const observed = c.relative ? Math.abs(c.computed / c.reference - 1) : Math.abs(c.computed - c.reference);
    expect(observed).toBeCloseTo(c.observed, 12);
  }
  expect(published.table_s1.rows).toHaveLength(30);
  const figure = parseFigure(figureCsv);
  expect(figure.simulation.length).toBeGreaterThan(100);
  expect(study.dynamics.seeded.find(p => p.rate === 0.005)!.amplification).toBeGreaterThan(10);
  expect(study.dynamics.seeded.find(p => p.rate === 0.7)!.amplification).toBeLessThan(2);
});

it('translates the experiment in every research locale with the same keys and placeholders', () => {
  const placeholders = (v: string) => [...v.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
  const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && !Array.isArray(v) ? keys(v).map(x => `${k}.${x}`) : [k]));
  const flat = (o: object): Record<string, string> => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : Array.isArray(v) ? v.map((x, i) => [`${k}.${i}`, x]) : Object.entries(flat(v)).map(([a, b]) => [`${k}.${a}`, b]))));
  const english = flat(translations.en);
  const titles = new Set<string>();
  try {
    for (const locale of PUBLIC_LOCALES) {
      setLocale(locale);
      const s = snapStrings();
      expect(keys(s).sort()).toEqual(keys(translations.en).sort());
      const mine = flat(s);
      for (const [k, v] of Object.entries(english)) {
        expect(mine[k].length, `${locale} ${k}`).toBeGreaterThan(0);
        expect(placeholders(mine[k]), `${locale} ${k}`).toEqual(placeholders(v));
      }
      expect(s.title).toBe(snapCard[locale as keyof typeof snapCard].title);
      titles.add(s.title);
    }
  } finally { setLocale('en'); }
  expect(titles.size).toBe(PUBLIC_LOCALES.length);
});

it('labels every source in every locale with the same pages, equations and figures as the evidence', () => {
  const shown = [...validation.checks.filter(c => 'reference' in c || c.source.startsWith('arXiv')), ...validation.not_reproduced];
  // The references are the numbers in a label: pages, equations (S17), figures 2(c), 0.096 → the same multiset in every language.
  const references = (label: string) => (label.replace(/(\d),(\d)/g, '$1.$2').match(/S?\d+(?:\.\d+)?/g) ?? []).sort();
  for (const [locale, strings] of Object.entries(translations)) {
    for (const c of shown) {
      const label = strings.sources[c.id];
      expect(label, `${locale} ${c.id}`).toBeTruthy();
      expect(references(label), `${locale} ${c.id}`).toEqual(references(c.source.replace(/^arXiv:2312\.13908v2 /, '').replace(/, read off the figure.*$/, '')));
    }
    expect(strings.citation.split('{title}'), locale).toHaveLength(2);
  }
});



it('rejects contradicted outcomes and invalid jump magnitudes or intervals', () => {
  expect(() => decodeRun({ ...replay, outcome: noSnap().outcome })).toThrow('Invalid outcome');
  const zero = { ...replay.outcome, thetaBefore: 0, amplification: null };
  expect(() => decodeRun({ ...replay, outcome: zero })).toThrow('Invalid outcome');
  const quiet = structuredClone(replay);
  for (const f of quiet.frames) if (f.t < 0) f.theta = 0;
  quiet.trace.t.forEach((_, i) => {
    if (i === 0 || quiet.trace.t[i - 1] < 0) quiet.trace.thetaMin[i] = quiet.trace.thetaMax[i] = 0;
  });
  expect(decodeRun({ ...quiet, outcome: { ...zero, thetaBeforeMuA: 0, amplificationFromMuA: null } }).outcome.amplification).toBeNull();
  expect(() => decodeRun({ ...replay, outcome: { ...zero, amplification: 0 } })).toThrow('Invalid outcome');
  expect(() => decodeRun({ ...replay, outcome: { ...replay.outcome, tEnd: replay.outcome.tSnap, thetaDuring: 0, amplification: 0 } })).toThrow('Invalid outcome');
  for (const key of ['amplification', 'amplificationFromMuA', 'thetaBefore', 'thetaDuring'])
    expect(() => decodeRun({ ...replay, outcome: { ...replay.outcome, [key]: -1 } })).toThrow('Invalid outcome');
  expect(() => decodeRun({ ...replay, outcome: { ...replay.outcome, tEnd: replay.outcome.tSnap - 1 } })).toThrow('Invalid outcome');
});

it('publishes each paper verdict and both sampling brackets', () => {
  expect(comparison.checks.filter(c => !c.passed)).toEqual(validation.not_reproduced);
  const transition = comparison.checks.find(c => c.id === 'fig2c-transition')!;
  const bracket = (pairs: number[][]) => {
    const k = pairs.findIndex((p, i) => i > 0 && p[1] < 2 && pairs[i - 1][1] >= 2);
    return [pairs[k - 1][0], pairs[k][0]];
  };
  const rateAtTwo = (points: number[][]) => {
    const [lo, hi] = bracket(points).map(rate => points.find(p => p[0] === rate)!);
    return lo[0] * (hi[0] / lo[0]) ** (Math.log(2 / lo[1]) / Math.log(hi[1] / lo[1]));
  };
  expect(transition.reference).toBeCloseTo(rateAtTwo(parseFigure(figureCsv).simulation), 12);
  expect(transition.computed).toBeCloseTo(rateAtTwo(study.dynamics.one_end.map(p => [p.rate, p.envelope])), 12);
  expect(transition).toMatchObject({
    passed: false,
    paper_bracket: bracket(parseFigure(figureCsv).simulation),
    model_bracket: bracket(study.dynamics.one_end.map(p => [p.rate, p.envelope])),
  });
});

it('uses the paper time coordinate even after the clamps stop', () => {
  for (const run of study.dynamics.figure_2a) {
    expect(run.paper_axis_mm.at(-1)).toBeCloseTo(run.time_s.at(-1)! * run.rate_m_s * 1000, 12);
  }
  expect(validation.checks.find(c => c.id === 'fig2a-rate')!.metric).toContain('0.001 * slope_mm_s / rate_m_s');
});

it('identifies truncated phases and the sense of the first seeded crossing', () => {
  const d = study.dynamics;
  const i = d.seeded.findIndex((p, i) => i > 0 && d.seeded[i - 1].amplification >= 2 && p.amplification < 2);
  expect(i).toBeGreaterThan(0);
  const [a, b] = d.seeded.slice(i - 1, i + 1);
  const fraction = Math.log(2 / a.amplification) / Math.log(b.amplification / a.amplification);
  expect(d.first_downward_crossing_A2).toBeCloseTo(a.rate * (b.rate / a.rate) ** fraction, 12);
  expect(d).toHaveProperty('truncated_settings');
  const records = d.truncated_settings;
  expect(records).toHaveLength(d.truncated_runs);
  for (const p of d.seeded) expect(p.truncated).toBe(records.some(r => r.sweep === 'seeded' && r.settings.rate === p.rate));
  for (const p of d.sensitivity) {
    const matches = records.filter(r => r.sweep === p.parameter && r.settings.rate === p.rate && Reflect.get(r.settings, p.parameter) === p.value);
    expect(p.truncated).toBe(matches.length > 0);
  }
  for (const p of [...d.seeded, ...d.sensitivity]) expect(p).toHaveProperty('truncated');
});

it('ends playback at the final solver state', () => {
  expect(replay.frames.at(-1)!.t).toBe(replay.trace.t.at(-1));
  expect(replay.frames.at(-1)!.height).toBe(replay.trace.height.at(-1));
});

it('offers the Wang catalogue summary and quantitative verdict in every research locale', () => {
  const paper = papers.papers.find(p => p.id === 'wang-2024')!;
  for (const locale of PUBLIC_LOCALES) {
    const copy = translations[locale as keyof typeof translations];
    if (locale !== 'en') expect(summaryIn(paper, locale)).not.toEqual(paper.summary);
    expect(copy.summary.symmetric).toBe('A < 2');
    expect(copy.summary.asymmetric).toBe('A ≥ 2');
    expect(copy.stale).toContain(copy.computedWith);
    expect(copy.reproduces.join(' ')).toContain('A < 2');
  }
});

it('records paper shortening and the physical clamp through startup, coasting and rest', () => {
  const { dynamics, units } = study;
  for (const run of dynamics.figure_2a) {
    const { t, mu, height } = run.trace;
    const paperMu = run.nominal_mu;
    expect(run.paper_mu).toEqual(mu);
    expect(paperMu).toHaveLength(t.length);
    const mmPerMu = 1000 * units.t_osc_simulations * run.rate_m_s / run.rate;
    for (const [i, value] of paperMu.entries()) {
      expect(mu[i]).toBeCloseTo(run.mu_star - run.travel_mm[i] / mmPerMu, 12);
      expect(value).toBeCloseTo(run.mu_star - run.paper_axis_mm[i] / mmPerMu, 12);
    }
    const ramp = dynamics.base.ramp;
    const start = dynamics.one_end_start;
    const timeFromRest = t[0] + (start - run.mu_star) / run.rate + ramp / 2;
    expect(timeFromRest).toBeGreaterThan(0);
    expect(timeFromRest).toBeLessThan(ramp);
    expect(mu[0]).toBeCloseTo(start - run.rate * timeFromRest ** 2 / (2 * ramp), 12);
    expect(mu[0]).toBeLessThan(paperMu[0]);
    const coasting = t.findIndex(time => time >= -1);
    expect(mu[coasting]).toBeCloseTo(paperMu[coasting], 12);
    expect(mu.at(-1)).toBe(mu.at(-2));
    expect(height.at(-1)).not.toBe(height.at(-2));
    expect(paperMu.at(-1)!).toBeLessThan(paperMu.at(-2)!);
    expect(mu.at(-1)!).toBeGreaterThan(paperMu.at(-1)!);
  }
});

it('rejects a positive observed midpoint in a no-snap result', () => {
  const quiet = noSnap();
  expect(decodeRun(quiet).outcome.snapped).toBe(false);
  const clipped = { ...replay, outcome: quiet.outcome, frames: replay.frames.map(f => ({ ...f, height: Math.min(f.height, 0) })),
    trace: { ...replay.trace, height: replay.trace.height.map(h => Math.min(h, 0)) } };
  expect(() => decodeRun(clipped)).toThrow('Invalid frames');
  for (const source of ['frame', 'trace']) {
    const trial = structuredClone(quiet);
    if (source === 'frame') trial.frames[2].height = trial.frames[2].z[trial.settings.n / 2] = 1;
    else trial.trace.height[2] = Number.EPSILON;
    expect(() => decodeRun(trial)).toThrow('Invalid outcome');
  }
});

it('compares both plotted envelopes to the digitized data at the paper rates', () => {
  const points = parseFigure(figureCsv).simulation.filter(([rate]) => rate <= 0.3);
  expect(validation.differences.figure_2c.rows.map(r => [r.rate, r.paper])).toEqual(points);
  for (const [sweep, key] of [[study.dynamics.one_end, 'one_end'], [study.dynamics.seeded, 'envelope']] as const) {
    const curve = envelopeCurve(sweep);
    for (const [i, p] of sweep.entries()) expect(curve[i]).toEqual([p.rate, Math.max(...p.phase_amplifications)]);
    for (const row of validation.differences.figure_2c.rows) {
      const i = curve.findIndex(([rate]) => rate >= row.rate);
      if (i === 0 && row.rate < curve[0][0]) {
        expect(row[key]).toBeNull();
        continue;
      }
      const [r1, a1] = curve[i];
      const [r0, a0] = curve[Math.max(0, i - 1)];
      const expected = r1 === row.rate ? a1 : a0 * (a1 / a0) ** (Math.log(row.rate / r0) / Math.log(r1 / r0));
      expect(row[key]).toBeCloseTo(expected, 10);
      expect(row[`${key}_error`]).toBeCloseTo(expected / row.paper - 1, 10);
    }
  }
});

it('refuses two individually finite inconsistent peak ratios', () => {
  for (const key of ['amplification','amplificationFromMuA']) {
    expect.soft(() => decodeRun({ ...replay, outcome: { ...replay.outcome, [key]: 1 } })).toThrow();
  }
});

it('refuses a missing or inconsistent terminal solver state', () => {
  expect.soft(() => decodeRun({ ...replay, frames: replay.frames.slice(0,-1) })).toThrow();
  const frames = structuredClone(replay.frames);
  frames.at(-1)!.height += Number.EPSILON;
  expect.soft(() => decodeRun({ ...replay, frames })).toThrow();
});

it('refuses negative physical speed', () => {
  expect(() => decodeRun({ ...replay, rate_m_s: -1 })).toThrow();
});

it('selects the solver crossing even between observations', () => {
  const run = decodeRun(replay);
  const [left, right] = run.frames.slice(2, 4);
  for (const [fraction, expected] of [[0.49, 2], [0.51, 3]]) {
    const tSnap = left.t + fraction * (right.t - left.t);
    expect(tSnap).toBeGreaterThan(left.t);
    expect(tSnap).toBeLessThan(right.t);
    expect(snapFrame({ frames: run.frames, outcome: { ...run.outcome, tSnap } })).toBe(expected);
  }
  for (const time of [run.frames[0].t - 1, run.frames.at(-1)!.t + 1])
    expect(() => decodeRun({ ...replay, outcome: { ...replay.outcome, tSnap: time, tEnd: time } })).toThrow();
});

it('distinguishes tiny discrepancies from exact agreement', () => {
  const html = render(SnapChecks, { props: { s: translations.en, rows: [{ id: 'x', observed: 5e-13, tolerance: 1, passed: true, source: 'paper' }] } }).body;
  expect(html).toContain('✓ 5.0e-11 %');
});

it.each(Object.entries(translations))('%s labels every internal quantity and identifies the median rate interval', (_locale, copy) => {
  for (const row of validation.checks.filter(c => !comparison.checks.some(p => p.id === c.id))) {
    expect.soft(copy.rows[row.id]).toBeTruthy();
  }
  expect(copy.figureCompare.replaceAll(',', '.')).toContain('0.04 ≤ |µ̇| ≤ 0.1');
});

it('Chinese identifies the signed eigenvalue and both refinement endpoints', () => {
  expect.soft(translations.zh.staticsResults).toContain('ω²');
  expect(translations.zh.sensitivityText).toMatch(/0.005.*0.0025/);
});

it('starts each forbidden no-snap field test from a valid result', () => {
  expect(decodeRun(noSnap()).outcome.snapped).toBe(false);
});

it('bounds the crossing by observed midpoint heights and prescribed shortening', () => {
  const first = Math.min(replay.frames.find(f => f.height > 0)!.t, replay.trace.t[replay.trace.height.findIndex(h => h > 0)]);
  const samples = [...replay.frames, ...replay.trace.t.map((t, i) => ({ t, mu: replay.trace.mu[i] }))];
  const upper = Math.min(...samples.filter(p => p.t <= replay.outcome.tSnap).map(p => p.mu));
  const lower = Math.max(...samples.filter(p => p.t >= replay.outcome.tSnap).map(p => p.mu));
  for (const muSnap of [lower, upper]) {
    expect(decodeRun({ ...replay, outcome: { ...replay.outcome, muSnap } }).outcome.muSnap).toBe(muSnap);
  }
  for (const change of [{ tSnap: (first + replay.outcome.tEnd) / 2 }, { muSnap: upper + Number.EPSILON }, { muSnap: lower - Number.EPSILON }]) {
    expect.soft(() => decodeRun({ ...replay, outcome: { ...replay.outcome, ...change } })).toThrow();
  }
});

it('requires matching terminal shortening and physical release speed', () => {
  const changed = structuredClone(replay);
  changed.frames.at(-1)!.mu += 1e-8;
  expect.soft(() => decodeRun(changed)).toThrow();
  for (const rateMS of [0, replay.rateMS * 1000]) expect.soft(() => decodeRun({ ...replay, rateMS })).toThrow();
});

it('requires finite nonempty fields for every recognized digitized row', () => {
  for (const series of ['simulation', 'experiment']) for (const field of ['', ' ', 'bad', 'Infinity']) {
    for (const row of [series + ',' + field + ',2', series + ',1,' + field])
      expect.soft(() => parseFigure('series,abs_mu_dot,amplification\n' + row)).toThrow(/row 2/);
  }
});

it('labels the specific sensitivity sweep that stopped early', () => {
  const row = study.dynamics.sensitivity[0];
  const html = (truncated: boolean) => render(SnapChecks, { props: { s: translations.en, sensitivity: [{ ...row, truncated }] } }).body;
  expect(html(true)).toMatch(/phase sweep stopped early/i);
  expect(html(false)).not.toMatch(/phase sweep stopped early/i);
});

it.each(Object.entries(translations))('%s names the signed inverted-branch eigenvalue', (_, copy) => {
  expect(copy.staticsResults).toContain('ω²');
});

it('describes both moving clamps and the measured refinement interval in Turkish', () => {
  expect.soft(translations.tr.seedText).toContain('Her iki uç birlikte hareket ettirildiğinde ve başlangıç tohumu verilmediğinde');
  expect(translations.tr.sensitivityText).toMatch(/0,005.*0,0025/);
});

it('each measured angle bounds every observation in its own window', () => {
  for (const [before, during, gain] of [
    ['thetaBefore', 'thetaDuring', 'amplification'],
    ['thetaBeforeMuA', 'thetaDuringMuA', 'amplificationFromMuA'],
  ] as const) {
    expect.soft(() => decodeRun({ ...replay, outcome: { ...replay.outcome, [before]: 0, [gain]: null } })).toThrow('Invalid outcome');
    expect.soft(() => decodeRun({ ...replay, outcome: { ...replay.outcome, [during]: 0, [gain]: 0 } })).toThrow('Invalid outcome');
  }
});

it('accepts worker replay only for the submitted settings', () => {
  expect(decodeRun(replay, replay.settings).settings).toEqual(replay.settings);
  expect(() => decodeRun(replay, { ...replay.settings, rate: 10 * replay.settings.rate })).toThrow('Unexpected snap-through settings');
});

it('each playback support stays at its prescribed height', () => {
  for (const end of [0, replay.settings.n]) {
    const sample = structuredClone(replay);
    sample.frames[1].z[end] = 0.01;
    expect(() => decodeRun(sample)).toThrow();
    expect(() => decodeRun(sample, replay.settings)).toThrow();
  }
  expect(decodeRun(replay).frames[1].z[0]).toBe(0);
});

it.each(Object.entries(snapCard))('%s states the measured fast gain', (locale, card) => {
  expect(card.hook).toContain('A < 2');
  const transition = comparison.checks.find(c => c.id === 'fig2c-transition')!;
  expect(paperClaims(translations[locale], transition.passed).missed).toContain(translations[locale].transitionClaim);
  expect(translations[locale].transitionClaim).toContain('A = 2');
});

it.skip.each(['nl', 'it'] as const)('known wrong result: #2613 — %s readers receive the published snap experiment and its limits', async locale => {
  const { researchLocales } = await import('../../../../lib/i18n/research-routes');
  expect(researchLocales('/research/mechanics/vella-2024')).toContain(locale);
  const copy = translations[locale];
  expect(copy.title).toBe(locale === 'nl' ? 'Hoe de ontlastingssnelheid de asymmetrie bij doorslag beïnvloedt' : 'Come la velocità di rilascio influenza l’asimmetria nello scatto');
  expect(paperClaims(copy, false).missed).toContain(copy.transitionClaim);
  expect(copy.summary.symmetric).toBe('A < 2');
  expect(copy.summary.asymmetric).toBe('A ≥ 2');
});
