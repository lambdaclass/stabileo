// Drives the bundled server with an MCP client, renders its results in the viewer inside a host
// page that speaks the MCP Apps protocol (as Claude or ChatGPT do), checks the exchange and takes
// screenshots. With --check, fails unless every tab drew what it should (a figure, the 3D view, the
// chart). Usage: node mcp/viewer/harness.mjs [--check] [outDir]; STABILEO_SERVER names the server to
// start (an installed supervisor.mjs or server.js), the built package by default.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { chromium } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const web = fileURLToPath(new URL('../..', import.meta.url));
const check = process.argv.includes('--check');
const out = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? `${web}/mcp/dist/screens`;
const server = process.env.STABILEO_SERVER ?? `${web}/mcp/dist/package/server.js`;
mkdirSync(out, { recursive: true });
const client = new Client({ name: 'harness', version: '0' }, { capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } } });
await client.connect(new StdioClientTransport({ command: 'node', args: [server], cwd: dirname(server), stderr: 'ignore', env: { ...process.env, STABILEO_MCP_DIR: `${out}/files` } }));
const { tools } = await client.listTools();
const withUi = tools.filter((t) => t._meta?.ui?.resourceUri);
const resource = await client.readResource({ uri: withUi[0]._meta.ui.resourceUri });
const html = resource.contents[0].text;
if (resource.contents[0].mimeType !== 'text/html;profile=mcp-app') throw new Error('viewer mime type');
const call = async (name, args) => { const r = await client.callTool({ name, arguments: args }); if (r.isError) throw new Error(`${name}: ${r.content[0].text}`); return r; };

