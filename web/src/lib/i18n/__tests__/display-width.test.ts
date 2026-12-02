import { expect, it } from 'vitest';
import { displayWidth } from './display-width';

it.each([
  ['Stabileo', 8],
  ['结构力学', 8],
  ['研究，不是', 10],
  ['\u{20000}', 2],
  ['かな', 4],
  ['カナ', 4],
  ['한국', 4],
  ['ｶ', 1],
  ['ＡＢ', 4],
  ['￥', 2],
  ['é', 1],
])('measures %s as %i columns', (s, width) => {
  expect(displayWidth(s)).toBe(width);
});
