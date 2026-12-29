import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../model.svelte';
import { inConcrete } from '../rc-sheets.svelte';

describe('which shells and members the concrete sheets take', () => {
  beforeEach(() => modelStore.clear());

  it('leaves out a material with no strength whose modulus no concrete has, such as OSB sheathing', () => {
    const osb = modelStore.addMaterial({ name: 'OSB/3', e: 3800, nu: 0.3, rho: 5.4 } as never);
    const aluminium = modelStore.addMaterial({ name: 'Unrated metal', e: 70000, nu: 0.33, rho: 27 } as never);
    expect(inConcrete(osb)).toBe(false);
    expect(inConcrete(aluminium)).toBe(false);
  });

  it('still reads concrete, and a material with no strength but a concrete modulus, as concrete', () => {
    const graded = modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
    const unrated = modelStore.addMaterial({ name: 'Hormigón', e: 25000, nu: 0.2, rho: 25 } as never);
    expect(inConcrete(graded)).toBe(true);
    expect(inConcrete(unrated)).toBe(true);
    expect(inConcrete(undefined)).toBe(true);
  });

  it('leaves out timber and steel, as before', () => {
    const timber = modelStore.addMaterial({ name: 'C24', e: 11000, nu: 0.3, rho: 4.1, fy: 24, gradeId: 'en338-c24' } as never);
    const steel = modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 235 });
    expect(inConcrete(timber)).toBe(false);
    expect(inConcrete(steel)).toBe(false);
  });
});
