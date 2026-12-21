import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { nextLimit, stretchOf, stretchWith } from '../progressive-rows.svelte';

function drawn(total: number, onDemandPast: number, endInView: (limit: number) => boolean, first = 30, more = 100): number {
  let limit = first;
  for (let frame = 0; frame < 10_000; frame++) {
    const next = nextLimit(limit, total, more, onDemandPast, endInView(limit));
    if (next === null) break;
    limit = next;
  }
  return limit;
}

describe('nextLimit', () => {
  it('draws every row, a batch a frame, when the table has no on-demand length', () => {
    expect(drawn(8415, Infinity, () => false)).toBe(8415);
    expect(nextLimit(30, 8415, 100, Infinity, false)).toBe(130);
    expect(nextLimit(8400, 8415, 100, Infinity, false)).toBe(8415);
    expect(nextLimit(8415, 8415, 100, Infinity, false)).toBeNull();
  });

  it('draws every row of a table shorter than the on-demand length, on screen or not', () => {
    expect(drawn(184, 300, () => false)).toBe(184);
    expect(drawn(300, 300, () => false)).toBe(300);
  });

  it('stops a long table at the first batch past the on-demand length while its end is off screen', () => {
    expect(drawn(8415, 300, () => false)).toBe(330);
  });

  it('goes on while the end is on screen, and stops again when it leaves', () => {
    expect(drawn(8415, 300, (limit) => limit < 1000)).toBe(1030);
    expect(drawn(8415, 300, () => true)).toBe(8415);
  });
});

describe('stretchWith', () => {
  it('leaves the stretch alone for a row already drawn', () => {
    expect(stretchWith(0, 330, 8415, 12, 100, 300)).toEqual([0, 330]);
    expect(stretchWith(4000, 4101, 8415, 4100, 100, 300)).toEqual([4000, 4101]);
  });

  it('grows to a row just past either end', () => {
    expect(stretchWith(0, 330, 8415, 330, 100, 300)).toEqual([0, 331]);
    expect(stretchWith(0, 330, 8415, 429, 100, 300)).toEqual([0, 430]);
    expect(stretchWith(4000, 4101, 8415, 3950, 100, 300)).toEqual([3950, 4101]);
  });

  it('draws a batch around a far row of a long table, not every row up to it', () => {
    expect(stretchWith(0, 330, 8415, 8404, 100, 300)).toEqual([8354, 8415]);
    expect(stretchWith(0, 330, 8415, 5000, 100, 300)).toEqual([4950, 5051]);
    expect(stretchWith(8354, 8415, 8415, 3, 100, 300)).toEqual([0, 54]);
  });

  it('draws up to a far row of a table with no on-demand length, as it always did', () => {
    expect(stretchWith(0, 30, 8415, 8404, 100, Infinity)).toEqual([0, 8405]);
    expect(stretchWith(0, 30, 184, 150, 100, 300)).toEqual([0, 151]);
  });
});

describe('stretchOf', () => {
  it('is the stretch asked for while the rows reach its start', () => {
    expect(stretchOf(0, 330, 8415, 30)).toEqual([0, 330]);
    expect(stretchOf(8365, 8416, 8415, 30)).toEqual([8365, 8416]);
  });

  it('starts again from the top, as long, when the rows no longer reach it: not every row at once', () => {
    expect(stretchOf(8365, 8416, 7000, 30)).toEqual([0, 51]);
    expect(stretchOf(8365, 8416, 8365, 30)).toEqual([0, 51]);
    expect(stretchOf(4000, 4010, 20, 30)).toEqual([0, 30]);
  });
});

describe('the PRO loads list', () => {
  const list = readFileSync(join(__dirname, '../../../components/pro/loads/ProLoadList.svelte'), 'utf8');

  it('shares one stretch of rows past 300 between its tables, with a marker before the first group and after the last', () => {
    expect(list).toContain('const budget = progressiveLimit(() => visibleOrder.length, 30, 30, 300);');
    expect(list).toMatch(/\{#if budget\.before\}<div use:budget\.top aria-hidden="true" style="height: 1px"><\/div>\{\/if\}\n\s*\{#each blocks as b, bi \(b\.key\)\}/);
    expect(list).toMatch(/\{\/each\}\n\s*\{#if budget\.after\}<div use:budget\.end aria-hidden="true" style="height: 1px"><\/div>\{\/if\}\n\s*\{\/if\}\n\s*<\/div>/);
    expect(list.indexOf('{#if budget.after}<div use:budget.end')).toBeGreaterThan(list.indexOf('budget.slice(tb.loads, offsets[bi]![ti]!)'));
  });
});

describe.each([['nodes', 'ProNodesTab', 'undefined, undefined', 6], ['members', 'ProElementsTab', '30, 40', 8]] as const)('the PRO %s table', (_, file, batch, columns) => {
  const tab = readFileSync(join(__dirname, `../../../components/pro/${file}.svelte`), 'utf8').replaceAll(`colspan="${columns}"`, 'colspan="6"');

  it('draws a stretch of its rows past 300, with a marker at each end and each row kept under its own index when the stretch moves', () => {
    expect(tab).toContain(`const batches = progressiveRows(() => rows, ${batch}, 300);`);
    expect(tab).toMatch(/\{#if batches\.before\}<tr use:batches\.top aria-hidden="true"><td colspan="6"><\/td><\/tr>\{\/if\}\n\s*\{#each batches\.rows as row, at \(batches\.offset \+ at\)\}\n\s*\{@const idx = batches\.offset \+ at\}/);
    expect(tab).toMatch(/\{\/each\}\n\s*\{#if batches\.after\}<tr use:batches\.end aria-hidden="true"><td colspan="6"><\/td><\/tr>\{\/if\}/);
  });

  it('draws a row added at the end, which the reader is about to type in', () => {
    expect(tab).toMatch(/function addEmptyRow\(\) \{\n\s*rows = \[\.\.\.rows, \{ id: null, [^\n]*\}\];\n\s*batches\.reach\(rows\.length - 1\);/);
  });
});
