import { expect, it } from 'vitest';
import { queryInMode, type DiagramQuery } from '../diagram-query';

const clicked = (mode: DiagramQuery['mode']): DiagramQuery => ({ elementId: 1, t: 0.5, value: 45, worldX: 3, worldY: 0, mode });

it('a value clicked in section stress is not shown once the canvas is back in element selection', () => {
  expect(queryInMode(clicked('stress'), 'elements')).toBeNull();
});

it('a value clicked in element selection is not shown in section stress', () => {
  expect(queryInMode(clicked('elements'), 'stress')).toBeNull();
});

it.each(['stress', 'elements'] as const)('a value clicked in %s is shown while that mode lasts', mode => {
  expect(queryInMode(clicked(mode), mode)).toEqual(clicked(mode));
});

it('no click, nothing shown', () => {
  expect(queryInMode(null, 'elements')).toBeNull();
});
