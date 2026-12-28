import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FLOOR, files, raise, under } from '../../../../scripts/pro-type-floor.mjs';

const css = (f: string) => { const s = readFileSync(f, 'utf8'); return s.slice(Math.max(0, s.lastIndexOf('<style'))).replace(/\/\*[\s\S]*?\*\//g, ''); };

describe('the surfaces of PRO', () => {
  it(`no text is set under ${FLOOR}rem: node scripts/pro-type-floor.mjs raises what is`, () => {
    expect(files().length).toBeGreaterThan(300);
    expect(files().flatMap((f) => under(readFileSync(f, 'utf8')).map((x) => `${basename(f)}: ${x}`))).toEqual([]);
  });

  it('raises only what is under the floor, and once', () => {
    const was = '.a { font-size: 0.56rem; } .b { font-size: .9rem; } .c { font: 600 0.6rem/1.2 var(--st-sans); } .d { font-size: 9px; }';
    const now = '.a { font-size: 0.62rem; } .b { font-size: .9rem; } .c { font: 600 0.62rem/1.2 var(--st-sans); } .d { font-size: 9px; }';
    expect(raise(was)).toBe(now);
    expect(raise(now)).toBe(now);
  });

  it('a tone is the fill of its notice or row, not a coloured stripe on its left', () => {
    const stripe = /border-left:\s*[2-9]px solid (?!transparent)(?!var\(--st-(?:hair|text-3))[^;}]+|border-left-color:\s*var\(--st-(?!hair)[^;}]+|inset [2-9]px 0 0 var\(--st-(?:warn|danger|ok|provisional)[^;}]*/g;
    expect(files().flatMap((f) => (css(f).match(stripe) ?? []).map((x) => `${basename(f)}: ${x}`))).toEqual([]);
  });
});
