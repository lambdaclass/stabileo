import { expect, it } from 'vitest';
import { render } from 'svelte/server';
import RcBarSketch from '../../../../components/pro/rc-sheets/RcBarSketch.svelte';
import RcPunchingSvg from '../../../../components/pro/rc-sheets/RcPunchingSvg.svelte';
import { setLocale } from '../../../i18n';
import { shapeText } from '../exports';
import type { BarShape } from '../../shape';

it.each([0.124, 0.125, 0.130])('known wrong result: #2670 bend sketch and schedule preserve a %s m leg', length => {
  setLocale('en');
  const shape: BarShape = { pts: [[0, 0], [length, 0]], dia: 8, mandrel: 0 };
  const cm = String(Math.round(length * 1000) / 10);
  const sketch = render(RcBarSketch, { props: { shape } }).body;
  expect(sketch.match(/data-testid="rc-bbs-sketch-leg"[^>]*>([^<]*)<\/text>/)?.[1]).toBe(cm);
  expect(shapeText(shape)).toBe('a=' + cm);
});

it.each([0.124, 0.125, 0.130])('known wrong result: #2670 punching reinforcement preserves %s m spacing', spacing => {
  setLocale('en');
  const fig = {
    b: 0.3, h: 0.4, d: 0.2, offset: 0.1, rounded: false, bo: 2.2, clause: '', position: 'interior' as const, openBearingDeg: null,
    reinforcement: { legDiameter: 8, legs: 4, spacing, lines: 2, extent: 0.3, overCeiling: false, clause: '' },
  };
  const cm = String(Math.round(spacing * 1000) / 10);
  expect(render(RcPunchingSvg, { props: { fig, name: 'Test' } }).body).toContain('Ø8 @ ' + cm + ' with 4 legs');
});
