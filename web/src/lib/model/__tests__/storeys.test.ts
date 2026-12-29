import { describe, expect, it } from 'vitest';
import { ceilingZ, freshLevelNames, storeyAt, storeyLabel, withElevation } from '../storeys';

const levels = [{ id: 'b', name: 'P1', z: 3 }, { id: 'a', name: 'PB', z: 0 }, { id: 'c', name: 'Techo', z: 5.8 }];

describe('a storey', () => {
  it('runs from its level to the next one up, in any order the levels come', () => {
    const s = storeyAt(levels, 3);
    expect([s.floor?.name, s.ceiling?.name, s.lowest]).toEqual(['P1', 'Techo', false]);
    expect(storeyAt(levels, 0).lowest).toBe(true);
  });

  it('puts its beams on its ceiling, and on the top level on the level itself', () => {
    expect([ceilingZ(levels, 0), ceilingZ(levels, 3), ceilingZ(levels, 5.8)]).toEqual([3, 5.8, 5.8]);
  });

  it('reads as its name and the heights it spans', () => {
    expect(storeyLabel(levels, levels[1]!)).toBe('PB (+0.00 → +3.00 m)');
    expect(storeyLabel(levels, levels[2]!)).toBe('Techo (+5.80 m)');
  });
});

describe('editing the storeys', () => {
  it('moving the lowest storey\'s level takes the foundation along, so its depth holds', () => {
    const levels = [{ id: 'F', name: 'Fdn', z: -1.5, foundation: true }, { id: 'A', name: 'N0', z: 0 }, { id: 'B', name: 'N1', z: 3 }];
    expect(withElevation(levels, 'A', 0.5).map((l) => l.z)).toEqual([-1, 0.5, 3]);
    expect(withElevation(levels, 'B', 3.2).map((l) => l.z), 'another level leaves it').toEqual([-1.5, 0, 3.2]);
  });

  it('names new storeys with names no level has, a renamed one included', () => {
    const levels = [{ id: 'A', name: 'N0', z: 0 }, { id: 'B', name: 'N2', z: 3 }];
    expect(freshLevelNames(levels, 2, 2)).toEqual(['N3', 'N4']);
  });
});

