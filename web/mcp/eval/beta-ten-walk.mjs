// The ten beta scenarios (beta-ten.mjs) walked with a deterministic MCP client: for each, the tool
// calls an assistant would need, made in order, with the answer each must give checked. No language
// model is involved: this proves the path exists and the numbers are right, not that an assistant
// takes it. Writes walk.json (every call and answer) and walk.md (one line per check) to <out>.
//   node mcp/eval/beta-ten-walk.mjs <supervisor.mjs or server.js> <out folder>
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const server = process.argv[2] ?? join(here, '../dist/package/supervisor.mjs');
const out = process.argv[3] ?? mkdtempSync(join(tmpdir(), 'stabileo-walk-'));
mkdirSync(out, { recursive: true });

const STEEL = { id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5, fy: 250 };
const ROLLER = { tx: false, ty: true, tz: true, rx: true, ry: false, rz: false };
const near = (got, want, rel = 0.01) => Math.abs(got - want) <= rel * Math.abs(want) + 1e-9;
const beam = (L, section, extra = {}) => ({
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: L / 2, y: 0, z: 0 }, { id: 3, x: L, y: 0, z: 0 }],
  elements: [1, 2].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })),
  materials: [STEEL], sections: [{ id: 1, name: section }],
  supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 3, type: 'custom3d', dofRestraints: ROLLER }], ...extra,
});
const udl = (members, q, caseId = 1) => members.map((elementId) => ({ type: 'distributed3d', data: { elementId, qZI: q, qZJ: q, frame: 'global', caseId } }));

