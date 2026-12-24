import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { readStaad } from '../../staad/read';
import { writeStaad } from '../../staad/write';
import { patchStaadSections } from '../../staad/patch';
import { sameSection } from '../../diff';
import { catalogueProfile, catalogueSection, rectangleSection } from '../../sections';
import type { ExchangeModel, XSection } from '../../exchange';
import { buildPortal, portalSpec } from './arbitraries';

const choices: XSection[] = [
  ...['IPE 240', 'IPE 450', 'HEA 200', 'HEB 260', 'HEM 300'].map((n) => catalogueSection(n, catalogueProfile(n)!)),
  rectangleSection('r1', 0.25, 0.5), rectangleSection('r2', 0.3, 0.3),
];

/** A STAAD file written the ways engineers write them: several statements on a line, lists broken with a hyphen, comments in between. */
function scramble(text: string, style: { join: boolean; hyphen: boolean; comments: boolean }): string {
  let lines = text.split('\n');
  if (style.comments) lines = lines.flatMap((l, k) => (k % 5 === 2 ? ['* a comment', l] : [l]));
  if (style.hyphen) lines = lines.map((l) => (/^\d+( \d+){3,}/.test(l) ? l.replace(/^((?:\S+ ){2})/, '$1-\n') : l));
  if (style.join) {
    const out: string[] = [];
    for (const l of lines) {
      const prev = out[out.length - 1];
      if (prev && /^\d/.test(l) && /^\d/.test(prev) && !prev.endsWith('-') && !/[A-Z]/.test(l + prev)) out[out.length - 1] = `${prev}; ${l}`;
      else out.push(l);
    }
    lines = out;
  }
  return lines.join('\n');
}

const sectionOf = (x: ExchangeModel, member: string) => x.sections.find((s) => s.id === x.members.find((m) => m.id === member)!.section)!;
const rest = (x: ExchangeModel) => ({ ...x, source: undefined, sections: [], members: x.members.map((m) => ({ ...m, section: '' })) });

describe('changed sections written into any .std', () => {
  it('gives the changed members their new section and changes nothing else, however the file is written', () => {
    fc.assert(fc.property(portalSpec, fc.record({ join: fc.boolean(), hyphen: fc.boolean(), comments: fc.boolean() }),
      fc.array(fc.tuple(fc.nat(), fc.nat()), { minLength: 1, maxLength: 6 }), (spec, style, picks) => {
        const text = scramble(writeStaad(buildPortal(spec).oracle).text, style);
        const before = readStaad(text).model;
        const changes = new Map(picks.map(([m, s]) => [Number(before.members[m % before.members.length]!.id), choices[s % choices.length]!]));
        const out = patchStaadSections(text, changes);
        expect(out.findings).toEqual([]);
        const after = readStaad(out.text).model;
        expect(rest(after)).toEqual(rest(before));
        for (const m of before.members) {
          const want = changes.get(Number(m.id)) ?? sectionOf(before, m.id);
          expect(sameSection(sectionOf(after, m.id), want), `member ${m.id}`).toBe(true);
        }
        expect(readStaad(patchStaadSections(out.text, changes).text).model).toEqual(after);
      }), { numRuns: 300, seed: 31 });
  }, 120_000);
});
