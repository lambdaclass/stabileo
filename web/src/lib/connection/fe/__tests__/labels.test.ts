import { describe, expect, it } from 'vitest';
import { checkShown, partLabel, rankedChecks } from '../labels';
import type { FeCheck } from '../types';

const t = (key: string) => `<${key.replace('jointFe.', '')}>`;

describe('how the parts of a joint model are named', () => {
  it('reads a member wall, a connection plate, a stiffener and a bare member', () => {
    expect(partLabel('m12/topFlange', t)).toBe('<member> 12 · <wall.topFlange>');
    expect(partLabel('endPlate', t)).toBe('<part.endPlate>');
    expect(partLabel('stiffener01', t)).toBe('<part.stiffener> 01');
    expect(partLabel('endPlate2', t)).toBe('<part.endPlate> 2');
    expect(partLabel('webPlate1', t)).toBe('<part.webPlate> 1');
    expect(partLabel('coverTop', t)).toBe('<part.coverTop>');
    expect(partLabel('m7', t)).toBe('<member> 7');
    expect(partLabel('gusset', t)).toBe('<part.gusset>');
    expect(partLabel('lug', t)).toBe('lug');
    expect(partLabel('m3/lip', t)).toBe('<member> 3 · lip');
  });

  it('reads a weld as the two parts it joins and a bearing as the bolt on its plate', () => {
    expect(partLabel('m3/web>endPlate', t)).toBe('<member> 3 · <wall.web> → <part.endPlate>');
    expect(partLabel('b01@m1/topFlange', t)).toBe('b01 · <member> 1 · <wall.topFlange>');
  });
});

describe('how the parts of a joint with several connections are named', () => {
  const name = (id: number) => ({ 3: 'Beam', 4: 'Brace' } as Record<number, string>)[id];

  it('names a part after the member its connection holds, and a member by its name', () => {
    expect(partLabel('endPlate~3', t, name)).toBe('<part.endPlate> (Beam)');
    expect(partLabel('b00~3@m1/topFlange', t, name)).toBe('b00 (Beam) · <member> 1 · <wall.topFlange>');
    expect(partLabel('gusset~4>m3/topFlange', t, name)).toBe('<part.gusset> (Brace) → Beam · <wall.topFlange>');
    expect(partLabel('tab~3>m3/web#2', t, name)).toBe('<part.tab> (Beam) → Beam · <wall.web>');
    expect(partLabel('endPlate~3', t)).toBe('<part.endPlate> (<member> 3)');
  });
});

describe('how a check is shown', () => {
  const check = (kind: FeCheck['kind'], demand: number, capacity: number): FeCheck => ({ part: 'p', kind, demand, capacity, ratio: demand / capacity, decides: kind !== 'weldStress' });

  it('shows strains in percent, weld stress in MPa and forces in kN', () => {
    expect(checkShown(check('plateStrain', 0.012, 0.05))).toEqual({ demand: 1.2, capacity: 5, unit: '%' });
    expect(checkShown(check('weldStress', 150e3, 172.8e3))).toEqual({ demand: 150, capacity: 172.8, unit: 'MPa' });
    expect(checkShown(check('bearing', 40, 120))).toEqual({ demand: 40, capacity: 120, unit: 'kN' });
  });

  it('ranks from the most used down and keeps the first few', () => {
    const list = [check('boltShear', 1, 10), check('boltTension', 9, 10), check('bearing', 5, 10)];
    expect(rankedChecks(list).map((c) => c.kind)).toEqual(['boltTension', 'bearing', 'boltShear']);
    expect(rankedChecks(list, 1).map((c) => c.kind)).toEqual(['boltTension']);
    expect(list[0]!.kind).toBe('boltShear');
  });

  it('lists a weld at its strength after every check that decides', () => {
    const list = [check('weldStress', 100, 100), check('weldStrain', 0.001, 0.05), check('boltShear', 3, 10)];
    expect(rankedChecks(list).map((c) => c.kind)).toEqual(['boltShear', 'weldStrain', 'weldStress']);
  });
});
