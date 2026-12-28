/**
 * The version of the bench's metric. A score is compared only with scores of the same one:
 * 1 counted parts and never looked at what the model does; 2 checks what the request states
 * against the solved model and fails an answer that is not solved or not what was asked.
 */
export const BENCH_METRIC = 2;

/** At or above it an answer that fails nothing passes. */
export const PASS_MARK = 60;
/** What an answer that is not solved, or is not what was asked, scores at most: under any pass mark. */
export const FAILED_CAP = 40;

/**
 * What a request states that statics can check, written by hand from its words: never read from
 * the generator that answered it or from the model it left.
 */
export interface PhysicsExpect {
  /** The sum of the vertical reactions under the loads asked, kN, upward positive, self-weight apart. */
  vertical?: number;
  /** The net horizontal reaction, kN, in magnitude: what balances the horizontal loads asked. The thrusts of a frame under gravity cancel in it, so it does not say them. */
  horizontal?: number;
  /** The largest bending moment in magnitude, kN·m. */
  maxMoment?: number;
  /** The largest extent of the model along a horizontal axis, m. */
  span?: number;
  /** Its height, m. */
  height?: number;
  /** How many nodes are supported. */
  supports?: number;
  /** Relative tolerance of the forces and lengths; 0.02 when left out. */
  tolerance?: number;
}

/** The same quantities as the solved model has them; null where they were not measured. */
export interface PhysicsMeasured {
  vertical: number | null;
  horizontal: number | null;
  maxMoment: number | null;
  span: number;
  height: number;
  supports: number;
}

const ABS = 0.05;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Each quantity the request states against the model's: one that was not measured fails, as a wrong one does. */
export function physicsChecks(expect: PhysicsExpect, got: PhysicsMeasured | null | undefined): Array<[boolean, string]> {
  const tol = expect.tolerance ?? 0.02;
  const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(ABS, tol * Math.abs(b));
  const checks: Array<[boolean, string]> = [];
  const force = (what: string, unit: string, want: number | undefined, have: number | null | undefined) => {
    if (want === undefined) return;
    if (have === null || have === undefined || !Number.isFinite(have)) checks.push([false, `${what} not measured, ${r2(want)} ${unit} asked`]);
    else checks.push([near(have, want), `${what} ${r2(have)} ${unit} for ${r2(want)} ${unit} asked`]);
  };
  force('vertical reaction', 'kN', expect.vertical, got?.vertical);
  force('horizontal reaction', 'kN', expect.horizontal, got?.horizontal === null || got?.horizontal === undefined ? got?.horizontal : Math.abs(got.horizontal));
  force('largest moment', 'kN·m', expect.maxMoment, got?.maxMoment);
  force('span', 'm', expect.span, got?.span);
  force('height', 'm', expect.height, got?.height);
  if (expect.supports !== undefined) checks.push([got?.supports === expect.supports, `${got?.supports ?? 'no'} supported nodes for ${expect.supports} asked`]);
  return checks;
}
