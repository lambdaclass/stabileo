/** A client that shows apps gets the figures within a time and size budget; one that does not say so gets a compact view, never megabytes of drawings. */
import { describe, it, expect } from 'vitest';
import './helpers';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { makeServer, UI_EXTENSION } from '../server-core';

async function connect(apps: boolean) {
  const server = makeServer({ resources: () => [], prompts: () => [] });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b);
  const client = new Client({ name: 'test', version: '0' }, { capabilities: apps ? { extensions: { [UI_EXTENSION]: { mimeTypes: ['text/html;profile=mcp-app'] } } } as never : {} });
  await client.connect(a);
  const call = async (name: string, args: Record<string, unknown>) => {
    const r = await client.callTool({ name, arguments: args }) as { isError?: boolean; content: Array<{ text: string }>; structuredContent?: { view?: { scopes?: Array<{ figures: Record<string, string>; curves: number[][] }> } } };
    if (r.isError) throw new Error(r.content[0]!.text);
    return r;
  };
  return { client, call };
}

async function shedSolved(call: (name: string, args: Record<string, unknown>) => Promise<{ content: Array<{ text: string }>; structuredContent?: unknown }>) {
  const shed = await call('generate_structure', { kind: 'shed', params: { spanM: 20, bayM: 6, frames: 5, clearHeightM: 7 } });
  const roles = JSON.parse(shed.content[0]!.text).roles;
  await call('edit_model', { add_load_cases: [{ name: 'Live', type: 'L' }], add_member_loads: [{ section: String(roles.purlin.section), qz: -0.9, case: 'D' }, { section: String(roles.purlin.section), qz: -1.5, case: 'Live' }] });
  await call('set_combinations', { combinations: [{ name: '1.2D + 1.6L', factors: { D: 1.2, Live: 1.6 } }, { name: 'D + L', factors: { D: 1, Live: 1 } }] });
  return call('solve', {});
}

const size = (v: unknown) => JSON.stringify(v ?? null).length;

describe('the view a client gets', () => {
  it('more figures and every result\'s 3D curves for a client that shows apps, and a compact view for one that does not say so', async () => {
    const full = await connect(true);
    const compact = await connect(false);
    const a = await shedSolved(full.call);
    const b = await shedSolved(compact.call);
    const fa = a.structuredContent as { view: { scopes: Array<{ figures: Record<string, string> }> } };
    const fb = b.structuredContent as { view: { scopes: Array<{ figures: Record<string, string> }> } };
    const count = (v: { scopes: Array<{ figures: Record<string, string> }> }) => v.scopes.reduce((n, s) => n + Object.keys(s.figures).length, 0);
    expect(Object.keys(fa.view.scopes[0]!.figures)).toContain('moment');
    expect(Object.keys(fb.view.scopes[0]!.figures)).toContain('moment');
    expect(count(fa.view)).toBeGreaterThan(count(fb.view));
    expect(size(fb.view)).toBeLessThan(size(fa.view));
    expect(size(fb.view)).toBeLessThan(300_000);
    expect(fa.view.scopes.filter((s) => (s as unknown as { kind: string }).kind !== 'envelope').every((s) => (s as unknown as { curves: number[][] }).curves.length > 0)).toBe(true);
    expect((fa.view.scopes[0] as unknown as { kind: string }).kind).toBe('envelope');
    expect(a.content[0]!.text).toBe(b.content[0]!.text);
    await full.client.close();
    await compact.client.close();
  }, 120_000);
});
