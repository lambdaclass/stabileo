import { describe, it, expect } from 'vitest';
import type { PunchingDemand } from '../../punching-row';
import { makeFmt } from '../../format';
import { rulesFor } from '../../codes';
import type { SheetCode } from '../../types';
import es from '../../../i18n/locales/es';
import en from '../../../i18n/locales/en';
import pt from '../../../i18n/locales/pt';
import de from '../../../i18n/locales/de';
import fr from '../../../i18n/locales/fr';
import tr from '../../../i18n/locales/tr';
import hu from '../../../i18n/locales/hu';
import zh from '../../../i18n/locales/zh';

const f = makeFmt('.');
const LABEL = 'rcSheets.ec2.u.punchEdgeMoment';
const grid = { 1: [0, 0], 2: [3, 0], 3: [6, 0], 4: [0, 3], 5: [3, 3], 6: [6, 3], 7: [0, 6], 8: [3, 6], 9: [6, 6] } as const;
const pt3 = (n: keyof typeof grid) => ({ x: grid[n][0], y: grid[n][1], z: 3 });
const shell = (id: number, nodes: Array<keyof typeof grid>) => ({ elementId: id, nodeIds: nodes, points: nodes.map(pt3) });
const interior = [shell(1, [1, 2, 5, 4]), shell(2, [2, 3, 6, 5]), shell(3, [5, 6, 9, 8]), shell(4, [4, 5, 8, 7])];
const edge = [shell(2, [2, 3, 6, 5]), shell(3, [5, 6, 9, 8])];
const corner = [shell(3, [5, 6, 9, 8])];
const demand = (adjoining: typeof interior, mx: number, my = 0): PunchingDemand => ({
  key: 'punch:5', name: 'N5', thickness: 0.22, adjoining,
  joint: { nodeId: 5, at: { x: 3, y: 3 }, columnElementId: 101, b: 0.4, h: 0.4, elementBelow: 101, elementAbove: 102,
    forces: [
      { combinationId: 1, combinationName: 'U1', axialBelow: 700, axialAbove: 600, directlyDelivered: 0, unbalancedMomentX: 0, unbalancedMomentY: 0 },
      { combinationId: 2, combinationName: 'U2', axialBelow: 700, axialAbove: 600, directlyDelivered: 0, unbalancedMomentX: mx, unbalancedMomentY: my },
    ] },
});
const ctx = { fc: 25, fy: 420, cover: 0.025, topBarDia: 12 };
const CODES: SheetCode[] = ['en1992-1-1', 'bs-en1992-1-1'];

describe.each(CODES)('#2670 %s punching at an edge or corner column under a transferred moment', (code) => {
  const row = (x: PunchingDemand) => rulesFor(code).punchingRow(x, ctx, f);
  const lines = (r: ReturnType<typeof row>) => r.verifications.filter((v) => v.label === LABEL).map((v) => [v.ok, v.clause, v.demand]);
  it.skip('known wrong result: #2670: an edge column with a small moment is not verified, naming the combinations that carry one', () => {
    const r = row(demand(edge, 5));
    expect(r.position).toBe('edge');
    expect(lines(r)).toEqual([[false, '6.4.3(4)', 'U2']]);
    expect(r.status).toBe('fail');
  });
  it.skip('known wrong result: #2670: a corner column with a moment about the other axis is not verified', () => {
    const r = row(demand(corner, 0, 5));
    expect(r.position).toBe('corner');
    expect(lines(r)).toEqual([[false, '6.4.3(4)', 'U2']]);
    expect(r.status).toBe('fail');
  });
  it('an edge column with no moment keeps its β floor and no such line (negative)', () => {
    const r = row(demand(edge, 0));
    expect(lines(r)).toEqual([]);
    expect(r.status).not.toBe('fail');
  });
  it('an interior column with a moment has no such line (negative)', () => {
    const r = row(demand(interior, 5));
    expect(r.position).toBe('interior');
    expect(lines(r)).toEqual([]);
    expect(r.status).not.toBe('fail');
  });
});

it.skip('known wrong result: #2670: the edge-moment line reads in every offered locale', () => {
  for (const [l, dict] of Object.entries({ es, en, pt, de, fr, tr, hu, zh } as Record<string, Record<string, string>>)) expect(dict[LABEL], l).toMatch(/\S/);
});
