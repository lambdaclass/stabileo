import { afterEach, describe, expect, it } from 'vitest';
import '../../store';
import { projectSetup } from '../../store/project-setup.svelte';
import { setLocale } from '../../i18n';
import { buildingAssumptions, lengthMentioned, loadMentioned, mentioned, withEdits } from '../assumptions';
import { editedIn, said, sizesSaid, userUnitsSection } from '../said-units';
import { buildPromptParts } from '../capabilities/build-model';
import { projectAids } from '../project-aids';
import { systemOf, type UnitChoice } from '../../utils/unit-choice';
import { worth } from '../../utils/__tests__/reference-units';

const CHOICES: UnitChoice[] = [{ system: 'MKS' }, { system: 'Imperial' }, { system: 'SI', force: 'kgf' }, { system: 'SI', length: 'ft', force: 'lbf' }, { system: 'SI', length: 'cm', force: 'N' }];
afterEach(() => { projectSetup.setUnits({ system: 'SI' }); setLocale('en'); });

const spec = { kind: 'grid', axesX: [0, 6, 12], axesY: [0, 5], levels: [0, 3, 6].map((z, k) => ({ z, name: `L${k}`, columns: k ? [[0, 0], [1, 0]] : [], beams: k ? [{ from: [0, 0], to: [1, 0] }] : [], slabs: k ? [[0, 0]] : [], walls: k ? [{ from: [0, 0], to: [0, 1] }] : [] })), column: { b: 0.3, h: 0.3 }, beam: { b: 0.2, h: 0.5 }, slabThickness: 0.12, wallThickness: 0.2, deadLoad: 2, liveLoad: 1.96133, walls: [], openings: [] } as never;

describe('what the assistant is told of the units', () => {
  it('is nothing in plain SI, so its prompt is the one it always had', () => {
    expect(userUnitsSection('SI')).toBe('');
    expect(projectAids().units).toBeUndefined();
    expect(buildPromptParts('en', 'pro').system).not.toContain('The user\'s units');
  });

  it('is every unit the person reads, each with its published worth, while the tools stay in SI', () => {
    for (const c of CHOICES) {
      projectSetup.setUnits(c);
      const { system } = buildPromptParts('en', 'pro');
      const told = system.slice(system.indexOf("## The user's units"));
      expect(told).toContain('stay in m, kN, kN·m and MPa');
      const lines = [...told.matchAll(/in (\S+) \(1 (\S+) = (\S+) (\S+)\)/g)];
      expect(lines.length, JSON.stringify(c)).toBe(10);
      for (const [, name, again, value, si] of lines) {
        expect(name).toBe(again);
        expect(Number(value) * worth(si!) / worth(name!), `${name} = ${value} ${si}`).toBeCloseTo(1, 7);
      }
    }
  });
});

describe('a draft\'s card', () => {
  it('shows and edits its values in the project\'s units, and hands back the ones it keeps', () => {
    for (const c of CHOICES) {
      projectSetup.setUnits(c);
      const rows = buildingAssumptions(spec, '', 'H-30');
      const edits = rows.flatMap((a) => a.edit ?? []);
      expect(edits.length).toBeGreaterThan(5);
      for (const e of edits) {
        const load = e.field.endsWith('Load');
        expect(e.per! * worth(e.unit) / (load ? 1 : 0.01), `${e.field} in ${e.unit}`).toBeCloseTo(1, 11);
      }
      const live = edits.find((e) => e.field === 'liveLoad')!;
      expect((withEdits(spec, { liveLoad: (live.value * live.per! * 2) / live.per! }) as { liveLoad: number }).liveLoad).toBeCloseTo(3.92266, 12);
      const dead = rows.find((a) => a.key === 'dead')!;
      const [figure, unit] = dead.value.split(' ');
      expect(Number(figure) * worth(unit!)).toBeCloseTo(2, 2);
    }
  });

  it('reads in plain SI as it always read', () => {
    const at = (key: string) => buildingAssumptions(spec, '', 'H-30').find((a) => a.key === key)!.value;
    expect(at('dead')).toBe('2 kN/m²');
    expect(at('column')).toBe('30 × 30 cm');
    expect(at('slab')).toBe('12 cm');
    expect(at('grid')).toBe('X 0; 6; 12 · Y 0; 5 m');
    expect(at('storeys')).toBe('2 × 3 m');
    expect(editedIn('cm')).toEqual({ unit: 'cm', per: 1 });
  });

  it('writes the figures with the reader\'s decimal mark', () => {
    projectSetup.setUnits({ system: 'MKS' });
    setLocale('es');
    expect(said(12.5, 'kN')).toMatch(/^1,2\d* tf$/);
    projectSetup.setUnits({ system: 'Imperial' });
    expect(sizesSaid(0.3048, 0.508)).toBe('12 × 20 in');
    expect(buildingAssumptions(spec, '', 'H-30').find((a) => a.key === 'storeys')!.value).toMatch(/^2 × 9,84\d* ft$/);
  });
});

describe('a value the person wrote in their own unit', () => {
  it('counts as theirs when the assistant passes it on in SI', () => {
    expect(loadMentioned('sobrecarga de 250 kgf/m2', 2.4516625)).toBe(true);
    expect(loadMentioned('live load 50 psf', 2.394)).toBe(true);
    expect(loadMentioned('live load 50 psf', 2.6)).toBe(false);
    expect(loadMentioned('live load of 50 on 2 bays', 2)).toBe(false);
    expect(loadMentioned('2 kN/m²', 2.005)).toBe(false);
    expect(lengthMentioned('bays of 20 ft', 6.096)).toBe(true);
    expect(lengthMentioned('bays of 20 ft', 6)).toBe(false);
    expect(lengthMentioned('3 storeys', 3)).toBe(false);
    expect(lengthMentioned('5 in a row', 0.127)).toBe(false);
    projectSetup.setUnits({ system: systemOf({ system: 'Imperial' }) as 'Imperial' });
    expect(mentioned('12x24 columns', 0.305, 0.61)).toBe(true);
    projectSetup.setUnits({ system: 'SI' });
    expect(mentioned('12x24 columns', 0.305, 0.61)).toBe(false);
  });
});
