/** A new PRO model's starter sections and materials, by country, and only on an untouched model. */
import { describe, it, expect, beforeEach } from 'vitest';
import { historyStore, modelStore, uiStore } from '../../store';
import { followCountry, seedProStarterLibrary } from '../pro-starter-library';
import { regulationsForCountry } from '../../codes/country-defaults';

const grades = () => [...modelStore.materials.values()].map((m) => m.gradeId ?? m.name);

describe('PRO starter library', () => {
  beforeEach(() => { historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear(); });

  it('adds H-30 and two rectangles beside the steel default, which stays first, where no country of its own applies', () => {
    const steel = modelStore.materials.get(1)!.name;
    expect(seedProStarterLibrary('AR')).toBe(true);
    expect([...modelStore.materials.values()].map((m) => m.name)).toEqual([steel, 'H-30']);
    const secs = [...modelStore.sections.values()];
    expect(secs.map((s) => s.name)).toEqual(['IPN 300', 'Rect 30x30 cm', 'Rect 20x50 cm']);
    expect(secs[2]).toMatchObject({ b: 0.2, h: 0.5, shape: 'rect' });
    expect(secs[2]!.a).toBeCloseTo(0.1, 12);
    expect(modelStore.materials.get(2)).toMatchObject({ e: 25743, fy: 30 });
    expect(seedProStarterLibrary('AR')).toBe(false);
    expect(modelStore.sections.size).toBe(3);
    const added = modelStore.addMaterial({ name: 'mine', e: 1, nu: 0.2, rho: 1 });
    expect(added).toBe(3);
    expect(modelStore.materials.get(2)!.name).toBe('H-30');
  });

  it.each([
    ['IN', 'is-e250', 'is-m25', 250],
    ['US', 'astm-a992', 'aci-4000', 345],
    ['DE', 'en-s275', 'en-c25', 275],
    ['GB', 'en-s275', 'en-c25', 275],
    ['BR', 'nbr-mr250', 'nbr-c25', 250],
  ])('starts a model in %s with its own steel and concrete', (country, steel, concrete, fy) => {
    expect(seedProStarterLibrary(country)).toBe(true);
    expect(grades()).toEqual([steel, concrete]);
    expect(modelStore.materials.get(1)).toMatchObject({ fy, userDefined: false });
  });

  it('follows the country while the model holds nothing but the starter library', () => {
    seedProStarterLibrary('AR');
    expect(followCountry('IN')).toBe(true);
    expect(grades()).toEqual(['is-e250', 'is-m25']);
    expect(followCountry('IN')).toBe(false);
    expect(followCountry('AR')).toBe(true);
    expect(grades()[1]).toBe('cirsoc-h30');
    expect(modelStore.materials.get(1)!.gradeId).toBeUndefined();
    modelStore.addNode(0, 0, 0);
    expect(followCountry('US')).toBe(false);
  });

  it('takes the codes of the country it follows, unless the user chose one', () => {
    seedProStarterLibrary('AR');
    followCountry('IN');
    expect(JSON.stringify(modelStore.model.regulations!.roles)).toBe(JSON.stringify(regulationsForCountry('IN')));
    const roles = JSON.parse(JSON.stringify(modelStore.model.regulations!.roles)) as Record<string, unknown>;
    roles[Object.keys(roles)[0]!] = { chosen: true };
    modelStore.model.regulations = { ...modelStore.model.regulations!, roles: roles as never };
    followCountry('US');
    expect(modelStore.model.regulations!.roles).toMatchObject({ [Object.keys(roles)[0]!]: { chosen: true } });
  });

  it('leaves a model with geometry as it is', async () => {
    await modelStore.loadExample('3d-portal-frame');
    const n = modelStore.sections.size;
    expect(seedProStarterLibrary()).toBe(false);
    expect(modelStore.sections.size).toBe(n);
  });
});
