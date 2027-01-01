import { describe, expect, it } from 'vitest';
import { session } from './helpers';
import { modelStore, resultsStore } from '../../store';
import { memberCurves } from '../../export/member-curves';
import { serviceDeflections, serviceSets } from '../../store/service-deflection';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const E = 200e6, q = 12;

/** A beam whose flexible length is longer than the distance between its joints: 6 m between arms of 0.5 m on 5 m of joints. */
const BEAM = `STAAD SPACE
UNIT METER KN
JOINT COORDINATES
1 0 0 0; 2 5 0 0
MEMBER INCIDENCES
1 1 2
DEFINE MATERIAL START
ISOTROPIC S
E 200000000
POISSON 0.3
DENSITY 0
END DEFINE MATERIAL
MEMBER PROPERTY EUROPEAN
1 PRIS AX 0.01 IX 0.0001 IY 0.0001 IZ 0.0002
CONSTANTS
MATERIAL S ALL
MEMBER OFFSET
1 START -0.5 0 0
1 END 0.5 0 0
SUPPORTS
1 2 FIXED BUT MZ
LOAD 1 LOADTYPE Dead TITLE D
MEMBER LOAD
1 UNI GY -${q}
FINISH
`;

describe('a member with rigid ends', () => {
  it('is drawn and measured between its own ends, which turn with the joints', async () => {
    process.env.STABILEO_MCP_DIR = mkdtempSync(join(tmpdir(), 'stabileo-offset-'));
    writeFileSync(join(process.env.STABILEO_MCP_DIR, 'beam.std'), BEAM);
    const s = session();
    const imported = await s.raw('import_model', { file: 'beam.std' });
    expect(imported.isError, imported.content[0]!.text).toBeFalsy();
    const solved = await s.raw('solve', {});
    expect(solved.isError, solved.content[0]!.text).toBeFalsy();
    const r = [...resultsStore.perCase3D.values()][0]!;
    const [curve] = memberCurves(r, false);
    expect(curve!.p0[0]!.x).toBeCloseTo(-0.5, 9);
    expect(curve!.p0.at(-1)!.x).toBeCloseTo(5.5, 9);
    const turn = r.displacements.find((d) => d.nodeId === modelStore.elements.get(1)!.nodeI)!;
    expect(curve!.p1[0]!.z! - curve!.p0[0]!.z!).toBeCloseTo(0.5 * turn.ry, 12);
    const mid = curve!.p0.findIndex((p) => Math.abs(p.x - 2.5) < 1e-9);
    const sag = curve!.p1[0]!.z! - curve!.p1[mid]!.z!;
    const L = 6, EI = E * 0.0002, end = q * 0.5 * L / 2;
    expect(sag).toBeCloseTo((5 * q * L ** 4) / (384 * EI) - (end * L ** 2) / (8 * EI), 7);
    expect(serviceDeflections([1], serviceSets().sets).get(1)!.max).toBeCloseTo(sag, 7);
    const refused = await s.raw('export_model', { format: 'opensees', file: 'beam.py' });
    expect(refused.content[0]!.text).toContain('member end offsets');
  });
});
