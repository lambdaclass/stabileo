import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { initSolver } from '../../engine/wasm-solver';
import * as stresses from '../../engine/member-stresses';
import { composeBuiltUp } from '../../engine/generators/built-up-section';
import { resolveProfile } from '../../engine/generators/profile-resolve';
import { modelStore } from '../index';
import { memberStressModels } from '../project-workbook';

vi.mock('../../engine/member-stresses', async (original) => {
  const own = await original<typeof stresses>();
  return { ...own, sectionStressModel: vi.fn(own.sectionStressModel) };
});

beforeAll(async () => { await initSolver(); await new Promise((r) => setTimeout(r, 0)); });
afterEach(() => { modelStore.clear(); vi.mocked(stresses.sectionStressModel).mockClear(); });

describe('the stresses of the exported workbook', () => {
  it('read each section once, however many members have it, and each member on its own', () => {
    const { a, iy, iz, b, h } = composeBuiltUp(resolveProfile('L 102x102x12.7')!.profile, 'doubleBack', 0.01);
    const pair = modelStore.addSection({ name: '2L', a, iy, iz, b, h, j: 1e-7, composition: { profileName: 'L 102x102x12.7', arrangement: 'doubleBack', gapMm: 10 } } as never);
    const box = modelStore.addSection({ name: 'R', shape: 'rect', a: 0.02, iy: 0.1 * 0.2 ** 3 / 12, iz: 0.2 * 0.1 ** 3 / 12, b: 0.1, h: 0.2, j: 1e-5 } as never);
    const n0 = modelStore.addNode(0, 0, 0), n1 = modelStore.addNode(2, 0, 0);
    const member = (section: number) => { const id = modelStore.addElement(n0, n1, 'frame'); modelStore.updateElementSection(id, section); return id; };
    const pairs = Array.from({ length: 40 }, () => member(pair)), boxes = Array.from({ length: 40 }, () => member(box));

    const read = memberStressModels() as (id: number) => stresses.SectionStressModel | null;
    const mPair = pairs.map((id) => read(id)!(0, 10, 0).max), mBox = boxes.map((id) => read(id)!(0, 10, 0).max);
    expect(vi.mocked(stresses.sectionStressModel)).toHaveBeenCalledTimes(2);

    const I = 2 * 229.8e-8, tip = 0.1016 - 0.02997;
    for (const v of mPair) expect(Math.abs(v / ((10 * tip) / I / 1000) - 1)).toBeLessThan(0.02);
    for (const v of mBox) expect(v).toBeCloseTo((10 * 0.1) / (0.1 * 0.2 ** 3 / 12) / 1000, 6);
    expect(read(99999)).toBeNull();
  });
});