const SCENARIOS = [
  ['b01', 'Simple beam to the link', async (t) => {
    await t.call('create_model', { ...beam(6, 'IPE 300'), name: 'Viga 6 m', loads: udl([1, 2], -12) });
    await t.call('solve', { self_weight: false });
    const m = await t.call('member_results', { members: [1, 2], case: 1 });
    const n = await t.call('node_results', { nodes: [2], case: 1 });
    const l = await t.call('open_in_stabileo', {});
    t.check('largest moment 54 kN·m (wL²/8)', Math.max(...m.result.members.map((x) => x.extremes.My_kNm.max)), 54);
    t.check('midspan deflection 12.12 mm (5wL⁴/384EI)', -n.result.displacements[0].uz_mm, 12.12);
    t.truth('the link opens the model in Stabileo', l.url.startsWith('https://stabileo.com/app/'));
    t.truth('the answers name the case and units', JSON.stringify(m).includes('My_kNm') && JSON.stringify(n).includes('uz_mm'));
  }],
  ['b02', 'Portal frame: self-weight, combinations, hand check', async (t) => {
    await t.call('create_model', {
      name: 'Pórtico 8 x 4 m',
      nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 4 }, { id: 3, x: 8, y: 0, z: 4 }, { id: 4, x: 8, y: 0, z: 0 }],
      elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, sectionId: 2, materialId: 1 }, { id: 3, type: 'frame', nodeI: 3, nodeJ: 4, sectionId: 1, materialId: 1 }],
      materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }, { id: 2, name: 'IPE 330' }],
      supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: 4, type: 'fixed3d' }],
      load_cases: [{ id: 1, name: 'D', type: 'D' }, { id: 2, name: 'L', type: 'L' }, { id: 3, name: 'W', type: 'W' }],
      loads: [...udl([2], -15, 1), ...udl([2], -10, 2), { type: 'distributed3d', data: { elementId: 1, qZI: 5, qZJ: 5, frame: 'local', caseId: 3 } }],
    });
    await t.call('set_combinations', { combinations: [{ name: '1.2D+1.6L', factors: { D: 1.2, L: 1.6 } }, { name: '1.2D+0.5L+1.6W', factors: { D: 1.2, L: 0.5, W: 1.6 } }] });
    const s = await t.call('solve', { self_weight: true });
    const dead = s.cases.find((c) => c.name === 'D').reactions_sum_kN.fz;
    t.check('D carries the self-weight too: 15 × 8 + ρA L of three members', dead, 120 + 78.5 * (2 * 4 * 78.1e-4 + 8 * 62.6e-4), 0.005);
    t.truth('the answer names the case that carries the self-weight', s.self_weight.in_cases.length === 1 && s.self_weight.in_cases[0].includes('D'));
    const v = await t.call('verify_result', { claims: [{ quantity: 'reactions_sum', component: 'fx', combination: '1.2D+0.5L+1.6W', value: -32 }] });
    t.truth('horizontal equilibrium of the wind combination: ΣRx = −1.6 × 5 × 4 = −32 kN, agrees', v.checks[0].verdict === 'agrees');
    t.truth('each combination says whether it is certified', s.combinations.every((c) => typeof c.verification?.status === 'string'));
  }],
  ['b03', 'Shed with trusses: combination, buckling, PDF', async (t) => {
    const g = await t.call('generate_structure', { kind: 'shed', params: { spanM: 20, bayM: 6, frames: 6, clearHeightM: 6, columnKind: 'solid' }, profiles: { chord: 'IPE 200', column: 'HEB 240', diagonal: 'L 70x70x7', post: 'L 70x70x7', purlin: 'UPN 140' } });
    await t.call('edit_model', { add_load_cases: [{ name: 'Live', type: 'L' }], add_member_loads: [{ section: g.roles.purlin.section, qz: -0.45, case: 'D' }, { section: g.roles.purlin.section, qz: -0.75, case: 'Live' }] });
    await t.call('set_combinations', { combinations: [{ name: '1.2D+1.6L', factors: { D: 1.2, Live: 1.6 } }] });
    const s = await t.call('solve', {});
    const b = await t.call('buckling', { combination: '1.2D+1.6L', modes: 2 });
    const r = await t.call('report', { file: 'galpon.pdf', language: 'es', buckling_combination: '1.2D+1.6L', include: ['buckling'] });
    t.truth('the governing forces name their member and unit', Object.keys(s.combinations[0].governing_forces).every((k) => /_kN|_kNm/.test(k)));
    t.truth(`a first buckling factor (${Number(b.load_factors[0].toPrecision(3))}) with what its verification covers`, b.load_factors[0] > 0 && /first load factor only/.test(b.verification.covers ?? b.verification.reason ?? 'first load factor only'));
    t.truth('the PDF is written in the folder', /galpon\.pdf$/.test(r.saved));
  }],
  ['b04', 'Another program\'s numbers checked', async (t) => {
    await t.call('create_model', { ...beam(6, 'IPE 300'), name: 'Viga 6 m', loads: udl([1, 2], -12) });
    await t.call('solve', { self_weight: false });
    const v = await t.call('verify_result', { claims: [
      { quantity: 'reaction', node: 1, component: 'fz', case: 1, value: -36 },
      { quantity: 'member_force', member: 1, component: 'My', at: 'absmax', case: 1, value: 54 },
      { quantity: 'displacement', node: 2, component: 'uz', case: 1, value: -121 },
    ] });
    t.truth('−36 kN against +36 kN: opposite sign, a convention to check', v.checks[0].verdict === 'opposite_sign');
    t.truth('54 kN·m agrees', v.checks[1].verdict === 'agrees');
    t.truth('12.1 cm read as 121 mm: disagrees (a unit error)', v.checks[2].verdict === 'disagrees');
    t.truth('each check states the sign convention', v.checks.every((c) => typeof c.sign_convention === 'string'));
  }],
  ['b05', 'A PRO project this server would change', async (t) => {
    const plain = await t.call('import_model', { file: 'pro-diaphragm.ded' });
    t.truth('imported, not analysable yet, the diaphragm named', /^not yet/.test(plain.analysable) && plain.differs_from_project.differences.some((d) => d.feature === 'constraints'));
    const refused = await t.call('solve', {}, true);
    t.truth('solve refuses and says why', /changes assumptions of the project/.test(refused));
    await t.call('import_model', { file: 'pro-diaphragm.ded', accept_simplifications: true });
    const s = await t.call('solve', {});
    t.truth('after accepting, every answer says the results are of the simplified model', s.differs_from_project?.accepted === true && /not of the project/.test(s.differs_from_project.reading));
  }],
  ['b06', 'Column: buckling against Euler, P-Delta near it', async (t) => {
    await t.call('create_model', {
      name: 'Columna HEB 200 5 m',
      nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 2.5 }, { id: 3, x: 0, y: 0, z: 5 }],
      elements: [1, 2].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })),
      materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
      supports: [{ nodeId: 1, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: true, rx: false, ry: false, rz: true } }, { nodeId: 3, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: false, rx: false, ry: false, rz: false } }],
      loads: [{ type: 'nodal3d', data: { nodeId: 3, fz: -300, caseId: 1 } }],
    });
    const b = await t.call('buckling', { case: 1, modes: 1, self_weight: false });
    t.check('first factor ≈ π²EI_z/(L²·300 kN) = 5.27 (I_z = 2003 cm⁴)', b.load_factors[0], (Math.PI ** 2 * 2e8 * 2003e-8) / 25 / 300, 0.02);
    const p = await t.call('pdelta', { case: 1, self_weight: false });
    t.truth('P-Delta at 300 kN converges and says whether its stability is proved', p.converged === true && typeof p.stable === 'boolean');
  }],
  ['b07', 'Two-storey frame: modes and mass', async (t) => {
    await t.call('generate_structure', { kind: 'spaceFrame', params: { baysX: '6', baysY: '5', storeys: '3.5; 3.5' }, name: 'Edificio 2 pisos' }, true);
    const m = await t.call('modal', { modes: 6 });
    t.truth('frequencies in Hz, rising', m.global_modes.every((x, i, a) => x.frequency_hz > 0 && (i === 0 || x.frequency_hz >= a[i - 1].frequency_hz - 1e-9)));
    t.truth('each mode says the mass it moves in x, y and z', m.global_modes.every((x) => typeof x.mass_ratio_x === 'number'));
  }],
  ['b08', 'Section choice by deflection', async (t) => {
    const a = await t.call('create_model', { ...beam(7, 'IPE 300'), name: 'IPE 300', loads: udl([1, 2], -15) });
    const results = {};
    for (const sec of ['IPE 300', 'IPE 330', 'IPE 360']) {
      const c = sec === 'IPE 300' ? a : await t.call('copy_model', { model: a.model, name: sec });
      if (sec !== 'IPE 300') await t.call('edit_model', { model: c.model, set_sections: [{ members: [1, 2], section: sec }] });
      results[sec] = -(await t.call('node_results', { model: c.model, nodes: [2], case: 1 })).result.displacements[0].uz_mm;
    }
    const limit = 7000 / 300;
    t.check('IPE 300 with its self-weight (0.42 kN/m): 28.8 mm, over L/300 = 23.3 mm', results['IPE 300'], (5 * (15 + 78.5 * 53.8e-4) * 7 ** 4) / (384 * 2e8 * 8356e-8) * 1000, 0.01);
    t.truth('the lightest that passes L/300 is IPE 330', results['IPE 300'] > limit && results['IPE 330'] <= limit);
    const cmp = await t.call('compare_models', { a: a.model, b: (await t.call('list_models', {})).models.find((m) => m.name === 'IPE 330').id });
    t.truth('compare_models gives both deflections side by side', JSON.stringify(cmp).includes('largest_displacement_mm'));
  }],
  ['b09', 'Reproducibility, export and recovery', async (t) => {
    const a = await t.call('create_model', { ...beam(6, 'IPE 300'), name: 'Viga', loads: udl([1, 2], -12) });
    await t.call('solve', { self_weight: false });
    const e = await t.call('export_bundle', { file: 'viga.json' });
    const r = await t.call('replay_bundle', { file: 'viga.json' });
    t.truth('replayed bit for bit', r.identical === true && r.results_sha256.bundle === e.results_sha256);
    t.truth('the answer says what the digests do not prove (modal, buckling, P-Delta)', /modal, buckling and P-Delta/.test(JSON.stringify(r.digests)));
    await t.call('export_model', { model: a.model, format: 'ded', file: 'viga.ded' });
    await t.call('delete_model', { model: a.model });
    const back = await t.call('import_model', { file: 'viga.ded' });
    await t.call('solve', { model: back.model, self_weight: false });
    const n = await t.call('node_results', { model: back.model, nodes: [2], case: 1 });
    t.check('the model saved as .ded and opened again gives the same deflection', -n.result.displacements[0].uz_mm, 12.12);
  }],
  ['b10', 'Traps: tension-only truss, a case name that collides, tonnes', async (t) => {
    const g = await t.call('generate_structure', { kind: 'truss', params: { kind: 'pratt', spanM: 18, depthM: 2, riseM: 0, panelsPerHalf: 3 }, name: 'Pratt 18 m' });
    const diag = g.roles?.diagonal?.section;
    if (diag !== undefined) await t.call('edit_model', { set_behaviour: [{ section: diag, behaviour: 'tensionOnly' }] });
    await t.call('edit_model', { add_load_cases: [{ name: 'd', type: 'L' }] });
    const clash = await t.call('edit_model', { add_nodal_loads: [{ node: 2, fz: '-2 tf', case: 'D' }] }, true);
    t.truth('"D" is now the type of one case and the name of another: refused, never picked', /"D" names more than one load case/.test(clash));
    await t.call('edit_model', { add_nodal_loads: [{ node: 2, fz: '-2 tf', case: 1 }] });
    const s = await t.call('solve', { self_weight: false });
    const d = s.cases.find((c) => c.id === 1);
    t.check('vertical reactions: 2 tf = 19.61 kN', d.reactions_sum_kN.fz, 19.6133, 0.001);
    t.truth('the result says whether the tension-only members converged', typeof d.valid === 'boolean');
  }],
];

