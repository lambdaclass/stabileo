import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { reportKatexCss } from '../pro-report';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('the printable report', () => {
  it('takes every KaTeX font from the site, never from a CDN', () => {
    const katex = read('../../../../node_modules/katex/dist/katex.min.css');
    const css = reportKatexCss(katex, undefined, 'https://stabileo.com/es/app');
    expect(css).not.toContain('jsdelivr');
    expect(css).not.toMatch(/url\(fonts\//);
    expect(css).toMatch(/src:url\(https:\/\/stabileo\.com\/[^)]*KaTeX_Main-Regular[^)]*\.woff2\) format\("woff2"\)\}/);
  });

  it('the page head loads no third-party script', () => {
    expect(read('../../../../index.html')).not.toMatch(/<script[^>]+src="https?:\/\//);
  });
});
