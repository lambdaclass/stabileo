/** A six-storey wall with no openings, solved, to CIRSOC 201 with INPRES-CIRSOC 103 Parte II. */
import { beforeAll, describe, expect, it } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { DEFAULT_103, type Settings103 } from '../../codes/inpres103/basis';
import { barArea } from '../../rc-sheets/bars';
import { rulesFor } from '../../rc-sheets/codes';
import { wallAbove, wallVerticalPieces } from '../../rc-sheets/schedule/pieces';
import { developedLength } from '../../rc-sheets/shape';
import { wallDetail } from '../../rc-sheets/wall-detail';
import { wallJoint } from '../../rc-sheets/wall-joint';
import type { WallRow } from '../../rc-sheets/wall-row';
import { designData, patchDesignData } from '../design-data';
import { patchSeismic } from '../seismic-design.svelte';
import { setFoundationSystem } from '../rc-sheets-footings';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { solveShakenWall } from './rc-shaken-building';

const CODE = 'cirsoc201-2025', LENGTH = 4, HEIGHT = 18, BASE = 500;
/** Each storey's shear and what overturns the foot, of forces that grow with height: 500·i/21, and 500·Σz²/Σz. */
const SHEAR = [21, 20, 18, 15, 11, 6].map((x) => (BASE * x) / 21), OVERTURNING = 6500;
const BASES: Array<Partial<Settings103>> = [{}, { edition: '2005' }, { ductility: 'limited' }, { edition: '2005', ductility: 'limited' }];

function rowsWith(patch: Partial<Settings103>) {
  patchDesignData({ designOptions: { ...(designData().designOptions ?? {}), seismic: true } as never });
  patchSeismic({ inpres103: { ...DEFAULT_103, ...patch } });
  return buildSheetRows();
}
const steelOf = (w: WallRow) => (w.adopted.curtains * barArea(w.adopted.vertical.diameter)) / w.adopted.vertical.spacing;

beforeAll(async () => {
  await wasmSolver.initSolver();
  solveShakenWall({ storeys: 6, piers: [LENGTH], thickness: 0.25, dead: 500, base: BASE });
  setSheetCode(CODE);
  setFoundationSystem('auto');
});

describe('a wall alone', () => {
  it.each(BASES)('is proposed with bars that pass every check: %o', (patch) => {
    const rows = rowsWith(patch);
    expect(rows.wall).toHaveLength(6);
    for (const w of rows.wall) expect(w.verifications.filter((x) => !x.ok).map((x) => `${w.name} ${x.label}`)).toEqual([]);
    expect(rows.footing.map((f) => f.status)).toEqual(['ok']);
  });

  it('takes its shear from the strength of its foot', () => {
    const rows = rowsWith({}), foot = rows.wall[0]!.seismic!.capacity!, phi = (1.4 * foot.mn) / OVERTURNING;
    expect(foot.phi / phi).toBeCloseTo(1, 2);
    rows.wall.forEach((w, i) => {
      const c = w.seismic!.capacity!;
      expect(c.omega).toBeCloseTo(1.5, 9);
      expect(c.vu / (phi * 1.5 * SHEAR[i]!), w.level).toBeCloseTo(1, 2);
      expect(c.hinge).toBe(i < 2);
    });
    expect(rowsWith({ r: 2.5 }).wall[0]!.seismic!.capacity).toMatchObject({ capped: true, vu: expect.closeTo((2.5 / 1.5) * BASE / 0.85, -1) });
  });

  it('keeps its strength up the height as its moment falls a wall length higher', () => {
    const rows = rowsWith({}), foot = rows.wall[0]!;
    rows.wall.slice(1).forEach((w, i) => {
      const z = 3 * (i + 1), kept = Math.min(1, 1 - (z - LENGTH) / HEIGHT) * foot.seismic!.capacity!.mn, own = w.seismic!.capacity!;
      expect(own.mn >= kept - 1 || steelOf(w) >= steelOf(foot) - 1e-9, w.level).toBe(true);
    });
    expect(rows.wall[5]!.seismic!.capacity!.steel).toBeLessThan(foot.seismic!.capacity!.steel);
  });

  it('confines the ends its neutral axis passes and holds the storeys where it hinges only', () => {
    const rows = rowsWith({}), foot = rows.wall[0]!, cc = 0.05 * foot.seismic!.capacity!.phi * LENGTH;
    expect(foot.seismic!.capacity!.axis).toBeGreaterThan(cc);
    expect(foot.seismic!.hoops!.spacing).toBeLessThanOrEqual(Math.min((6 * foot.adopted.vertical.diameter) / 1000, 0.125, 0.15) + 1e-9);
    expect(foot.seismic!.boundaryLength).toBeGreaterThanOrEqual(foot.seismic!.capacity!.axis - 1e-9);
    for (const w of rows.wall.slice(2)) expect(w.seismic!.special).toBe(false);
  });
});

