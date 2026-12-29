import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { REBAR_BARS, REINFORCING_STEELS, rebarGroups, rebarRegionOfFamily } from '../reinforcing-steels';
import { REBAR_GRADES } from '../../model/design-data';

const CIRSOC_20 = readFileSync(fileURLToPath(new URL('../../../../../docs/codes/CIRSOC/markdown/cirsoc-201-2025/capitulo-20-armadura-de-acero-propiedades-durabilidad-y.md', import.meta.url)), 'utf8');
const steel = (name: string) => REINFORCING_STEELS.find((s) => s.name === name)!;

function tableRow(label: string, after: string): number[] {
  const rest = CIRSOC_20.slice(CIRSOC_20.indexOf(after));
  const line = rest.slice(rest.indexOf(label)).split('\n').find((l) => l.includes('MPa'))!;
  return [...line.slice(line.indexOf('MPa')).matchAll(/\d+/g)].map((m) => Number(m[0]));
}

const DESIGNATION_YIELD: Record<string, number> = {
  'A615 Gr 280': 280, 'A615 Gr 420': 420, 'A615 Gr 520': 520, 'A615 Gr 550': 550, 'A706 Gr 420': 420, 'A706 Gr 550': 550,
  B500A: 500, B500B: 500, B500C: 500, B420C: 420, B450C: 450, HRB400: 400, HRB400E: 400, HRB500: 500, HRB500E: 500,
  'CA-25': 250, 'CA-50': 500, 'CA-60': 600, SD295: 295, SD345: 345, SD390: 390, SD490: 490,
  'A440-280H': 280, 'A630-420H': 420, D250N: 250, D500N: 500, '400W': 400, '500W': 500, SD400: 400, SD500: 500,
  'А400': 400, 'А500С': 500, 'ADN 500': 500, B420DWR: 420, B500DWR: 500, B500CWR: 500, 'B600D-R': 600,
  'Grado 42': 412, 'Grado 52': 510, 'Grade 280': 280, 'Grade 420': 420, 'Grade 420W': 420, 'Grade 550W': 550,
  'BjTS 280': 280, 'BjTS 420A': 420, 'BjTS 420B': 420, 'BjTS 520': 520, 'BjTS 550': 550,
  'CB300-V': 300, 'CB400-V': 400, 'CB500-V': 500, 'CB600-V': 600,
};

