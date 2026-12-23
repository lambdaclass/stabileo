import { describe, expect, it } from 'vitest';
import { assemblyProblem } from '../assembly-check';
import type { FeJointGeometry, FeJointInput, FePlateGeometry } from '../types';

const wall = (id: string): FePlateGeometry => ({ id, part: id.split('/')[0]!, origin: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], outline: [], openings: [], thickness: 0.01 });
const weld = (plate: string, to: string) => ({ id: `${plate}>${to}`, plate, to, throat: 0.004, sides: 'both' as const, from: [0, 0, 0] as [number, number, number], until: [0, 0, 1] as [number, number, number] });
const bolt = (plates: string[]) => ({ id: 'b', head: [0, 0, 0] as [number, number, number], end: [0, 0, 1] as [number, number, number], diameter: 0.016, headDiameter: 0.027, plates, anchored: false });
const member = (id: string) => ({ id, section: { shape: 'flat', b: 0.1, t: 0.01 } as const, steel: 'S', node: [0, 0, 0] as [number, number, number], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as [[number, number, number], [number, number, number], [number, number, number]], end: 'start' as const, offset: 0, length: 0.3 });
const plate = (id: string) => ({ id, origin: [0, 0, 0] as [number, number, number], u: [1, 0, 0] as [number, number, number], v: [0, 1, 0] as [number, number, number], outline: [] as [number, number][], thickness: 0.01, steel: 'S' });

const input = (members: string[], plates: string[], extra: Partial<FeJointInput> = {}): FeJointInput => ({ steels: [], members: members.map(member), plates: plates.map(plate), welds: { throat: 0.004, strength: 1 }, cases: [], ...extra });
const geometry = (plates: string[], welds: ReturnType<typeof weld>[], bolts: ReturnType<typeof bolt>[] = []): FeJointGeometry => ({ plates: plates.map(wall), welds, bolts, ends: [] });

describe('the joint the engine assembled against the one the layout meant', () => {
  it('accepts members joined through the connection\'s own plates', () => {
    const g = geometry(['m1/web', 'm2/topFlange', 'endPlate'], [weld('m1/web', 'endPlate')], [bolt(['m2/topFlange', 'endPlate'])]);
    expect(assemblyProblem(input(['m1', 'm2'], ['endPlate']), g)).toBeNull();
  });

  it('refuses walls of two members welded to each other', () => {
    const g = geometry(['m1/web', 'm2/topFlange', 'gusset'], [weld('m1/web', 'm2/topFlange'), weld('gusset', 'm2/topFlange')], [bolt(['m1/web', 'gusset'])]);
    expect(assemblyProblem(input(['m1', 'm2'], ['gusset']), g)).toBe('jointFe.unsupported.crowded');
  });

  it('refuses a member or a plate nothing reaches', () => {
    const g = geometry(['m1/web', 'm2/topFlange', 'm3/web', 'gusset'], [weld('gusset', 'm2/topFlange')], [bolt(['m1/web', 'gusset'])]);
    expect(assemblyProblem(input(['m1', 'm2', 'm3'], ['gusset']), g)).toBe('jointFe.unsupported.loose');
    expect(assemblyProblem(input(['m1', 'm2'], ['gusset', 'stiffener']), geometry(['m1/web', 'm2/topFlange', 'gusset', 'stiffener'], [weld('gusset', 'm2/topFlange')], [bolt(['m1/web', 'gusset'])]))).toBe('jointFe.unsupported.loose');
  });

  it('counts a seam the layout declared and the plate the concrete holds', () => {
    const g = geometry(['m1/web', 'm2/topFlange', 'm3/web', 'gusset'], [weld('gusset', 'm2/topFlange')], [bolt(['m1/web', 'gusset'])]);
    expect(assemblyProblem(input(['m1', 'm2', 'm3'], ['gusset'], { weldOverrides: [{ part: 'm3', to: 'm2', kind: 'butt' }] }), g)).toBeNull();
    const base = geometry(['m1/web', 'basePlate'], [weld('m1/web', 'basePlate')]);
    expect(assemblyProblem(input(['m1'], ['basePlate'], { foundation: { plate: 'basePlate', normal: [0, 0, 1], modulus: 1 } }), base)).toBeNull();
  });

  it('refuses two pieces each held together but not to each other', () => {
    const g = geometry(['m1/web', 'm2/web', 'm3/web', 'tab', 'endPlate'], [weld('tab', 'm1/web'), weld('m3/web', 'endPlate')], [bolt(['m2/web', 'endPlate'])]);
    expect(assemblyProblem(input(['m1', 'm2', 'm3'], ['tab', 'endPlate']), g)).toBe('jointFe.unsupported.loose');
  });

  it('holds two lengths of one member together where the engine made them one piece', () => {
    const g = { ...geometry(['m1/web', 'm2/web', 'm3/web', 'tab'], [weld('tab', 'm2/web')], [bolt(['m3/web', 'tab'])]), joined: [['m1/web', 'm2/web']] as [string, string][] };
    expect(assemblyProblem(input(['m1', 'm2', 'm3'], ['tab']), g)).toBeNull();
    expect(assemblyProblem(input(['m1', 'm2', 'm3'], ['tab']), { ...g, joined: [] })).toBe('jointFe.unsupported.loose');
  });

  it('has nothing to say of a member alone', () => {
    expect(assemblyProblem(input(['m1'], []), geometry(['m1/web'], []))).toBeNull();
  });
});
