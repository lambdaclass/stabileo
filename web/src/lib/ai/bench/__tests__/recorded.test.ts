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

  it('scores every recorded run of a folder and writes the summary by variant', async () => {
    const results = await scoreAll(process.env.AI_BENCH_DIR || FIXTURES);
    for (const r of results) expect(r.score === null || (r.score.total >= 0 && r.score.total <= 100)).toBe(true);
    writeFileSync(process.env.AI_BENCH_OUT || join(tmpdir(), 'stabileo-ai-bench.json'), JSON.stringify({ results, variants: summarizeRuns(results) }, null, 1));
  }, 600_000);
});
