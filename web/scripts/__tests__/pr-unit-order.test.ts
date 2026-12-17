import { expect, it } from 'vitest';
import { prioritizeUnitTests } from '../pr-unit-order';

it('moves edited tests, then sibling tests, to the front of their original shard', () => {
  const files = [
    'other/__tests__/model.test.ts', 'src/__tests__/model.test.ts', 'src/a.test.ts',
    'src/other.test.ts', 'src/solver.test.ts', 'src/b.test.ts',
  ].map(path => ({ moduleId: `/web/${path}` }));
  const [other, model, a, untouched, solver, b] = files;
  const changed = ['src/b.test.ts', 'src/solver.ts', 'src/model.svelte.ts', 'src/a.test.ts', 'elsewhere.test.ts'];
  expect(prioritizeUnitTests(files, '/web', changed)).toEqual([a, b, model, solver, other, untouched]);
});

it('keeps the default order and repeated specifications when no tests match', () => {
  const specs = ['b', 'a', 'b'].map((name, id) => ({ id, moduleId: `/web/${name}.test.ts` }));
  expect(prioritizeUnitTests([...specs], '/web', ['other/path.ts'])).toEqual(specs);
});
