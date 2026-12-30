import { describe, expect, it } from 'vitest';
import { formatGeometry } from '../formats';
import { frameAndTitleBlock } from '../title-block';

describe('the title block', () => {
  it.each(['A3', 'A2', 'A1', 'A0'] as const)('keeps every text of an office template clear of its ruled lines on %s', (format) => {
    const g = formatGeometry(format), b = g.titleBlock;
    const ps = frameAndTitleBlock(g, { sheetNumber: 'E-01', sheetTitle: 'T', scale: '1:50', format, project: 'P', designer: 'D', lines: ['one', 'two', 'three'] }, (k) => k);
    const rules = ps.flatMap((p) => (p.kind === 'line' && p.a.y === p.b.y ? [p.a.y] : []));
    expect(rules.length).toBeGreaterThan(3);
    const inside = ps.flatMap((p) => (p.kind === 'text' && p.at.y < b.y1 ? [p] : []));
    for (const p of inside) for (const y of rules) expect(p.at.y >= y || p.at.y + p.height <= y, `${p.text} on the rule at ${y - b.y0}`).toBe(true);
    const lines = ['one', 'two', 'three'].map((t) => inside.find((p) => p.text === t)!);
    const cell = Math.max(...rules);
    for (const l of lines) { expect(l.at.y).toBeGreaterThan(cell); expect(l.at.y + l.height).toBeLessThan(b.y1); }
    expect(lines[0]!.at.y - lines[1]!.at.y).toBeGreaterThan(lines[0]!.height);
  });
});
