// The examples of stabileo.com/mcp: plays each one on the packaged server, prints the numbers the page
// quotes, fails when one is no longer what the page says, and with a folder draws the pictures.
//   node mcp/demos/landing.mjs [folder]
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { chromium } from '@playwright/test';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hostPage } from '../viewer/host.mjs';

const web = fileURLToPath(new URL('../..', import.meta.url));
const out = process.argv[2];
const client = new Client({ name: 'landing', version: '0' }, { capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } } });
await client.connect(new StdioClientTransport({ command: 'node', args: [process.env.STABILEO_SERVER ?? join(web, 'mcp/dist/package/server.js')], stderr: 'ignore', env: { ...process.env, STABILEO_LOCALE: 'en', STABILEO_MCP_DIR: mkdtempSync(join(tmpdir(), 'landing-')) } }));
const raw = {};
const call = async (name, args, keep) => {
  const r = await client.callTool({ name, arguments: args });
  if (r.isError) throw new Error(`${name}: ${r.content[0].text}`);
  if (keep) raw[keep] = r;
  return JSON.parse(r.content[0].text);
};
const STEEL = { id: 1, name: 'S275', e: 210000, nu: 0.3, rho: 78.5, fy: 275 };
const C30 = { id: 1, name: 'C30', e: 30000, nu: 0.2, rho: 25 };
const points = (list) => list.map(([x, y, z], i) => ({ id: i + 1, x, y, z }));
const members = (list, section) => list.map(([nodeI, nodeJ], i) => ({ id: i + 1, type: 'frame', nodeI, nodeJ, sectionId: Array.isArray(section) ? section[i] : section, materialId: 1 }));

async function shed() {
  const made = await call('generate_structure', { kind: 'shed', params: { spanM: 20, bayM: 6, frames: 6, clearHeightM: 7, columnKind: 'solid' }, profiles: { chord: 'IPE 200', column: 'HEB 240', diagonal: 'L 70x70x7', post: 'L 70x70x7', purlin: 'UPN 140' }, name: 'Shed 20 x 30 m' });
  const roof = { sections: [String(made.roles.purlin.section)] };
  await call('edit_model', { add_load_cases: [{ name: 'Live', type: 'L' }], add_area_loads: [{ ...roof, q: 0.3, case: 'D' }, { ...roof, q: 0.5, acts: 'projected', case: 'Live' }] });
  await call('set_combinations', { combinations: [{ name: '1.2D + 1.6L', factors: { D: 1.2, Live: 1.6 } }] });
  const s = await call('solve', {}, 'shed');
  return { members: [made.summary.members, 353], 'steel, t': [made.summary.weight_kg / 1000, 20.7], 'largest axial force, kN': [s.governing_over_all.forces.N_kN.value, -279.7], 'deflection, mm': [s.governing_over_all.largest_vertical.uz_mm, -51.7], certified: [s.combinations[0].verification.status === 'certified' ? 1 : 0, 1] };
}

async function opinion() {
  await call('create_model', {
    name: 'Portal', materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }, { id: 2, name: 'IPE 300' }], nodes: points([[0, 0, 0], [0, 0, 4], [6, 0, 4], [6, 0, 0]]), elements: members([[1, 2], [2, 3], [3, 4]], [1, 2, 1]),
    supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: 4, type: 'fixed3d' }], load_cases: [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Wind', type: 'W' }],
    loads: [{ type: 'distributed3d', data: { elementId: 2, qZI: -15, qZJ: -15, caseId: 1 } }, { type: 'nodal3d', data: { nodeId: 2, fx: 10, caseId: 2 } }],
  });
  await call('set_combinations', { combinations: [{ name: '1.2D + 1.6W', factors: { Dead: 1.2, Wind: 1.6 } }] });
  await call('solve', { self_weight: false }, 'opinion');
  const of = { combination: '1.2D + 1.6W' };
  const { checks } = await call('verify_result', { claims: [
    { quantity: 'reaction', node: 4, component: 'fz', ...of, value: 58.5 },
    { quantity: 'reaction', node: 4, component: 'my', ...of, value: 36.3 },
    { quantity: 'reaction', node: 1, component: 'fz', ...of, value: 52 },
  ] });
  const verdict = (k, expected) => [checks[k].verdict === expected ? 1 : 0, 1];
  return { 'right reaction agrees': verdict(0, 'agrees'), 'base moment has the opposite sign': verdict(1, 'opposite_sign'), 'left reaction disagrees': verdict(2, 'disagrees') };
}

