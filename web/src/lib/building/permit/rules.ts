import { DRAWN, isKnown, numberOf, truthOf, unknownOf, type Facts, type Known, type Num, type Scalar, type Test } from './logic';

export type SubjectKind = 'project' | 'storey' | 'basement' | 'balcony' | 'court' | 'room' | 'dwelling' | 'door' | 'stair';
export type Verdict = 'ok' | 'fail' | 'missing' | 'person';
export type Measured = 'length' | 'area' | 'count';

export interface Source { doc: string; article: string; page: string }
export interface Check { measure: Num; as: string; unit: Measured; least?: Num; most?: Num }

/**
 * A rule of a code. It complies when every check of one of its `ways` does. `yields` are the cases the
 * code itself leaves to somebody: there, not complying is for a person to settle.
 */
export interface Rule {
  id: string; source: Source; from: string; until?: string;
  of: SubjectKind; when?: Test; ways: readonly (readonly Check[])[];
  yields?: ReadonlyArray<{ when: Test; why: string }>;
}

/** A measure the code works out from others: the first case that holds. */
export interface Derived { fact: string; of: SubjectKind; source: Source; cases: ReadonlyArray<{ when?: Test; value: Num } | { when?: Test; person: string } | { when?: Test; ask: string }> }

export interface PermitCode {
  id: string;
  /** Whose code it is, the language it is filed in, and its own words for what it asks. */
  place: string; lang: string; units: Readonly<Record<string, string>>;
  words: { rules: Readonly<Record<string, string>>; measures: Readonly<Record<string, string>>; person: Readonly<Record<string, string>> };
  docs: Readonly<Record<string, { title: string; edition: string; url: string; read: string }>>;
  /** Which of the code's kinds of room each purpose is. */
  classes: Readonly<Record<string, string>>;
  derived: readonly Derived[]; rules: readonly Rule[];
}

export interface Subject { kind: SubjectKind; id: string; name: string; levelId?: string; uids: string[]; facts: Facts; /** Windows of it nobody knows what they look on. */ unseen?: string[] }
export interface CheckDone { as: string; unit: Measured; value?: number; least?: number; most?: number; at?: string[]; verdict: Verdict }
export interface Finding { rule: Rule; subject: Subject; verdict: Verdict; checks: CheckDone[]; missing: string[]; why?: string }

/** A measure of something the subject has none of, which no least can fail. */
export const NONE = 1e9;

function done(c: Check, facts: Facts): { check: CheckDone; known: Known<boolean> } {
  const v = numberOf(c.measure, facts), lo = c.least === undefined ? null : numberOf(c.least, facts), hi = c.most === undefined ? null : numberOf(c.most, facts);
  const slack = c.unit === 'length' ? DRAWN : c.unit === 'area' ? 0.005 : 1e-6;
  const sides: Known<boolean>[] = [];
  const side = (k: Known<number> | null, holds: (v: number, k: number) => boolean) => { if (k) sides.push(unknownOf([v, k]) ?? { value: holds((v as { value: number }).value, (k as { value: number }).value) }); };
  side(lo, (x, k) => x >= k - slack); side(hi, (x, k) => x <= k + slack);
  const failed = sides.some((s) => isKnown(s) && !s.value), known: Known<boolean> = failed ? { value: false } : unknownOf(sides) ?? { value: true };
  const number = (k: Known<number> | null) => (k && isKnown(k) ? k.value : undefined);
  return { known, check: { as: c.as, unit: c.unit, value: number(v), least: number(lo), most: number(hi), ...(isKnown(v) && v.at ? { at: v.at } : {}), verdict: isKnown(known) ? (known.value ? 'ok' : 'fail') : 'missing' in known ? 'missing' : 'person' } };
}

/** What a rule says of a subject, or null where it says nothing of it. */
export function judge(rule: Rule, subject: Subject, shared: Facts): Finding | null {
  const facts = { ...shared, ...subject.facts };
  const waiting = (u: { missing: string[] } | { person: string }, checks: CheckDone[]): Finding => ('missing' in u ? { rule, subject, verdict: 'missing', checks, missing: u.missing } : { rule, subject, verdict: 'person', checks, missing: [], why: u.person });
  if (rule.when) { const w = truthOf(rule.when, facts); if (!isKnown(w)) return waiting(w, []); if (!w.value) return null; }
  const ways = rule.ways.map((way) => {
    const all = way.map((c) => done(c, facts)), failed = all.some((x) => isKnown(x.known) && !x.known.value);
    return { checks: all.map((x) => x.check), known: failed ? { value: false } : unknownOf(all.map((x) => x.known)) ?? { value: true } } as { checks: CheckDone[]; known: Known<boolean> };
  });
  const good = ways.find((w) => isKnown(w.known) && w.known.value);
  if (good) return { rule, subject, verdict: 'ok', checks: good.checks, missing: [] };
  const open = ways.filter((w) => !isKnown(w.known)), u = unknownOf(open.map((w) => w.known));
  if (u) return waiting(u, open[0]!.checks);
  const nearest = [...ways].sort((a, b) => a.checks.filter((c) => c.verdict === 'fail').length - b.checks.filter((c) => c.verdict === 'fail').length)[0]!;
  for (const y of rule.yields ?? []) { const t = truthOf(y.when, facts); if (!isKnown(t)) return waiting(t, nearest.checks); if (t.value) return waiting({ person: y.why }, nearest.checks); }
  return { rule, subject, verdict: 'fail', checks: nearest.checks, missing: [] };
}

/** The subject's measures with those the code works out added. */
export function derive(code: PermitCode, subject: Subject, shared: Facts): Subject {
  const facts: Record<string, Known> = { ...subject.facts };
  for (const d of code.derived) {
    if (d.of !== subject.kind) continue;
    const all = { ...shared, ...facts };
    facts[d.fact] = { missing: [d.fact] };
    for (const c of d.cases) {
      const w = c.when ? truthOf(c.when, all) : { value: true };
      if (!isKnown(w)) { facts[d.fact] = w; break; }
      if (!w.value) continue;
      facts[d.fact] = 'value' in c ? numberOf(c.value, all) as Known<Scalar> : 'person' in c ? { person: c.person } : { missing: [c.ask] };
      break;
    }
  }
  return { ...subject, facts };
}

/** Everything the code in force on a date says of the subjects. The project's own measures are seen by all. */
export function review(code: PermitCode, subjects: readonly Subject[], date: string): { findings: Finding[]; subjects: Subject[] } {
  const project = subjects.find((s) => s.kind === 'project');
  const whole = project ? derive(code, project, {}) : null, shared = whole?.facts ?? {};
  const all = subjects.map((s) => (s === project ? whole! : derive(code, s, shared))), rules = code.rules.filter((r) => r.from <= date && (!r.until || date < r.until));
  return { subjects: all, findings: all.flatMap((s) => rules.filter((r) => r.of === s.kind).map((r) => judge(r, s, shared)).filter((f): f is Finding => !!f)) };
}
