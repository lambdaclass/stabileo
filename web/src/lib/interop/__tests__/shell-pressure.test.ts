import { expect, it } from 'vitest';
import { jsonLoad } from '../to-json-model';
import type { XLoad } from '../exchange';

const ids = { nodes: new Map(), members: new Map(), shells: new Map([['S', 7], ['T', 8]]), triangles: new Set(['T']) };
const read = (l: Partial<Extract<XLoad, { kind: 'shellPressure' }>>) => jsonLoad({ kind: 'shellPressure', case: 'L', shell: 'S', frame: 'global', q: 3, ...l }, 2, ids as never)!.data;

it('a vertical pressure per true area becomes the plain area load, down positive, whichever way the file points it', () => {
  expect(read({ dir: [0, 0, -1] })).toEqual({ quadId: 7, q: 3, caseId: 2 });
  expect(read({ dir: [0, 0, 1], q: -3 })).toEqual({ quadId: 7, q: 3, caseId: 2 });
  expect(read({ dir: [0, 0, 1], shell: 'T' })).toEqual({ quadId: 8, on: 'plate', q: -3, caseId: 2 });
});

it('any other pressure keeps its frame and direction', () => {
  expect(read({ dir: [0, 1, 0] })).toEqual({ quadId: 7, q: 3, frame: 'global', dir: [0, 1, 0], caseId: 2 });
  expect(read({ frame: 'projected', dir: [0, 0, -1] })).toEqual({ quadId: 7, q: 3, frame: 'projected', dir: [0, 0, -1], caseId: 2 });
  expect(read({ frame: 'local' })).toEqual({ quadId: 7, q: 3, frame: 'local', caseId: 2 });
});
