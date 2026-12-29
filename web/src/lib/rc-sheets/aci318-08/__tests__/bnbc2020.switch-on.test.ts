import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { concreteClassOf } from '../../concrete-classes';
import { optionRule } from '../../design-options';
import { stairRules } from '../../stair-codes';
import { BNBC_SET, DS60_SET, NSR10_SET, aci08Mat, ldOf, materialLimit } from '../basis';

const mat = (fc: number, fy: number) => aci08Mat({ fc, fy }, BNBC_SET);

describe('BNBC 2020 over ACI 318-08', () => {
  it('cites the chapters 6 and 8 of its Part VI', () => {
    const pairs = {
      '10.2.7.3': '6.3.2.7.3', '10.10.7.4': '6.3.10.7.4', '11.2.1.1': '6.4.2.1.1', '11.4.7.2': '6.4.3.6.2', '11.4.5': '6.4.3.4', '11.5.6.1': '6.4.4.6.1', '11.9.9.1': '6.4.8.9.1', '11.11.2.1': '6.4.10.2.1',
      '12.2.2': '8.2.3.2', '12.3.2': '8.2.4.2', '12.5.2': '8.2.6.2', '12.10.3': '8.2.7.3', '12.11.1': '8.2.8.1', '12.12.3': '8.2.9.3', '12.15.1': '8.2.13.1', '12.17.2': '8.2.15.2',
      '13.6.4.1': '6.5.6.4.1', '14.3.2': '6.6.3.2', '7.6.1': '8.1.6.1', '7.10.5.2': '8.1.9.4(b)', '7.12.2.1': '8.1.11.2(a)', '9.5.2.3': '6.2.5.2.3', '9.3.2': '6.2.3.2', '8.13.6.1': '6.1.14.6.1', '8.13.2': '6.1.14.2',
      'Tabla 9.5(a)': 'Tabla 6.6.1',
    };
    for (const [aci, bnbc] of Object.entries(pairs)) expect(BNBC_SET.ref(aci), aci).toBe(bnbc);
    expect(BNBC_SET.ref('11.9, 14.3')).toBe('6.4.8, 6.6.3');
  });

  it('leaves no clause of the family in the numbering of ACI, but those of the special walls only DS 60 designs', () => {
    const dir = join(__dirname, '..');
    const cited = new Set<string>();
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts') && !/^(ntc2023|e060|bnbc2020)/.test(f))) {
      for (const m of readFileSync(join(dir, file), 'utf8').matchAll(/\bref\('([^']+)'\)/g)) for (const c of m[1]!.split(', ')) cited.add(c);
    }
    expect(cited.size).toBeGreaterThan(40);
    expect([...cited].filter((c) => !c.startsWith('21.')).filter((c) => !/^(Tabla )?(6|8)\.\d/.test(BNBC_SET.ref(c)) || BNBC_SET.ref(c) === c)).toEqual([]);
  });

  it('a 20 mm bar already anchors as a large one, a 16 mm one with ψs = 0.8', () => {
    const base = 420 / Math.sqrt(25);
    expect(ldOf(mat(25, 420), 20, false, true)).toBeCloseTo(base / 1.7 * 0.02, 6);
    expect(ldOf(mat(25, 420), 16, false, true)).toBeCloseTo(base / 2.1 * 0.016, 6);
    expect(ldOf(mat(25, 420), 20, false, false)).toBeCloseTo(base / 1.1 * 0.02, 6);
    expect(ldOf(mat(25, 420), 16, false, false)).toBeCloseTo(base * 0.8 / 1.1 * 0.016, 6);
    expect(ldOf(aci08Mat({ fc: 25, fy: 420 }, NSR10_SET), 20, false, true)).toBeLessThan(ldOf(mat(25, 420), 20, false, true));
  });

  it("takes f'c from 17 MPa and fy up to 550", () => {
    expect(materialLimit(mat(17, 550), String as never)[0]?.ok ?? true).toBe(true);
    expect(materialLimit(mat(16, 420), String as never)[0]!.ok).toBe(false);
    expect(materialLimit(mat(25, 600), String as never)[0]!.ok).toBe(false);
    expect(materialLimit(aci08Mat({ fc: 16, fy: 600 }, DS60_SET), String as never)).toEqual([]);
  });

  it('combines loads, shrinks and stops the column steel as chapters 2, 6 and 8 say', () => {
    expect(BNBC_SET.load.wu(10, 1)).toBeCloseTo(14, 12);
    expect(BNBC_SET.load.wu(5, 4)).toBeCloseTo(12.4, 12);
    expect([275, 420, 500, 700].map((fy) => +BNBC_SET.shrinkage(fy).toFixed(6))).toEqual([0.002, 0.0018, 0.001512, 0.0014]);
    expect(BNBC_SET.rhoMax).toBe(0.06);
    expect([BNBC_SET.tieDia(32), BNBC_SET.tieDia(36)]).toEqual([10, 12]);
  });

  it('is reachable from every sheet of the app', () => {
    expect(stairRules('bnbc2020-concrete').clause.load).toBe('2.7.3.1');
    expect(optionRule('alternatives', 'bnbc2020-concrete').clause).toContain('BNBC 2020');
    expect(concreteClassOf('bnbc2020-concrete', 25)).toEqual({ fc: 25, name: "f'c 25 MPa" });
  });
});
