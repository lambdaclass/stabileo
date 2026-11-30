import { expect, it } from 'vitest';
import { queryInMode, type DiagramQuery } from '../diagram-query';

const clicked = (mode: DiagramQuery['mode'], diagram: DiagramQuery['diagram'] = 'moment'): DiagramQuery => ({ elementId: 1, t: 0.5, value: 45, worldX: 3, worldY: 0, mode, diagram });

it('a value clicked in section stress is not shown once the canvas is back in element selection', () => {
  expect(queryInMode(clicked('stress'), 'elements', 'moment')).toBeNull();
});

it('a value clicked in element selection is not shown in section stress', () => {
  expect(queryInMode(clicked('elements'), 'stress', 'moment')).toBeNull();
});

it.each(['stress', 'elements'] as const)('a value clicked in %s is shown while that mode lasts', mode => {
  expect(queryInMode(clicked(mode), mode, 'moment')).toEqual(clicked(mode));
});

it('no click, nothing shown', () => {
  expect(queryInMode(null, 'elements', 'moment')).toBeNull();
});

it.each([
  ['moment', 'shear'],
  ['shear', 'axial'],
  ['axial', 'moment'],
] as const)('a %s value clicked is not shown under a drawn %s diagram', (clickedDiagram, drawn) => {
  expect(queryInMode(clicked('elements', clickedDiagram), 'elements', drawn)).toBeNull();
});
