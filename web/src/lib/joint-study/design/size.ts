/**
 * A joint sized by analysis: each round analyses it, finds the parts used beyond what the
 * engineer allows and steps up what sizes them; once every part is within it, the sizes used
 * least are stepped down while the joint still holds. Every change says which check asked for it.
 *
 * What "within" means depends on the check. A bolt, an anchor or the stress of a weld grows with
 * the load, so its utilization is held to the target. The plastic strain of a plate does not (it
 * is nothing until the plate yields and then rises steeply), so the joint is held instead to
 * carrying 1/target times its forces before it reaches a limit, where the engine looked for it.
 */
import type { FeCaseResult, FeCheck, FeCheckKind, FeJointInput } from '../../connection/fe/types';
import { buildJoint, LIMIT_UP_TO } from '../build';
import { isDetailing } from '../../connection/fe/types';
import type { Connection } from '../connections';
import type { JointStudy } from '../study';
import { inStock, leverKey, leversOf, leversOfConnection, stepsOf, withConnection, type Lever } from './levers';
import type { JointPreferences } from './preferences';

/** Checks that grow with the load; the others are strains, held through the joint's limit. */
const PROPORTIONAL = new Set<FeCheckKind>(['boltTension', 'boltShear', 'boltTensionWithShear', 'bearing', 'boltTearOut', 'slip', 'weldNormal',
  'anchorBreakout', 'anchorPullout', 'anchorSideBlowout', 'anchorShearBreakout', 'anchorPryout', 'anchorInteraction', 'anchorFriction']);

/** Checks of a bolt pulled along its axis: a larger bolt helps them more than another row. */
const PULLED = new Set<FeCheckKind>(['boltTension', 'boltTensionWithShear']);

/** A part used beyond what is allowed, or the least used part of a lever, in one analysis. */
export interface DesignReason { kind: FeCheckKind; part: string; ratio: number; caseId: string }

export interface DesignChange {
  lever: Lever;
  before: Connection;
  after: Connection;
  direction: 'up' | 'down';
  /** The check that asked for it; none for a step down. */
  why: DesignReason | null;
}

export interface DesignRound {
  /** The largest utilization of the round, and whether every combination held within the target. */
  utilization: number;
  within: boolean;
  /** The least multiple of its forces any combination reached a limit at, when the engine looked. */
  limit: number | null;
  changes: DesignChange[];
}

export type DesignVerdict = 'ok' | 'limit' | 'unbuildable' | 'stopped' | 'budget';

export interface DesignOutcome {
  study: JointStudy;
  rounds: DesignRound[];
  verdict: DesignVerdict;
  /** What could not be made any stronger, with the check that wanted it. */
  stuck: DesignReason[];
}

export interface DesignOptions {
  /** Analyses the joint and gives one result per combination, or null when it cannot be analysed. */
  analyse: (study: JointStudy) => Promise<FeCaseResult[] | null>;
  /** Whether the joint can be laid out as it stands. */
  builds: (study: JointStudy) => boolean;
  maxAnalyses?: number;
  stopped?: () => boolean;
  onRound?: (round: DesignRound, study: JointStudy) => void;
}

/** A study the economy pass may step down a lever of: used at most this share of the target. */
const SPARE = 0.6;

interface Reading {
  within: boolean;
  utilization: number;
  limit: number | null;
  /** The levers wanted stronger, each with the worst check that wants it, the worst first. */
  wanted: { levers: Lever[]; reason: DesignReason }[];
  /** How much of the target each lever's parts use, at the most, by key. */
  usage: Map<string, number>;
}

function read(cases: readonly FeCaseResult[], study: JointStudy, target: number): Reading {
  const usage = new Map<string, number>();
  const wanted = new Map<string, { levers: Lever[]; reason: DesignReason }>();
  let utilization = 0, limit: number | null = null, within = true;
  const want = (check: FeCheck, caseId: string, ratio: number) => {
    const levers = leversOf(check.part, study, check.kind);
    if (!levers.length) return;
    const key = leverKey(levers[0]!);
    const had = wanted.get(key);
    if (!had || had.reason.ratio < ratio) wanted.set(key, { levers, reason: { kind: check.kind, part: check.part, ratio, caseId } });
  };
  for (const c of cases) {
    utilization = Math.max(utilization, c.utilization);
    const short = c.analysis.loadFactor < 1 - 1e-9;
    const reached = c.limit?.reached ? c.limit.factor : null;
    if (reached !== null) limit = limit === null ? reached : Math.min(limit, reached);
    const strength = c.checks.filter((k) => k.decides && !isDetailing(k.kind));
    for (const k of strength) {
      const levers = leversOf(k.part, study);
      if (levers.length) {
        const key = leverKey(levers[0]!);
        const used = PROPORTIONAL.has(k.kind) ? k.ratio / target : k.ratio;
        usage.set(key, Math.max(usage.get(key) ?? 0, used));
      }
      if (PROPORTIONAL.has(k.kind) ? k.ratio > target + 1e-9 : k.ratio > 1 + 1e-9) { within = false; want(k, c.id, k.ratio); }
    }
    const lacking = short || (reached !== null && reached < 1 / target - 1e-9);
    if (lacking) {
      within = false;
      const gaveWay = c.analysis.gaveWay?.plate;
      const named = gaveWay ? strength.find((k) => k.part === gaveWay) ?? { part: gaveWay, kind: 'plateStrain' as const, ratio: Infinity, demand: 0, capacity: 0, decides: true } : null;
      const strains = strength.filter((k) => !PROPORTIONAL.has(k.kind)).sort((a, b) => b.ratio - a.ratio);
      const worst = named ?? strains[0] ?? [...strength].sort((a, b) => b.ratio - a.ratio)[0];
      if (worst) want(worst, c.id, short ? Infinity : Math.max(worst.ratio, 1 / Math.max(reached ?? 1e-9, 1e-9)));
    }
    if (!c.passes && !short && !strength.some((k) => k.ratio > 1)) within = false;
  }
  return { within, utilization, limit, wanted: [...wanted.values()].sort((a, b) => b.reason.ratio - a.reason.ratio), usage };
}

