// Drives the bundled server with an MCP client, renders its results in the viewer inside a host
// page that speaks the MCP Apps protocol (as Claude or ChatGPT do), checks the exchange and takes
// screenshots. Usage: node mcp/viewer/harness.mjs [outDir]
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { chromium } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../..', import.meta.url));
const out = process.argv[2] ?? `${web}/mcp/dist/screens`;
mkdirSync(out, { recursive: true });
const client = new Client({ name: 'harness', version: '0' }, { capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } } });
await client.connect(new StdioClientTransport({ command: 'node', args: ['mcp/dist/package/server.js'], cwd: web, stderr: 'ignore', env: { ...process.env, STABILEO_MCP_DIR: `${out}/files` } }));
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
results.link = await call('open_in_stabileo', {});
await client.close();

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 560 }, deviceScaleFactor: 2 });
const log = [];
await page.exposeFunction('report', (m) => log.push(m));
await page.setContent(`<!DOCTYPE html><html><body style="margin:0;background:#f4f4f5;font:13px system-ui">
<iframe id="v" style="width:860px;height:480px;border:1px solid #ddd;border-radius:10px;margin:20px;background:#fff"></iframe>
<script>
  const frame = document.getElementById('v');
  window.addEventListener('message', (e) => {
    const m = e.data; if (!m || m.jsonrpc !== '2.0') return;
    window.report(JSON.stringify({ method: m.method, params: m.params }));
    if (m.method === 'ui/initialize') frame.contentWindow.postMessage({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: '2026-01-26', hostInfo: { name: 'harness', version: '0' }, hostCapabilities: { openLinks: {} }, hostContext: { theme: window.theme || 'light', locale: 'es-AR', displayMode: 'inline', containerDimensions: { maxHeight: 600 } } } }, '*');
    else if (m.id !== undefined) frame.contentWindow.postMessage({ jsonrpc: '2.0', id: m.id, result: {} }, '*');
    if (m.method === 'ui/notifications/initialized') window.initialized = true;
  });
  window.sendResult = (r) => frame.contentWindow.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: r }, '*');
</script></body></html>`);
const show = async (name, result, setup) => {
  await page.evaluate((h) => { document.getElementById('v').srcdoc = h; window.initialized = false; }, html);
  await page.waitForFunction(() => window.initialized === true, null, { timeout: 10000 });
  await page.evaluate((r) => window.sendResult(r), result);
  const f = page.frameLocator('#v');
  if (setup) await setup(f);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/${name}.png` });
};
await show('shed-axial', results.solve, async (f) => { await f.locator('[data-tab=axial]').click(); });
await show('shed-moment', results.solve, async (f) => { await f.locator('[data-tab=moment]').click(); });
await show('shed-reactions', results.solve, async (f) => { await f.locator('[data-tab=reactions]').click(); });
await show('shed-deformed', results.solve, async (f) => { await f.locator('[data-tab=deformed]').click(); });
await show('shed-3d', results.solve, async (f) => { await f.locator('[data-tab=space]').click(); await f.locator('#scale').fill('2'); });
await show('shed-buckling', results.buckling, async () => {});
await show('shed-buckling-3d', results.buckling, async (f) => { await f.locator('[data-tab=space]').click(); await f.locator('#animate').uncheck(); });
await show('truss-mode', results.modal, async () => {});
await show('sweep', results.sweep, async () => {});
await show('open-link', results.link, async () => {});
await show('truss-ids', results.modal, async (f) => { await f.locator('[data-tab=space]').click(); await f.locator('#animate').uncheck(); await f.locator('#modeSel').selectOption('0'); await f.locator('#ids').check(); });

await show('shed-member', results.solve, async (f) => {
  await f.locator('[data-tab=space]').click();
  const box = await f.locator('#scene canvas').boundingBox();
  for (let k = 0; k < 600 && !(await f.locator('#ask').isVisible()); k++) await page.mouse.click(box.x + box.width * (0.2 + 0.6 * ((k * 37) % 100) / 100), box.y + box.height * (0.15 + 0.7 * ((k * 53) % 100) / 100));
  if (await f.locator('#ask').isVisible()) await f.locator('#ask').click();
});
await browser.close();
const methods = log.map((l) => JSON.parse(l).method);
const asked = log.map((l) => JSON.parse(l)).find((m) => m.method === 'ui/message');
console.log(JSON.stringify({ tools: tools.length, ui_tools: withUi.length, html_kb: Math.round(html.length / 1024), methods: [...new Set(methods)], asked: asked?.params?.content?.text ?? null, screenshots: out }, null, 1));
