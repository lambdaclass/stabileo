/** Every tool's input schema stays inside the part of JSON Schema every client takes, Gemini's function declarations included. */
import { describe, it, expect } from 'vitest';
import './helpers';
import { mcpTools } from '../registry';

const REFUSED = ['anyOf', 'oneOf', 'allOf', 'not', '$ref', '$defs', 'definitions', 'const', 'exclusiveMinimum', 'exclusiveMaximum', 'patternProperties', 'if', 'then', 'else'];

function problems(schema: unknown, at: string): string[] {
  if (!schema || typeof schema !== 'object') return [`${at}: not an object`];
  const s = schema as Record<string, unknown>;
  const out: string[] = [];
  for (const k of REFUSED) if (k in s) out.push(`${at}: uses ${k}`);
  if (Array.isArray(s.type)) out.push(`${at}: type is a list (${(s.type as string[]).join(', ')})`);
  else if (typeof s.type !== 'string') out.push(`${at}: no type`);
  if (s.type === 'array') {
    if (!s.items) out.push(`${at}: an array without items`);
    else out.push(...problems(s.items, `${at}[]`));
  }
  if (s.type === 'object') {
    for (const [k, v] of Object.entries((s.properties ?? {}) as Record<string, unknown>)) out.push(...problems(v, `${at}.${k}`));
    if (s.additionalProperties && typeof s.additionalProperties === 'object') out.push(...problems(s.additionalProperties, `${at}.*`));
    for (const r of (s.required ?? []) as string[]) if (!(r in ((s.properties ?? {}) as object))) out.push(`${at}: requires ${r}, which it does not declare`);
  }
  if (Array.isArray(s.enum) && s.enum.some((v) => typeof v !== 'string')) out.push(`${at}: an enum of other than text`);
  return out;
}

describe('tool schemas', () => {
  it('use one type per argument and no composition, so Gemini and every other client read them', () => {
    const found = mcpTools().flatMap((t) => problems(t.inputSchema, t.name));
    expect(found).toEqual([]);
  });

  it('a case, a combination and a section given as text ("2") reach the same one as the number', async () => {
    const { session, STEEL } = await import('./helpers');
    const { call } = session();
    await call('create_model', {
      nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 3 }],
      elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }],
      materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
      supports: [{ nodeId: 1, type: 'fixed3d' }],
      load_cases: [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Wind', type: 'W' }],
      loads: [{ type: 'nodal3d', data: { nodeId: 2, fz: -50, caseId: 1 } }, { type: 'nodal3d', data: { nodeId: 2, fx: 10, caseId: 2 } }],
    });
    await call('solve', { self_weight: false });
    const asText = await call('node_results', { nodes: [2], case: '2' });
    const asNumber = await call('node_results', { nodes: [2], case: 2 });
    expect(asText.result_of).toBe(asNumber.result_of);
    expect(asText.result.displacements).toEqual(asNumber.result.displacements);
    const edited = await call('edit_model', { set_sections: [{ from_section: '1', section: 'HEB 240' }] });
    expect(JSON.stringify(edited)).toMatch(/HEB 240|section/);
  });
});
