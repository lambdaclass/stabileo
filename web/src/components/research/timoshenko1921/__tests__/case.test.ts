import { describe, expect, it } from 'vitest';
import { benchmark, closedForm, editorModel, flexural, model, normalised, precomputed, variantOf } from '../case';

describe('Timoshenko 1921 case', () => {
  it('computes the same closed forms as the engine-owned reference', () => {
    for (const s of benchmark.slenderness) {
      const ours = closedForm(s);
      const shared = benchmark.reference[String(s) as keyof typeof benchmark.reference] as Record<string, number[]>;
      for (const key of ['timoshenko', 'euler', 'shear', 'rotary'] as const) {
        ours[key].forEach((f, i) => expect(f).toBeCloseTo(shared[key][i], 9));
      }
    }
  });

  it('orders the four models as the paper says: Euler highest, both effects lowest, shear below rotary inertia', () => {
    const f = closedForm(4);
    for (let i = 0; i < benchmark.modes; i++) {
      expect(f.euler[i]).toBeGreaterThan(f.rotary[i]);
      expect(f.rotary[i]).toBeGreaterThan(f.shear[i]);
      expect(f.shear[i]).toBeGreaterThan(f.timoshenko[i]);
    }
  });

  it('builds the mesh of the native test: shear area, rotary mass and supports', () => {
    const { input, densities } = model({ slenderness: 8, elements: 40, shear: true, rotary: true });
    expect(input.nodes.size).toBe(41);
    expect(input.elements.size).toBe(40);
    const section = input.sections.get(1)!;
    expect(section.asY).toBeCloseTo(benchmark.beam.kappa * section.a, 15);
    const rotary = input.masses!.nodal!;
    expect(rotary).toHaveLength(41);
    expect(rotary[1].iy).toBeCloseTo(2 * rotary[0].iy!, 15);
    expect([...input.supports.values()].map((s) => s.type)).toEqual(['pinned', 'rollerX']);
    expect(densities.get(1)).toBe(benchmark.beam.density);
    const plain = model({ slenderness: 8, elements: 40, shear: false, rotary: false }).input;
    expect(plain.sections.get(1)!.asY).toBeUndefined();
    expect(plain.masses).toBeUndefined();
    expect(variantOf({ shear: true, rotary: false })).toBe('shear');
  });

  it('keeps flexural modes and drops axial ones', () => {
    const d = (ux: number, uz: number) => [{ nodeId: 2, ux, uz }, { nodeId: 1, ux: 0, uz: 0 }];
    const modes = flexural([{ frequency: 1, displacements: d(0, 1) }, { frequency: 2, displacements: d(1, 0) }, { frequency: 3, displacements: d(0.1, -1) }], 2);
    expect(modes.map((m) => m.frequency)).toEqual([1, 3]);
    expect(modes[0].uz).toEqual([0, 1]);
    expect(normalised([0, -2, 1])).toEqual([0, 1, -0.5]);
  });

  it('ships a replay of five rising flexural frequencies on the default mesh', () => {
    expect(precomputed.modes).toHaveLength(benchmark.modes);
    precomputed.modes.forEach((m, i) => {
      expect(m.uz).toHaveLength(precomputed.elements + 1);
      if (i) expect(m.frequency).toBeGreaterThan(precomputed.modes[i - 1].frequency);
      expect(Math.abs(m.frequency / closedForm(precomputed.slenderness).timoshenko[i] - 1)).toBeLessThan(3e-3);
    });
  });

  it('opens in the editor as a loaded simply supported beam', () => {
    const m = editorModel({ slenderness: 8, elements: 40, shear: true, rotary: true }, 'Beam', 'Load');
    expect(m.m).toBe('2d');
    expect(m.n).toHaveLength(41);
    expect(m.e).toHaveLength(40);
    expect(m.s).toEqual([[1, 1, 'pinned'], [2, 41, 'rollerX']]);
    expect(m.l[0].data.fy).toBeLessThan(0);
    expect(m.mt[0][4]).toBeGreaterThan(70);
  });
});
