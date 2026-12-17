import { expect, it } from 'vitest';
import { GROUP_ORDER, methodsIn } from '../../engine/steps/methods';
import { allDictFor } from '../../i18n/locales/all';
import { findPost } from '..';

const course = findPost('learn-structural-analysis-step-by-step')!;
it.each(Object.entries(course.i18n))('known wrong result: #2613 — %s publishes the registered method counts in catalog order', (locale, body) => {
  const table = body.blocks.find(block => block.k === 'table')!;
  const dictionary = allDictFor(locale);
  expect(table.rows.map(([label, count]) => [label, count])).toEqual(
    GROUP_ORDER.map(group => [dictionary['steps.group.' + group], String(methodsIn(group).length)]),
  );
});
