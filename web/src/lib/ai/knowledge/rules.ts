/**
 * Predimensioning rules, each with where it comes from, where it applies, its coefficients and how
 * far it has been checked under each code: data in `data/rules.json`, read and checked here. The
 * sources are listed by their id in the structural library's register (`fuentes-*.csv`), never
 * quoted. A rule a code cannot check (no engine of its own) says so, and none is assumed from another.
 */
import rulesData from './data/rules.json';

export const RULES_SCHEMA = 'stabileo.knowledge.rules/1';

export const STRUCTURE_TYPES = ['steel.truss', 'steel.portal', 'steel.purlin', 'steel.shed', 'steel.column', 'rc.beam', 'rc.slab', 'rc.column', 'rc.building', 'building.layout', 'building.joints'] as const;
export type StructureType = (typeof STRUCTURE_TYPES)[number];

/** Regulation and edition, as `REGULATIONS` names them; `any` for a rule no code bears on. */
export const KNOWLEDGE_CODES = ['cirsoc-101-2025', 'cirsoc-301-2018', 'aisc-360-10', 'en-1993-1-1', 'cirsoc-303-2009', 'aisi-s100', 'cirsoc-201-2025', 'cirsoc-201-2005', 'aci-318-19', 'en-1992-1-1'] as const;
export type KnowledgeCode = (typeof KNOWLEDGE_CODES)[number];

export const RULE_KINDS = ['predimension', 'check', 'conceptual'] as const;
export type RuleKind = (typeof RULE_KINDS)[number];

export const RULE_STATUSES = ['experimental', 'checked', 'failed', 'unverifiable', 'notApplicable'] as const;
export type RuleStatus = (typeof RULE_STATUSES)[number];

/** Checked against the engine's optimum (within 5 % of its lightest), or only that what the rule gives passes. */
export type Criterion = 'optimum5pct' | 'passes';

export interface Verification { date: string; engine: string; cases: number; meanError?: number; maxError?: number; report: string }

export interface CodeStatus {
  status: RuleStatus;
  criterion?: Criterion;
  reason?: string;
  params?: Readonly<Record<string, ParamValue>>;
  verification?: Verification;
}

export interface Review { by: string; date: string; against: string }

export type ParamValue = number | string | readonly number[];

export interface Rule {
  id: string;
  kind: RuleKind;
  structureTypes: readonly StructureType[];
  /** Register ids of the values (`datos-*.csv`) or decision rules (`reglas-*.csv`) and their sources. */
  data: readonly string[];
  sources: readonly string[];
  /** What it gives, in a few words. */
  gives: string;
  /** What the rule takes as given rather than computes, said with what it gives. */
  hypotheses?: readonly string[];
  /** Where it applies; outside it the rule is not used. */
  range: Readonly<Record<string, readonly [number, number]>>;
  /** Every coefficient the rule uses, by name; `units` gives each one's unit where it has one. */
  params: Readonly<Record<string, ParamValue>>;
  units: Readonly<Record<string, string>>;
  byCode: Readonly<Partial<Record<KnowledgeCode | 'any', CodeStatus>>>;
  review?: Review;
  /** The status under its first code, as the rules had one before they were by code. */
  status: RuleStatus;
}

export const RULE_KEYS = [
  'trussFlatDepth', 'trussPitchedRise', 'trussPanel', 'trussChordArea', 'portalRafterDepth', 'portalColumnInertia', 'frameSpacing',
  'purlinSpan', 'trussTransportDepth', 'trussSuctionTypology', 'trussBottomBracing', 'rcBeamDepth', 'rcBeamWidth', 'rcSlabThickness',
  'rcColumnArea', 'rcColumnSlenderness', 'rcColumnSimplified', 'rcBeamMinimum', 'rcGridSpacing', 'rcWallsBalanced', 'rcWallsContinuous',
  'rcStoreyRegular', 'buildingSlenderness', 'buildingPlanAspect', 'buildingJoints', 'shedPortalOrTruss', 'shedJoints', 'trussCostDepth',
  'rcColumnTransfer', 'rcWallSlender', 'rcSlabPartitions', 'rcBeamSeismic', 'rcWallsSeismic',
  'rcSlabContinuity', 'rcBeamLine', 'rcSlabPanelSize',
] as const;
export type RuleKey = (typeof RULE_KEYS)[number];

export interface CodeEntry { role: string; params: Readonly<Record<string, number>>; ref: string }

