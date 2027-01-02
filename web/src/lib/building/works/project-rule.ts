import { jurisdictionOfLoadFamily } from '../../codes/jurisdictions';
import { loadFamilyOfRegulations } from '../../codes/families/stacks';
import { modelStore } from '../../store/model.svelte';
import { workingCountry } from '../../store/working-country';
import { hasSecond, noVerdict, ruleOf, type Rule } from './rules';
import type { TestResult } from './strength';
import type { Pour, WorksData } from './types';

/** The country whose codes the project carries; the one worked in only while it carries none. */
export function projectCountry(): string {
  const roles = modelStore.model.regulations?.roles;
  const annex = (roles?.basis?.settings as { codeInput?: { annex?: string } } | undefined)?.codeInput?.annex;
  return annex ?? (roles ? jurisdictionOfLoadFamily(loadFamilyOfRegulations(roles))?.id : undefined) ?? workingCountry();
}

export const ruleFor = (d: Pick<WorksData, 'criterion'>): Rule => ruleOf(d.criterion, projectCountry());

type Tr = (key: string, params?: Record<string, string | number>) => string;

/** What the verdicts are given by, as it is named on screen and on paper. */
export function ruleName(d: Pick<WorksData, 'criterion'>, rule: Rule, tr: Tr): string {
  if (d.criterion.mode === 'own') return tr('works.mode.own');
  if (!rule.cite) return tr('works.rule.none');
  const second = d.criterion.mode === 'mode2' && hasSecond(rule.country);
  return rule.country === 'AR' ? tr(`works.mode.${second ? 'mode2' : 'mode1'}`) : second ? `${rule.cite}, ${tr('works.rule.class2')}` : rule.cite;
}

/** Why a strength gets no verdict, or nothing when it does. */
export function whyNot(rule: Rule, fc: number, tr: Tr): string {
  const why = noVerdict(rule, fc);
  return why ? tr(`works.why.${why}`, { n: rule.cite }) : '';
}

export type TestVerdict = 'size' | 'few' | 'spread' | 'early' | 'unjudged' | 'low' | 'ok';
export function verdictOf(r: TestResult, p: Pick<Pour, 'fc' | 'age'>, rule: Rule): TestVerdict {
  if (r.state !== 'valid') return r.state;
  if (r.ageDays < p.age) return 'early';
  const limits = rule.limits(p.fc);
  return !limits ? 'unjudged' : r.mean < limits.each - 1e-9 ? 'low' : 'ok';
}
