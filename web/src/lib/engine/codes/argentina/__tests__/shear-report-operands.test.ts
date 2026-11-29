import { expect, it } from 'vitest';
import { weakAxisShear } from '../cirsoc301-weak-shear';
import { renderEs } from '../cirsoc301';
import { teAt } from '../../../../i18n/engine-text';

it.skip.each(['plain', 'en', 'it'])('known wrong result: #2595 — the %s shear substitution reproduces the channel resistance', locale => {
  const result = weakAxisShear({ shape: 'U', b: 0.24, tf: 0.006, E: 200000, Fy: 250 }, 50);
  const message = result.messages.find(item => item.key === 'c301.g.vn')!;
  const line = locale === 'plain' ? renderEs(message) : teAt(message, locale);
  const coefficient = line.match(/·(0[.,]\d+)·10/)?.[1];
  expect(coefficient).toBeDefined();
  const displayed = 0.6 * 250 * (2 * 240 * 6) * Number(coefficient!.replace(',', '.')) / 1000;
  expect(displayed.toFixed(2)).toBe((result.phiVn / 0.9).toFixed(2));
});
