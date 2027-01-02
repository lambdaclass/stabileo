import type { Limits, Rule } from './rules';
import type { Pour, StrengthTest } from './types';

export type TestState = 'valid' | 'size' | 'few' | 'spread';
export interface TestResult { test: StrengthTest; ageDays: number; mean: number; spread: number; state: TestState }

const DAY = 86_400_000;
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / DAY);

export function testResult(t: StrengthTest, poured: string, rule: Rule): TestResult {
  const k = t.size === '100x200' ? rule.small : 1, v = t.specimens.map((s) => s.strength * k).filter((x) => x > 0);
  const mean = v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0, spread = mean > 0 ? (Math.max(...v) - Math.min(...v)) / mean : 0;
  return { test: t, ageDays: daysBetween(poured, t.date), mean, spread, state: !rule.least[t.size] ? 'size' : v.length < rule.least[t.size] ? 'few' : rule.spread !== null && spread >= rule.spread ? 'spread' : 'valid' };
}

export interface LotPoint { pourId: string; sampleId: string; mark: string; date: string; value: number; runningMean: number | null; lowEach: boolean; lowMean: boolean }
export type LotState = 'none' | 'early' | 'meets' | 'fails' | 'unjudged';
export interface Lot { fc: number; age: number; limits: Limits | null; points: LotPoint[]; state: LotState; samples: number; enough: boolean }

/** The results at the specified age of the concretes of one strength, in the order they were cast, against the rule; without one, the results alone. */
export function lotOf(pours: readonly Pour[], tests: readonly StrengthTest[], rule: Rule): Lot[] {
  const out: Lot[] = [];
  const groups = new Map<string, Pour[]>();
  for (const p of pours) { const k = `${p.fc}|${p.age}`; groups.set(k, [...(groups.get(k) ?? []), p]); }
  for (const list of groups.values()) {
    const { fc, age } = list[0]!, limits = rule.limits(fc), points: LotPoint[] = [];
    const ordered = [...list].sort((a, b) => a.date.localeCompare(b.date) || a.number - b.number);
    for (const p of ordered) for (const s of p.samples) {
      const r = tests.filter((t) => t.sampleId === s.id).map((t) => testResult(t, p.date, rule)).filter((x) => x.state === 'valid' && x.ageDays >= age).sort((a, b) => a.ageDays - b.ageDays)[0];
      if (r) points.push({ pourId: p.id, sampleId: s.id, mark: s.mark, date: p.date, value: r.mean, runningMean: null, lowEach: !!limits && r.mean < limits.each - 1e-9, lowMean: false });
    }
    if (limits) points.forEach((x, i) => { if (i < 2) return; x.runningMean = (points[i]!.value + points[i - 1]!.value + points[i - 2]!.value) / 3; x.lowMean = x.runningMean < limits.mean - 1e-9; });
    const samples = ordered.reduce((n, p) => n + p.samples.length, 0), fails = points.some((x) => x.lowEach || x.lowMean);
    out.push({ fc, age, limits, points, samples, enough: !limits || samples >= rule.perLot, state: !samples ? 'none' : !limits ? 'unjudged' : fails ? 'fails' : points.length < 3 ? 'early' : 'meets' });
  }
  return out.sort((a, b) => a.fc - b.fc || a.age - b.age);
}

export type SampleState = 'waiting' | 'due' | 'late' | 'void' | 'low' | 'ok' | 'measured';
export interface SampleStatus { state: SampleState; result: TestResult | null; early: TestResult | null; dueDate: string }

const addDays = (iso: string, d: number): string => new Date(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) + d * DAY).toISOString().slice(0, 10);

/** Where a sample stands on a day: its result at the specified age, or when it is to be broken. */
export function sampleStatus(p: Pour, sampleId: string, tests: readonly StrengthTest[], rule: Rule, today: string): SampleStatus {
  const all = tests.filter((t) => t.sampleId === sampleId).map((t) => testResult(t, p.date, rule)).sort((a, b) => a.ageDays - b.ageDays);
  const at = all.filter((r) => r.ageDays >= p.age), result = at.find((r) => r.state === 'valid') ?? null, early = [...all].reverse().find((r) => r.ageDays < p.age && r.state === 'valid') ?? null, dueDate = addDays(p.date, p.age);
  const limits = rule.limits(p.fc);
  if (result) return { state: !limits ? 'measured' : result.mean < limits.each - 1e-9 ? 'low' : 'ok', result, early, dueDate };
  if (at.length) return { state: 'void', result: at[0]!, early, dueDate };
  const left = daysBetween(today, dueDate);
  return { state: left < 0 ? 'late' : left <= 2 ? 'due' : 'waiting', result: null, early, dueDate };
}
