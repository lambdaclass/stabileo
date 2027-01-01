/** Drawing data never reaches what a model may read: an app gets it in _meta or through view_data, any other client gets none. */
import { describe, it, expect } from 'vitest';
import './helpers';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { makeServer, UI_EXTENSION } from '../server-core';
import { VIEW_META, VIEW_TOOL } from '../view-store';

type Answer = { isError?: boolean; content: Array<{ text: string }>; structuredContent?: Record<string, any>; _meta?: Record<string, any> };

async function connect(apps: boolean) {
  const server = makeServer({ resources: () => [], prompts: () => [] });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b);
  const client = new Client({ name: 'test', version: '0' }, { capabilities: apps ? { extensions: { [UI_EXTENSION]: { mimeTypes: ['text/html;profile=mcp-app'] } } } as never : {} });
  await client.connect(a);
  const call = async (name: string, args: Record<string, unknown>) => {
    const r = await client.callTool({ name, arguments: args }) as Answer;
    if (r.isError) throw new Error(r.content[0]!.text);
    return r;
  };
  return { client, call };
}

async function shedSolved(call: (name: string, args: Record<string, unknown>) => Promise<Answer>) {
  const shed = await call('generate_structure', { kind: 'shed', params: { spanM: 20, bayM: 6, frames: 5, clearHeightM: 7 } });
  const roles = JSON.parse(shed.content[0]!.text).roles;
  await call('edit_model', { add_load_cases: [{ name: 'Live', type: 'L' }], add_member_loads: [{ section: String(roles.purlin.section), qz: -0.9, case: 'D' }, { section: String(roles.purlin.section), qz: -1.5, case: 'Live' }] });
  await call('set_combinations', { combinations: [{ name: '1.2D + 1.6L', factors: { D: 1.2, Live: 1.6 } }, { name: 'D + L', factors: { D: 1, Live: 1 } }] });
  return call('solve', {});
}

describe('the drawing of a result', () => {
  it('travels in _meta for an app, can be fetched whole by its id, and is absent for a client that shows no apps', async () => {
    const app = await connect(true);
    const plain = await connect(false);
    const a = await shedSolved(app.call);
    const b = await shedSolved(plain.call);

    const view = a._meta![VIEW_META];
    expect(Object.keys(view.scopes[0].figures)).toContain('moment');
    expect(view.scopes[0].kind).toBe('envelope');
    expect(view.scopes.filter((s: any) => s.kind !== 'envelope').every((s: any) => s.curves.length > 0)).toBe(true);
    expect(a.structuredContent!.view).toBeUndefined();
    const { view_id, ...data } = a.structuredContent!;
    expect(data).toEqual(JSON.parse(a.content[0]!.text));

    expect(b.structuredContent).toBeUndefined();
    expect(b._meta?.[VIEW_META]).toBeUndefined();
    expect(b.content[0]!.text).toBe(a.content[0]!.text);

    let text = '';
    for (let offset: number | undefined = 0; offset !== undefined;) {
      const part: Record<string, any> = (await app.call(VIEW_TOOL, { view: view_id, offset })).structuredContent!;
      text += part.data;
      offset = part.next_offset;
    }
    expect(JSON.parse(text)).toEqual(JSON.parse(JSON.stringify(view)));

    const listed = async (c: Client) => (await c.listTools()).tools;
    const own = (await listed(app.client)).find((t) => t.name === VIEW_TOOL)!;
    expect((own._meta as any).ui.visibility).toEqual(['app']);
    expect((await listed(plain.client)).some((t) => t.name === VIEW_TOOL)).toBe(false);
    for (const t of await listed(app.client)) {
      expect(t.annotations?.title, t.name).toBeTruthy();
      for (const h of ['readOnlyHint', 'destructiveHint', 'openWorldHint'] as const) expect(typeof t.annotations?.[h], `${t.name} ${h}`).toBe('boolean');
    }
    await app.client.close();
    await plain.client.close();
  }, 120_000);
});
