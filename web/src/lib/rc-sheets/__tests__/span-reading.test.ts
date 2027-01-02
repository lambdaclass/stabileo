import { afterEach, describe, expect, it, vi } from 'vitest';
import * as kernel from '../../engine/codes/argentina/cirsoc201-beam-kernel';
import { BNBC_SET, DS60_SET, E060_SET, NSR10_SET, NTC23_SET, SNI2847_SET } from '../aci318-08/basis';
import { beamRowFor } from '../aci318-08/beam';
import { lineCodeOf } from '../aci318-08/line';
import { beamLine, CIRSOC_2025_LINE, CIRSOC_LINE, type LineCode } from '../beam-line';
import { beamRow, type BeamContext, type BeamDemand, type BeamRow } from '../beam-row';
import { beamDemands } from '../demands';
import { CE_SET, EC2_SET, NTC_SET, UK_SET } from '../ec2/basis';
import { ec2LineCode } from '../ec2/beam-line';
import { makeBeamRow } from '../ec2/beam-row';
import { DEFAULT_E060_SYSTEM } from '../e060-seismic/rules';
import { makeFmt } from '../format';
import { beamRow as is456Row } from '../is456/beam';
import { IS456_LINE } from '../is456/line';
import { beamRow as nbrRow } from '../nbr6118/beam';
import { NBR6118_LINE } from '../nbr6118/line';
import { beamRow as ts500Row } from '../ts500/beam';
import { TS500_LINE } from '../ts500/line';
import type { BeamAdopted } from '../types';

vi.mock('../../engine/codes/argentina/cirsoc201-beam-kernel', async (original) => {
  const real = await original<typeof kernel>();
  return { ...real, evaluateBeamSections: vi.fn(real.evaluateBeamSections) };
});

type Design = (d: BeamDemand, c: BeamContext, a: BeamAdopted | undefined, fmt: ReturnType<typeof makeFmt>) => BeamRow;
const CODES: Array<[string, LineCode, Design]> = [
  ['CIRSOC 201-2025', CIRSOC_2025_LINE, beamRow],
  ['ACI 318-19', CIRSOC_LINE, beamRow],
  ...[NSR10_SET, DS60_SET, E060_SET, NTC23_SET, BNBC_SET, SNI2847_SET].map((set): [string, LineCode, Design] => [set.id, lineCodeOf(set), beamRowFor(set)]),
  ...([['EN 1992-1-1', EC2_SET], ['BS EN 1992-1-1', UK_SET], ['Código Estructural', CE_SET], ['NTC 2018', NTC_SET]] as const).map(([name, set]): [string, LineCode, Design] => [name, ec2LineCode(set), makeBeamRow(set)]),
  ['TS 500', TS500_LINE, ts500Row],
  ['IS 456', IS456_LINE, is456Row],
  ['NBR 6118', NBR6118_LINE, nbrRow],
];

