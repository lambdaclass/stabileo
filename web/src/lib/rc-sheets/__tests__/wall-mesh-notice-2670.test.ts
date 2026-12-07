import { describe, it, expect } from 'vitest';
import { check } from '../types';
import { unmeshableWalls, WALL_MESH_CHECK } from '../wall-mesh-notice';
import en from '../../i18n/locales/en';
import es from '../../i18n/locales/es';
import { allDictFor } from '../../i18n/locales/all';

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

  it('says why and what to do, in one and many, telling the two-element threshold apart from the 0.5 m mesh the in-plane moment needs', () => {
    for (const loc of ['en', 'es', 'pt', 'de', 'fr', 'zh', 'tr', 'hu']) {
      const d = allDictFor(loc) as Record<string, string>;
      expect(d['rcSheets.wallsNoMesh.other'], loc).toContain('{n}');
      for (const k of ['rcSheets.wallsNoMesh.one', 'rcSheets.wallsNoMesh.other']) {
        expect(d[k], `${loc} ${k}`).toMatch(/0[.,]5 m/);
        expect(d[k], `${loc} ${k}`).not.toMatch(/single element|un solo elemento/);
      }
      for (const k of ['rcSheets.wallsToMesh.one', 'rcSheets.wallsToMesh.other']) expect(d[k], `${loc} ${k}`).toMatch(/0[.,]5 m/);
    }
    expect(en['rcSheets.wallsNoMesh.one']).toBe('1 wall has fewer than two elements along its base and fails its mesh check: this build does not mesh walls for the sheets. Split its base into at least two elements and solve again. Two elements only clear the check; elements of about 0.5 m resolve the in-plane moment.');
    expect(en['rcSheets.wallsNoMesh.other']).toBe('{n} walls have fewer than two elements along their base and fail their mesh check: this build does not mesh walls for the sheets. Split each base into at least two elements and solve again. Two elements only clear the check; elements of about 0.5 m resolve the in-plane moment.');
    expect(es['rcSheets.wallsNoMesh.one']).toBe('1 tabique tiene menos de dos elementos a lo largo de su base y no verifica la malla: esta versión no malla los tabiques para las planillas. Hay que dividir su base en al menos dos elementos y calcular de nuevo. Dos elementos solo levantan la verificación; elementos de unos 0,5 m resuelven el momento en el plano.');
  });

  it('counts a wall with no element along its base, which the check also fails', () => {
    expect(unmeshableWalls([{ verifications: [check(WALL_MESH_CHECK, false, { demand: '0', capacity: '≥ 2' })] }], false)).toBe(1);
  });
});
