import { describe, expect, it } from 'vitest';
import { DIGEST_BYTES, IDS_PER_FINDING, capLines, findingLine, resultsDigest } from '../feedback';
import { runReadTool, readToolDefinitions, readToolsOffered, FAILED_CHECKS_TOOL, RESULTS_SUMMARY_TOOL } from '../capabilities/read-tools';

describe('a finding for the AI', () => {
  it('carries the ids of its members and nodes, sorted and without repeats', () => {
    expect(findingLine({ text: 'IPE 200 fails: 1.34', elementIds: [9, 4, 4, 7] })).toBe('IPE 200 fails: 1.34 [members 4, 7, 9]');
    expect(findingLine({ text: 'Uplift', nodeIds: [3], count: 2 })).toBe('Uplift (×2) [nodes 3]');
    expect(findingLine({ text: 'Clean' })).toBe('Clean');
  });

  it('lists a few ids and counts the rest', () => {
    const ids = Array.from({ length: IDS_PER_FINDING + 5 }, (_, i) => i + 1);
    expect(findingLine({ text: 'x', elementIds: ids })).toBe(`x [members ${ids.slice(0, IDS_PER_FINDING).join(', ')} and 5 more]`);
  });
});

describe('the solved model in numbers', () => {
  const input = {
    displacements: [{ nodeId: 1, ux: 0, uz: -0.002 }, { nodeId: 7, ux: 0.003, uy: 0, uz: -0.012 }],
    reactions: [{ nodeId: 1, fx: 2, fy: 0, fz: 50 }, { nodeId: 2, fx: -2, fy: 0, fz: 70 }, { nodeId: 3, fx: 0, fy: 0, fz: -4 }],
    utilization: { ratio: 1.34, name: 'IPE 200', elementIds: [4, 5] },
    deflection: { n: 180, limit: 250, elementId: 4, failing: 2 },
    failing: [{ text: 'IPE 200 does not pass: 1.34', elementIds: [4, 5] }],
    steelKg: 4200, planAreaM2: 300,
  };

  it('gives the largest displacement, reactions with their sum, the worst ratio and deflection, each where it is', () => {
    const d = resultsDigest(input);
    expect(d).toContain('Largest displacement: 12.4 mm at node 7.');
    expect(d).toContain('Reactions: 3 supports, total vertical 116 kN, horizontal (0, 0) kN; largest vertical 70 kN at node 2; uplift at nodes 3.');
    expect(d).toContain('Highest code-check ratio: 1.34 in IPE 200 [members 4, 5].');
    expect(d).toContain('Worst deflection: L/180 against L/250 at member 4; 2 members over the limit.');
    expect(d).toContain('Steel: 4.2 t, 14 kg/m² over 300 m².');
    expect(d).toContain('Not passing or to review:\n- IPE 200 does not pass: 1.34 [members 4, 5]');
  });

  it('stays within its size, counting the lines left out', () => {
    const many = { failing: Array.from({ length: 400 }, (_, i) => ({ text: `Finding number ${i} that does not pass`, elementIds: [i] })) };
    const d = resultsDigest(many);
    expect(new TextEncoder().encode(d).length).toBeLessThanOrEqual(DIGEST_BYTES);
    expect(d).toMatch(/\(\d+ more lines left out\)$/);
    expect(capLines(['a', 'b'], 1000)).toBe('a\nb');
  });

  it('is empty for a model with nothing solved and nothing to fix', () => {
    expect(resultsDigest({})).toBe('');
  });
});

describe('read tools, ready for a loop', () => {
  it('are not offered to the panel, which makes one call per request', () => {
    expect(readToolsOffered(false)).toBe(false);
    expect(readToolDefinitions().map((t) => t.name)).toEqual([RESULTS_SUMMARY_TOOL, FAILED_CHECKS_TOOL]);
  });

  it('answer from the same digest a correction carries', () => {
    expect(runReadTool(RESULTS_SUMMARY_TOOL, { displacements: [{ nodeId: 2, ux: 0, uz: -0.01 }], failing: [{ text: 'f' }] })).toBe('Largest displacement: 10 mm at node 2.');
    expect(runReadTool(FAILED_CHECKS_TOOL, { failing: [{ text: 'f', nodeIds: [1] }] })).toBe('- f [nodes 1]');
    expect(runReadTool(FAILED_CHECKS_TOOL, {})).toBe('Every check that ran passes.');
    expect(runReadTool('edit_model', {})).toBeNull();
  });
});
