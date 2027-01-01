/** Walls split by a door on every storey, solved, to CIRSOC 201 with INPRES-CIRSOC 103 Parte II. */
import { beforeAll, describe, expect, it } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { DEFAULT_103, type Settings103 } from '../../codes/inpres103/basis';
import { barArea } from '../../rc-sheets/bars';
import type { BeamRow } from '../../rc-sheets/beam-row';
import { rulesFor } from '../../rc-sheets/codes';
import { wallStrength } from '../../rc-sheets/inpres103/section';
import { verticalBars103 } from '../../rc-sheets/inpres103/wall';
import { developedLength } from '../../rc-sheets/shape';
import type { WallRow } from '../../rc-sheets/wall-row';
import { lintelPieces } from '../../rc-sheets/schedule/pieces';
import { designData, patchDesignData } from '../design-data';
import { patchSeismic } from '../seismic-design.svelte';
import { setFoundationSystem } from '../rc-sheets-footings';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { solveShakenWall } from './rc-shaken-building';

const STOREYS = 5, PIER = 3, DOOR = 1.2, BASE = 600, ARM = PIER + DOOR;
/** What the storey forces, which grow with height, overturn: 600·Σz²/Σz. */
const OVERTURNING = 6600;

function rowsWith(patch: Partial<Settings103>) {
  patchDesignData({ designOptions: { ...(designData().designOptions ?? {}), seismic: true } as never });
  patchSeismic({ inpres103: { ...DEFAULT_103, ...patch } });
  return buildSheetRows();
}
/** Each storey's shear, kN, of those forces. */
const SHEAR = [600, 560, 480, 360, 200];

beforeAll(async () => {
  await wasmSolver.initSolver();
  solveShakenWall({ storeys: STOREYS, piers: [PIER, PIER], door: { width: DOOR, height: 2.1 }, thickness: 0.3, dead: 500, base: BASE });
  setSheetCode('cirsoc201-2025');
  setFoundationSystem('auto');
});

const COVER = () => designData().covers.beam;
/** Mn at Pn of a pier's bars, about its own middle, by strain compatibility. */
const strengthOf = (w: WallRow, pn: number) => wallStrength(w.length, w.thickness, verticalBars103({ length: w.length, thickness: w.thickness }, w.cover, w.adopted), { fc: 25, fy: 420 }, pn).mn;
const sineOf = (l: BeamRow) => Math.sin(Math.atan2(l.demand.h - 2 * COVER() - l.demand.b / 5, DOOR));

describe('walls that coupling beams join', () => {
  it.each([{}, { r: 5 }, { edition: '2005', r: 4 }] as Array<Partial<Settings103>>)('take their overstrength from the piers and the beams together: %o', (patch) => {
    const rows = rowsWith(patch), piers = rows.wall.filter((w) => w.level === 'N0'), lintels = rows.wall.flatMap((w) => w.lintels ?? []);
    expect([rows.wall.length, piers.length, lintels.length]).toEqual([2 * STOREYS, 2, STOREYS]);
    const phi = piers[0]!.seismic!.capacity!.phi;
    const push = (1 - STOREYS / 80) * lintels.reduce((t, l) => t + 2 * l.diagonal!.bars * barArea(l.diagonal!.dia) * 1e-4 * 1.4 * 420000 * sineOf(l), 0), dead = (STOREYS * 500) / 2;
    const pressed = 1.4 * strengthOf(piers[0]!, dead + push), pulled = 1.4 * strengthOf(piers[0]!, dead - push), couple = push * ARM;
    expect(couple / (couple + pressed + pulled)).toBeGreaterThan(1 / 3);
    expect(phi / ((couple + pressed + pulled) / OVERTURNING)).toBeCloseTo(1, 1);
    for (const w of rows.wall) {
      const c = w.seismic!.capacity!, ve = SHEAR[Number(w.level!.slice(1))]!;
      expect(c.phi).toBeCloseTo(phi, 9);
      if (!c.capped) expect(c.vu / (phi * 1.4 * ve * (pressed / (pressed + pulled))), `${w.name} ${w.level}`).toBeCloseTo(1, 1);
      expect(w.verifications.filter((x) => !x.ok).map((x) => `${w.name} ${x.label} ${x.demand} ${x.capacity}`)).toEqual([]);
    }
  });

  it('carry the shear of a stocky beam in two groups of bars held over the whole of it', () => {
    const rows = rowsWith({}), first = rows.wall.find((w) => w.lintels?.length)!, l = first.lintels![0]!, g = l.diagonal!, st = l.adopted.stirrups, sides = l.adopted.torsionLong!;
    const vu = Math.max(...l.demand.combos.filter((k) => k.seismic).map((k) => k.v)), d = l.demand.h - COVER();
    expect(vu).toBeGreaterThan(0.1 * (DOOR / l.demand.h) * 5 * l.demand.b * d * 1000);
    expect(g.bars * barArea(g.dia)).toBeGreaterThanOrEqual((vu / (2 * 0.9 * 420000 * sineOf(l))) * 1e4 - 1e-6);
    expect((st.legs * barArea(st.dia) * 1e-4) / (st.spacing * l.demand.b)).toBeGreaterThanOrEqual(2.1 / 420 - 1e-9);
    expect((sides.count * barArea(sides.dia) * 1e-4) / (l.demand.b * l.demand.h)).toBeGreaterThanOrEqual(2.1 / 420 - 1e-9);
    expect(st.spacing).toBeLessThanOrEqual((6 * Math.min(g.dia, sides.dia)) / 1000 + 1e-9);
    const ld = (g.dia / 1000) * 420 / ((g.dia >= 22 ? 1.7 : 2.1) * 5);
    expect(g.length).toBeCloseTo(Math.hypot(DOOR, l.demand.h - 2 * COVER()) + 2 * 1.5 * ld, 6);
    const pieces = lintelPieces(first, rulesFor('cirsoc201-2025').bends), count = Math.floor(DOOR / st.spacing) + 1;
    expect(developedLength(pieces.find((p) => p.kind === 'side')!.shape)).toBeCloseTo(DOOR + 0.3, 6);
    expect(pieces.find((p) => p.kind === 'wallTie')!.count).toBe(count * g.held!.ties);
    expect(pieces.find((p) => p.kind === 'couplingDiagonal')!.count).toBe(2 * g.bars);
  });

  it('leave a lightly sheared beam of limited ductility as one of the frame', () => {
    const lintels = rowsWith({ ductility: 'limited' }).wall.flatMap((w) => w.lintels ?? []);
    for (const l of lintels) {
      const vu = Math.max(...l.demand.combos.filter((k) => k.seismic).map((k) => k.v)), most = 0.2 * (DOOR / l.demand.h) * 5 * l.demand.b * (l.demand.h - COVER()) * 1000;
      expect(vu).toBeLessThan(most);
      expect(l.verifications.filter((x) => !x.ok).map((x) => `${x.label} ${x.demand} ${x.capacity}`)).toEqual([]);
    }
    expect(lintels.some((l) => !l.diagonal)).toBe(true);
  });
});
