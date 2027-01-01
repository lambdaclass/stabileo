/** The numeric boundary to the engine's CIRSOC 201 beam checker unpacks what Rust packs. */
import { afterEach, describe, it, expect, vi } from 'vitest';
import { evaluateBeamSection, evaluateBeamSections, cirsoc201BeamKernelAvailable, registerCirsoc201BeamKernel } from '../codes/argentina/cirsoc201-beam-kernel';
import { cirsoc201_beam_batch } from '../../wasm/dedaliano_engine.js';

const q = { edition: '2025' as const, fc: 25e6, fy: 420e6, b: 0.3, h: 0.5, d: 0.45, As: 12e-4, Av: 1.0e-4, s: 0.15 };

describe('cirsoc201 beam kernel adapter', () => {
  it('is registered by WASM initialisation', () => {
    expect(cirsoc201BeamKernelAvailable()).toBe(true);
  });

  it('reports a section it cannot evaluate as not valid, never as a strength', () => {
    const r = evaluateBeamSection({ ...q, As: 0 })!;
    expect(r.flexureValid).toBe(false);
    expect(Number.isNaN(r.phiMn)).toBe(true);
    expect(r.shearValid).toBe(true);
    const bad = evaluateBeamSection({ ...q, b: 0 })!;
    expect(bad.shearValid).toBe(false);
  });

  it('passes Es through', () => {
    // A stiffer steel strains less for the same stress: a heavily reinforced section moves.
    const heavy = { ...q, As: 60e-4 };
    expect(evaluateBeamSection({ ...heavy, es: 400e9 })!.phiMn).not.toBe(evaluateBeamSection(heavy)!.phiMn);
  });

  it('unpacks the flags', () => {
    const capped = evaluateBeamSection({ ...q, Av: 6e-4, s: 0.05 })!;
    expect(capped.vsCapped).toBe(true);
    expect(capped.avBelowMin).toBe(false);
    const bare = evaluateBeamSection({ ...q, Av: 0, s: 0 })!;
    expect(bare.vsCapped).toBe(false);
    expect(bare.avBelowMin).toBe(true);
    expect(evaluateBeamSection(q)!.vsCapped).toBe(false);
  });

  it('keeps sections apart in a batch and reads the edition', () => {
    const [a, b] = evaluateBeamSections([q, { ...q, edition: '2005' }])!;
    expect(a.epsilonTMin).toBeCloseTo(420 / 200000 + 0.003, 12);
    expect(b.epsilonTMin).toBe(0.004);
    expect(a.Vc).not.toBe(b.Vc);
  });

  it('answers null without the engine', () => {
    registerCirsoc201BeamKernel(null);
    try {
      expect(evaluateBeamSection(q)).toBeNull();
      expect(cirsoc201BeamKernelAvailable()).toBe(false);
    } finally {
      registerCirsoc201BeamKernel(cirsoc201_beam_batch);
    }
  });
});

describe('section batches within a continuous beam', () => {
  afterEach(() => registerCirsoc201BeamKernel(cirsoc201_beam_batch));

  it('reuses only the same sequence in the same scope and keeps independent answers', () => {
    const scope = {}, invalid = { ...q, As: 0 }, batch = [q, invalid];
    const expected = evaluateBeamSections(batch)!;
    const run = vi.fn(cirsoc201_beam_batch);
    registerCirsoc201BeamKernel(run);
    const first = evaluateBeamSections(batch, scope)!;
    expect(first).toStrictEqual(expected);
    expect(first[1]!.flexureValid).toBe(false);
    first[0]!.phiMn = -1;
    run.mock.calls[0]![0].fill(0);
    run.mock.results[0]!.value.fill(0);
    expect(evaluateBeamSections([{ ...q }, { ...invalid }], scope)).toStrictEqual(expected);
    expect(run).toHaveBeenCalledTimes(1);
    expect(evaluateBeamSections([invalid, q], scope)).toStrictEqual([...expected].reverse());
    evaluateBeamSections(batch, {});
    registerCirsoc201BeamKernel(run);
    evaluateBeamSections(batch, scope);
    expect(run).toHaveBeenCalledTimes(4);
    registerCirsoc201BeamKernel(null);
    expect(evaluateBeamSections(batch, scope)).toBeNull();
  });

  it('distinguishes colliding packed inputs and a change in the last field of the last row', () => {
    const scope = {};
    const run = vi.fn(cirsoc201_beam_batch);
    registerCirsoc201BeamKernel(run);
    // Flipping two zero sign bits leaves the hash unchanged.
    const signed = { ...q, NuCompression: -0, hf: -0 };
    evaluateBeamSections([q, q], scope);
    evaluateBeamSections([q, signed], scope);
    evaluateBeamSections([q, { ...signed, hf: 0.1 }], scope);
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('never caches a failed or malformed response', () => {
    const run = vi.fn(cirsoc201_beam_batch)
      .mockImplementationOnce(() => { throw new Error('unavailable'); })
      .mockReturnValueOnce(new Float64Array(31));
    registerCirsoc201BeamKernel(run);
    const scope = {}, ask = () => evaluateBeamSections([q, q], scope);
    expect(ask).toThrow('unavailable');
    expect(ask).toThrow('unexpected output length');
    expect(ask()).toStrictEqual(ask());
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('bounds storage by row count and bypasses oversized batches', () => {
    const run = vi.fn((data: Float64Array) => new Float64Array(data.length / 17 * 16));
    registerCirsoc201BeamKernel(run);
    const scope = {}, batch = Array(4096).fill(q);
    evaluateBeamSections(batch, scope);
    evaluateBeamSections(batch, scope);
    expect(run).toHaveBeenCalledTimes(1);
    evaluateBeamSections([q, q], scope);
    evaluateBeamSections(batch, scope);
    evaluateBeamSections([...batch, q], scope);
    evaluateBeamSections([...batch, q], scope);
    expect(run).toHaveBeenCalledTimes(5);
  });
});
