import { beforeAll, it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { initSolver } from '../../engine/wasm-solver';
import { capture } from '../capture';
import type { SnapshotCase } from '../corpus';
import { sameAsBefore } from '../equivalence';
import type { Excuse } from '../../../../scripts/results-snapshot/applicability.mjs';
import { parseSnapshot } from '../../../../scripts/results-snapshot/compare.mjs';

const LIST = process.env.EXAMPLES_GATE_CAPTURE ?? process.env.EXAMPLES_EQUIVALENCE;
const cases: Array<{ case: string; definition: SnapshotCase; fixture: string; snapshot: string; output?: string; excuse?: Excuse }> = LIST ? JSON.parse(readFileSync(LIST, 'utf8')) : [];

beforeAll(async () => { if (cases.length) await initSolver(); });

if (!LIST) it.skip('runs only from the snapshot gate (EXAMPLES_EQUIVALENCE)', () => {});
for (const item of cases) {
  it(`${item.case}: the example as it was gives the numbers it gave`, async () => {
    const c = item.definition;
    expect(c.name).toBe(item.case);
    const fixture = JSON.parse(readFileSync(item.fixture, 'utf8'));
    if (process.env.EXAMPLES_GATE_CAPTURE) {
      if (!item.output) throw new Error('Missing capture destination for ' + item.case);
      const result = await capture(c, { fixture });
      writeFileSync(item.output, JSON.stringify(result.values));
      return;
    }
    const r = await sameAsBefore(c, fixture, parseSnapshot(readFileSync(item.snapshot, 'utf8')), item.excuse);
    if (r.explainedBy.length) console.log(`${item.case}: values the engine entries ${r.explainedBy.join(', ')} declare for this model differ, as they register`);
    expect(r.same, r.report).toBe(true);
  }, 600_000);
}
