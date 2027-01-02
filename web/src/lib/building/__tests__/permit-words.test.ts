import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import en from '../i18n/en';
import { CODES } from '../permit/review';
import { PURPOSES } from '../permit/types';

const dir = fileURLToPath(new URL('../permit/', import.meta.url)), code = readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(dir + f, 'utf8')).join('\n');

describe('the words of a building code', () => {
  it.each(CODES.map((c) => [c.id, c] as const))('%s names every rule, measure and reason it can answer with', (_id, c) => {
    expect(Object.keys(c.words.rules).sort()).toEqual(c.rules.map((r) => r.id).sort());
    expect([...new Set(c.rules.flatMap((r) => r.ways.flat().map((k) => k.as)))].filter((k) => !c.words.measures[k])).toEqual([]);
    const why = [...c.rules.flatMap((r) => r.yields ?? []).map((y) => y.why), ...c.derived.flatMap((d) => d.cases.flatMap((x) => ('person' in x ? [x.person] : []))), ...[...code.matchAll(/\{ person: '(\w+)' \}/g)].map((m) => m[1]!)];
    expect(Object.keys(c.words.person).sort()).toEqual([...new Set(why)].sort());
    for (const k of c.derived.flatMap((d) => d.cases.flatMap((x) => ('ask' in x ? [x.ask] : [])))) expect(en).toHaveProperty([`bim.permit.ask.${k}`]);
  });
  it('asks in words for everything the measures can lack, and names every purpose', () => {
    const asked = [...code.matchAll(/(?:missing|given)\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)].flatMap((m) => [...m[1]!.matchAll(/'(\w+)'/g)].map((k) => k[1]!)).filter((k) => !['missing'].includes(k));
    expect(asked.length).toBeGreaterThan(20);
    expect([...new Set(asked)].filter((k) => !(`bim.permit.ask.${k}` in en) && !(PURPOSES as readonly string[]).includes(k))).toEqual([]);
    expect(PURPOSES.filter((p) => !(`bim.purpose.${p}` in en))).toEqual([]);
  });
});