const fmt = makeFmt('.');
const plain = { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, tieDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' } as BeamContext;
const SEISMIC: Record<string, BeamContext['seismic']> = {
  'CIRSOC 201-2025': { overstrength: 1.25 }, 'ACI 318-19': { overstrength: 1.25 }, [E060_SET.id]: { overstrength: 1.25, e060: DEFAULT_E060_SYSTEM },
};
const LOADS = {
  'light': { w: 12, n: 0, t: 0 },
  'short of stirrups': { w: 95, n: 0, t: 0 },
  'twisted': { w: 40, n: 0, t: 14 },
  'pulled through': { w: 6, n: 260, t: 0 },
  'more than its section carries': { w: 260, n: 0, t: 45 },
};

function demandsOf({ w, n, t }: { w: number; n: number; t: number }): BeamDemand[] {
  const lengths = [6, 4.5];
  const nodes = new Map([0, 6, 10.5].map((x, i) => [i + 1, { id: i + 1, x, y: 0, z: 3 }]));
  const sets = [1, 0.6, -0.3].map((k, i) => ({
    name: `U${i + 1}`,
    result: {
      elementForces: lengths.map((length, j) => {
        const q = k * w, end = q * length * length / 12, shear = q * length / 2;
        return {
          elementId: j + 1, length, nStart: k * n, nEnd: k * n, myStart: -end, myEnd: -end, mzStart: 0, mzEnd: 0, mxStart: k * t, mxEnd: k * t,
          vyStart: 0, vyEnd: 0, vzStart: shear, vzEnd: -shear, hingeStart: false, hingeEnd: false,
          qYI: 0, qYJ: 0, qZI: -q, qZJ: -q, distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [],
        };
      }),
    },
  }));
  return beamDemands({
    nodes, elements: new Map([1, 2].map((id) => [id, { id, nodeI: id, nodeJ: id + 1, sectionId: 1 }])), supportNodes: new Set([1, 2, 3]), shells: { nodes },
    sections: new Map([[1, { id: 1, shape: 'rect', b: 0.25, h: 0.55 }]]),
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1, 2], quads: [], plates: [] }], sets,
  } as unknown as Parameters<typeof beamDemands>[0]);
}

const whole = ({ proposed: _, ...row }: BeamRow) => row;

afterEach(() => { vi.mocked(kernel.evaluateBeamSections).mockClear(); });

describe.each(CODES)('a span read with the bars its line tries, under %s', (name, code, design) => {
  const contexts: Array<[string, BeamContext]> = [['', plain], ...(SEISMIC[name] ? [[' under the seismic provisions', { ...plain, seismic: SEISMIC[name] }] as [string, BeamContext]] : [])];

  it.each(contexts.flatMap(([under, c]) => Object.entries(LOADS).map(([load, o]) => [`${load}${under}`, c, o] as const)))('%s: gives what its whole design gives, in every trial, and the line the same bars', (_load, c, o) => {
    const rows = demandsOf(o).map((d) => design(d, c, undefined, fmt));
    let trials = 0;
    const spanRow: LineCode['spanRow'] = (d, given, a, f, known) => {
      const full = design(d, given, a, f);
      expect(known).toBeDefined();
      expect(whole(code.spanRow!(d, given, a, f, known))).toStrictEqual(whole(full));
      trials++;
      return full;
    };
    expect(beamLine(rows, c, undefined, fmt, code)).toStrictEqual(beamLine(rows, c, undefined, fmt, { ...code, spanRow }));
    expect(trials).toBeGreaterThan(0);
  });
});

describe('the work of reading a trial', () => {
  const asked = vi.mocked(kernel.evaluateBeamSections);
  const queries = (run: () => unknown) => { asked.mockClear(); run(); return asked.mock.calls.reduce((n, [q]) => n + q.length, 0); };

  it('is that of its own bars, without the sections its proposal would try', () => {
    const d = demandsOf(LOADS['more than its section carries'])[0]!;
    const tried: BeamAdopted = { bottom: [{ count: 4, dia: 25 }], top: [{ count: 4, dia: 25 }], stirrups: { dia: 10, legs: 2, spacing: 0.1 }, torsionLong: { count: 6, dia: 12 } };
    const own = beamRow(d, plain, undefined, fmt).proposed;
    const read = queries(() => beamRow(d, plain, tried, fmt, own)), designed = queries(() => beamRow(d, plain, tried, fmt));
    expect(read).toBeGreaterThan(0);
    expect(designed).toBeGreaterThan(5 * read);
  });

  it('leaves the row of a beam with its own bars its proposal', () => {
    const d = demandsOf(LOADS['short of stirrups'])[0]!, free = beamRow(d, plain, undefined, fmt);
    const own: BeamAdopted = { bottom: [{ count: 2, dia: 10 }], top: [{ count: 2, dia: 10 }], stirrups: { dia: 8, legs: 2, spacing: 0.3 } };
    expect(free.proposed).not.toEqual(own);
    expect(beamRow(d, plain, own, fmt).proposed).toEqual(free.proposed);
  });
});
