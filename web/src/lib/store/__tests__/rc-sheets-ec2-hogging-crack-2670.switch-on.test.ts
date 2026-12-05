import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { solveExample } from './rc-proposals-verify';
import { beamService } from '../rc-sheets-service';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import type { Serviceable } from '../../rc-sheets/deflection';

const NO_SERVICE = 'rcSheets.ec2.v.crackNoService';
const topSigma = (steps: ReturnType<typeof buildSheetRows>['beam'][number]['steps']) => steps.find((g) => g.title === 'rcSheets.ec2.g.crack')?.steps.find((s) => s.label === 'rcSheets.g.flexTop')?.value;

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('a continuous span carries each load group\'s moments along it', () => {
  const L = 6, xs = Array.from({ length: 13 }, (_, i) => i * 0.5);
  const fixedFixed = (w: number) => (x: number) => w * (6 * L * x - 6 * x * x - L * L) / 12;
  const env = (m: (x: number) => number) => ({ env: xs.map((x) => ({ x, pos: Math.max(0, m(x)), neg: Math.max(0, -m(x)) })) });
  const sets = { results: {}, names: { dead: 'D', live: 'L', roof: '' } };
  const ends = { start: { kind: 'column', half: 0.2 }, end: { kind: 'column', half: 0.2 } };

  it('stores the support moment wL²/12 of a fixed-ended span for each group', () => {
    const sv = beamService({ length: L, ends } as never, { dead: env(fixedFixed(20)), live: env(fixedFixed(10)) } as never, sets as never)!;
    expect(sv.along!.dead[0]).toBeCloseTo(-20 * L * L / 12, 9);
    expect(sv.along!.dead.at(-1)).toBeCloseTo(-20 * L * L / 12, 9);
    expect(sv.along!.live[0]).toBeCloseTo(-10 * L * L / 12, 9);
    expect(Math.max(...sv.along!.dead)).toBeCloseTo(20 * L * L / 24, 9);
    expect(sv.along!.roof.every((m) => m === 0)).toBe(true);
  });

  it('reads no service state where a load group lacks the forces of an element, instead of reading its moments as zero', () => {
    const zero = { env: xs.map((x) => ({ x, pos: 0, neg: 0 })) };
    const whole = { dead: env(fixedFixed(20)), live: env(fixedFixed(10)) };
    expect(beamService({ length: L, ends } as never, whole as never, sets as never)?.along?.live[0]).toBeCloseTo(-10 * L * L / 12, 9);
    expect(beamService({ length: L, ends } as never, { ...whole, live: { ...zero, missing: ['live'] } } as never, sets as never)).toBeNull();
    expect(beamService({ length: L, ends } as never, { ...whole, dead: { ...env(fixedFixed(20)), missing: ['dead'] } } as never, sets as never)).toBeNull();
    expect(beamService({ length: L, ends } as never, whole as never, { ...sets, results: { roof: {} } } as never)).toBeNull();
    expect(beamService({ length: L, ends } as never, { ...whole, roof: env(fixedFixed(5)) } as never, { ...sets, results: { roof: {} } } as never)).not.toBeNull();
  });

  it('stores none for a cantilever, whose root moment is its service moment already', () => {
    const sv = beamService({ length: L, ends: { ...ends, end: { kind: 'free', half: 0 } } } as never, { dead: env((x) => -20 * (L - x) ** 2 / 2) } as never, sets as never)!;
    expect(sv.along).toBeUndefined();
  });
});

describe('EN 1992 reads the top face of continuous beam lines at their supports', () => {
  it('3d-building', async () => {
    {
      await solveExample('3d-building');
      setSheetCode('en1992-1-1');
      const rows = buildSheetRows();
      const spans = rows.beam.filter((r) => r.demand.line);
      expect(spans.length).toBeGreaterThan(0);
      expect(spans.filter((r) => r.verifications.some((v) => v.label === NO_SERVICE)).map((r) => r.name)).toEqual([]);
      expect(rows.line.filter((l) => [...l.verifications].some((v) => v.label === NO_SERVICE)).map((l) => l.name)).toEqual([]);
      const read = spans.filter((r) => (r.demand as Serviceable).service?.along && /MPa$/.test(topSigma(r.steps) ?? ''));
      expect(read.length).toBeGreaterThan(0);
      for (const r of read) expect(Number.parseFloat(topSigma(r.steps)!), r.name).toBeGreaterThan(0);
    }
  }, 300000);

  it('pro-rc-frame-area-loads, whose roof live load has no service combination, refuses both faces instead of reading σs = 0', async () => {
    await solveExample('pro-rc-frame-area-loads');
    setSheetCode('en1992-1-1');
    const spans = buildSheetRows().beam.filter((r) => r.demand.line);
    expect(spans.length).toBeGreaterThan(0);
    for (const r of spans) {
      expect((r.demand as Serviceable).service?.unsolved, r.name).toBe(true);
      expect(r.verifications.find((v) => v.label === NO_SERVICE)?.ok, r.name).toBe(false);
      expect(r.verifications.find((v) => v.label === 'rcSheets.ec2.v.crack'), r.name).toBeUndefined();
    }
  }, 300000);
});
