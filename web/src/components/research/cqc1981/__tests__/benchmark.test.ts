import { numbers as localizedNumbers } from '../../__tests__/localized-numbers';
import { expect, it, vi } from 'vitest';
import { benchmark, closedForm, DAMPING, difference, impliedRho, model, projection, recompute, roof, type Results } from '../benchmark';
import { translations } from '../strings';
import replay from '../../../../../../research/benchmarks/cqc-1981/results/stabileo_results.json';

it('keeps the published replay tied to the shared engine case', () => {
  expect(replay.case).toEqual(benchmark);
  for (const rule of ['SRSS', 'CQC'] as const) {
    expect(Math.abs(difference(replay.results[rule].baseShear, benchmark.reference[rule]))).toBeLessThan(benchmark.relativeTolerance * 100);
  }
  expect(difference(replay.results.SRSS.baseShear, replay.results.CQC.baseShear)).toBeLessThan(-18);
  expectClosedForm(replay.results);
  expect(Math.abs(difference(replay.results.SRSS.baseShear, replay.results.CQC.baseShear) - -18.0183)).toBeLessThan(1e-4);
});

function expectClosedForm(results: Results) {
  const tolerance = benchmark.relativeTolerance * 100;
  for (const [i, mode] of results.modal.modes.entries()) {
    expect(Math.abs(difference(mode.frequency, benchmark.reference.frequencies[i]))).toBeLessThan(tolerance);
    expect(Math.abs(difference(mode.effectiveMassX, benchmark.reference.modalBaseShear[i]))).toBeLessThan(tolerance);
  }
  expect(Math.abs(difference(impliedRho(results), benchmark.reference.rho))).toBeLessThan(tolerance);
  for (const rule of ['SRSS', 'CQC'] as const) {
    expect(Math.abs(difference(results[rule].baseShear, benchmark.reference[rule]))).toBeLessThan(tolerance);
    roof(results[rule]).forEach((u, i) => expect(Math.abs(difference(u, benchmark.reference[rule === 'SRSS' ? 'roofSRSS' : 'roofCQC'][i]))).toBeLessThan(tolerance));
  }
}

it('uses a flat unit spectrum, so modal base shears equal the effective masses', () => {
  expect(benchmark.spectrum.points.map(p => p.sa)).toEqual([1, 1]);
  expect(benchmark.spectrum.inG).toBe(false);
});

it('preserves directional masses, constraints and independent model copies', () => {
  const a = model();
  expect(a.nodes.size).toBe(8);
  expect(a.elements.size).toBe(6);
  expect(a.masses?.nodal?.reduce((sum, n) => sum + (n.massX ?? 0), 0)).toBe(20);
  expect(a.constraints).toHaveLength(2);
  a.nodes.get(5)!.x = 99;
  expect(model().nodes.get(5)!.x).toBe(0);
});

it('projects actual connectivity and scales only displayed deformation', () => {
  const view = projection(replay.results.CQC, 0);
  expect(view.cells).toEqual([0, 4, 1, 5, 2, 6, 3, 7, 4, 5, 6, 7]);
  expect(view.displacement.every(v => v === 0)).toBe(true);
  expect(view.values[4]).toBeCloseTo(10.311059453, 8);
});

it('dispatches both combinations through production WASM wrappers with the modal output', async () => {
  const engine = await import('../../../../lib/engine/wasm-solver');
  vi.spyOn(engine, 'initSolver').mockResolvedValue();
  vi.spyOn(engine, 'solveModal3D').mockReturnValue(replay.results.modal as ReturnType<typeof engine.solveModal3D>);
  const spectral = vi.spyOn(engine, 'solveSpectral3D').mockImplementation(config => replay.results[config.rule]);
  try {
    const results = await recompute();
    expect(results.CQC.baseShear).toBeCloseTo(17.549731954, 8);
    expect(spectral.mock.calls.map(([config]) => [config.rule, config.direction, config.xi])).toEqual([['SRSS', 'X', .05], ['CQC', 'X', .05]]);
    expect(spectral.mock.calls[0][0].modes).toEqual(replay.results.modal.modes);
  } finally { vi.restoreAllMocks(); }
});

