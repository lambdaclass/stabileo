export function constantAngle(replay, angle) {
  const run = structuredClone(replay);
  for (const f of run.frames) f.theta = angle;
  run.trace.thetaMin.fill(angle);
  run.trace.thetaMax.fill(angle);
  Object.assign(run.outcome, {
    thetaBefore: angle, thetaBeforeMuA: angle, thetaDuring: angle, thetaDuringMuA: angle,
    amplification: angle === 0 ? null : 1, amplificationFromMuA: angle === 0 ? null : 1,
  });
  return run;
}
