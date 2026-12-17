import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const transport = new StdioClientTransport({ ...(process.env.BUNDLE ? { command: 'node', args: ['mcp/dist/server.js'] } : { command: 'npx', args: ['vite-node', 'mcp/server.ts'] }), cwd: new URL('..', import.meta.url).pathname, stderr: 'ignore' });
const client = new Client({ name: 'smoke', version: '0' });
const t0 = Date.now();
await client.connect(transport);
console.log('connected in', Date.now() - t0, 'ms;', client.getInstructions()?.slice(0, 80));
const { tools } = await client.listTools();
console.log('tools:', tools.map((t) => t.name).join(', '));
const call = async (name, args = {}) => {
  const s = Date.now();
  const r = await client.callTool({ name, arguments: args });
  const text = r.content[0].text;
  console.log(`\n## ${name} (${Date.now() - s} ms)${r.isError ? ' ERROR' : ''}\n${text.length > 1500 ? text.slice(0, 1500) + ' …' : text}`);
  return r.isError ? null : JSON.parse(text);
};
await call('solve');
await call('create_footbridge', { span_m: 20, width_m: 2.5 });
await call('set_combinations', { combinations: [{ name: '1.2D + 1.6L', factors: { D: 1.2, L: 1.6 } }, { name: '1.4D', factors: { D: 1.4 } }] });
const solved = await call('solve');
await call('member_results', { members: [1, 2], combination: solved?.combinations?.[0]?.id });
await call('modal', { modes: 3 });
await call('buckling', { modes: 2 });
await call('pdelta');
await call('review_model');
await call('find_sections', { query: 'IPE 2', limit: 3 });
await call('open_in_stabileo');
await client.close();
