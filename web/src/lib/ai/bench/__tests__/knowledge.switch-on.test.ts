import { describe, expect, it } from 'vitest';
import '../../../store/index';
import { runRecorded } from '../runner';

describe('the bench scores answers made with the knowledge tools', () => {
  it('a brief is scored on the option the accumulated knowledge drafts, and a system spec on what it places', async () => {
    const brief = await runRecorded({ id: 'truss', variant: 'knowledge', mode: 'pro', calls: [{ name: 'knowledge_brief', input: { kind: 'shed', span_m: 18, length_m: 30, interpretation: '' } }] }, { solve: false });
    expect(brief.errors).toEqual([]);
    expect(brief.score!.metrics.members).toBeGreaterThan(50);
    const system = await runRecorded({ id: 'sys', variant: 'knowledge', mode: 'pro', calls: [{ name: 'create_system', input: { id: 'p', grid: { x: [{ name: 'A', at: 0 }, { name: 'B', at: 12 }], y: [{ name: '1', at: 0 }, { name: '2', at: 18 }] }, levels: [{ name: 'base', z: 0 }], systems: [{ id: 'S', kind: 'shed', x: ['A', 'B'], y: ['1', '2'], params: { bay_m: 6 } }], interpretation: '' } }] }, { solve: false });
    expect(system.errors).toEqual([]);
    expect(system.score!.parts.completeness.findings).toEqual([]);
  }, 120_000);
});
