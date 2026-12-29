import { beforeAll, describe, expect, it } from 'vitest';
import { readStaad } from '../staad/read';
import { writeStaad } from '../staad/write';
import { canadianAliases, tableOf } from '../staad/properties';
import { initSolver } from '../../engine/wasm-solver';

const file = (head: string, properties: string, rest = '') => `${head}
UNIT METER KN
JOINT COORDINATES
1 0 0 0; 2 6 0 0; 3 6 3 0
MEMBER INCIDENCES
1 1 2; 2 2 3
START GROUP DEFINITION
MEMBER
_CHORD 1 2
JOINT
_FEET 1 3
END GROUP DEFINITION
${properties}
SUPPORTS
_FEET FIXED
${rest}
FINISH
`;
const IN = 0.0254;

beforeAll(async () => { await initSolver(); });

describe('what STAAD files in use hold', () => {
  it('reads a quoted database, shape table and name, and a group as the list it stands for', () => {
    const { model, report } = readStaad(file('STAAD SPACE', "MEMBER PROPERTY 'Europe (En 2023).db3'\n_CHORD TABLE 'IPE' ST 'IPE 400'"));
    expect(report.findings).toEqual([expect.objectContaining({ code: 'staad.defaultMaterial' })]);
    expect(model.sections.map((s) => s.catalogue)).toEqual(['IPE 400']);
    expect(model.members.map((m) => m.section)).toEqual([model.sections[0]!.id, model.sections[0]!.id]);
    expect(model.supports.map((s) => s.node)).toEqual(['1', '3']);
  });

  it('names the table by the country of the database', () => {
    expect([tableOf('US (AISC 2023).DB3'), tableOf('EUROPE (EN 2023).DB3'), tableOf('CANADA (CISC 2025).DB3'), tableOf('GERMAN'), tableOf('COLDFORMED')])
      .toEqual(['american', 'european', 'american', 'european', null]);
  });

  it('a double angle bends about its own centroid: the AISC Manual radii of 2L4x4x1/2 and 2L6x4x1/2', () => {
    const at = (kind: string, name: string) => readStaad(file('STAAD SPACE', `UNIT INCHES KIP\nMEMBER PROPERTY AMERICAN\n1 2 TABLE ${kind} ${name} SP 0.375\nUNIT METER KN`)).model.sections[0]!;
    const r = (i: number, a: number) => Math.sqrt(i / a) / IN;
    const equal = at('LD', 'L40408');
    expect(r(equal.iy, equal.a)).toBeCloseTo(1.21, 1);
    expect(Math.abs(r(equal.iz, equal.a) - 1.83)).toBeLessThan(0.02);
    const long = at('LD', 'L60408'), short = at('SD', 'L60408');
    expect(Math.abs(r(long.iy, long.a) - 1.91)).toBeLessThan(0.02);
    expect(Math.abs(r(long.iz, long.a) - 1.64)).toBeLessThan(0.03);
    expect(Math.abs(r(short.iy, short.a) - 1.14)).toBeLessThan(0.02);
    expect(Math.abs(r(short.iz, short.a) - 2.89)).toBeLessThan(0.02);
    expect(short.composition).toBeUndefined();
  });

  it('star angles hold twice the area, the same inertia both ways and a torsion constant, and say so', () => {
    const { model, report } = readStaad(file('STAAD SPACE', "MEMBER PROPERTY 'US (AISC 2023).db3'\n1 2 TABLE 'ANGLE' SA 'L4X4X1/2'"));
    const s = model.sections[0]!;
    const single = { a: 3.75 * IN ** 2, i: 5.52 * IN ** 4, x: 1.18 * IN };
    expect(s.a / (2 * single.a)).toBeCloseTo(1, 2);
    expect(s.iy / (2 * (single.i + single.a * single.x ** 2))).toBeCloseTo(1, 1);
    expect(s.iz).toBeCloseTo(s.iy, 12);
    expect(s.j).toBeGreaterThan(0);
    expect(report.findings.some((f) => f.code === 'staad.starAngles')).toBe(true);
  });

  it('a Canadian name is the same rolled shape in inches, or an angle of those legs', () => {
    expect(canadianAliases('L89X89X7.9')).toEqual(['L3-1/2x3-1/2x5/16']);
    expect(canadianAliases('W310X39')).toEqual(['W12x26']);
    const { model, report } = readStaad(file('STAAD SPACE', "MEMBER PROPERTY 'Canada (CISC 2025).db3'\n1 2 TABLE 'Angle' ST 'L44x44x4.8'"));
    expect(model.sections[0]!.a * 1e6).toBeCloseTo((44 + 44 - 4.8) * 4.8, 6);
    expect(report.findings.some((f) => f.code === 'staad.profileByNominal')).toBe(true);
  });

  it('a cover plate of no width is the bare profile', () => {
    const { model } = readStaad(file('STAAD SPACE', "MEMBER PROPERTY 'Europe (En 2023).db3'\n1 2 TABLE 'IPE' TC 'IPE 450' WP 0 TH 0"));
    expect(model.sections[0]!.catalogue).toBe('IPE 450');
  });

  it('an enforced support holds what it does not free', () => {
    const { model, report } = readStaad(file('STAAD SPACE', 'MEMBER PROPERTY EUROPEAN\n1 2 TABLE ST IPE300', 'SUPPORTS\n2 ENFORCED BUT FY MX MY MZ'));
    expect(model.supports.find((s) => s.node === '2')!.fixed).toEqual({ tx: true, ty: true, tz: false, rx: false, ry: false, rz: false });
    expect(report.findings.some((f) => f.level === 'skipped')).toBe(false);
  });

  it('the displacement given to an enforced support is told as not read', () => {
    const { report } = readStaad(file('STAAD SPACE', 'MEMBER PROPERTY EUROPEAN\n1 2 TABLE ST IPE300', 'SUPPORTS\n2 ENFORCED BUT MX MY MZ\nLOAD 1 S\nSUPPORT DISPLACEMENT LOAD\n2 FY -0.01'));
    expect(report.findings.some((f) => f.level === 'skipped' || f.level === 'blocking')).toBe(true);
  });

  it('an inclined load on a joint the file does not have is not read by halves', () => {
    const { model } = readStaad(file('STAAD SPACE', 'MEMBER PROPERTY EUROPEAN\n1 2 TABLE ST IPE300', 'LOAD 1 W\nJOINT LOAD\n2 99 INCLINED REFJT 3 FX 4'));
    expect(model.loads).toEqual([]);
  });

  it('an inclined joint load acts on the axes of a member towards its point', () => {
    const { model } = readStaad(file('STAAD SPACE', 'MEMBER PROPERTY EUROPEAN\n1 2 TABLE ST IPE300', 'LOAD 1 W\nJOINT LOAD\n2 INCLINED 1 0.75 0 FY 10\n2 INCLINED REFJT 3 FX 4'));
    const [up, along] = model.loads as Array<{ f: number[] }>;
    expect(up!.f.map((v) => Number(v.toFixed(9)))).toEqual([-6, 0, 8]);
    expect(along!.f.map((v) => Number(v.toFixed(9)))).toEqual([0, 0, 4]);
  });

  it('a PLANE structure is held out of its plane at every joint', () => {
    const { model, report } = readStaad(file('STAAD PLANE', 'MEMBER PROPERTY EUROPEAN\n1 2 TABLE ST IPE300'));
    expect(model.supports.find((s) => s.node === '2')!.fixed).toEqual({ tx: false, ty: true, tz: false, rx: true, ry: false, rz: true });
    expect(model.supports).toHaveLength(3);
    expect(report.findings.some((f) => f.code === 'staad.planeStructure')).toBe(true);
  });

  it('places a load along the member between its offsets', () => {
    const { model } = readStaad(file('STAAD SPACE', 'MEMBER PROPERTY EUROPEAN\n1 2 TABLE ST IPE300\nMEMBER OFFSET\n1 START 0.5 0 0\n1 END -0.5 0 0', 'LOAD 1 D\nMEMBER LOAD\n1 UNI GY -3 0 5'));
    expect(model.loads[0]).not.toHaveProperty('a');
  });

  describe('the shear areas a file declares', () => {
    const PRIS = 'MEMBER PROPERTY\n1 PRIS AX 0.08 IX 0.0007 IY 0.0003 IZ 0.001 AY 0.068 AZ 0.05\n2 PRIS AX 0.08 IX 0.0007 IY 0.0003 IZ 0.001 AY 0.068 AZ 0';
    const table = (type: string, row: string) => readStaad(file(`STAAD SPACE\nUNIT METER KN\nSTART USER TABLE\nTABLE 1\nUNIT METER KN\n${type}\nMINE\n${row}\nEND`, 'MEMBER PROPERTY\n1 2 UPTABLE 1 MINE'));

    it('reach the section on the side of the inertia they go with, a zero one leaving shear out of its plane', () => {
      const [both, one] = readStaad(file('STAAD SPACE', PRIS)).model.sections;
      expect([both!.iy, both!.asy, both!.iz, both!.asz]).toEqual([0.001, 0.068, 0.0003, 0.05]);
      expect(one!.asy).toBe(0.068);
      expect(one!.asz! / one!.a).toBeGreaterThan(1e5);
      expect(readStaad(file('STAAD SPACE', 'MEMBER PROPERTY\n1 2 PRIS AX 0.08 IX 0.0007 IY 0.0003 IZ 0.001')).model.sections[0]!.asy).toBeUndefined();
    });

    it('are left out by SET SHEAR', () => {
      expect(readStaad(file('STAAD SPACE\nSET SHEAR', PRIS)).model.sections.map((s) => [s.asy, s.asz])).toEqual([[undefined, undefined], [undefined, undefined]]);
    });

    it('come from a user table too, each type with its own order of values', () => {
      const of = (type: string, row: string) => { const s = table(type, row).model.sections[0]!; return { a: s.a, iy: s.iy, iz: s.iz, j: s.j, asy: s.asy, asz: s.asz }; };
      expect(of('WIDE FLANGE', '0.01 0.3 0.01 0.2 0.015 2E-4 6E-5 8E-7 0.003 0.005')).toEqual({ a: 0.01, iy: 2e-4, iz: 6e-5, j: 8e-7, asy: 0.003, asz: 0.005 });
      expect(of('CHANNEL', '0.01 0.3 0.01 0.1 0.015 2E-4 6E-5 8E-7 0.03 0.003 0.005')).toEqual({ a: 0.01, iy: 2e-4, iz: 6e-5, j: 8e-7, asy: 0.003, asz: 0.005 });
      expect(of('TUBE', '0.01 0.3 0.2 0.01 2E-4 6E-5 1E-4 0.006 0.004')).toEqual({ a: 0.01, iy: 2e-4, iz: 6e-5, j: 1e-4, asy: 0.006, asz: 0.004 });
      expect(of('PIPE', '0.2 0.18 0.003 0.003')).toMatchObject({ asy: 0.003, asz: 0.003 });
      expect(of('WIDE FLANGE', '0.01 0.3 0.01 0.2 0.015 2E-4 6E-5 8E-7 0 0').asy).toBeUndefined();
    });

    it('a PRISMATIC row holds eight values, IZ before IY and IX last', () => {
      const { model, report } = table('PRISMATIC', '0.08 0.001 0.0003 0.0007 0.068 0.05 0.4 0.2');
      expect(model.sections[0]).toMatchObject({ a: 0.08, iy: 0.001, iz: 0.0003, j: 0.0007, asy: 0.068, asz: 0.05, h: 0.4, b: 0.2 });
      expect(report.findings.some((x) => x.level === 'blocking')).toBe(false);
    });

    it('are written back', () => {
      const x = readStaad(file('STAAD SPACE', PRIS)).model;
      expect(writeStaad(x).text).toMatch(/AY 0?\.068 AZ 0(\s|$)/m);
      expect(readStaad(writeStaad(x).text).model.sections.map((s) => [s.asy, s.asz])).toEqual(x.sections.map((s) => [s.asy, s.asz]));
    });
  });
});
