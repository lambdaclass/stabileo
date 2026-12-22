import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import '../../../store/index';
import { parseRecorded, runRecorded, summarizeRuns, type RunResult } from '../runner';

/** Scores another folder of recorded runs with AI_BENCH_DIR=<folder>, writing the results to AI_BENCH_OUT=<file.json>. */
const FIXTURES = join(__dirname, '..', 'fixtures');
const load = (d: string) => readdirSync(d).filter((f) => f.endsWith('.json')).sort().map((f) => parseRecorded(JSON.parse(readFileSync(join(d, f), 'utf8'))));

async function scoreAll(dir: string): Promise<RunResult[]> {
  const results: RunResult[] = [];
  for (const run of load(dir)) results.push(await runRecorded(run));
  return results;
}

describe('recorded AI answers, scored without calling an LLM', () => {
  it('the same house answered with the engineer\'s criteria scores above the one with axes on every wall', async () => {
    const results = await scoreAll(FIXTURES);
    const by = (id: string, variant: string) => results.find((r) => r.id === id && r.variant === variant)!;
    const good = by('house-two-storeys', 'reference'), bad = by('house-two-storeys', 'walls-as-axes');
    expect(good.errors).toEqual([]);
    expect(bad.errors).toEqual([]);
    expect(good.score!.total).toBeGreaterThan(bad.score!.total);
    expect(good.score!.parts.criteria.findings).toEqual([]);
    expect(good.score!.metrics.criteria).toMatchObject({ roofCoverage: 1, stairs: 1, narrowSlabs: 0, columnsOnBeams: 0 });
    expect(bad.score!.parts.completeness.findings).toEqual(expect.arrayContaining([expect.stringMatching(/^roof not closed/), 'no stair between storeys']));
    expect(bad.score!.parts.criteria.findings).toContain('2 slabs narrower than 2 m');
    expect(bad.score!.metrics.criteria!.columnsOnBeams).toBe(1);
    const shed = by('shed-20m', 'reference');
    expect(shed.score!.metrics.criteria).toBeNull();
    expect(shed.score!.parts.stability.findings).toEqual([]);
    expect(summarizeRuns(results).map((v) => v.variant)).toEqual(['reference', 'walls-as-axes']);
  }, 300_000);

  it('tells a valid answer, a model placed, a model solved and the model asked for apart: the solver converging without a slab or a stair\'s load, or a wall kept other than asked, is no complete run', async () => {
    const levels = [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }];
    const ring: Array<[number, number]> = [[0, 0], [6, 0], [6, 5], [0, 5]];
    const input = {
      levels, dead_load: 1, live_load: 2,
      walls: [] as unknown[],
      columns: ring.map((at) => ({ at, b: 0.3, h: 0.3, from: 'PB', to: 'P1' })),
      beams: ring.map((from, k) => ({ level: 'P1', from, to: ring[(k + 1) % 4], b: 0.2, h: 0.5 })),
      slabs: [{ level: 'P1', outline: [[0, 0], [6, 0], [6, 5], [0, 5]], thickness: 0.15 }, { level: 'P1', at: [20, 20], thickness: 0.15 }],
      stairs: [{ path: [[8, 4.5], [8, 0.5]], width: 1, bottom: 'PB', top: 'P1', plates: false }],
      interpretation: '',
    };
    const r = await runRecorded({ id: 'lossy', variant: 'negative', mode: 'pro', calls: [{ name: 'create_building_on_plan', input }] });
    expect(r.errors).toEqual([]);
    expect(r).toMatchObject({ valid: true, placed: true, solved: true });
    expect(r.scope.complete).toBe(false);
    expect(r.scope.missing).toEqual(expect.arrayContaining([
      expect.stringMatching(/^stair 1 .*head on nothing/),
      expect.stringMatching(/^1 of 2 slabs not placed: slab 2/),
    ]));
    const wall = await runRecorded({ id: 'wall', variant: 'negative', mode: 'pro', calls: [{ name: 'create_building_on_plan', input: {
      ...input, levels: [...levels, { name: 'R', elevation: 6 }], slabs: input.slabs.slice(0, 1), stairs: [],
      walls: [{ from: [8, 1], to: [8, 3], thickness: 0.12, bottom: 'P1', top: 'R', type: 'partition' }],
    } }] }, { solve: false });
    expect(wall.scope.missing).toEqual([expect.stringMatching(/^wall 1 .*kept as load-bearing masonry/)]);
    const fine = await runRecorded({ id: 'whole', variant: 'negative', mode: 'pro', calls: [{ name: 'create_building_on_plan', input: { ...input, walls: [], slabs: input.slabs.slice(0, 1), stairs: [] } }] });
    expect(fine).toMatchObject({ valid: true, placed: true, solved: true, scope: { complete: true, missing: [] } });
    const broken = await runRecorded({ id: 'bad', variant: 'negative', mode: 'pro', calls: [{ name: 'no_such_tool', input: {} }] });
    expect(broken).toMatchObject({ valid: false, placed: false, solved: null, scope: { complete: false } });
  }, 120_000);

  it('scores every recorded run of a folder and writes the summary by variant', async () => {
    const results = await scoreAll(process.env.AI_BENCH_DIR || FIXTURES);
    for (const r of results) expect(r.score === null || (r.score.total >= 0 && r.score.total <= 100)).toBe(true);
    writeFileSync(process.env.AI_BENCH_OUT || join(tmpdir(), 'stabileo-ai-bench.json'), JSON.stringify({ results, variants: summarizeRuns(results) }, null, 1));
  }, 600_000);
});
