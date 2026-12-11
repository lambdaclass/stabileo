import { describe, expect, it } from 'vitest';
import replay from '../../../../../../research/benchmarks/newmark-1959/results/stabileo_results.json';
import evidence from '../../../../../../research/benchmarks/newmark-1959/VALIDATION.json';
import { amplitude, benchmark, compute, discretePeriod, evaluate, exact, mass, model, omega, period, phaseLagBound, playbackMs, request, steps, stiffness, summarize } from '../benchmark';
import { fill, translations } from '../i18n';


function checkTemplate(reference: string, template: string) {
  const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
  expect(placeholders(template)).toEqual(placeholders(reference));
}

function checkModelDescription(template: string) {
  const quantities = { L: [model.length, 'm'], E: [model.e, 'MPa'], A: [model.area, 'm²'],
    rho: [model.density, 'kg/m³'], m: [mass, 't'], k: [stiffness, 'kN/m'], F: [model.force, 'kN'] } as const;
  for (const [key, [value, unit]] of Object.entries(quantities)) {
    const rendered = fill(template, { [key]: String(value) });
    expect(template).toMatch(new RegExp(`(?<![+−\\d.-])\\{${key}\\} ${unit}(?![a-zA-Z²³/·])`));
    expect(rendered).toContain(`${value} ${unit}`);
  }
  expect(template).toMatch(/\{F\} kN(?!\s+m\b)(?![\p{L}\p{N}·/^])/u);
  expect(template).toContain('A = {A} m²');
  expect(template).toContain('m = ρAL/3 = {m} t');

  const rendered = fill(template, { rho: String(model.density), m: String(mass), L: '3', F: '7' });
  expect(rendered).toMatch(/(?<![+−\d.,-])3 m(?![\p{L}\p{N}·/^])/u);
  expect(rendered).toMatch(/(?<![+−\d.,-])7 kN(?!\s+m\b)(?![\p{L}\p{N}·/^])/u);
  expect(template).toMatch(/(?<![+−\d.,-])\{rho\} kg\/m³(?![\p{L}\p{N}·/^])/u);
  expect(rendered).toContain(`${model.density} kg/m³`);
  expect(rendered).toContain(`m = ρAL/3 = ${mass} t`);
  expect(template).toMatch(/\{m\} t(?![\p{L}\p{N}·/^])/u);
}

it('known wrong result: #2595 — detects swapped mass and density', () => {
  const swapped = translations.it.description.replace(/\{(m|rho)\}/g, (_, key) => key === 'm' ? '{rho}' : '{m}');
  expect(() => checkModelDescription(swapped)).toThrow();
});

