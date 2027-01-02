/**
 * What the supports of a portal hold, against the load put on its beam, with a rigid end at one end, at both
 * or at neither: read from a SAP2000 file, where distances run from joint to joint, and entered by hand, where they
 * run from where the beam bends. A load lost or moved by a rigid end breaks one of the two sums.
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { modelStore, uiStore } from '../index';
import { initSolver } from '../../engine/wasm-solver';
import { installExchange } from '../../interop/apply';
import { ALL_FIXED, emptyExchange, type ExchangeModel } from '../../interop/exchange';
import { readSap2000 } from '../../interop/csi/read';
import { writeS2k } from '../../interop/csi/write';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false; modelStore.clear(); });

const SPAN = 6, HEAD = 3;
const ENDS = [['at neither end', 0, 0], ['at its first end', 0.5, 0], ['at its second end', 0, 0.3], ['at both ends', 0.5, 0.3]] as const;
/** From a to b, m, with the load at each, kN/m down. */
const LINES = [['whole', 0, SPAN, 10, 10], ['partial', 0.2, 3.5, 10, 10], ['triangular', 0, SPAN, 0, 12], ['partial and sloping', 1, 5.9, 4, 9]] as const;

function portal(ei: number, ej: number): ExchangeModel {
  const x = emptyExchange('portal');
  x.nodes = [{ id: '1', x: 0, y: 0, z: 0 }, { id: '2', x: 0, y: 0, z: HEAD }, { id: '3', x: SPAN, y: 0, z: HEAD }, { id: '4', x: SPAN, y: 0, z: 0 }];
  x.materials = [{ id: 'C', name: 'C', kind: 'concrete', e: 30000, nu: 0.2, rho: 0, fc: 30 }];
  x.sections = [{ id: 'R', name: 'R', shape: { kind: 'rect', b: 0.3, h: 0.6 }, a: 0.18, iy: (0.3 * 0.6 ** 3) / 12, iz: (0.6 * 0.3 ** 3) / 12, j: 0.0037 }] as never;
  const offset = ei || ej ? { offset: { frame: 'local', i: [ei, 0, 0], j: [-ej, 0, 0] } } : {};
  x.members = [{ id: 'C1', i: '1', j: '2', section: 'R', material: 'C' }, { id: 'B', i: '2', j: '3', section: 'R', material: 'C', ...offset }, { id: 'C2', i: '4', j: '3', section: 'R', material: 'C' }] as never;
  x.supports = [{ node: '1', fixed: ALL_FIXED }, { node: '4', fixed: ALL_FIXED }] as never;
  x.loadCases = [{ id: 'L', name: 'L', type: 'L' }] as never;
  return x;
}

/** What the supports push up, and their moment about the first column's axis, as the load's place. */
function held() {
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  return r.reactions.reduce((sum, q) => ({ F: sum.F + q.fz, M: sum.M + q.fz * modelStore.nodes.get(q.nodeId)!.x - q.my }), { F: 0, M: 0 });
}
const put = (a: number, b: number, p: number, q: number, from = 0) => ({ F: ((p + q) / 2) * (b - a), M: (p * (b - a) / 2) * (from + a + (b - a) / 3) + (q * (b - a) / 2) * (from + a + (2 * (b - a)) / 3) });
const beam = () => [...modelStore.elements.values()].find((e) => Math.abs(modelStore.nodes.get(e.nodeI)!.z! - HEAD) < 1e-9 && Math.abs(modelStore.nodes.get(e.nodeJ)!.z! - HEAD) < 1e-9)!;

describe.each(ENDS)('a beam rigid %s', (_where, ei, ej) => {
  it.each(LINES)('a %s load read from SAP2000 reaches the supports, in its place', (_name, a, b, p, q) => {
    const row = `TABLE:  "FRAME LOADS - DISTRIBUTED"\n   Frame=B   LoadPat=L   CoordSys=GLOBAL   Type=Force   Dir=Gravity   DistType=AbsDist   RelDistA=${a / SPAN}   RelDistB=${b / SPAN}   AbsDistA=${a}   AbsDistB=${b}   FOverLA=${p}   FOverLB=${q}\n \nEND TABLE DATA`;
    installExchange(readSap2000(writeS2k(portal(ei, ej)).text.replace('END TABLE DATA', row)).model);
    expect(!!beam().offset).toBe(ei + ej > 0);
    const is = held(), due = put(a, b, p, q);
    expect(is.F).toBeCloseTo(due.F, 5);
    expect(is.M).toBeCloseTo(due.M, 4);
  });

  it.each(LINES)('a %s load entered by hand reaches the supports, measured from where the beam bends', (_name, a, b, p, q) => {
    installExchange(readSap2000(writeS2k(portal(ei, ej)).text).model);
    const bends = SPAN - ei - ej, from = Math.min(a, bends), to = Math.min(b, bends), caseId = modelStore.model.loadCases[0]!.id;
    const whole = a === 0 && b === SPAN;
    modelStore.addDistributedLoad3D(beam().id, 0, 0, -p, -q, whole ? undefined : from, whole ? undefined : to, caseId, { frame: 'global' });
    const is = held(), due = put(from, to, p, q, ei);
    expect(is.F).toBeCloseTo(due.F, 5);
    expect(is.M).toBeCloseTo(due.M, 4);
  });

  it('a concentrated load read from SAP2000, along the beam or over its rigid end', () => {
    for (const at of [0.1, 2, 5.85]) {
      const row = `TABLE:  "FRAME LOADS - POINT"\n   Frame=B   LoadPat=L   CoordSys=GLOBAL   Type=Force   Dir=Gravity   DistType=AbsDist   RelDist=${at / SPAN}   AbsDist=${at}   Force=20\n \nEND TABLE DATA`;
      installExchange(readSap2000(writeS2k(portal(ei, ej)).text.replace('END TABLE DATA', row)).model);
      const is = held();
      expect(is.F).toBeCloseTo(20, 5);
      expect(is.M, `at ${at} m`).toBeCloseTo(20 * at, 4);
    }
  });
});
