import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import '../../../store/index';
import { parseRecorded, runRecorded, summarizeRuns, type RunResult } from '../runner';

/** Scores another folder of recorded runs with AI_BENCH_DIR=<folder>, writing the results to AI_BENCH_OUT=<file.json>. */
const FIXTURES = join(__dirname, '..', 'fixtures');
const dir = process.env.AI_BENCH_DIR || FIXTURES;
const load = (d: string) => readdirSync(d).filter((f) => f.endsWith('.json')).sort().map((f) => parseRecorded(JSON.parse(readFileSync(join(d, f), 'utf8'))));

describe('recorded AI answers, scored without calling an LLM', () => {
  it('scores every recorded run in the folder and summarizes them by variant', async () => {
    const results: RunResult[] = [];
    for (const run of load(dir)) results.push(await runRecorded(run));
    const out = process.env.AI_BENCH_OUT;
    if (out) writeFileSync(out, JSON.stringify({ results, variants: summarizeRuns(results) }, null, 1));
    if (dir !== FIXTURES) return;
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
});