describe('Newmark SDOF benchmark', () => {
  it('uses the shared production input and exact response', () => {
    expect(request(0.05)).toMatchObject({ method: 'newmark', beta: 0.25, gamma: 0.5, nSteps: 80 });
    expect(request(0.05).solver).toEqual(benchmark.input.solver);
    expect(exact(0)).toBe(0);
    expect(exact(period / 2)).toBeCloseTo(2 * amplitude, 12);
    expect(() => request(NaN)).toThrow();
  });
  it('derives k, m and ω from the solver input and matches the case reference', () => {
    expect(model).toEqual({ length: 1, e: 10, area: 0.01, density: 300000, force: 1 });
    expect(stiffness).toBeCloseTo(benchmark.reference.stiffness, 12);
    expect(mass).toBeCloseTo(benchmark.reference.mass, 12);
    expect(omega).toBeCloseTo(benchmark.reference.omega, 12);
    expect(model.force).toBe(benchmark.reference.force);
  });
  it('measures elongation from production histories and checks the exact discrete solution', () => {
    let previous = 0;
    for (const r of replay.runs) {
      const summary = summarize(r.ratio, r.time, r.u);
      expect(summary.measuredPeriod).toBeCloseTo(r.measuredPeriod, 12);
      expect(summary.maxError).toBeCloseTo(r.maxError, 12);
      expect(summary.discreteError).toBeLessThan(1e-10);
      expect(Math.abs(summary.measuredPeriod / discretePeriod(r.ratio) - 1)).toBeLessThan(0.005);
      expect(summary.maxError).toBeGreaterThan(previous);
      expect(summary.maxError).toBeLessThan(phaseLagBound(r.ratio));
      previous = summary.maxError;
      r.u.forEach((u, i) => expect(Math.abs(u - amplitude * (1 - Math.cos(i * 2 * Math.atan(Math.PI * r.ratio))))).toBeLessThan(1e-10));
    }
    expect(replay.runs[0].maxError).toBeLessThan(0.0005);
    expect(phaseLagBound(0.025)).toBeCloseTo(0.02 * Math.sin(4 * Math.PI * (1 - Math.atan(Math.PI * 0.025) / (Math.PI * 0.025))) + 1e-10, 9);
  });
  it('recomputes every evidence check from the replay histories', () => {
    const computed = evaluate(replay.runs.map(r => summarize(r.ratio, r.time, r.u)));
    expect(computed.map(c => c.metric)).toEqual(evidence.checks.map(c => c.metric));
    computed.forEach((c, i) => {
      const e = evidence.checks[i];
      expect(c.passed).toBe(true);
      expect(e.passed).toBe(true);
      expect(c.tolerance).toBeCloseTo(e.tolerance, 15);
      if (c.metric.includes('discrete displacement')) expect(Math.abs(c.observed - e.observed)).toBeLessThan(1e-14);
      else expect(Math.abs(c.observed / e.observed - 1)).toBeLessThan(1e-9);
    });
    expect(computed).toHaveLength(13);
  });
  it('fails a check when a history leaves the discrete solution', () => {
    const r = replay.runs[0];
    const u = [...r.u];
    u[10] += 1e-9;
    expect(evaluate([summarize(r.ratio, r.time, u)]).filter(c => !c.passed).map(c => c.metric)).toEqual(['dt/T=0.025: maximum discrete displacement error (m)']);
  });
  it('rejects missing, nonfinite and nonoscillating histories', () => {
    expect(() => summarize(0.05, [], [])).toThrow();
    expect(() => summarize(0.05, Array(81).fill(0), Array(81).fill(NaN))).toThrow();
    expect(() => summarize(0.05, Array(81).fill(0), Array(81).fill(0))).toThrow();
  });
  it('plays every time step at the same physical speed', () => {
    const durations = benchmark.ratios.map(r => steps(r) * playbackMs(r));
    for (const d of durations) expect(d).toBeCloseTo(durations[0], 6);
    expect(playbackMs(0.2) / playbackMs(0.025)).toBeCloseTo(8, 12);
  });
  it('dispatches to the existing production WASM wrapper', async () => {
    const r = replay.runs[1];
    const live = await compute(r.ratio);
    expect(live.maxError).toBeCloseTo(r.maxError, 10);
    expect(live.measuredPeriod).toBeCloseTo(r.measuredPeriod, 10);
    live.u.forEach((u, i) => expect(Math.abs(u - r.u[i])).toBeLessThan(1e-10));
  });
  it('known wrong result: #2595 — dropping the displayed mass changes the template contract', () => {
    const source = translations.en.description;
    expect(source).toContain('{m}');
    const missingMass = translations.it.description.replace('{m}', '');
    expect(() => checkTemplate(source, missingMass)).toThrow();
    checkTemplate(source, translations.it.description);
  });
  it('has complete research translations with every placeholder filled', () => {
    const values = { L: '1', E: '10', A: '0.01', rho: '300000', m: '1', k: '100', F: '7', omega: '10', T: '0.628319', i: '0', n: '80', t: '0', x: '2.5' };
    for (const locale of ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'] as const) {
      expect(Object.keys(translations[locale]).sort()).toEqual(Object.keys(translations.en).sort());
      expect(Object.values(translations[locale]).every(v => Array.isArray(v) ? v.length === 3 : v.length > 0)).toBe(true);
      for (const key of Object.keys(translations.en) as (keyof typeof translations.en)[]) {
        const slots = (value: string | readonly string[]) => [value].flat().map(s => (s.match(/\{\w+\}/g) ?? []).sort());
        expect(slots(translations[locale][key])).toEqual(slots(translations.en[key]));
        const reference = [translations.en[key]].flat();
        const localized = [translations[locale][key]].flat();
        expect(localized).toHaveLength(reference.length);
        localized.forEach((template, index) => {
          checkTemplate(reference[index], template);
          expect(fill(template, values)).not.toMatch(/\{\w+\}/);
        });
      }
      checkModelDescription(translations[locale].description);
      expect(fill(translations[locale].description, values)).toContain('m = ρAL/3 = 1 t');
      expect(fill(translations[locale].description, values)).toContain('7 kN');
      for (const v of Object.values(translations[locale]).flat()) expect(fill(v, values)).not.toMatch(/\{\w+\}/);
      expect(translations[locale].tolerance).toContain('+ 10⁻¹⁰ m');
      if (locale !== 'en') {
        expect(translations[locale].lead).not.toBe(translations.en.lead);
        expect(translations[locale].paper).not.toBe(translations.en.paper);
      }
      expect(fill(translations[locale].description, values)).toMatch(/k = EA\/L = 100 kN\/m/);
    }
  });
});

