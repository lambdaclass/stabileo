/** One source of conversion factors: what reads another program's file uses the exact ones too, and no other module writes its own. */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FORCE, LENGTH } from '../../interop/staad/lexer';
import { BUILT_IN } from '../../interop/staad/materials';
import { IMPERIAL, METRIC } from '../../interop/saf/units';
import { csiUnits, unitFactor } from '../../interop/csi/units';
import { PSF, LBF_KN, MPH } from '../../code-profiles/units';
import { PER_MPA } from '../../mohr/state';
import { worth } from './reference-units';

const exact = (got: number, want: number, at: string) => expect(Math.abs(got / want - 1), `${at}: ${got} for ${want}`).toBeLessThan(4 * Number.EPSILON);

describe('the factors other modules read with', () => {
  it('are the published ones, to the last bits', () => {
    for (const [k, u] of [['KIP', 'kip'], ['LB', 'lbf'], ['POUNDS', 'lbf'], ['KG', 'kgf'], ['MTON', 'tf'], ['N', 'N'], ['KN', 'kN'], ['MN', 'MN']] as const) exact(FORCE[k]!, worth(u), `STAAD ${k}`);
    for (const [k, u] of [['IN', 'in'], ['FEET', 'ft'], ['CM', 'cm'], ['MMS', 'mm'], ['METER', 'm']] as const) exact(LENGTH[k]!, worth(u), `STAAD ${k}`);
    exact(BUILT_IN.STEEL!.e, 29000 * worth('ksi') / 1000, 'STAAD steel');
    for (const [k, u] of [['length', 'ft'], ['small', 'in'], ['force', 'kip'], ['line', 'kip/ft'], ['area', 'ksf'], ['stiffness', 'kip/ft']] as const) exact(IMPERIAL[k], worth(u), `SAF ${k}`);
    exact(IMPERIAL.modulus, worth('ksi') / 1000, 'SAF modulus');
    exact(IMPERIAL.mass, worth('pcf'), 'SAF mass');
    exact(METRIC.mass, worth('kgf/m³'), 'SAF metric mass');
    for (const [f, u] of [['Kip', 'kip'], ['lb', 'lbf'], ['Kgf', 'kgf'], ['Tonf', 'tf'], ['N', 'N']] as const) exact(csiUnits(f, 'in')!.F, worth(u), f);
    exact(unitFactor('Kip-in')!, worth('kip·in'), 'Kip-in');
    exact(PSF, worth('psf'), 'psf'); exact(LBF_KN, worth('lbf'), 'lbf'); exact(MPH, worth('mph'), 'mph');
    for (const u of ['kPa', 'kN/cm²', 'kgf/cm²'] as const) exact(1 / PER_MPA[u], worth(u) / 1000, `Mohr ${u}`);
  });

  /** What a code or a vehicle states in its own SI edition, kept so its results stay the ones it is checked against. */
  const STATED: Record<string, string> = {
    'lib/utils/unit-atoms.ts': 'the source',
    'lib/bridge/checks.ts': 'AASHTO strand development, 1 ksi = 6.895 MPa in its SI form',
    'lib/store/bridge-rebar.svelte.ts': 'the grade a bar is named by, rounded to 5 ksi',
    'lib/codes/chile/nch431-roof.ts': 'NCh431 drift height, its own rounded psf',
    'lib/engine/vehicles.ts': 'axles of the design vehicles',
    'lib/excel-import/parse.ts': 'kgf/cm² = 0.0980665 MPa, exact',
    'lib/interop/saf/units.ts': 'a pound of mass, exact',
  };
  const FACTOR = /(?<![\d.])(4\.448\d*|0?\.004448\d*|4\.4482\d*e-?\d+|6\.89[45]\d*|6894\.?\d*|0?\.0478[78]\d*|47\.88\d*|1\.3558\d*|14\.593\d*|0?\.15708\d*|0?\.22481\d*|0?\.14503\d*|145\.03\d*|0?\.10197\d*|101\.97\d*|10\.197\d*|3\.28084?\d*|39\.37\d*|0?\.73756\d*|20\.885\d*|0?\.09806\d*|98\.06\d*|2\.2046\d*|0?\.45359\d*)(?![\d])/;

  it('are written in one file, except where a code states its own', () => {
    const root = resolve(__dirname, '../../..'), found = new Set<string>();
    const walk = (dir: string): void => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, e.name);
        if (e.isDirectory()) { if (!/^(__tests__|locales|blog|research|data|examples|wasm|tools|edu|dynamics)$/.test(e.name)) walk(path); continue; }
        if (/\.(ts|svelte)$/.test(e.name) && FACTOR.test(readFileSync(path, 'utf8'))) found.add(relative(root, path));
      }
    };
    walk(root);
    expect([...found].filter((f) => !(f in STATED)).sort()).toEqual([]);
    expect(Object.keys(STATED).filter((f) => !found.has(f))).toEqual([]);
  });
});
