import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (p: string) => readFileSync(fileURLToPath(new URL(`../../../${p}`, import.meta.url)), 'utf8');
const block = (css: string, selector: string) => css.slice(css.indexOf(selector), css.indexOf('}', css.indexOf(selector)));

describe('the grey that fills the sections of the reinforcement drawings', () => {
  const tokens = read('styles/tokens.css');

  it('is rgb(128, 128, 128) in the ink and dark themes and the third text colour in the light one', () => {
    expect(block(tokens, ':root {')).toContain('--st-section-grey: #808080;');
    expect(block(tokens, ":root[data-theme='dark']")).not.toContain('--st-section-grey');
    expect(block(tokens, ":root[data-theme='light']")).toContain('--st-section-grey: var(--st-text-3);');
  });

  it('fills every section the drawings shade', () => {
    const fills = (f: string) => [...read(`components/pro/rc-sheets/${f}.svelte`).matchAll(/fill: color-mix\(in srgb, var\((--st-(?:section-grey|text-3))\) (\d+)%, transparent\)/g)].map((m) => `${m[1]} ${m[2]}`);
    expect(fills('RcColumnElevation')).toEqual(['--st-section-grey 20']);
    expect(fills('RcLineSvg')).toEqual(['--st-section-grey 8', '--st-section-grey 22', '--st-section-grey 18']);
    expect(fills('RcPunchingSvg')).toEqual(['--st-section-grey 45']);
  });
});
