import { describe, expect, it } from 'vitest';
import { reference, tally, verdict } from './measure';

describe.each(['reference-v1.json', 'reference-earlier.json', 'reference-codex.json', 'reference-v2.json'])('%s', (file) => {
  const cases = reference(file);

  it('no request is read as anything but what it states', () => {
    expect(cases.filter((c) => verdict(c) === 'misread' || verdict(c) === 'wrongly-read').map((c) => `${c.id} ${verdict(c)}: ${c.text}`)).toEqual([]);
  });

  it('what is read and what is left unread, by language and kind', () => {
    console.log(file, JSON.stringify(tally(cases)));
    console.log(cases.filter((c) => c.kind === 'valid' && verdict(c) === 'abstained').map((c) => `${c.id}: ${c.text}`).join('\n'));
  });
});

describe('the independent set of 2026-12-28, now a known one: what is read of it does not go back', () => {
  const cases = reference('reference-codex.json');
  const of = (set: string, lang?: string) => cases.filter((c) => c.set === set && (!lang || c.lang === lang));
  const readOf = (set: string, lang?: string) => of(set, lang).filter((c) => verdict(c) === 'read').length;

  it('the 36 plain requests are read as stated', () => {
    expect(of('base')).toHaveLength(36);
    expect(readOf('base')).toBe(36);
  });

  it.each(['es', 'en', 'pt'])('the 8 reworded requests in %s are read as stated', (lang) => {
    expect(of('var', lang)).toHaveLength(8);
    expect(readOf('var', lang)).toBe(8);
  });

  it('the 30 that state no single request of this scope are left unread', () => {
    expect(of('limite')).toHaveLength(30);
    expect(of('limite').filter((c) => verdict(c) === 'abstained')).toHaveLength(30);
  });
});

describe('the new variants and their minimal pairs', () => {
  const cases = reference('reference-v2.json');

  it('every sentence that must not pass is left unread', () => {
    const others = cases.filter((c) => c.expect === null);
    expect(others).toHaveLength(50);
    expect(others.filter((c) => verdict(c) !== 'abstained').map((c) => c.text)).toEqual([]);
  });

  it('a quarter is not read where a half is: three valid requests are left unread, none read as a half', () => {
    expect(cases.filter((c) => c.kind === 'valid' && verdict(c) === 'abstained').map((c) => c.id)).toEqual(['v2-es-16', 'v2-en-16', 'v2-pt-14']);
  });
});
