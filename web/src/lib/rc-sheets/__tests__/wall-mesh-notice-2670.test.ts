import { describe, it, expect } from 'vitest';
import { check } from '../types';
import { unmeshableWalls, WALL_MESH_CHECK } from '../wall-mesh-notice';
import en from '../../i18n/locales/en';
import es from '../../i18n/locales/es';

const coarse = { verifications: [check(WALL_MESH_CHECK, false, { demand: '1', capacity: '≥ 2' }), check('rcSheets.v.wallShear', true)] };
const meshed = { verifications: [check('rcSheets.v.wallShear', true)] };
const passingMesh = { verifications: [check(WALL_MESH_CHECK, true)] };
const otherFail = { verifications: [check('rcSheets.v.wallShear', false)] };

describe('walls the sheets cannot mesh in a build without physical plates', () => {
  it('counts every wall failing its mesh check when plates are not unified', () => {
    expect(unmeshableWalls([coarse, meshed, coarse, otherFail, passingMesh], false)).toBe(2);
  });

  it('counts none when the walls can be meshed from the panel', () => {
    expect(unmeshableWalls([coarse, coarse], true)).toBe(0);
  });

  it('counts none when every wall is meshed', () => {
    expect(unmeshableWalls([meshed, passingMesh, otherFail], false)).toBe(0);
  });

  it('says why and what to do, in one and many', () => {
    const dict = [en, es];
    for (const d of dict) {
      expect(d['rcSheets.wallsNoMesh.one']).toMatch(/0[.,]5 m/);
      expect(d['rcSheets.wallsNoMesh.other']).toContain('{n}');
    }
  });
});
