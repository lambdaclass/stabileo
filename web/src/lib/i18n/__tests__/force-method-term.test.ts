import { expect, it } from 'vitest';
import ja from '../locales/ja';
import ko from '../locales/ko';

it.skip.each([['ja', ja, /(?<!応)力法/, /応力法/], ['ko', ko, /(?<!응)힘법/, /응력법/]] as const)('known wrong result: #2491 names the force method in %s, not the stress method', (_, dict, force, stress) => {
  expect(dict['advCat.fn.stepsFlexibility.desc']).toMatch(force);
  expect(Object.entries(dict).filter(([, text]) => typeof text === 'string' && stress.test(text))).toEqual([]);
});
