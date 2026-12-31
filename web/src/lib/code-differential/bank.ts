import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROOT, readJson } from './io';
import type { Bank, BankCase, Known } from './compare';

const DIR = process.env.CODE_DIFFERENTIAL_BANK ?? resolve(ROOT, 'bank');
const TIER = process.env.CODE_DIFFERENTIAL_TIER ?? 'fast';
const ONLY = process.env.CODE_DIFFERENTIAL_CASE ?? '';

export type Area = 'steel' | 'concrete' | 'loads' | 'selection' | 'journeys';
export const AREAS: readonly Area[] = ['steel', 'concrete', 'loads', 'selection', 'journeys'];

export const wholeBank = (area: Area): Bank => JSON.parse(readFileSync(resolve(DIR, `${area}.json`), 'utf8')) as Bank;

export function loadBank(area: Area): BankCase[] {
  return wholeBank(area).cases.filter((c) => (TIER === 'all' || c.tier === TIER) && (!ONLY || c.id.includes(ONLY)));
}

export const bankDirectory = (): string => DIR;

export const narrowed = (): boolean => ONLY !== '' || TIER !== 'fast' || !!process.env.CODE_DIFFERENTIAL_BANK;

export const loadKnown = (): Known[] => readJson<{ known: Known[] }>('known.json').known;

export function byCode(cases: BankCase[]): Array<[string, BankCase[]]> {
  const out = new Map<string, BankCase[]>();
  for (const c of cases) out.set(c.code, [...(out.get(c.code) ?? []), c]);
  return [...out];
}
