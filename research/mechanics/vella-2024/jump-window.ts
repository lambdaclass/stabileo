type Sample = { t: number; mu: number };
type WindowRecord = {
  outcome: { tEnd: number | null };
  critical: { muA: number };
  frames: Sample[];
  trace?: { t?: number[]; mu?: number[] };
};

export function endsAfterMuA(run: WindowRecord): boolean | undefined {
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