it('known wrong result: #2613 — detects an interchange of length and area in the Newmark model', () => {
  const swapped = translations.nl.description.replace(/\{(L|A)\}/g, (_, key) => key === 'L' ? '{A}' : '{L}');
  expect(() => checkModelDescription(swapped)).toThrow();
});

it.each([['{L} m', '{L} mm'], ['{L} m', '−{L} m'], ['MPa', 'GPa']])(
  'known wrong result: #2613 — rejects replacing %s with %s', (source, mutation) => {
    expect(() => checkModelDescription(translations.it.description.replace(source, mutation))).toThrow();
  },
);

it('known wrong result: #2595 — the step load and member length keep their units', () => {
  const swapped = translations.it.description.replace(/\{(L|F)\}/g, (_, key) => key === 'L' ? '{F}' : '{L}');
  expect(() => checkModelDescription(swapped)).toThrow();
});

it('known wrong result: #2613 — a moment unit cannot label the applied force', () => {
  expect(() => checkModelDescription(translations.it.description.replace('{F} kN', '{F} kN·m'))).toThrow();
});

it.each([['{L} m', '{L} m²'], ['{F} kN', '{F} kN/m']])(
  'known wrong result: #2595 — rejects dimensionally different %s', (unit, wrong) => {
    expect(() => checkModelDescription(translations.it.description.replace(unit, wrong))).toThrow();
  });

it.each([['{L} m', '{L} m^2'], ['{m} t', '{m} t/m']])('known wrong result: #2595 — rejects an extended Newmark unit %s', (unit, wrong) => {
  expect(() => checkModelDescription(translations.it.description.replace(unit, wrong))).toThrow();
});

it('known wrong result: #2613 — a space-separated moment unit cannot label the applied force', () => {
  const mutation = translations.en.description.replace('{F} kN', '{F} kN m');
  expect(() => checkModelDescription(mutation)).toThrow();

});
it.each([['{L} m', '-{L} m'], ['{L} m', '0.{L} m'], ['{F} kN', '−{F} kN'], ['{F} kN', '0.{F} kN'], ['kg/m³', 'kg/m³/s']])(
  'known wrong result: #2595 — reject the changed Newmark input %s to %s', (from, to) => {
    expect(() => checkModelDescription(translations.it.description.replace(from, to))).toThrow();
  },
);

it('bounds the coarse trace by the actual phase separation of two cosines', () => {
  const ratio = Math.max(...benchmark.ratios);
  const lag = steps(ratio) * (2 * Math.PI * ratio - 2 * Math.atan(Math.PI * ratio));
  expect(phaseLagBound(ratio)).toBeCloseTo(2 * amplitude * Math.sin(Math.min(Math.PI, lag) / 2) + 1e-10, 14);
  const r = replay.runs.find(r => r.ratio === ratio)!;
  expect(() => summarize(ratio, r.time, r.u.map(() => 0))).toThrow();
});

it('checks both sides of the strict coarse phase-lag bound with a measured period', () => {
  const coarse = replay.runs.at(-1)!;
  const summary = summarize(coarse.ratio, coarse.time, coarse.u);
  const bound = phaseLagBound(coarse.ratio);
  for (const maxError of [bound * (1 - Number.EPSILON), bound, bound * (1 + Number.EPSILON)]) {
    const checks = evaluate([{ ...summary, maxError }]);
    expect(checks.find(c => c.metric.includes('phase-lag bound'))?.passed).toBe(maxError < bound);
  }
});