const connectionOf = (study: JointStudy, id: number) => study.connections.find((c) => c.id === id)!;

/** The first way `lever` steps that the joint can be laid out with. */
function stepped(study: JointStudy, lever: Lever, dir: 1 | -1, prefs: JointPreferences, builds: DesignOptions['builds'], pulled = false): JointStudy | null {
  const c = study.connections.find((x) => x.id === lever.connection);
  if (!c) return null;
  for (const candidate of stepsOf(c, lever, dir, prefs, pulled)) {
    const next = withConnection(study, candidate);
    if (builds(next)) return next;
  }
  return null;
}

/**
 * What a round analyses: the joint as it stands, its limit looked for only as far as the reserve
 * the target asks for, which is all a round needs to know and a fraction of the full search.
 */
export function roundInput(study: JointStudy, target: number): FeJointInput | null {
  const built = buildJoint({ ...study, findLimit: true });
  return 'input' in built ? { ...built.input, limitUpTo: Math.min(LIMIT_UP_TO, 1 / target + 0.02) } : null;
}

/** Size `start` within `prefs` by analysis. */
export async function designJoint(start: JointStudy, prefs: JointPreferences, options: DesignOptions): Promise<DesignOutcome> {
  const { analyse, builds } = options;
  const budget = options.maxAnalyses ?? 10;
  const stocked = inStock(start, prefs);
  let study = builds(stocked) ? stocked : start;
  if (!builds(study)) return { study: start, rounds: [], verdict: 'unbuildable', stuck: [] };
  const rounds: DesignRound[] = [];
  const raised = new Set<string>();
  let stuck: DesignReason[] = [];
  let passing: { study: JointStudy; reading: Reading } | null = null;
  let analyses = 0;

  const round = (reading: Reading, changes: DesignChange[], at: JointStudy) => {
    const r: DesignRound = { utilization: reading.utilization, within: reading.within, limit: reading.limit, changes };
    rounds.push(r);
    options.onRound?.(r, at);
  };

  while (analyses < budget) {
    if (options.stopped?.()) return { study: passing?.study ?? study, rounds, verdict: 'stopped', stuck };
    const cases = await analyse(study);
    analyses++;
    if (!cases) return { study: passing?.study ?? start, rounds, verdict: 'unbuildable', stuck };
    const reading = read(cases, study, prefs.target);
    if (reading.within) {
      passing = { study, reading };
      round(reading, [], study);
      break;
    }
    const changes: DesignChange[] = [];
    stuck = [];
    let next = study;
    for (const { levers, reason } of reading.wanted) {
      let moved = false;
      for (const lever of levers) {
        if (changes.some((x) => leverKey(x.lever) === leverKey(lever))) { moved = true; break; }
        const before = connectionOf(next, lever.connection);
        const after = stepped(next, lever, 1, prefs, builds, PULLED.has(reason.kind));
        if (!after) continue;
        changes.push({ lever, before, after: connectionOf(after, lever.connection), direction: 'up', why: reason });
        raised.add(leverKey(lever));
        next = after;
        moved = true;
        break;
      }
      if (!moved) stuck.push(reason);
    }
    round(reading, changes, study);
    if (!changes.length) return { study, rounds, verdict: 'limit', stuck };
    study = next;
  }
  if (!passing) return { study, rounds, verdict: 'budget', stuck };

  let tries = 0;
  while (analyses < budget && tries < 3) {
    if (options.stopped?.()) break;
    const spare = passing.study.connections.flatMap(leversOfConnection).filter((l) => !raised.has(leverKey(l)) && (passing!.reading.usage.get(leverKey(l)) ?? Infinity) < SPARE);
    if (!spare.length) break;
    let lighter = passing.study;
    const changes: DesignChange[] = [];
    for (const lever of tries === 0 ? spare : spare.slice(0, 1)) {
      const before = connectionOf(lighter, lever.connection);
      const after = stepped(lighter, lever, -1, prefs, builds);
      if (!after) continue;
      changes.push({ lever, before, after: connectionOf(after, lever.connection), direction: 'down', why: null });
      lighter = after;
    }
    tries++;
    if (!changes.length) break;
    const cases = await analyse(lighter);
    analyses++;
    if (!cases) break;
    const reading = read(cases, lighter, prefs.target);
    round(reading, changes, lighter);
    if (reading.within) passing = { study: lighter, reading };
    else for (const c of changes) raised.add(leverKey(c.lever));
  }
  return { study: passing.study, rounds, verdict: 'ok', stuck: [] };
}