const bad = (where: string, what: string): never => { throw new Error(`knowledge rules: ${where}: ${what}`); };
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const strings = (v: unknown, where: string): string[] => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? v as string[] : bad(where, 'must be a list of strings'));
const oneOf = <T extends string>(v: unknown, list: readonly T[], where: string): T => (list.includes(v as T) ? v as T : bad(where, `must be one of ${list.join(', ')}`));
const isParam = (v: unknown) => (typeof v === 'number' && Number.isFinite(v)) || typeof v === 'string' || (Array.isArray(v) && v.every((x) => typeof x === 'number' && Number.isFinite(x)));

function checkParams(v: unknown, where: string): Record<string, ParamValue> {
  if (!isObj(v)) return bad(where, 'must be an object');
  for (const [k, x] of Object.entries(v)) if (!isParam(x)) bad(`${where}.${k}`, 'must be a number, a text or a list of numbers');
  return v as Record<string, ParamValue>;
}

function checkCodeStatus(v: unknown, where: string): CodeStatus {
  if (!isObj(v)) return bad(where, 'must be an object');
  const out: CodeStatus = { status: oneOf(v.status, RULE_STATUSES, `${where}.status`) };
  if (v.criterion !== undefined) out.criterion = oneOf(v.criterion, ['optimum5pct', 'passes'] as const, `${where}.criterion`);
  if (v.reason !== undefined) out.reason = typeof v.reason === 'string' ? v.reason : bad(`${where}.reason`, 'must be a text');
  if (out.status === 'unverifiable' && !out.reason) bad(where, 'an unverifiable rule says why');
  if (v.params !== undefined) out.params = checkParams(v.params, `${where}.params`);
  if (v.verification !== undefined) {
    const x = v.verification;
    if (!isObj(x) || typeof x.date !== 'string' || typeof x.engine !== 'string' || typeof x.cases !== 'number' || typeof x.report !== 'string') bad(`${where}.verification`, 'needs date, engine, cases and report');
    out.verification = x as unknown as Verification;
  }
  if (out.status === 'checked' && !out.verification) bad(where, 'a checked rule carries its verification: date, engine, cases and report');
  return out;
}

/** The rules file read and checked: a file that does not keep to the schema is refused whole. */
export function loadRules(doc: unknown): { rules: Record<RuleKey, Rule>; codes: Record<string, CodeEntry> } {
  if (!isObj(doc)) return bad('file', 'must be an object');
  if (doc.schema !== RULES_SCHEMA) bad('schema', `must be ${RULES_SCHEMA}`);
  if (!Array.isArray(doc.rules)) bad('rules', 'must be a list');
  const codes: Record<string, CodeEntry> = {};
  if (!isObj(doc.codes)) bad('codes', 'must be an object');
  for (const [k, c] of Object.entries(doc.codes as Record<string, unknown>)) {
    oneOf(k, KNOWLEDGE_CODES, `codes.${k}`);
    if (!isObj(c) || typeof c.role !== 'string' || typeof c.ref !== 'string' || !isObj(c.params)) bad(`codes.${k}`, 'needs role, params and ref');
    codes[k] = c as unknown as CodeEntry;
  }
  const rules = {} as Record<RuleKey, Rule>;
  const ids = new Set<string>();
  for (const [n, raw] of (doc.rules as unknown[]).entries()) {
    const where = `rules[${n}]`;
    if (!isObj(raw)) bad(where, 'must be an object');
    const r = raw as Record<string, unknown>;
    const key = oneOf(r.key, RULE_KEYS, `${where}.key`);
    if (rules[key]) bad(where, `key ${key} twice`);
    if (typeof r.id !== 'string' || ids.has(r.id)) bad(`${where}.id`, 'must be a text of its own');
    ids.add(r.id as string);
    if (typeof r.gives !== 'string') bad(`${where}.gives`, 'must be a text');
    if (!isObj(r.range)) bad(`${where}.range`, 'must be an object');
    for (const [k, v] of Object.entries(r.range as Record<string, unknown>)) {
      if (!Array.isArray(v) || v.length !== 2 || !v.every((x) => typeof x === 'number') || v[0] > v[1]) bad(`${where}.range.${k}`, 'must be [low, high]');
    }
    const types = strings(r.structureTypes, `${where}.structureTypes`).map((t) => oneOf(t, STRUCTURE_TYPES, `${where}.structureTypes`));
    if (!types.length) bad(`${where}.structureTypes`, 'must name at least one');
    if (!isObj(r.byCode) || !Object.keys(r.byCode).length) bad(`${where}.byCode`, 'must give the status under at least one code');
    const byCode: Partial<Record<KnowledgeCode | 'any', CodeStatus>> = {};
    for (const [c, s] of Object.entries(r.byCode as Record<string, unknown>)) {
      const code = c === 'any' ? 'any' : oneOf(c, KNOWLEDGE_CODES, `${where}.byCode`);
      byCode[code] = checkCodeStatus(s, `${where}.byCode.${c}`);
    }
    const units = isObj(r.units) ? r.units as Record<string, string> : {};
    const params = checkParams(r.params, `${where}.params`);
    for (const u of Object.keys(units)) if (!(u in params)) bad(`${where}.units.${u}`, 'names no parameter');
    rules[key] = {
      id: r.id as string, kind: oneOf(r.kind, RULE_KINDS, `${where}.kind`), structureTypes: types,
      data: strings(r.data, `${where}.data`), sources: strings(r.sources, `${where}.sources`),
      gives: r.gives as string, ...(r.hypotheses !== undefined ? { hypotheses: strings(r.hypotheses, `${where}.hypotheses`) } : {}), range: r.range as Rule['range'], params, units, byCode,
      ...(r.review !== undefined ? { review: r.review as Review } : {}),
      status: Object.values(byCode)[0]!.status,
    };
  }
  const missing = RULE_KEYS.filter((k) => !rules[k]);
  if (missing.length) bad('rules', `missing ${missing.join(', ')}`);
  return { rules, codes };
}

