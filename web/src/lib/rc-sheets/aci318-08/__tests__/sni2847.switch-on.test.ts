import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allowedTie } from '../../types';
import { concreteClassOf } from '../../concrete-classes';
import { optionRule } from '../../design-options';
import { stairRules } from '../../stair-codes';
import { SNI2847_SET, aci08Mat, ldOf, materialLimit } from '../basis';
import { isSniClause } from '../sni2847';

const mat = (fc: number, fy: number) => aci08Mat({ fc, fy }, SNI2847_SET);
const SHEETS = join(__dirname, '..', '..');

/** The clauses of ACI 318-08 the family and the shared sheets pass through `ref`, without those of the special walls only DS 60 designs. */
function cited(): string[] {
  const found = new Set<string>();
  const read = (path: string, calls: RegExp) => { for (const m of readFileSync(path, 'utf8').matchAll(calls)) if (!m[1]!.startsWith('21.')) for (const c of m[1]!.split(', ')) found.add(c); };
  for (const f of readdirSync(join(SHEETS, 'aci318-08')).filter((x) => x.endsWith('.ts') && !/^(ntc2023|e060|bnbc2020|sni2847)/.test(x))) read(join(SHEETS, 'aci318-08', f), /\bref\((?:[^()]*? \? )?'([^']+)'/g);
  for (const f of ['rib-codes', 'stair-codes', 'deflection', 'column-ties', 'wall-detail', 'wall-joint', 'slab-openings', 'wall-openings-row', 'punching-openings']) read(join(SHEETS, `${f}.ts`), /\bref\((?:[^()]*? \? )?'([^']+)'/g);
  read(join(SHEETS, 'design-options.ts'), /\baci08\('([^']+)'\)/g);
  read(join(SHEETS, 'wall-detail.ts'), /\bcite\('[^']*', '([^']+)'\)/g);
  read(join(SHEETS, 'deflection.ts'), /\bT\('[^']*', '[^']*', '([^']+)'\)/g);
  return [...found];
}

describe('SNI 2847:2019 over ACI 318-08', () => {
  it('leaves no clause in the numbering of ACI 318-08', () => {
    const all = cited();
    expect(all.length).toBeGreaterThan(70);
    expect(all.filter((c) => !isSniClause(c))).toEqual([]);
  });

  it('cites the chapters of ACI 318-14, each once', () => {
    expect(SNI2847_SET.ref('10.2, 9.3.2')).toBe('22.2, 21.2');
    expect(SNI2847_SET.ref('11.1, 11.2, 11.4.7')).toBe('22.5, 22.5.10.5');
    expect(SNI2847_SET.ref('Tabla 9.5(b)')).toBe('Tabel 24.2.2');
    expect(SNI2847_SET.ref('12.10.5.2')).toBe('9.7.3.5(c)');
    expect(SNI2847_SET.ref(SNI2847_SET.secondOrder.clause)).toBe('6.2.6');
  });

  it('develops bars by Tabel 25.4.2.2: the 47 db of its commentary, D19 with ψs = 0.8', () => {
    expect(ldOf(mat(28, 420), 22, false, true) / 0.022).toBeCloseTo(46.7, 1);
    expect(ldOf(mat(28, 420), 22, false, false) / 0.022).toBeCloseTo(72.2, 1);
    expect(ldOf(mat(28, 420), 19, false, true) / 0.019).toBeCloseTo(37.8, 1);
    expect(ldOf(mat(28, 420), 19, false, false) / 0.019).toBeCloseTo(56.7, 1);
    expect(ldOf(mat(28, 420), 20, false, true) / 0.02).toBeCloseTo(46.7, 1);
  });

  it('ties a D36 bar with D13, which the usual list of ties does not hold', () => {
    expect([SNI2847_SET.tieDia(32), SNI2847_SET.tieDia(36)]).toEqual([10, 13]);
    expect(allowedTie({}, SNI2847_SET.tieDia(36))).toBeNull();
    expect(allowedTie({ tieDiameters: [10, 13] }, SNI2847_SET.tieDia(36))).toBe(13);
  });

  it("takes f'c from 17 MPa (Tabel 19.2.1.1) and fy up to 550 (Tabel 20.2.2.4a)", () => {
    expect(materialLimit(mat(17, 550), String as never)[0]!).toMatchObject({ ok: true, clause: '19.2.1.1, 20.2.2.4' });
    expect(materialLimit(mat(16, 420), String as never)[0]!.ok).toBe(false);
    expect(materialLimit(mat(25, 600), String as never)[0]!.ok).toBe(false);
  });

  it('loads and least slab steel of 5.3.1 and Tabel 24.4.3.2', () => {
    expect(SNI2847_SET.load.wu(10, 1)).toBeCloseTo(14, 12);
    expect(SNI2847_SET.load.wu(5, 4)).toBeCloseTo(12.4, 12);
    expect([280, 420, 520, 550].map((fy) => +SNI2847_SET.shrinkage(fy).toFixed(6))).toEqual([0.002, 0.0018, 0.001454, 0.0014]);
  });

  it('is reachable from every sheet of the app', () => {
    expect(stairRules('sni2847-2019').clause.load).toBe('5.3.1');
    expect(optionRule('alternatives', 'sni2847-2019').clause).toContain('SNI 2847');
    expect(concreteClassOf('sni2847-2019', 30)).toEqual({ fc: 30, name: "f'c 30 MPa" });
  });
});