const numbers = (v: unknown) => JSON.stringify(v).match(/ρ = \(V_CQC² − V_SRSS²\) \/ \(2 V₁ V₂\)|det\([^)]*\)\s*=\s*0|[+−-]?\d+(?:\.\d+)*(?:[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)?|[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g) ?? [];
const equationNumbers = (v: unknown) => JSON.stringify(v).match(/[+−-]?\d+(?:\.\d+)*(?:[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)?/g) ?? [];

it.each([['−20', '+20'], ['−20', '20'], ['10⁻⁸', '10⁸']])('distinguishes %s from %s in translated benchmark data', (original, mutation) => {
  expect(numbers(original)).not.toEqual(numbers(mutation));
});

it.each([['−20', '20'], ['10⁻⁸', '10⁸']])('known wrong result: #2595 — numeric tokens distinguish %s from %s', (a, b) => {
  expect(equationNumbers(a)).not.toEqual(equationNumbers(b));
});

function checkEquations(equations: string) {
  expect(equations).toMatch(/M = diag\(10, 10\) t(?![\p{L}\p{N}·/^])/u);
  expect(equations).toMatch(/ξ = 5\s*%/);
  expect(equations).toMatch(/K = \[\[1020, −20\], \[−20, 1230\]\] kN\/m(?![\p{L}\p{N}·/])/u);
  expect(equations).toContain('det(K − ω²M) = 0');
  expect(equations).toContain('Sa = 1 m/s²');
  expect(equations).toContain('ξ = 5%');
  expect(equations).toMatch(/(?:are|son|são|Fundamentschubkräfte|valent|kuvvetleri|talpnyíróerők|sono|为|voet|равны|adalah|は|là|은|wynoszą) Γ²Sa(?:[.。]|’dır\.)/u);
  expect(numbers(equations).sort()).toEqual(numbers(translations.en.equations).sort());
  expect(equations).toMatch(/Sa = 1 m\/s²(?![\p{L}\p{N}·/^])/u);
  expect(equations).toMatch(/(?<![−+\-\s]) Γ²Sa(?=[.。’])/u);
  expect(equationNumbers(equations).sort()).toEqual(equationNumbers(translations.en.equations).sort());
}

it.each([['K − ω²M', 'K + ω²M'], ['m/s²', 'm/s'], [') t', ') t/m'], ['kN/m', 'N/m']])('known wrong result: #2595 — rejects %s replaced by %s', (from, to) => {
  expect(() => checkEquations(translations.it.equations.replace(from, to))).toThrow();
});

it('supplies complete keys with the same numbers in all public locales', () => {
  checkEquations(translations.en.equations);
  for (const locale of ['es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'] as const) {
    expect(Object.keys(translations[locale]).sort()).toEqual(Object.keys(translations.en).sort());
    checkEquations(translations[locale].equations);
    expect(translations[locale].limitations).toHaveLength(3);
    expect(translations[locale].title).not.toEqual(translations.en.title);
    expect(translations[locale].lead).not.toEqual(translations.en.lead);
    for (const key of Object.keys(translations.en) as (keyof typeof translations.en)[]) {
      expect(localizedNumbers(JSON.stringify(translations[locale][key]), locale).sort(), `${locale}.${key}`).toEqual(localizedNumbers(JSON.stringify(translations.en[key]), "en").sort());
    }
  }
});

it('matches the closed form through the real production WASM boundary', async () => {
  const results = await recompute();
  expectClosedForm(results);
  for (const rule of ['SRSS', 'CQC'] as const) {
    expect(Math.abs(difference(results[rule].baseShear, benchmark.reference[rule]))).toBeLessThan(benchmark.relativeTolerance * 100);
    for (const [i, nodeId] of [5, 6].entries()) {
      const actual = results[rule].displacements.find(d => d.nodeId === nodeId)!.ux;
      expect(Math.abs(difference(actual, benchmark.reference[rule === 'SRSS' ? 'roofSRSS' : 'roofCQC'][i]))).toBeLessThan(benchmark.relativeTolerance * 100);
    }
  }
});

it('known wrong result: #2613 — rejects addition of squared modal base shears in the correlation equation', () => {
  const source = translations.nl.impliedNote;
  expect(numbers(source.replace('V_CQC² − V_SRSS²', 'V_CQC² + V_SRSS²'))).not.toEqual(numbers(source));
});

it('known wrong result: #2595 — the reduced stiffness matrix carries its force and length units', () => {
  expect(() => checkEquations(translations.it.equations.replace('kN/m', 'N/m'))).toThrow();
});

it('known wrong result: #2613 — changing the damping unit invalidates the equations', () => {
  expect(() => checkEquations(translations.it.equations.replace('5%', '5‰'))).toThrow();
});

it('known wrong result: #2595 — modal base shear squares participation', () => {
  expect(() => checkEquations(translations.it.equations.replace('Γ²Sa', 'ΓSa'))).toThrow();
});

it('known wrong result: #2613 — rejects a reversed modal base shear', () => {
  expect(() => checkEquations(translations.it.equations.replace('Γ²Sa', '−Γ²Sa'))).toThrow();
});

it('known wrong result: #2595 — rejects stiffness expressed per millimetre', () => {
  expect(() => checkEquations(translations.it.equations.replace('kN/m', 'kN/mm'))).toThrow();
});

it.each([['10) t', '10) tf'], ['ξ = 5%', 'ξ = 5']])('known wrong result: #2595 — rejects the changed CQC quantity %s', (from, to) => {
  expect(() => checkEquations(translations.it.equations.replace(from, to))).toThrow();
});

it.each([['1 m/s²', '1 m/s²·s'], ['Γ²Sa', '−Γ²Sa']])('known wrong result: #2595 — reject the changed CQC quantity %s to %s', (from, to) => {
  for (const copy of Object.values(translations)) expect(() => checkEquations(copy.equations.replace(from, to))).toThrow();
});

it('evaluates the closed form for every damping ratio offered, matching the shared case at 5%', () => {
  expect(DAMPING).toContain(benchmark.xi);
  const at = closedForm(benchmark.xi);
  for (const key of Object.keys(benchmark.reference) as (keyof typeof benchmark.reference)[]) {
    const want = benchmark.reference[key];
    const got = at[key];
    (Array.isArray(want) ? want : [want]).forEach((w, i) => expect(Math.abs((Array.isArray(got) ? got[i] : got) - w)).toBeLessThan(1e-12 * Math.abs(w)));
  }
  const rhos = DAMPING.map(xi => closedForm(xi).rho);
  expect(rhos.every((r, i) => i === 0 || r > rhos[i - 1])).toBe(true);
  for (const xi of DAMPING) expect(closedForm(xi).SRSS).toBe(at.SRSS);
});

it.each(DAMPING)('compares both roofs and base shear to the closed form at damping %s', async xi => {
  const results = await recompute(xi);
  const reference = closedForm(xi);
  expect(Math.abs(difference(impliedRho(results), reference.rho))).toBeLessThan(benchmark.relativeTolerance * 100);
  for (const rule of ['SRSS', 'CQC'] as const) {
    const measured = roof(results[rule]);
    const expected = reference[rule === 'SRSS' ? 'roofSRSS' : 'roofCQC'];
    expect(measured).toHaveLength(2);
    expect(expected).toHaveLength(2);
    expected.forEach((_, i) => {
      const u = measured[i];
      expect(Math.abs(difference(u, reference[rule === 'SRSS' ? 'roofSRSS' : 'roofCQC'][i]))).toBeLessThan(benchmark.relativeTolerance * 100);
    });
    expect(Math.abs(difference(results[rule].baseShear, reference[rule]))).toBeLessThan(benchmark.relativeTolerance * 100);
  }
});

it.each(['modes', 'frequency', 'mass', 'SRSS', 'CQC'])('refuses incomplete %s results before returning a live calculation', async field => {
  const engine = await import('../../../../lib/engine/wasm-solver');
  const data = structuredClone(replay.results);
  if (field === 'modes') data.modal.modes.pop();
  if (field === 'frequency') data.modal.modes[1].frequency = NaN;
  if (field === 'mass') data.modal.modes[1].effectiveMassX = 0;
  if (field === 'SRSS') data.SRSS.displacements.pop();
  if (field === 'CQC') data.CQC.baseShear = NaN;
  vi.spyOn(engine, 'initSolver').mockResolvedValue();
  vi.spyOn(engine, 'solveModal3D').mockReturnValue(data.modal as ReturnType<typeof engine.solveModal3D>);
  vi.spyOn(engine, 'solveSpectral3D').mockImplementation(config => data[config.rule]);
  try { await expect(recompute()).rejects.toThrow(); } finally { vi.restoreAllMocks(); }
});

it.each(['repeated mode', 'negative shear', 'negative displacement'])('refuses %s at the live spectrum boundary', async field => {
  const engine = await import('../../../../lib/engine/wasm-solver');
  const data = structuredClone(replay.results);
  if (field === 'repeated mode') data.modal.modes[1] = data.modal.modes[0];
  if (field === 'negative shear') data.SRSS.baseShear *= -1;
  if (field === 'negative displacement') data.CQC.displacements.find(d => d.nodeId === 5)!.ux *= -1;
  vi.spyOn(engine, 'initSolver').mockResolvedValue();
  vi.spyOn(engine, 'solveModal3D').mockReturnValue(data.modal as ReturnType<typeof engine.solveModal3D>);
  const spectrum = vi.spyOn(engine, 'solveSpectral3D').mockImplementation(config => data[config.rule]);
  try {
    await expect(recompute()).rejects.toThrow();
    if (field === 'repeated mode') expect(spectrum).not.toHaveBeenCalled();
  } finally { vi.restoreAllMocks(); }
});
