import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkRows, ideaCheckReport } from '../connect/idea-checks';

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, '../../../../../connect/fixtures/idea-checks.json'), 'utf8'));

describe('IDEA StatiCa checks, as Stabileo Connect sends them', () => {
  it('reads the report the C# classes write', () => {
    const r = ideaCheckReport(fixture)!;
    expect(r.project).toBe('Portal');
    expect(r.connections.map((c) => [c.name, c.node, c.passed])).toEqual([['Node 2', '2', true], ['Node 3', '3', false], ['Node 1', '1', false]]);
  });

  it('puts failing connections first, each with the check that governs it, and counts them', () => {
    const s = checkRows(ideaCheckReport(fixture)!, new Set([2, 3]));
    expect([s.ok, s.fail, s.none]).toEqual([1, 1, 1]);
    expect(s.rows.map((r) => [r.name, r.status, r.node])).toEqual([['Node 3', 'fail', 3], ['Node 1', 'none', null], ['Node 2', 'ok', 2]]);
    expect(s.rows[0]!.governing).toMatchObject({ name: 'Bolts', value: 112.4, passed: false });
    expect(s.rows[2]!.governing).toMatchObject({ name: 'Welds', value: 87.5 });
    expect(s.rows[1]!.problem).toBe('notCalculated');
  });

  it('leaves out malformed entries and refuses what is not a report', () => {
    const bad = { ...fixture, connections: [...fixture.connections, null, 7, { name: 'X', checks: [null, { value: 3 }, { name: 'Welds', value: 'a', passed: true }] }] };
    const r = ideaCheckReport(bad)!;
    expect(r.connections).toHaveLength(4);
    expect(r.connections[3]!.checks).toEqual([{ name: 'Welds', value: NaN, passed: true, skipped: false, message: '' }]);
    expect(checkRows(r, new Set()).rows.find((x) => x.name === 'X')!.status).toBe('fail');
    expect(ideaCheckReport({ schema: 'stabileo.revit' })).toBeNull();
    expect(ideaCheckReport(null)).toBeNull();
  });
});
