import type { StairCodeRules } from '../stair-codes';
import type { RibCodeRules } from '../rib-codes';
import type { CheckLine, StepGroup } from '../types';

const EN = 'EN 1992-1-1';

/** Where NTC 2018 states the rule itself. Every other clause stays EN 1992-1-1's, to which the NTC send for what they do not cover (cap. 12). */
const OWN: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(6\.1|6\.1\(4\))$/, '4.1.2.3.4.2'],
  [/^6\.2$/, '4.1.2.3.5'],
  [/^6\.3$/, '4.1.2.3.6'],
  [/^3\.1\.7(\([13]\))?$/, '4.1.2.1.2.1'],
  [/^5\.5\(4\)$/, '4.1.1.1'],
  [/^(9\.2\.1\.1(\([13]\))?|9\.2\.1\.2\(3\)|9\.2\.2\([56]\))$/, '4.1.6.1.1'],
  [/^6\.2\.2(\(1\))?$/, '4.1.2.3.5.1'],
  [/^6\.2\.3(\([23]\))?$/, '4.1.2.3.5.2'],
  [/^6\.3\.2\([1-4]\)$/, '4.1.2.3.6'],
  [/^(9\.5\.2\([123]\)|9\.5\.3\([13]\))$/, '4.1.6.1.2'],
  [/^5\.8\.3\.1(\(1\))?$/, '4.1.2.3.9.2'],
  [/^2\.4\.2\.4$/, '4.1.2.1.1'],
  [/^3\.1\.6$/, '4.1.2.1.1.1'],
  [/^3\.2\.7$/, '4.1.2.1.1.3'],
];

const NTC = /^4\.1\.[126]\.?/;
const own = (clause: string): string | undefined => (NTC.test(clause) ? clause : OWN.find(([re]) => re.test(clause))?.[1]);

/** A clause list of EN 1992-1-1 cited by NTC 2018: its own clauses first, then those of EN 1992-1-1. */
export function ntcClause(list: string): string {
  if (!/\d/.test(list) || list.includes(EN) || /[A-Za-z]{2}/.test(list)) return list;
  const mark = list.includes('§') ? '§' : '';
  const ntc: string[] = [], en: string[] = [];
  for (const raw of list.split(', ')) {
    const clause = raw.replace('§', ''), mine = own(clause);
    if (mine) { if (!ntc.includes(mine)) ntc.push(mine); } else en.push(raw);
  }
  return [...ntc.map((x) => mark + x), ...(en.length ? [`${EN} ${en.join(', ')}`] : [])].join(', ');
}

const CITED = /\(((?:[2-9]\.\d+(?:\.\d+)*[a-z]?(?:\(\d+\))*)(?:, (?:\d\.\d+(?:\.\d+)*[a-z]?(?:\(\d+\))*|\(\d+\)))*)(?=[,)])/g;

/** A formula with the clauses it cites in brackets, read by NTC 2018. */
export const ntcFormula = (text: string): string => text.replace(CITED, (_, list: string) => `(${ntcClause(list)}`);

interface Printed { verifications?: CheckLine[]; steps?: StepGroup[] }

/** A row of the EN 1992-1-1 sheets with its clauses as NTC 2018 numbers them. */
export function ntcRow<R extends Printed>(row: R): R {
  return {
    ...row,
    ...(row.verifications && { verifications: row.verifications.map((v) => ({ ...v, ...(v.clause && { clause: ntcClause(v.clause) }) })) }),
    ...(row.steps && { steps: row.steps.map((g) => ({ ...g, steps: g.steps.map((s) => (s.formula ? { ...s, formula: ntcFormula(s.formula) } : s)) })) }),
  };
}

export const ntcClauses = <T extends StairCodeRules['clause'] | RibCodeRules['clause']>(clause: T): T =>
  Object.fromEntries(Object.entries(clause).map(([k, v]) => [k, ntcClause(v as string)])) as T;
