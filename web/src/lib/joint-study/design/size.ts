/**
 * A joint sized by analysis: each round analyses it, finds the parts used beyond what the
 * engineer allows and steps up what sizes them; once every part is within it, every size whose
 * parts are used less than the engineer's floor is stepped down, one step at a time and each way
 * it can go, for as long as the joint still holds in every combination and every rule of the code.
 * A step that breaks a check goes back and that way is not tried again. Every change says which
 * check asked for it.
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
import { boltsOf, copyLever, fewestRows, inStock, withBolts, leverKey, leversOf, leversOfConnection, stepsOf, stocks, withConnection, type Lever } from './levers';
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

/** `unclear`: the joint does not hold and its analysis names no part that a size could mend, as when it does not reach its forces at all. */
export type DesignVerdict = 'ok' | 'limit' | 'unbuildable' | 'stopped' | 'budget' | 'unclear';

/** A size left below the floor: at the least the stock and the code allow, or holding nothing smaller. */
export interface DesignFloor { lever: Lever; why: 'least' | 'holds' }

/**
 * A rule a size breaks that no step of the design can mend, because the joint cannot be laid out
 * with what would mend it: a size that is not in the stock, or fewer bolts than the code asks.
 */
export interface DesignUnmet { lever: Lever; rule: 'stock' | 'fewestBolts' }

export interface DesignOutcome {
  study: JointStudy;
  rounds: DesignRound[];
  verdict: DesignVerdict;
  /** What could not be made any stronger, with the check that wanted it. */
  stuck: DesignReason[];
  /** The joint's utilization as proposed, and the sizes whose parts it leaves used under the floor. */
  utilization?: number;
  low?: DesignFloor[];
  /** The rules some sizes still break, each with what could not mend it. */
  unmet?: DesignUnmet[];
}

/**
 * A round that only has to tell whether a step holds: its combinations analysed in the order
 * `first` gives, the most loaded first, and the round may stop at the first that does not `hold`,
 * giving the ones analysed.
 */
export interface QuickRound { first: readonly string[]; holds: (c: FeCaseResult) => boolean }

export interface DesignOptions {
  /** Analyses the joint and gives one result per combination, or null when it cannot be analysed; `quick` may stop it early. */
  analyse: (study: JointStudy, quick?: QuickRound) => Promise<FeCaseResult[] | null>;
  /** Whether the joint can be laid out as it stands. */
  builds: (study: JointStudy) => boolean;
  maxAnalyses?: number;
  stopped?: () => boolean;
  onRound?: (round: DesignRound, study: JointStudy) => void;
}

interface Reading {
  within: boolean;
  utilization: number;
  limit: number | null;
  /** The levers wanted stronger, each with the worst check that wants it, the worst first. */
  wanted: { levers: Lever[]; reason: DesignReason }[];
  /** The largest ratio of each lever's parts, by key. */
  usage: Map<string, number>;
  /** The combinations from the most loaded to the least. */
  order: string[];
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
        usage.set(key, Math.max(usage.get(key) ?? 0, k.ratio));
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
  const order = [...cases].sort((a, b) => b.utilization - a.utilization).map((c) => c.id);
  return { within, utilization, limit, wanted: [...wanted.values()].sort((a, b) => b.reason.ratio - a.reason.ratio), usage, order };
}

const connectionOf = (study: JointStudy, id: number) => study.connections.find((c) => c.id === id)!;

/** Every lever of a study the economy pass may step down, stiffeners included. */
const leversToLighten = (study: JointStudy): Lever[] => study.connections.flatMap((c) => [...leversOfConnection(c), ...(c.kind === 'endPlate' || c.kind === 'welded' ? [{ connection: c.id, path: 'stiffeners' as const }] : [])]);

