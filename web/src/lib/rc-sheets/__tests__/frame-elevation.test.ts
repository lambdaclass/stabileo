import { describe, expect, it } from 'vitest';
import { frameLines } from '../frame-elevation';
import type { PlanItem } from '../structure-plan';

const column = (key: string, x: number, y: number) => ({ kind: 'column', key, name: key, at: [x, y], outline: [] }) as unknown as PlanItem;
const beam = (key: string, a: [number, number], b: [number, number]) => ({ kind: 'beam', key, name: key, spans: [{ a, b, width: 0.2 }] }) as unknown as PlanItem;
const plan = [{ items: [column('C1', 0, 0), column('C2', 5, 0), column('C3', 0, 4), column('C4', 5.2, 4), beam('V1', [0, 0], [5, 0]), beam('V2', [0, 0], [5, 4])] }];

describe('the axes with a frame on them', () => {
  it('takes the grid\'s by name and finds the lines of columns where there is no grid', () => {
    const l = frameLines([{ name: 'A', axis: 'x', at: 0 }], plan);
    expect(l.map((x) => [x.name, x.dir, Number(x.at.toFixed(2))])).toEqual([['A', 'x', 0], [null, 'x', 5.1], [null, 'y', 0], [null, 'y', 4]]);
  });

  it('leaves out an axis with nothing standing on it, and does not repeat one the grid already names', () => {
    const l = frameLines([{ name: 'Z', axis: 'x', at: 20 }, { name: 'B', axis: 'x', at: 5.05 }], plan);
    expect(l.filter((x) => x.dir === 'x').map((x) => x.name)).toEqual([null, 'B']);
  });

  it('one storey over another is one line: a stack counts once', () => {
    expect(frameLines([], [{ items: [column('C1', 0, 0)] }, { items: [column('C1b', 0, 0)] }])).toEqual([]);
  });
});