const loaded = loadRules(rulesData);

export const RULES: Readonly<Record<RuleKey, Rule>> = loaded.rules;
export const RULE_CODES: Readonly<Record<string, CodeEntry>> = loaded.codes;
export const RULES_BY_ID: Readonly<Record<string, Rule>> = Object.fromEntries(Object.values(loaded.rules).map((r) => [r.id, r]));

/** Whether every value given lies in the rule's range. */
export function applies(rule: Rule, at: Readonly<Record<string, number>>): boolean {
  return Object.entries(rule.range).every(([k, [lo, hi]]) => at[k] === undefined || (at[k]! >= lo && at[k]! <= hi));
}

/** A rule asked for under a code it does not cover, or under which it failed, or with no code when it is a code's. */
export class RuleCodeError extends Error {
  constructor(readonly rule: Rule, readonly code: KnowledgeCode | undefined) {
    super(code ? `knowledge rules: ${rule.id} does not apply under ${code}` : `knowledge rules: ${rule.id} is a code's rule and needs the code`);
    this.name = 'RuleCodeError';
  }
}

/** A rule's status under a code: its own entry for it, else its entry for any code, else none (it does not apply). */
export function ruleStatusUnder(rule: Rule, code: KnowledgeCode | undefined): CodeStatus | null {
  return (code && rule.byCode[code]) || rule.byCode.any || null;
}

/** Whether the rule may be applied under `code`: it covers it, or any code, and has not failed there. */
export function ruleAppliesUnder(rule: Rule, code: KnowledgeCode | undefined): boolean {
  const st = ruleStatusUnder(rule, code);
  return !!st && st.status !== 'failed' && st.status !== 'notApplicable';
}

/**
 * A rule's coefficient, as the code `code` sets it where it sets it, else the rule's own. A rule
 * that is a code's (no entry for any code) refuses a code it does not cover, one under which it
 * failed, or no code at all: it is never applied under another code in silence.
 */
export function param(rule: Rule, name: string, code?: KnowledgeCode): number {
  if (!ruleAppliesUnder(rule, code)) throw new RuleCodeError(rule, code);
  const v = (code && rule.byCode[code]?.params?.[name]) ?? rule.params[name];
  if (typeof v !== 'number') throw new Error(`knowledge rules: ${rule.id} has no number ${name}`);
  return v;
}

export function paramText(rule: Rule, name: string, code?: KnowledgeCode): string {
  if (!ruleAppliesUnder(rule, code)) throw new RuleCodeError(rule, code);
  const v = rule.params[name];
  if (typeof v !== 'string') throw new Error(`knowledge rules: ${rule.id} has no text ${name}`);
  return v;
}

export function paramList(rule: Rule, name: string, code?: KnowledgeCode): readonly number[] {
  if (!ruleAppliesUnder(rule, code)) throw new RuleCodeError(rule, code);
  const v = rule.params[name];
  if (!Array.isArray(v)) throw new Error(`knowledge rules: ${rule.id} has no list ${name}`);
  return v;
}

/** A code's own coefficient (load factors, resistance factors), from `codes` in the rules file. */
export function codeParam(code: KnowledgeCode, name: string): number {
  const v = RULE_CODES[code]?.params[name];
  if (typeof v !== 'number') throw new Error(`knowledge rules: ${code} has no ${name}`);
  return v;
}
