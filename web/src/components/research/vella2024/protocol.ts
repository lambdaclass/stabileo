import { endsAfterMuA } from '../../../../../research/mechanics/vella-2024/jump-window';
import { strip, shallow } from '../../../../../research/mechanics/vella-2024/reference-results/published.json';

export type Settings = {
  alpha: number;
  n: number;
  slenderness: number;
  rate: number;
  start: number;
  oneEnd: boolean;
  ramp: number;
  imperfection: number;
  phase: number;
  dt: number;
  hht: number;
  after: number;
};

export type Frame = { t: number; mu: number; theta: number; height: number; x: number[]; z: number[] };

export type Outcome = {
  snapped: boolean; tSnap: number | null; muSnap: number | null; tEnd: number | null; thetaBefore: number; thetaBeforeMuA: number; thetaDuring: number | null; thetaDuringMuA: number | null;
  amplification: number | null; amplificationFromMuA: number | null; steps: number; newtonIterations: number; truncated: boolean;
};

export type SnapRun = {
  settings: Settings;
  critical: { muA: number; muStar: number; heightA: number; heightStar: number };
  frames: Frame[];
  trace: { t: number[]; mu: number[]; thetaMin: number[]; thetaMax: number[]; height: number[] };
  outcome: Outcome;
  mode: { x: number[]; z: number[]; dx: number[]; dz: number[] };
  rateMS: number;
};

export type SnapRequest = { requestId: number; settings: Settings };
export type SnapReply = { requestId: number; result: SnapRun } | { requestId: number; error: true };

export const ASYMMETRIC = 2;
export const RATE_RANGE = [0.005, 0.7] as const;
export const SEED_RANGE = [1e-4, 1e-2] as const;
export const ALPHA_RANGE = [0.1, 0.4] as const;

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numbers = (a: unknown, length?: number) => Array.isArray(a) && a.every(finite) && (length === undefined || a.length === length);

const lengthM = strip.length_m.value;
const periodS = shallow.t_osc.value * lengthM ** 2 / strip.thickness_simulations_m.value
  * Math.sqrt(12 * strip.density_kg_m3.value / strip.young_modulus_pa.value);

function validateObservations(r: SnapRun) {
  const { frames, trace, outcome: o, critical: c } = r;
  const check = (valid: boolean) => { if (!valid) throw new Error('Invalid outcome'); };
  const checkPeak = (t: number, mu: number, startMu: number, angle: number) => {
    for (const [origin, before, during] of [
      [c.muStar, o.thetaBefore, o.thetaDuring], [c.muA, o.thetaBeforeMuA, o.thetaDuringMuA],
    ] as const) {
      if (mu > origin) check(before >= angle);
      if (o.tEnd !== null && t <= o.tEnd && startMu < origin) check(during !== null && during >= angle);
    }
  };
  const checkCrossing = (t: number, mu: number, height: number) => {
    if (!o.snapped) { check(height <= 0); return; }
    const time = o.tSnap!;
    const shortening = o.muSnap!;
    if (height > 0) check(time <= t);
    if (t <= time) check(mu >= shortening);
    if (t >= time) check(mu <= shortening);
  };
  for (const f of frames) {
    checkCrossing(f.t, f.mu, f.height);
    checkPeak(f.t, f.mu, f.mu, Math.abs(f.theta));
  }
  trace.t.forEach((time, i) => {
    checkCrossing(time, trace.mu[i], trace.height[i]);
    check(trace.thetaMin[i] <= trace.thetaMax[i]);
    checkPeak(time, trace.mu[i], i ? trace.mu[i - 1] : frames[0].mu,
      Math.max(Math.abs(trace.thetaMin[i]), Math.abs(trace.thetaMax[i])));
  });
}