const results = {};
const shed = await call('generate_structure', { kind: 'shed', params: { spanM: 20, bayM: 6, frames: 5, clearHeightM: 7, columnKind: 'solid' }, profiles: { chord: 'IPE 200', column: 'HEB 240', diagonal: 'L 70x70x7', post: 'L 70x70x7', purlin: 'UPN 140' } });
results.shed = shed;
const roles = JSON.parse(shed.content[0].text).roles;
await call('edit_model', { add_load_cases: [{ name: 'Live', type: 'L' }], add_member_loads: [{ section: roles.purlin.section, qz: -0.9, case: 'D' }, { section: roles.purlin.section, qz: -1.5, case: 'Live' }] });
await call('set_combinations', { combinations: [{ name: '1.2D + 1.6L', factors: { D: 1.2, Live: 1.6 } }] });
results.solve = await call('solve', {});
results.buckling = await call('buckling', { combination: '1.2D + 1.6L', modes: 3 });
await call('generate_structure', { kind: 'truss', params: { kind: 'parallelChord', spanM: 24, depthM: 2.4, riseM: 0, panelsPerHalf: 6 } });
results.modal = await call('modal', { modes: 4 });
results.sweep = await call('parametric_sweep', { kind: 'truss', params: { kind: 'parallelChord', spanM: 24, riseM: 0, panelsPerHalf: 6 }, vary: { param: 'depthM', values: [1.2, 1.6, 2.0, 2.4, 2.8] }, loads: { add_member_loads: [{ section: 2, qz: -4, case: 'D' }] }, combinations: [{ name: '1.4D', factors: { D: 1.4 } }], analyses: ['static', 'modal'] });
await call('create_model', {
  nodes: [[0, 0, 0], [6, 0, 0], [6, 5, 0], [0, 5, 0], [0, 0, 3], [6, 0, 3], [6, 5, 3], [0, 5, 3]].map(([x, y, z], i) => ({ id: i + 1, x, y, z })),
  materials: [{ id: 1, name: 'C30', e: 30000, nu: 0.2, rho: 25 }], sections: [{ id: 1, name: 'C', shape: 'rectangle', b: 0.3, h: 0.4 }],
  elements: [[1, 5], [2, 6], [3, 7], [4, 8], [5, 6], [6, 7], [7, 8], [8, 5]].map(([nodeI, nodeJ], i) => ({ id: i + 1, type: 'frame', nodeI, nodeJ, sectionId: 1, materialId: 1 })),
  supports: [1, 2, 3, 4].map((nodeId) => ({ nodeId, type: 'fixed3d' })),
  plates: [{ nodes: [5, 6, 7, 8], thickness_m: 0.16, mesh_m: 0.4 }], plate_loads: [{ q: 5, case: 'D' }],
});
results.slab = await call('solve', {});
results.link = await call('open_in_stabileo', {});
const withoutMeta = (r) => { const { _meta, ...rest } = r; return rest; };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 560 }, deviceScaleFactor: 2 });
const log = [];
await page.exposeFunction('report', (m) => log.push(m));
await page.exposeFunction('callServer', (p) => client.callTool(p));
await page.setContent(`<!DOCTYPE html><html><body style="margin:0;background:#f4f4f5;font:13px system-ui">
<iframe id="v" style="width:860px;height:480px;border:1px solid #ddd;border-radius:10px;margin:20px;background:#fff"></iframe>
<script>
  const frame = document.getElementById('v');
  window.addEventListener('message', (e) => {
    const m = e.data; if (!m || m.jsonrpc !== '2.0') return;
    window.report(JSON.stringify({ method: m.method, params: m.params }));
    if (m.method === 'ui/initialize') frame.contentWindow.postMessage({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: '2026-01-26', hostInfo: { name: 'harness', version: '0' }, hostCapabilities: { openLinks: {}, serverTools: {} }, hostContext: { theme: window.theme || 'light', locale: 'es-AR', displayMode: 'inline', containerDimensions: { maxHeight: 480 } } } }, '*');
    else if (m.method === 'tools/call') window.callServer(m.params).then((r) => frame.contentWindow.postMessage({ jsonrpc: '2.0', id: m.id, result: r }, '*'));
    else if (m.id !== undefined) frame.contentWindow.postMessage({ jsonrpc: '2.0', id: m.id, result: {} }, '*');
    if (m.method === 'ui/notifications/initialized') window.initialized = true;
    if (m.method === 'ui/notifications/size-changed') frame.style.height = Math.min(480, m.params.height) + 'px';
  });
  window.sendResult = (r) => frame.contentWindow.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: r }, '*');
</script></body></html>`);
const failures = [];
const drew = async (name, want) => {
  const f = page.frames().find((x) => x !== page.mainFrame());
  const got = await f.evaluate((w) => {
    const visible = (el) => !!el && !el.hidden && el.getBoundingClientRect().width > 0;
    if (w === 'figure') { const box = document.getElementById('fig'); const svg = box.querySelector('svg'); return visible(box) && box.querySelectorAll('svg path').length > 3 && svg.getBoundingClientRect().bottom <= window.innerHeight; }
    if (w === 'chart') { const box = document.getElementById('chart'); return visible(box) && !!box.querySelector('svg polyline'); }
    const c = document.querySelector('#scene canvas'); return visible(document.getElementById('scene')) && !!c && c.width > 100 && c.toDataURL().length > 4000;
  }, want);
  if (!got) failures.push(`${name}: no ${want} drawn, or not whole in the frame`);
};
const show = async (name, result, setup, want) => {
  await page.evaluate((h) => { document.getElementById('v').srcdoc = h; window.initialized = false; }, html);
  await page.waitForFunction(() => window.initialized === true, null, { timeout: 10000 });
  await page.evaluate((r) => window.sendResult(r), result);
  const f = page.frameLocator('#v');
  if (setup) await setup(f);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/${name}.png` });
  if (want) await drew(name, want);
};
await show('shed-axial', results.solve, async (f) => { await f.locator('[data-tab=axial]').click(); }, 'figure');
await show('shed-moment', results.solve, async (f) => { await f.locator('[data-tab=moment]').click(); }, 'figure');
await show('shed-reactions', results.solve, async (f) => { await f.locator('#scope').selectOption({ index: 1 }); await f.locator('[data-tab=reactions]').click(); }, 'figure');
await show('shed-deformed', results.solve, async (f) => { await f.locator('#scope').selectOption({ index: 1 }); await f.locator('[data-tab=deformed]').click(); }, 'figure');
await show('shed-3d', results.solve, async (f) => { await f.locator('#scope').selectOption({ index: 1 }); await f.locator('[data-tab=space]').click(); await f.locator('#scale').fill('2'); }, 'canvas');
await show('shed-buckling', results.buckling, async () => {}, 'figure');
await show('shed-buckling-3d', results.buckling, async (f) => { await f.locator('[data-tab=space]').click(); await f.locator('#animate').uncheck(); }, 'canvas');
await show('truss-mode', results.modal, async () => {}, 'figure');
await show('sweep', results.sweep, async () => {}, 'chart');
await show('slab-map', results.slab, async () => {}, 'figure');
await show('slab-3d', results.slab, async (f) => { await f.locator('[data-tab=space]').click(); }, 'canvas');
await show('open-link', results.link, async () => {}, 'figure');
await show('truss-ids', results.modal, async (f) => { await f.locator('[data-tab=space]').click(); await f.locator('#animate').uncheck(); await f.locator('#modeSel').selectOption('0'); await f.locator('#ids').check(); });

await show('shed-member', results.solve, async (f) => {
  await f.locator('[data-tab=space]').click();
  const box = await f.locator('#scene canvas').boundingBox();
  for (let k = 0; k < 600 && !(await f.locator('#ask').isVisible()); k++) await page.mouse.click(box.x + box.width * (0.2 + 0.6 * ((k * 37) % 100) / 100), box.y + box.height * (0.15 + 0.7 * ((k * 53) % 100) / 100));
  if (await f.locator('#ask').isVisible()) await f.locator('#ask').click();
});
await show('shed-moment-host-drops-meta', withoutMeta(results.solve), async (f) => { await f.locator('[data-tab=moment]').click(); }, 'figure');
await browser.close();
await client.close();
const methods = log.map((l) => JSON.parse(l).method);
const init = log.map((l) => JSON.parse(l)).find((m) => m.method === 'ui/initialize');
if (!init?.params?.appInfo?.name || !init.params.appCapabilities || !init.params.protocolVersion) failures.push('ui/initialize lacks what the specification asks of a view');
for (const [k, r] of Object.entries(results)) if (r.structuredContent?.view || JSON.stringify(r.structuredContent ?? {}).length > 60_000) failures.push(`${k}: drawing data in what a model may read`);
const asked = log.map((l) => JSON.parse(l)).find((m) => m.method === 'ui/message');
console.log(JSON.stringify({ tools: tools.length, ui_tools: withUi.length, html_kb: Math.round(html.length / 1024), methods: [...new Set(methods)], asked: asked?.params?.content?.[0]?.text ?? null, screenshots: out }, null, 1));
if (asked && !Array.isArray(asked.params.content)) failures.push('ui/message content must be a list of blocks');
if (failures.length) { console.error(`viewer check failed:\n${failures.join('\n')}`); if (check) process.exit(1); }
else if (check) console.error('viewer check: every tab drew what it should');
