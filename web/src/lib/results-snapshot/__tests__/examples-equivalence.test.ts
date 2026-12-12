import { beforeAll, it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { initSolver } from '../../engine/wasm-solver';
import { capture } from '../capture';
import { CORPUS, type SnapshotCase } from '../corpus';
import { sameAsBefore } from '../equivalence';
import type { Excuse } from '../../../../scripts/results-snapshot/applicability.mjs';
import { parseSnapshot } from '../../../../scripts/results-snapshot/compare.mjs';

interface ExampleProof {
  case: string;
  definition: SnapshotCase;
  fixture: string | URL;
  snapshot: string | URL;
  output?: string;
  excuse?: Excuse;
}

const request = process.env.EXAMPLES_GATE_CAPTURE ?? process.env.EXAMPLES_EQUIVALENCE;
const reference = CORPUS.find(c => c.name === '2d-simply-supported')!;
const cases: ExampleProof[] = request ? JSON.parse(readFileSync(request, 'utf8')) : [{
  case: reference.name, definition: reference,
  fixture: new URL('../../templates/fixtures/simply-supported.json', import.meta.url),
  snapshot: new URL('../../../../results-snapshots/2d-simply-supported.json', import.meta.url),
}];

beforeAll(async () => { await initSolver(); });

it.each(cases)('$case: the example gives its recorded numbers', async item => {
  expect(item.definition.name).toBe(item.case);
  const fixture = JSON.parse(readFileSync(item.fixture, 'utf8'));
  if (item.output) {
    const result = await capture(item.definition, { fixture });
    writeFileSync(item.output, JSON.stringify(result.values));
  } else {
    const before = parseSnapshot(readFileSync(item.snapshot, 'utf8'));
    const result = await sameAsBefore(item.definition, fixture, before, item.excuse);
    expect(result.same, result.report).toBe(true);
  }
}, 600_000);