export function decodeRun(value: unknown, requested?: Settings): SnapRun {
  const r = value as SnapRun & { rate_m_s?: number; rateMS?: number };
  const s = r?.settings;
  if (!s || !(['alpha', 'slenderness', 'rate', 'start', 'ramp', 'imperfection', 'phase', 'dt', 'hht', 'after'] as const).every(k => finite(s[k]))
    || !Number.isInteger(s.n) || s.n < 4 || s.n % 2 !== 0 || s.start * s.alpha ** 2 >= 1 || typeof s.oneEnd !== 'boolean') throw new Error('Invalid snap-through settings');
  if (requested && !sameSettings(requested, s)) throw new Error('Unexpected snap-through settings');
  const nodes = s.n + 1;
  const c = r.critical;
  if (!c || ![c.muA, c.muStar, c.heightA, c.heightStar].every(finite) || !(c.muA > c.muStar)) throw new Error('Invalid critical points');
  if (!Array.isArray(r.frames) || r.frames.length < 2 || !r.frames.every(f => [f.t, f.mu, f.theta, f.height].every(finite) && numbers(f.x, nodes) && numbers(f.z, nodes)
    && f.z[s.n / 2] === Math.sign(f.height) * Math.round(Math.abs(f.height) * 1e7) / 1e7)) throw new Error('Invalid frames');
  const t = r.trace;
  const k = t?.t?.length ?? 0;
  if (!k || !(['t', 'mu', 'thetaMin', 'thetaMax', 'height'] as const).every(key => numbers(t[key], k))) throw new Error('Invalid trace');
  const last = r.frames[r.frames.length - 1];
  if (last.t !== t.t[k - 1] || last.height !== t.height[k - 1] || last.mu !== t.mu[k - 1]
    || r.frames.some((f, i) => i > 0 && f.t <= r.frames[i - 1].t)
    || t.t.some((time, i) => i > 0 && time <= t.t[i - 1])) throw new Error('Invalid final state or time series');
  const o = r.outcome;
  const magnitude = (v: unknown) => finite(v) && v >= 0;
  const count = (v: number) => Number.isSafeInteger(v) && v >= 0;
  if (!o || typeof o.snapped !== 'boolean' || typeof o.truncated !== 'boolean' || !count(o.steps) || !count(o.newtonIterations)
    || !magnitude(o.thetaBefore) || !magnitude(o.thetaBeforeMuA)) throw new Error('Invalid outcome');
  const ratio = (gain: number | null, before: number, during: number | null) => {
    if (during === null || before === 0) return gain === null;
    return magnitude(during) && magnitude(gain) && gain === during / before;
  };
  if (o.snapped) {
    const afterMuA = endsAfterMuA(r);
    if (afterMuA === undefined || !finite(o.tSnap) || o.tSnap < r.frames[0].t || !finite(o.muSnap) || !finite(o.tEnd) || o.tEnd < o.tSnap || o.tEnd > last.t
      || !(o.tEnd <= 0 ? o.thetaDuring === null : magnitude(o.thetaDuring))
      || !(afterMuA ? magnitude(o.thetaDuringMuA) : o.thetaDuringMuA === null)
      || !ratio(o.amplification, o.thetaBefore, o.thetaDuring)
      || !ratio(o.amplificationFromMuA, o.thetaBeforeMuA, o.thetaDuringMuA)) throw new Error('Invalid outcome');
  } else if ([o.tSnap, o.muSnap, o.tEnd, o.thetaDuring, o.thetaDuringMuA, o.amplification, o.amplificationFromMuA].some(v => v !== null)) throw new Error('Invalid outcome');
  validateObservations(r);
  const m = r.mode;
  if (!m || !(['x', 'z', 'dx', 'dz'] as const).every(key => numbers(m[key], nodes))) throw new Error('Invalid mode');
  const rateMS = (r as { rate_m_s?: number }).rate_m_s ?? r.rateMS;
  const expected = s.rate * s.alpha ** 2 * lengthM / periodS;
  if (!finite(rateMS) || !finite(expected) || !(rateMS > 0 && expected > 0) || Math.abs(rateMS - expected) > 4 * Number.EPSILON * expected) throw new Error('Invalid rate');
  return { settings: s, critical: c, frames: r.frames, trace: t, outcome: o, mode: m, rateMS };
}

/** Rest positions (a flat strip of unit length) and the cells of the n elements. */
export function restGeometry(n: number) {
  return {
    xy: Array.from({ length: n + 1 }, (_, i) => [i / n, 0]).flat(),
    cells: Array.from({ length: n }, (_, i) => [i, i + 1]).flat(),
  };
}

/** The strip's vertical mirror asymmetry at each node, z(x) − z(1 − x). */
export function asymmetry(z: number[]): number[] {
  const n = z.length - 1;
  return z.map((v, i) => v - z[n - i]);
}

export function displacementOf(x: number[], z: number[]): number[] {
  const n = x.length - 1;
  return x.flatMap((xi, i) => [xi - i / n, z[i]]);
}

export const sameSettings = (a: Settings, b: Settings) =>
  (Object.keys(a) as (keyof Settings)[]).every(k => (typeof a[k] === 'number' ? Math.abs((a[k] as number) - (b[k] as number)) <= 1e-12 * Math.max(1, Math.abs(a[k] as number)) : a[k] === b[k]));

/** Slider positions are logarithmic in the rate and in the seed. */
export const logStep = (range: readonly [number, number], steps: number, value: number) =>
  Math.round((Math.log(value / range[0]) / Math.log(range[1] / range[0])) * steps);
export const logValue = (range: readonly [number, number], steps: number, step: number) => {
  const v = range[0] * Math.pow(range[1] / range[0], step / steps);
  const digits = Math.max(0, 2 - Math.floor(Math.log10(v)));
  return Number(v.toFixed(digits));
};

export function snapFrame({ frames, outcome }: Pick<SnapRun, 'frames' | 'outcome'>): number | null {
  const time = outcome.tSnap;
  if (!outcome.snapped || time === null) return null;
  return frames.reduce((nearest, frame, i) =>
    Math.abs(frame.t - time) < Math.abs(frames[nearest].t - time) ? i : nearest, 0);
}

/** The trace's largest |θ| per bin for a logarithmic axis: positive magnitudes as computed, and how many bins are exactly zero (not drawable). */
export function thetaPeaks(trace: Pick<SnapRun['trace'], 't' | 'thetaMin' | 'thetaMax'>) {
  const points: [number, number][] = [];
  let zeros = 0;
  trace.t.forEach((t, i) => {
    const peak = Math.max(Math.abs(trace.thetaMax[i]), Math.abs(trace.thetaMin[i]));
    if (peak > 0) points.push([t, peak]);
    else zeros++;
  });
  return { points, zeros };
}

export function envelopeCurve(points: { rate: number; envelope: number }[]): [number, number][] {
  return points.map(p => [p.rate, p.envelope]);
}

export function parseFigure(csv: string) {
  const series = { simulation: [] as [number, number][], experiment: [] as [number, number][] };
  csv.trimEnd().split('\n').slice(1).forEach((line, index) => {
    const [name, ...fields] = line.split(',');
    if (name !== 'simulation' && name !== 'experiment') return;
    if (fields.length !== 2 || fields.some(v => !v.trim() || !Number.isFinite(Number(v)))) {
      throw new Error('Invalid Figure 2c data at row ' + (index + 2));
    }
    series[name].push([Number(fields[0]), Number(fields[1])]);
  });
  return series;
}
