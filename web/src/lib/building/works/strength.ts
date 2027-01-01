import type { Pour, StrengthCriterion, StrengthTest } from './types';

/** CIRSOC 200-2024: 6.1.6.1 and 6.1.6.3 for what a test result is, 6.2.3.7 and 6.2.4 for the criteria, 6.2.2.4 for how many samples. */
export const SPREAD_LIMIT = 0.15;
export const SMALL_CYLINDER = 0.95;
export const LEAST_SPECIMENS = { '150x300': 2, '100x200': 3 } as const;
export const SAMPLES_PER_LOT = 5;

export type TestState = 'valid' | 'few' | 'spread';
export interface TestResult { test: StrengthTest; ageDays: number; mean: number; spread: number; state: TestState }

const DAY = 86_400_000;
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / DAY);

/** The result of a test: the mean of its specimens, corrected for the small cylinder; void when they are too few or too far apart. */
export function testResult(t: StrengthTest, poured: string): TestResult {
  const k = t.size === '100x200' ? SMALL_CYLINDER : 1, v = t.specimens.map((s) => s.strength * k).filter((x) => x > 0);
  const mean = v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0, spread = mean > 0 ? (Math.max(...v) - Math.min(...v)) / mean : 0;
  return { test: t, ageDays: daysBetween(poured, t.date), mean, spread, state: v.length < LEAST_SPECIMENS[t.size] ? 'few' : spread >= SPREAD_LIMIT ? 'spread' : 'valid' };
}

export interface Limits { mean: number; each: number }
/** What the running mean of three results, and each result, must reach. */
export function limitsFor(fc: number, c: StrengthCriterion): Limits {
  if (c.mode === 'mode2') return { mean: fc + 5, each: fc };
  if (c.mode === 'own') return { mean: fc - (c.ownMean ?? 0), each: fc - (c.ownEach ?? 0) };
  return { mean: fc, each: fc <= 35 ? fc - 3.5 : 0.9 * fc };
}

export interface LotPoint { pourId: string; sampleId: string; mark: string; date: string; value: number; runningMean: number | null; lowEach: boolean; lowMean: boolean }
export type LotState = 'none' | 'early' | 'meets' | 'fails';
export interface Lot { fc: number; age: number; limits: Limits; points: LotPoint[]; state: LotState; samples: number; enough: boolean }

/** The results at the specified age of the concretes of one strength, in the order they were cast, against the project's criterion. */
export function lotOf(pours: readonly Pour[], tests: readonly StrengthTest[], c: StrengthCriterion): Lot[] {
  const out: Lot[] = [];
  const groups = new Map<string, Pour[]>();
  for (const p of pours) { const k = `${p.fc}|${p.age}`; groups.set(k, [...(groups.get(k) ?? []), p]); }
  for (const list of groups.values()) {
    const { fc, age } = list[0]!, limits = limitsFor(fc, c), points: LotPoint[] = [];
    const ordered = [...list].sort((a, b) => a.date.localeCompare(b.date) || a.number - b.number);
    for (const p of ordered) for (const s of p.samples) {
      const r = tests.filter((t) => t.sampleId === s.id).map((t) => testResult(t, p.date)).filter((x) => x.state === 'valid' && x.ageDays >= age).sort((a, b) => a.ageDays - b.ageDays)[0];
      if (r) points.push({ pourId: p.id, sampleId: s.id, mark: s.mark, date: p.date, value: r.mean, runningMean: null, lowEach: r.mean < limits.each - 1e-9, lowMean: false });
    }
    points.forEach((x, i) => { if (i < 2) return; x.runningMean = (points[i]!.value + points[i - 1]!.value + points[i - 2]!.value) / 3; x.lowMean = x.runningMean < limits.mean - 1e-9; });
    const samples = ordered.reduce((n, p) => n + p.samples.length, 0), fails = points.some((x) => x.lowEach || x.lowMean);
    out.push({ fc, age, limits, points, samples, enough: samples >= SAMPLES_PER_LOT, state: !samples ? 'none' : fails ? 'fails' : points.length < 3 ? 'early' : 'meets' });
  }
  return out.sort((a, b) => a.fc - b.fc || a.age - b.age);
}

export type SampleState = 'waiting' | 'due' | 'late' | 'void' | 'low' | 'ok';
export interface SampleStatus { state: SampleState; result: TestResult | null; early: TestResult | null; dueDate: string }

const addDays = (iso: string, d: number): string => new Date(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) + d * DAY).toISOString().slice(0, 10);

/** Where a sample stands on a day: its result at the specified age, or when it is to be broken. */
export function sampleStatus(p: Pour, sampleId: string, tests: readonly StrengthTest[], c: StrengthCriterion, today: string): SampleStatus {
  const all = tests.filter((t) => t.sampleId === sampleId).map((t) => testResult(t, p.date)).sort((a, b) => a.ageDays - b.ageDays);
  const at = all.filter((r) => r.ageDays >= p.age), result = at.find((r) => r.state === 'valid') ?? null, early = [...all].reverse().find((r) => r.ageDays < p.age && r.state === 'valid') ?? null, dueDate = addDays(p.date, p.age);
  if (result) return { state: result.mean < limitsFor(p.fc, c).each - 1e-9 ? 'low' : 'ok', result, early, dueDate };
  if (at.length) return { state: 'void', result: at[0]!, early, dueDate };
  const left = daysBetween(today, dueDate);
  return { state: left < 0 ? 'late' : left <= 2 ? 'due' : 'waiting', result: null, early, dueDate };
}
