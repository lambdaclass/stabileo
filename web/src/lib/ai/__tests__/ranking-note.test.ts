import { expect, it } from 'vitest';
import { NOTE, withNote, withRanking } from '../conversation';

it('keeps only the last objective a comparison was ranked by, and every other line', () => {
  const first = withRanking(withNote('the options\nin two lines', NOTE.applied), 'weight: Pratt');
  const again = withRanking(first, 'joints: Warren, not verified');
  expect(first).toBe(`the options\nin two lines\n[${NOTE.applied}]\n[Ranked again by weight: Pratt]`);
  expect(again).toBe(`the options\nin two lines\n[${NOTE.applied}]\n[Ranked again by joints: Warren, not verified]`);
});