async function depths() {
  const s = await call('parametric_sweep', { kind: 'truss', params: { kind: 'parallelChord', spanM: 24, riseM: 0, panelsPerHalf: 6 }, profiles: { chord: 'HEB 100', post: 'L 70x70x7', diagonal: 'L 80x80x8' }, vary: { param: 'depthM', values: [1.2, 1.6, 2, 2.4, 2.8] }, loads: { add_member_loads: [{ section: 2, qz: -2, case: 'D' }] }, combinations: [{ name: 'Service', factors: { D: 1 } }], analyses: ['static'] }, 'depths');
  const row = (depth) => s.rows.find((x) => x.depthM === depth);
  return { 'deflection at 1.2 m, mm': [row(1.2).results[0].vertical_mm, -60], 'at 1.6 m': [row(1.6).results[0].vertical_mm, -36.1], 'at 2 m': [row(2).results[0].vertical_mm, -25.3], 'steel at 1.6 m, t': [row(1.6).weight_kg / 1000, 1.46], 'steel at 2 m, t': [row(2).weight_kg / 1000, 1.53] };
}

async function slab() {
  await call('create_model', {
    name: 'Slab with a stair opening', materials: [C30], sections: [{ id: 1, name: '30x40', shape: 'rectangle', b: 0.3, h: 0.4 }],
    nodes: points([[0, 0, 0], [6, 0, 0], [6, 5, 0], [0, 5, 0], [0, 0, 3], [6, 0, 3], [6, 5, 3], [0, 5, 3]]), elements: members([[1, 5], [2, 6], [3, 7], [4, 8], [5, 6], [6, 7], [7, 8], [8, 5]], 1), supports: [1, 2, 3, 4].map((nodeId) => ({ nodeId, type: 'fixed3d' })),
    plates: [{ nodes: [5, 6, 7, 8], thickness_m: 0.16, mesh_m: 0.25, openings: [{ corners: points([[4, 1, 3], [5, 1, 3], [5, 3, 3], [4, 3, 3]]).map(({ x, y, z }) => ({ x, y, z })) }] }], plate_loads: [{ q: 5, case: 'D' }],
  });
  const read = async (keep) => {
    const s = await call('solve', {}, keep);
    const p = await call('plate_results', { case: 1, mesh_error: true });
    return { w: s.cases[0].largest_vertical_mm.uz_mm, peak: p.plates[0].extremes.m_uu_kNm_per_m.max.value };
  };
  const coarse = await read();
  await call('edit_plates', { set: [{ plate: 1, mesh_m: 0.125 }] });
  const fine = await read('slab');
  const { line } = await call('plate_results', { plates: [1], case: 1, line: { from: { x: 2, y: 0, z: 3 }, to: { x: 2, y: 5, z: 3 }, quantity: 'm_vv' } });
  return { 'deflection, 25 cm mesh': [coarse.w, -4.8], 'deflection, 12.5 cm mesh': [fine.w, -4.83], 'moment at the corner, 25 cm mesh': [coarse.peak, 16.6], 'moment at the corner, 12.5 cm mesh': [fine.peak, 20], 'midspan moment, away from the opening': [Math.max(...line.values.map((v) => v.value)), 11.4] };
}

let failed = 0;
for (const [name, play] of Object.entries({ shed, opinion, depths, slab })) {
  for (const [what, [got, page]] of Object.entries(await play())) {
    const ok = Math.abs(got - page) <= 0.006 * Math.abs(page);
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${what} ${Number(got.toPrecision(5))} (page: ${page})`);
  }
}

if (out) {
  mkdirSync(out, { recursive: true });
  const { tools } = await client.listTools();
  const html = (await client.readResource({ uri: tools.find((t) => t._meta?.ui?.resourceUri)._meta.ui.resourceUri })).contents[0].text;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 620 }, deviceScaleFactor: 3 });
  await page.exposeFunction('report', () => {});
  await page.exposeFunction('callServer', (p) => client.callTool(p));
  await page.setContent(hostPage('en'));
  await page.locator('#v').evaluate((v) => { v.style.width = '560px'; v.style.border = '0'; v.style.borderRadius = '0'; });
  const f = page.frameLocator('#v');
  const tab = (name) => f.locator(`[data-tab=${name}]`).click();
  const combination = async () => f.locator('#scope').selectOption(await f.locator('#scope option', { hasText: '1.2D' }).first().getAttribute('value'));
  for (const [name, set] of Object.entries({ shed: async () => { await combination(); await tab('axial'); }, opinion: async () => { await combination(); await tab('moment'); }, slab: async () => {} })) {
    await page.evaluate((h) => { document.getElementById('v').srcdoc = h; window.initialized = false; }, html);
    await page.waitForFunction(() => window.initialized === true, null, { timeout: 10_000 });
    await page.evaluate((r) => window.sendResult(r), raw[name]);
    await set();
    await page.waitForTimeout(900);
    await page.locator('#v').screenshot({ path: join(out, `mcp-${name}.png`) });
  }
  await browser.close();
}
await client.close();
if (failed) { console.error(`${failed} number(s) of the page are no longer what the server answers`); process.exit(1); }
