import { describe, it, expect } from 'vitest';
import { FOUNDATIONS, floorsOf, levelOfStorey, midStoreys, storeyLabel, storeyOf, storeysUp } from '../storeys';

const order = ['P0', 'P1', 'P2', 'P3'];
const t = (k: string) => (k === 'rcSheets.storey.foundations' ? 'Fundaciones' : k);

describe('the storey a member is read in', () => {
  it('a column or wall in the one it stands on, a beam, slab or punching joint in the one under its floor, the lowest floor\'s in the foundations', () => {
    expect(storeyOf('column', 'P0', order)).toBe('P0');
    expect(storeyOf('wall', 'P2', order)).toBe('P2');
    expect(storeyOf('pier', 'P1', order)).toBe('P1');
    expect(storeyOf('beam', 'P1', order)).toBe('P0');
    expect(storeyOf('line', 'P3', order)).toBe('P2');
    expect(storeyOf('slab', 'P1', order)).toBe('P0');
    expect(storeyOf('punching', 'P2', order)).toBe('P1');
    expect(storeyOf('beam', 'P0', order)).toBe(FOUNDATIONS);
    expect(storeyOf('footing', undefined, order)).toBe(FOUNDATIONS);
    expect(storeyOf('beam', '+7.30', order)).toBe('+7.30');
    expect(storeyOf('column', undefined, order)).toBe('');
  });

  it('goes back to the level a family stands at or carries, lists the storeys from the foundations up, and names them as drawings do', () => {
    expect(levelOfStorey('slab', 'P0', order)).toBe('P1');
    expect(levelOfStorey('line', FOUNDATIONS, order)).toBe('P0');
    expect(levelOfStorey('column', 'P2', order)).toBe('P2');
    expect(storeysUp(['P2', FOUNDATIONS, 'P0', '+9', 'P1', 'P0'], order)).toEqual([FOUNDATIONS, 'P0', 'P1', 'P2', '+9']);
    expect([FOUNDATIONS, 'P0', ''].map((s) => storeyLabel(s, t))).toEqual(['Fundaciones', 's/P0', '—']);
  });

  describe('what starts between two floors', () => {
    const floors = [{ name: 'P0', z: 0 }, { name: 'P1', z: 3 }, { name: 'P2', z: 5.8 }, { name: 'Azotea', z: 8.6 }];
    const at = (z: number) => midStoreys([{ name: 'x', z }], floors).x;

    it('stands in the storey it is in: the wall cut at a landing, the one over a door, the roof\'s machine room', () => {
      expect([1.5, 2.1, 2.99, 4.4, 7.9, 10.7].map(at)).toEqual(['P0', 'P0', 'P1', 'P1', 'P2', 'Azotea']);
      expect(at(-1.2)).toBe(FOUNDATIONS);
    });

    it('keeps its own name where the floors declared do not reach it, or cannot be read', () => {
      expect(at(11.7)).toBeUndefined();
      expect(at(NaN)).toBeUndefined();
      expect(midStoreys([{ name: '+4.00', z: 4 }], [{ name: 'P0', z: 0 }])).toEqual({});
      expect(midStoreys([{ name: '+4.00', z: 4 }], [])).toEqual({});
    });

    it('is no storey of its own: every family there reads in the same one, and the floors stay as they were', () => {
      const rows = { levels: ['P0', 'P1', 'P2', 'Azotea', '+1.50', '+10.70'], mid: { '+1.50': 'P0', '+10.70': 'Azotea' } }, up = floorsOf(rows);
      expect(up).toEqual(['P0', 'P1', 'P2', 'Azotea']);
      for (const f of ['wall', 'pier', 'column', 'slab', 'line', 'stair'] as const) expect(storeyOf(f, '+1.50', up, rows.mid), f).toBe('P0');
      expect(storeysUp(['P0', '+1.50', '+10.70', 'P2'].map((l) => storeyOf('wall', l, up, rows.mid)), up)).toEqual(['P0', 'P2', 'Azotea']);
      expect(levelOfStorey('slab', 'Azotea', up), 'no floor over the roof').toBeUndefined();
    });
  });
});
