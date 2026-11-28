import { endsAfterMuA } from './jump-window.ts';

export const PRE = { coordinate: 1.5e-7, value: 1e-9 };
export const POST = { coordinate: 1e-6, value: 1e-6 };
export const near = (a, b, abs, rel = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= abs + rel * Math.max(Math.abs(a), Math.abs(b));
const TRACE = ['t', 'mu', 'height', 'thetaMin', 'thetaMax'];
export const JUMP = ['amplification', 'amplificationFromMuA', 'tSnap', 'muSnap', 'tEnd', 'thetaDuring', 'thetaDuringMuA'];

function hasJumpValue(run, key, afterMuA) {
  const o = run.outcome;
  if (!o.snapped) return false;
  if (key === 'amplification') return o.tEnd > 0 && o.thetaBefore > 0;
  if (key === 'amplificationFromMuA') return afterMuA && o.thetaBeforeMuA > 0;
  if (key === 'thetaDuring') return o.tEnd > 0;
  if (key === 'thetaDuringMuA') return afterMuA;
  return true;
}

export function compare(run, reference) {
  const problems = [];
  const check = (ok, what) => { if (!ok) problems.push(what); };
  for (const key of new Set([...Object.keys(run.settings), ...Object.keys(reference.settings)])) {
    check(Object.hasOwn(run.settings, key) && Object.hasOwn(reference.settings, key)
      && run.settings[key] === reference.settings[key], 'settings.' + key);
  }
  for (const key of ['muA', 'muStar', 'heightA', 'heightStar']) check(near(run.critical[key], reference.critical[key], 1e-9), `critical.${key}`);
  check(typeof run.outcome.snapped === 'boolean' && run.outcome.snapped === reference.outcome.snapped, 'outcome.snapped');
  check(typeof run.outcome.truncated === 'boolean' && run.outcome.truncated === reference.outcome.truncated, 'outcome.truncated');
  for (const specimen of [run, reference]) {
    if (!specimen.outcome.snapped && (specimen.frames.some(f => f.height > 0) || specimen.trace?.height?.some(h => h > 0))) {
      problems.push('positive height in no-snap replay');
    }
  }
  for (const key of ['thetaBefore', 'thetaBeforeMuA']) check(run.outcome[key] >= 0 && reference.outcome[key] >= 0 && near(run.outcome[key], reference.outcome[key], 1e-8, 1e-6), `outcome.${key}`);
  const windows = [endsAfterMuA(run), endsAfterMuA(reference)];
  check((!run.outcome.snapped || windows[0] !== undefined) && (!reference.outcome.snapped || windows[1] !== undefined), 'µ_A window');
  for (const key of JUMP) {
    const actualDefined = hasJumpValue(run, key, windows[0]);
    const expectedDefined = hasJumpValue(reference, key, windows[1]);
    const same = actualDefined === expectedDefined && (actualDefined
      ? near(run.outcome[key], reference.outcome[key], 1e-8, 1e-6)
      : run.outcome[key] === null && reference.outcome[key] === null);
    const consistent = (specimen, afterMuA) => {
      const o = specimen.outcome;
      if (!hasJumpValue(specimen, key, afterMuA)) return true;
      if (key === 'amplification') return o[key] === o.thetaDuring / o.thetaBefore;
      if (key === 'amplificationFromMuA') return o[key] === o.thetaDuringMuA / o.thetaBeforeMuA;
      return true;
    };
    check(same && consistent(run, windows[0]) && consistent(reference, windows[1]), `outcome.${key}`);
  }
  check(run.frames.length === reference.frames.length, 'frame count');
  const bandAt = t => reference.outcome.snapped && t >= reference.outcome.tSnap ? POST : PRE;
  const tolerance = (key, t) => key === 't' || key === 'mu' ? PRE.value : bandAt(t).value;
  const count = reference.trace?.t?.length;
  for (const trace of [run.trace, reference.trace]) {
    check(trace && Object.keys(trace).every(key => TRACE.includes(key)), 'trace series');
  }
  for (const key of TRACE) {
    const actual = run.trace?.[key];
    const expected = reference.trace?.[key];
    if (!Array.isArray(actual) || !Array.isArray(expected) || !count || actual.length !== count || expected.length !== count) {
      problems.push(`trace.${key} length`);
      continue;
    }
    for (let i = 0; i < count; i++) {
      check(near(actual[i], expected[i], tolerance(key, reference.trace.t[i])), `trace.${key}[${i}]`);
    }
  }
  run.frames.forEach((f, i) => {
    const r = reference.frames[i];
    if (!r) return;
    for (const key of ['t', 'mu', 'theta', 'height']) check(near(f[key], r[key], tolerance(key, r.t)), `frame ${i} ${key}`);
    for (const key of ['x', 'z']) {
      check(f[key].length === r[key].length, `frame ${i} ${key} length`);
      f[key].forEach((v, j) => check(near(v, r[key][j], bandAt(r.t).coordinate), `frame ${i} ${key}[${j}]`));
    }
  });
  return problems;
}