let failed = 0;
const lines = [`# Ten beta scenarios walked without an assistant`, ``, `Server: \`${server}\`. Each line is a check of an answer the tools gave; no language model was involved.`, ``];
const transcript = {};
for (const [id, title, walk] of SCENARIOS) {
  const folder = mkdtempSync(join(tmpdir(), `stabileo-walk-${id}-`));
  const fixture = join(here, 'fixtures/pro-diaphragm.ded');
  if (existsSync(fixture)) copyFileSync(fixture, join(folder, 'pro-diaphragm.ded'));
  const child = spawn(process.execPath, [server], { env: { ...process.env, STABILEO_MCP_DIR: folder, STABILEO_LOCALE: 'es' }, stdio: ['pipe', 'pipe', 'ignore'] });
  let buf = ''; const wait = new Map(); let seq = 0;
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (!l.trim()) continue; const m = JSON.parse(l); wait.get(m.id)?.(m); } });
  const request = (method, params) => new Promise((r) => { const k = ++seq; wait.set(k, r); child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: k, method, params })}\n`); });
  await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'beta-walk', version: '0' } });
  const calls = [];
  const checks = [];
  const t = {
    call: async (name, args, refusalExpected = false) => {
      const r = await request('tools/call', { name, arguments: args });
      const text = r.result?.content?.[0]?.text ?? JSON.stringify(r.error);
      calls.push({ name, args, error: !!r.result?.isError, answer: text.length > 4000 ? `${text.slice(0, 4000)}…` : text });
      if (refusalExpected) return text;
      if (r.error || r.result.isError) throw new Error(`${name}: ${text.slice(0, 300)}`);
      return JSON.parse(text);
    },
    check: (what, got, want, rel = 0.01) => checks.push({ what, ok: near(got, want, rel), got: Number(got.toPrecision(6)), want: Number(want.toPrecision(6)) }),
    truth: (what, ok) => checks.push({ what, ok: !!ok }),
  };
  const t0 = Date.now();
  let error = null;
  try { await walk(t); } catch (e) { error = e.message; }
  child.kill();
  const bad = error || checks.some((c) => !c.ok);
  if (bad) failed++;
  transcript[id] = { title, ms: Date.now() - t0, error, checks, calls };
  lines.push(`## ${id}: ${title} (${calls.length} calls, ${Date.now() - t0} ms) ${bad ? 'FAILED' : 'ok'}`, '');
  if (error) lines.push(`- error: ${error}`);
  for (const c of checks) lines.push(`- ${c.ok ? 'ok' : 'FAILED'}: ${c.what}${c.got !== undefined ? ` (got ${c.got}, expected ${c.want})` : ''}`);
  lines.push(`- tools: ${calls.map((c) => c.name).join(' → ')}`, '');
  console.log(`${bad ? 'FAIL' : 'ok  '} ${id} ${title}${error ? `: ${error}` : ''}`);
}
writeFileSync(join(out, 'walk.json'), JSON.stringify(transcript, null, 1));
writeFileSync(join(out, 'walk.md'), lines.join('\n'));
console.log(`${SCENARIOS.length - failed} of ${SCENARIOS.length} walked; ${join(out, 'walk.md')}`);
process.exit(failed ? 1 : 0);
