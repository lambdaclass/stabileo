// The remote server driven by the protocol's official client, and what connecting costs:
//   node mcp/remote-sdk.mjs <url of /mcp> [connections]
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const url = new URL(process.argv[2]);
const n = Number(process.argv[3] ?? 100);
const headers = process.env.STABILEO_MCP_KEY ? { Authorization: `Bearer ${process.env.STABILEO_MCP_KEY}` } : {};
const connect = async () => {
  const client = new Client({ name: 'stabileo-check', version: '1' }, { capabilities: {} });
  const transport = new StreamableHTTPClientTransport(url, { requestInit: { headers } });
  await client.connect(transport);
  return { client, transport };
};
const { client, transport } = await connect();
const { tools } = await client.listTools();
const { resources } = await client.listResources();
const { prompts } = await client.listPrompts();
const parse = (r) => { if (r.isError) throw new Error(r.content[0].text); return JSON.parse(r.content[0].text); };
const t0 = performance.now();
parse(await client.callTool({ name: 'generate_structure', arguments: { kind: 'shed', params: { spanM: 20, bayM: 6, frames: 6 } } }));
const first = performance.now() - t0;
let progress = 0;
const solved = parse(await client.callTool({ name: 'solve', arguments: {} }));
await client.callTool({ name: 'parametric_sweep', arguments: { kind: 'shed', params: { bayM: 6, frames: 4 }, vary: { param: 'spanM', values: ['16', '18', '20'] } } }, undefined, { onprogress: () => { progress++; } });
const t1 = performance.now();
const many = await Promise.all(Array.from({ length: n }, async () => { const c = await connect(); const t = await c.client.listTools(); await c.transport.terminateSession(); await c.client.close(); return t.tools.length; }));
const listing = performance.now() - t1;
await transport.terminateSession();
await client.close();
console.log(JSON.stringify({ server: client.getServerVersion(), tools: tools.length, resources: resources.length, prompts: prompts.length, first_call_ms: Math.round(first), certified: solved.cases[0].verification?.status, progress, connections: n, all_listed: many.every((x) => x === tools.length), listing_ms: Math.round(listing) }));
if (!progress || !many.every((x) => x === tools.length)) process.exit(1);
