/**
 * Lines of two examples that wind pulls along their axis, designed alone in the solved building.
 * Their bars were checked apart from the product, in every combination, with the section's N–M
 * boundary written from the code and the raw forces of the elements.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { faceLayout } from '../../rc-sheets/bars';
import { modelStore } from '..';
import { buildSheetRows } from '../rc-sheets.svelte';
import { solvedExample } from './rc-rebar-3d-fixture';

const EXPECTED = {
  'pro-rc-house': {
    V5: { bars: ['bottom 3Ø12', 'top 2Ø10', 'top 1Ø12', 'top 3Ø12', 'top 2Ø12', 'bottom 1Ø16', 'bottom 1Ø16'], spacing: 0.15, use: [0.576, 0.519] },
    V11: { bars: ['bottom 3Ø12', 'top 2Ø10', 'top 1Ø12', 'top 3Ø12', 'top 1Ø12', 'bottom 1Ø20', 'bottom 1Ø20'], spacing: 0.15, use: [0.545, 0.545] },
  },
  'pro-rc-four-storey': {
    V2: { bars: ['bottom 3Ø16', 'top 2Ø10', 'top 3Ø12', 'top 3Ø12', 'top 3Ø12', 'top 3Ø12', 'bottom 1Ø16', 'bottom 1Ø16'], spacing: 0.25, use: [0.743, 0.518, 0.778] },
  },
} as const;

beforeAll(async () => { await wasmSolver.initSolver(); });

describe.each(Object.entries(EXPECTED))('the pulled lines of %s', (id, lines) => {
  let rows: ReturnType<typeof buildSheetRows>;
  beforeAll(async () => {
    await solvedExample(id);
    modelStore.model.groups = new Map([...modelStore.model.groups].filter(([, g]) => g.name in lines));
    rows = buildSheetRows();
  }, 300_000);

  it.each(Object.entries(lines))('%s holds with its bars, and takes no steel for the rounding of its torsion', (name, want) => {
    const line = rows.line.find((l) => l.name === name)!, beams = rows.beam.filter((b) => b.demand.line?.group === line.group);
    expect(line.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
    expect(line.bars.map((b) => `${b.face} ${b.bars.count}Ø${b.bars.dia}`)).toEqual(want.bars);
    expect(beams.map((b) => b.req.torsionNeglected)).toEqual(want.use.map(() => true));
    const use = beams.map((b) => b.verifications.find((v) => v.label === 'rcSheets.v.everyCombo')!.ratio!);
    use.forEach((u, k) => expect(u).toBeCloseTo(want.use[k]!, 2));
  });

  it.each(Object.entries(lines))('%s spaces its stirrups by the depth of the bars placed (9.7.6.2.2)', (name, want) => {
    const line = rows.line.find((l) => l.name === name)!;
    for (const z of line.zones) {
      const s = line.spans[z.span]!, mid = (z.from + z.to) / 2;
      const d = s.h - faceLayout(line.bars.filter((b) => b.face === 'bottom' && b.from <= mid && mid <= b.to).map((b) => b.bars), s.b, line.cover, z.stirrups.dia).centroidFromFace;
      expect(z.stirrups.spacing).toBeCloseTo(want.spacing, 9);
      expect(z.stirrups.spacing).toBeLessThanOrEqual(d / 2);
    }
  });
});
