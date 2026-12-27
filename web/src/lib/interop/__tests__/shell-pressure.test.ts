import { expect, it } from 'vitest';
import { jsonLoad } from '../to-json-model';
import type { XLoad } from '../exchange';
import { levelShells } from '../shell-pressure';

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

it('a local pressure on a horizontal shell is vertical too, by the side its local z points to; on any other it is not', () => {
  const nodes = [['a', 0, 0, 3], ['b', 4, 0, 3], ['c', 4, 4, 3], ['d', 0, 4, 3], ['e', 0, 0, 0], ['f', 4, 0, 0], ['g', 4, 4, 3.5]].map(([id, x, y, z]) => ({ id, x, y, z }));
  const shell = (id: string, n: string) => ({ id, nodes: [...n], material: 'm', thickness: 0.2 });
  const level = levelShells({ nodes, shells: [shell('S', 'abcd'), shell('T', 'adc'), shell('W', 'efba'), shell('R', 'abg')] } as never);
  expect([...level]).toEqual([['S', 1], ['T', -1]]);
  const local = (sh: string, q: number) => jsonLoad({ kind: 'shellPressure', case: 'L', shell: sh, frame: 'local', q }, 2, { ...ids, shells: new Map([['S', 7], ['T', 8], ['W', 9]]), level } as never)!.data;
  expect(local('S', -2.5)).toEqual({ quadId: 7, q: 2.5, caseId: 2 });
  expect(local('T', -2.5)).toEqual({ quadId: 8, on: 'plate', q: -2.5, caseId: 2 });
  expect(local('W', -2.5)).toEqual({ quadId: 9, q: -2.5, frame: 'local', caseId: 2 });
});
