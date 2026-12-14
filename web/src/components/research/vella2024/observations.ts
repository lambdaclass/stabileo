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

export function endsAfterMuA(run: Pick<SnapRun, 'outcome' | 'critical' | 'frames' | 'trace'>): boolean | undefined {
  const end = run.outcome.tEnd;
  if (end === null || !Number.isFinite(end)) return undefined;
  if (end >= 0) return true;
  const critical = run.critical.muA;
  for (const f of run.frames) {
    if (f.t <= end && f.mu < critical) return true;
    if (f.t >= end && f.mu >= critical) return false;
  }
  const times = run.trace?.t;
  const shortenings = run.trace?.mu;
  if (!times || !shortenings) return undefined;
  for (let i = 0; i < times.length; ++i) {
    const t = times[i];
    const mu = shortenings[i];
    if (t <= end && mu < critical) return true;
    if (t >= end && mu >= critical) return false;
  }
  return undefined;
}

export function observationError(run: SnapRun): string | undefined {
  const { frames, trace, outcome: o, critical: c, settings: s } = run;
  const count = trace?.t?.length;
  if (!frames.length || !count || ![trace.height, trace.mu, trace.thetaMin, trace.thetaMax]
    .every(channel => channel?.length === count)) return 'incomplete observations';
  const observations = new Map<number, { mu: number; height: number }>();
  for (const f of frames) {
    if (f.x.length !== s.n + 1 || f.z.length !== s.n + 1) return 'incomplete strip';
    const shortening = f.mu * s.alpha ** 2;
    const rightDisplacement = (s.oneEnd ? s.start : f.mu) * s.alpha ** 2 / 2;
    if (f.z[0] !== 0 || f.z[s.n] !== 0 || f.z[s.n / 2] !== f.height) return 'strip heights';
    if (Math.abs(f.x[0] - (shortening - rightDisplacement)) > 4 * Number.EPSILON
      || Math.abs(f.x[s.n] - (1 - rightDisplacement)) > 4 * Number.EPSILON) return 'clamp positions';
    observations.set(f.t, f);
  }
  for (let i = 0; i < count; i++) {
    const t = trace.t[i], mu = trace.mu[i], height = trace.height[i];
    const frame = observations.get(t);
    if (frame && (frame.height !== height || frame.mu !== mu)) return 'conflicting observations';
    if (!(trace.thetaMin[i] <= trace.thetaMax[i])) return 'invalid angle bin';
    observations.set(t, { mu, height });
  }
  if (o.snapped && o.tSnap !== null && o.muSnap !== null && o.tEnd !== null) {
    let observedBefore = false;
    let crossed = false;
    let previousHeight = -Infinity;
    for (const [t, { mu, height }] of [...observations].sort(([a], [b]) => a - b)) {
      if (height <= 0 && t <= o.tSnap) observedBefore = true;
      if (height > 0) crossed = true;
      if ((!crossed && height < 0 && t >= o.tSnap) || (height > 0 && t < o.tSnap)) return 'midpoint crossing';
      if ((t <= o.tSnap && mu < o.muSnap) || (t >= o.tSnap && mu > o.muSnap)) return 'snap shortening';
      if (crossed && t <= o.tEnd && height < previousHeight) return 'first jump maximum';
      if (t === o.tEnd && height <= 0) return 'first jump maximum';
      previousHeight = height;
    }
    if (!observedBefore || !crossed) return 'unbracketed midpoint crossing';
  } else if (!o.snapped && [...observations.values()].some(p => p.height > 0)) return 'positive height in no-snap replay';

  for (const [origin, before, during] of [
    [c.muStar, o.thetaBefore, o.thetaDuring], [c.muA, o.thetaBeforeMuA, o.thetaDuringMuA],
  ] as const) {
    let beforeUpper = 0, duringUpper = 0;
    for (const f of frames) {
      const angle = Math.abs(f.theta);
      if (f.mu > origin && !(before >= angle)) return 'precritical angle';
      if (f.mu < origin && o.tEnd !== null && f.t <= o.tEnd && !(during !== null && during >= angle)) return 'jump angle';
    }
    for (let i = 0; i < count; i++) {
      const start = i ? trace.t[i - 1] : frames[0].t;
      const startMu = i ? trace.mu[i - 1] : frames[0].mu;
      const angle = Math.max(Math.abs(trace.thetaMin[i]), Math.abs(trace.thetaMax[i]));
      if (startMu > origin) beforeUpper = Math.max(beforeUpper, angle);
      if (trace.mu[i] > origin && !(before >= angle)) return 'precritical angle';
      if (o.tEnd !== null && (i === 0 ? start <= o.tEnd : start < o.tEnd) && trace.mu[i] < origin) duringUpper = Math.max(duringUpper, angle);
      if (o.tEnd !== null && trace.t[i] <= o.tEnd && startMu < origin && !(during !== null && during >= angle)) return 'jump angle';
    }
    if (before > beforeUpper || (during !== null && during > duringUpper)) return 'peak exceeds recorded extrema';
  }
  return undefined;
}
