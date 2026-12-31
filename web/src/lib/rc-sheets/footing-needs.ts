import type { Fmt } from './format';
import { CRITERION, withCriterion } from './criteria';
import { check, ratioOf, type CheckLine } from './types';
import { MIN_CONTACT, stands, touches, upliftHolds, type bearingReading, type ServiceBearing, type StandingReading, type UpliftReading } from './footing-mechanics';
import type { FootingDemand, StrapResult } from './footing-types';

/** The allowable pressure a foundation needs where the soil's does not hold it at the plan the lines allow: what to ask the soil study for, or found deep instead (GA §4, §15.1). */
export const needsLine = (needs: number, allowable: number, fmt: Fmt): CheckLine =>
  check('rcSheets.v.footNeedsSoil', false, { clause: withCriterion('§13.3.1.1'), demand: `qadm ≥ ${fmt(needs, 0)} kPa`, capacity: `${fmt(allowable, 0)} kPa`, ratio: allowable > 0 ? needs / allowable : Infinity });

/** The allowable pressure a base needs to hold this service pressure, kPa, in steps of 5 kPa; none where it overturns or keeps less than the least contact, which no pressure mends. */
export function needsOf(s: ServiceBearing, edgeFactor: number): { needs?: number } {
  if (!touches(s)) return {};
  return { needs: Math.ceil(Math.max(s.qMean, s.qMax / edgeFactor) / 5 - 1e-9) * 5 };
}

/** The soil's lines for a base: no soil, no service load, or its bearing and contact, and the pressure it would need. */
export function soilChecks(d: Pick<FootingDemand, 'soil'>, b: ReturnType<typeof bearingReading> | null, fmt: Fmt, needs: number | undefined, clause = '§13.3.1.1'): CheckLine[] {
  if (!d.soil) return [check('rcSheets.v.footNoSoil', false, { clause: '§13.3.1.1' })];
  if (!b) return [check('rcSheets.v.footNoService', false, { clause: '§13.3.1.1' })];
  return [
    check('rcSheets.v.footBearing', !b.overturns && b.use <= 1 + 1e-9, { clause, demand: `${fmt(b.qMax, 0)} · ${fmt(b.qMean, 0)} kPa`, capacity: `${fmt(b.edgeFactor * (b.allowable ?? 0), 0)} · ${fmt(b.allowable ?? 0, 0)} kPa`, ratio: b.use }),
    check('rcSheets.v.footContact', touches(b), { clause: d.soil.leastContact?.clause ?? CRITERION, demand: `${fmt(b.contact * 100, 0)} %`, capacity: `≥ ${fmt((b.least ?? MIN_CONTACT) * 100, 0)} %` }),
    ...(needs !== undefined && !b.ok ? [needsLine(needs, b.allowable ?? 0, fmt)] : []),
  ];
}

/** A combination that pulls the base up: held when its weight at the combination's least dead-load factor (0,9 where it gives none) and of the fill over it outweighs the pull, and told by name with neither where its axial force is missing. */
export const upliftChecks = (u: UpliftReading | null, fmt: Fmt): CheckLine[] => (u ? [check('rcSheets.v.footUplift', upliftHolds(u), {
  demand: Number.isFinite(u.N) ? `${fmt(-u.N, 0)} kN · ${u.combo}` : `— · ${u.combo}`,
  capacity: `${fmt(u.factor, 1)} G = ${fmt(u.factor * u.weight, 0)} kN`,
  ratio: Number.isFinite(u.N) && u.factor * u.weight > 0 ? -u.N / (u.factor * u.weight) : Infinity,
})] : []);

/** A factored combination whose own load leaves the base: held while the resultant with the base's weight and its fill still falls on it. */
export const standingChecks = (s: StandingReading | null, fmt: Fmt): CheckLine[] => (s ? [check('rcSheets.v.footStands', stands(s), {
  clause: '§13.2.6.1', demand: `e = ${fmt(s.ex, 2)} · ${fmt(s.ey, 2)} m · ${s.combo}`,
  capacity: `B/2 · L/2 = ${fmt(s.halfX, 2)} · ${fmt(s.halfY, 2)} m (${fmt(s.factor, 1)} G = ${fmt(s.factor * s.weight, 0)} kN)`,
  ratio: s.ratio,
})] : []);

/** The top's tension on the side a base lifts from, taken by the concrete where it has no bars (§14.5.2.1). */
export const topChecks = (k: { mu: number; phiMn: number } | undefined, where: string, fmt: Fmt): CheckLine[] => (k && k.mu > 1e-6 ? [check('rcSheets.v.footTopPlain', k.mu <= k.phiMn + 1e-6, {
  clause: `§14.5.2.1 · ${where}`, demand: `${fmt(k.mu, 1)} kN·m`, capacity: `${fmt(k.phiMn, 1)} kN·m`, ratio: ratioOf(k.mu, k.phiMn),
})] : []);

/** The share of the strap's pull the partner's permanent load has to outweigh (GA §12). */
export const STRAP_PULL_FACTOR = 1.5;

/** Each strap's pull on the footing it runs to against that footing's permanent load, 1,5·ΔR ≤ N2 (GA §12): unknown, it does not pass. */
export const strapPullChecks = (straps: readonly StrapResult[], fmt: Fmt): CheckLine[] => straps.map((s) => {
  const pull = s.pull !== undefined && Number.isFinite(s.pull) ? s.pull : undefined;
  return check('rcSheets.v.footStrapPull', pull !== undefined && s.partnerPermanent !== undefined && STRAP_PULL_FACTOR * pull <= s.partnerPermanent + 1e-6, {
    clause: CRITERION, demand: `${fmt(STRAP_PULL_FACTOR, 1)}·ΔR = ${pull !== undefined ? fmt(STRAP_PULL_FACTOR * pull, 0) : '—'} kN · ${s.partner}`,
    capacity: s.partnerPermanent !== undefined ? `N2,D = ${fmt(s.partnerPermanent, 0)} kN` : '—',
    ratio: pull !== undefined && s.partnerPermanent && s.partnerPermanent > 0 ? (STRAP_PULL_FACTOR * pull) / s.partnerPermanent : Infinity,
  });
});