/** The ways `lever` steps down from where it stands that the joint can be laid out with. */
function waysDown(study: JointStudy, lever: Lever, prefs: JointPreferences, builds: DesignOptions['builds']): JointStudy[] {
  const c = study.connections.find((x) => x.id === lever.connection);
  return c ? stepsOf(c, lever, -1, prefs).map((x) => withConnection(study, x)).filter(builds) : [];
}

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
  const { builds } = options;
  const budget = options.maxAnalyses ?? 16;
  if (!builds(start)) return { study: start, rounds: [], verdict: 'unbuildable', stuck: [] };
  const brought = stocked(start, prefs, builds);
  let study = brought.study;
  const analyse = (s: JointStudy, quick?: QuickRound) => options.analyse(s, quick);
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
    if (options.stopped?.()) return { study, rounds, verdict: 'stopped', stuck };
    const cases = await analyse(study);
    analyses++;
    if (!cases) return { study: start, rounds, verdict: 'unbuildable', stuck };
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
    if (!changes.length) return { study, rounds, verdict: stuck.length ? 'limit' : 'unclear', stuck, unmet: brought.unmet };
    study = next;
  }
  if (!passing) return { study, rounds, verdict: 'budget', stuck, unmet: brought.unmet };

  /*
   * Down: each lever used under the floor steps down the first way it has; a round that fails puts
   * back the steps of the levers its checks name, and tries their next way after. A round that
   * fails and names none of its steps puts them all back and goes on one lever at a time, so the
   * step that broke it is found. A lever stepped up on the way up is where it has to be.
   */
  const tried = new Map<string, number>();
  const settled = new Set<string>(raised);
  let single = false;
  while (analyses < budget && !options.stopped?.()) {
    const at: JointStudy = passing.study;
    const candidates = leversToLighten(at)
      .filter((l) => !settled.has(leverKey(l)) && (passing!.reading.usage.get(leverKey(l)) ?? 0) < prefs.floor - 1e-9)
      .sort((a, b) => (passing!.reading.usage.get(leverKey(a)) ?? 0) - (passing!.reading.usage.get(leverKey(b)) ?? 0));
    let lighter: JointStudy = at;
    const changes: (DesignChange & { way: number })[] = [];
    for (const lever of candidates) {
      if (single && changes.length) break;
      const key = leverKey(lever), way = tried.get(key) ?? 0;
      const ways = waysDown(lighter, lever, prefs, builds);
      if (way >= ways.length) { settled.add(key); continue; }
      const next = ways[way]!;
      changes.push({ lever, before: connectionOf(lighter, lever.connection), after: connectionOf(next, lever.connection), direction: 'down', why: null, way });
      lighter = next;
    }
    if (!changes.length) break;
    const step = lighter;
    const cases = await analyse(lighter, { first: passing.reading.order, holds: (c) => read([c], step, prefs.target).within });
    analyses++;
    if (!cases) break;
    const reading = read(cases, lighter, prefs.target);
    round(reading, changes.map(({ way: _, ...c }) => c), lighter);
    if (reading.within) {
      passing = { study: lighter, reading };
      for (const c of changes) tried.delete(leverKey(c.lever));
      continue;
    }
    const named = new Set(reading.wanted.flatMap((w) => w.levers.map(leverKey)));
    const blamed = changes.filter((c) => named.has(leverKey(c.lever)));
    if (blamed.length || single) for (const c of blamed.length ? blamed : changes) tried.set(leverKey(c.lever), c.way + 1);
    else single = true;
  }
  const utilization = passing.reading.utilization;
  const unmet = unmetOf(passing.study, prefs);
  const broken = new Set(unmet.map((u) => leverKey(u.lever)));
  const low: DesignFloor[] = leversToLighten(passing.study)
    .filter((l) => !broken.has(leverKey(l)) && (passing!.reading.usage.get(leverKey(l)) ?? Infinity) < prefs.floor - 1e-9)
    .map((lever) => ({ lever, why: waysDown(passing!.study, lever, prefs, builds).length ? 'holds' as const : 'least' as const }));
  return { study: passing.study, rounds, verdict: 'ok', stuck: [], utilization, low, unmet };
}

/**
 * The study brought into the stock connection by connection: a connection that cannot be laid out
 * with its sizes from the stock takes them one by one, as far as it can, and a bolt group with
 * fewer bolts than the code asks is given them where they fit. What cannot be mended is reported.
 */
function stocked(start: JointStudy, prefs: JointPreferences, builds: DesignOptions['builds']): { study: JointStudy; unmet: DesignUnmet[] } {
  const target = inStock(start, prefs);
  let study = start;
  for (const c of start.connections) {
    const whole = withConnection(study, connectionOf(target, c.id));
    if (builds(whole)) { study = whole; continue; }
    for (const lever of leversToLighten({ ...start, connections: [c] })) {
      const one = withConnection(study, copyLever(connectionOf(target, c.id), connectionOf(study, c.id), lever));
      if (builds(one)) study = one;
    }
  }
  for (const c of study.connections) for (const lever of leversToLighten({ ...study, connections: [c] })) {
    const now = connectionOf(study, c.id), bolts = boltsOf(now, lever), least = fewestRows(now, lever.path);
    if (!bolts || bolts.rows >= least) continue;
    const raised = withConnection(study, withBolts(now, lever, { ...bolts, rows: least }));
    if (builds(raised)) study = raised;
  }
  return { study, unmet: unmetOf(study, prefs) };
}

/** The rules the sizes of a study break that no size the joint can be laid out with mends. */
function unmetOf(study: JointStudy, prefs: JointPreferences): DesignUnmet[] {
  const out: DesignUnmet[] = [];
  for (const c of study.connections) for (const lever of leversToLighten({ ...study, connections: [c] })) {
    if (!stocks(c, lever, prefs)) out.push({ lever, rule: 'stock' });
    const bolts = boltsOf(c, lever);
    if (bolts && bolts.rows < fewestRows(c, lever.path)) out.push({ lever, rule: 'fewestBolts' });
  }
  return out;
}