describe('the steels for reinforcing concrete', () => {
  it('carries CIRSOC 201-2025 Tables 20.2.1 and 20.2.2 as the official text prints them', () => {
    expect(tableRow('Tensión de fluencia característica', 'Tabla 20.2.1.')).toEqual([220, 420, 420]);
    expect(tableRow('Resistencia a la tracción', 'Tabla 20.2.1.').slice(0, 3)).toEqual([340, 500, 500]);
    expect(['AL 220', 'ADN 420', 'ADN 420 S'].map((n) => [steel(n).fy, steel(n).fu])).toEqual([[220, 340], [420, 500], [420, 500]]);
    expect(tableRow('Tensión de fluencia característica', 'Tabla 20.2.2.')).toEqual([500, 500]);
    expect(['ATR 500 N', 'AM 500 N'].map((n) => [steel(n).fy, steel(n).fu])).toEqual([[500, 550], [500, 550]]);
  });

  it('carries IS 1786 Table 3 as its first amendment prints it', () => {
    const row = (n: string) => { const s = steel(n); return [s.fy, s.fu ?? null, s.ratio, s.elongation!.value, s.agt ?? null, s.fyMax ?? null]; };
    expect(row('Fe 415')).toEqual([415, 485, 1.10, 14.5, null, null]);
    expect(row('Fe 415D')).toEqual([415, 500, 1.12, 18, 5, null]);
    expect(row('Fe 415S')).toEqual([415, null, 1.25, 20, 10, 540]);
    expect(row('Fe 500D')).toEqual([500, 565, 1.10, 16, 5, null]);
    expect(row('Fe 550D')).toEqual([550, 600, 1.08, 14.5, 5, null]);
    expect(row('Fe 600')).toEqual([600, 660, 1.06, 10, null, null]);
  });

  it('gives a typical grade only the yield its designation states, and nothing it has not read', () => {
    for (const s of REINFORCING_STEELS.filter((x) => x.verification === 'typical')) {
      expect(DESIGNATION_YIELD[s.name], s.name).toBe(s.fy);
      expect(s.fu ?? s.ratio ?? s.elongation ?? s.agt ?? s.source, s.name).toBeUndefined();
    }
    for (const s of REINFORCING_STEELS.filter((x) => x.verification === 'standard')) expect(s.source, s.name).toBeTruthy();
  });

  it('keeps every grade inside what the design codes read, with each name once', () => {
    expect(new Set(REINFORCING_STEELS.map((s) => s.name)).size).toBe(REINFORCING_STEELS.length);
    for (const s of REINFORCING_STEELS) {
      expect(s.fy, s.name).toBeGreaterThanOrEqual(200);
      expect(s.fy, s.name).toBeLessThanOrEqual(600);
      if (s.fu) expect(s.fu, s.name).toBeGreaterThan(s.fy);
      if (s.ratio) expect(s.fu ?? s.ratio * s.fy, s.name).toBeGreaterThanOrEqual(s.fy);
    }
  });

  it('offers the bars, not the wires and meshes, with the Argentine grades first as before', () => {
    expect(REBAR_GRADES.slice(0, 3)).toEqual([{ name: 'ADN 420', fy: 420 }, { name: 'ADN 500', fy: 500 }, { name: 'AL 220', fy: 220 }]);
    expect(REBAR_GRADES.map((g) => g.name)).toEqual(REBAR_BARS.map((s) => s.name));
    expect(REBAR_GRADES.some((g) => g.name === 'ATR 500 N' || g.name === 'CA-60')).toBe(false);
  });

  it('groups the bars by the market that sells them, the project family\'s first', () => {
    const groups = rebarGroups(rebarRegionOfFamily('turkey'));
    expect(groups[0]!.region).toBe('TR');
    expect(groups[0]!.grades.map((s) => s.name)).toEqual(['B500C', 'B420C']);
    for (const region of ['EU', 'GB', 'TR'] as const) expect(groups.find((g) => g.region === region)!.grades.some((s) => s.name === 'B500C')).toBe(true);
    for (const s of REBAR_BARS) expect(groups.find((g) => g.region === s.region)!.grades).toContain(s);
    expect(rebarGroups()[0]!.region).toBe('AR');
    expect(rebarRegionOfFamily(null)).toBeUndefined();
    expect(rebarGroups(rebarRegionOfFamily('bangladesh'))[0]!.grades.map((s) => s.name)).toEqual(['B420DWR', 'B500DWR', 'B500CWR', 'B600D-R']);
  });

  it('offers each market the grades it sells, its own designations and the ASTM, BS, JIS and ISO ones it buys', () => {
    const of = (family: Parameters<typeof rebarRegionOfFamily>[0]) => rebarGroups(rebarRegionOfFamily(family))[0]!.grades.map((s) => s.name);
    expect(of('pakistan')).toEqual(['A615 Gr 280', 'A615 Gr 420', 'A706 Gr 420']);
    expect(of('peru')).toEqual(['A615 Gr 420', 'A706 Gr 420']);
    expect(of('colombia')).toEqual(['A706 Gr 420']);
    expect(of('ecuador')).toEqual(['A706 Gr 420']);
    expect(of('mexico')).toEqual(['Grado 42', 'Grado 52']);
    const groups = rebarGroups();
    const market = (r: string) => groups.find((g) => g.region === r)!.grades.map((s) => s.name);
    expect(market('NG')).toEqual(['B500B', 'B500C']);
    expect(market('EG')).toEqual(['B420DWR', 'B500DWR', 'B500CWR', 'B600D-R']);
    expect(market('VN')).toEqual(['SD295', 'SD390', 'SD490', 'CB300-V', 'CB400-V', 'CB500-V', 'CB600-V']);
    expect(market('ID')).toEqual(['BjTS 280', 'BjTS 420A', 'BjTS 420B', 'BjTS 520', 'BjTS 550']);
    expect(market('PH')).toEqual(['Grade 280', 'Grade 420', 'Grade 420W', 'Grade 550W']);
    expect(steel('Grado 42').fy * 1).toBeCloseTo(4200 * 0.0980665, 0);
  });
});