describe('the splices of a hinge zone', () => {
  const runsOf = (rows: readonly WallRow[], r: WallRow) => {
    const det = wallDetail(r, CODE), up = wallAbove(rows, r)!, joint = wallJoint(r, up, CODE), R = rulesFor(CODE).bends;
    return det.verticals.map((v, i) => ({ v, at: joint.bars[i]!, ...wallVerticalPieces(r, up, v.dia, v.boundary, det.horizontals.dia, R, joint.bars[i], v.rise) }));
  };

  it('stand a storey apart in halves joined by couplers, no lap in them, where thirds do not fit', () => {
    const rows = rowsWith({}), [foot, over] = rows.wall as [WallRow, WallRow], runs = runsOf(rows.wall, foot);
    expect(foot.laps).toEqual({ rises: [0.6, 1.2], coupled: true, ties: null });
    expect(over.laps!.coupled).toBe(true);
    const low = runs.filter((x) => x.v.rise === 0.6).length;
    expect(Math.abs(2 * low - runs.length)).toBeLessThanOrEqual(2);
    for (const x of runs) {
      expect(x.lap).toBe(0);
      expect(developedLength(x.pieces[0]!.shape)).toBeCloseTo(3 - x.v.rise! + x.at.rise!, 2);
    }
    const dowels = rows.footing[0]!.demand.column!.bars!.at!;
    expect(new Set(dowels.map((b) => b.lap))).toEqual(new Set([0.6, 1.2]));
    expect(rows.wall[2]!.laps).toBeUndefined();
    const last = runsOf(rows.wall, over);
    for (const x of last) if (x.at.mate !== null) expect(developedLength(x.pieces.at(-1)!.shape)).toBeCloseTo(3 - x.v.rise! + x.lap, 1);
  });

  it('are lapped by halves with limited ductility, held by a leg over each lap in 2021', () => {
    const now = rowsWith({ ductility: 'limited' }).wall[0]!, lap = Math.max(...now.vLaps!.map((x) => x.lap));
    expect(now.laps!.coupled).toBe(false);
    expect(now.laps!.rises[1]).toBeGreaterThanOrEqual(lap - 1e-9);
    expect(now.laps!.ties!.spacing).toBeLessThanOrEqual((10 * now.adopted.vertical.diameter) / 1000 + 1e-9);
    expect(barArea(now.laps!.ties!.dia)).toBeGreaterThanOrEqual((16 / 48) * now.laps!.ties!.spacing * 10 - 1e-9);
    const det = wallDetail(now, CODE), held = det.lapTies!.at;
    for (const v of det.verticals.filter((x) => x.y < now.thickness / 2 && !x.boundary)) {
      const own = held.filter(([x]) => Math.abs(x - v.x) < 1e-9).map(([, z]) => z), db = now.vLaps!.find((x) => x.dia === v.dia)!.lap;
      if (!own.length) continue;
      expect(Math.min(...own)).toBeGreaterThanOrEqual(v.rise!);
      expect(Math.max(...own)).toBeLessThanOrEqual(v.rise! + db + 1e-9);
    }
    expect(rowsWith({ ductility: 'limited', edition: '2005' }).wall[0]!.laps!.ties).toBeNull();
  });
});
