// The regressions of beta.2 played against two installed servers (beta.1 and beta.2), to show what
// each answers. Usage: node mcp/poc/compare-betas.mjs <beta1 server.js> <beta2 server.js>
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const STEEL = { id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5 };
const ROLLER = { tx: false, ty: true, tz: true, rx: true, ry: false, rz: false };
const lopsided = {
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0.01, y: 0, z: 0 }, { id: 3, x: 10.01, y: 0, z: 0 }],
  elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, sectionId: 1, materialId: 1 }],
  materials: [STEEL], sections: [{ id: 1, name: 'HEB 300' }],
  supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 3, type: 'custom3d', dofRestraints: ROLLER }],
  loads: [{ type: 'nodal3d', data: { nodeId: 2, fz: -1001, caseId: 1 } }],
};
const claims = [
  ['+1 kN claimed as -1 kN (largest reaction 1000 kN)', { quantity: 'reaction', node: 3, component: 'fz', combination: 'P', value: -1 }],
  ['+1 kN claimed as +1.5 kN', { quantity: 'reaction', node: 3, component: 'fz', combination: 'P', value: 1.5 }],
  ['+1 kN claimed as +1.01 kN', { quantity: 'reaction', node: 3, component: 'fz', combination: 'P', value: 1.01 }],
  ['1 kN end shear claimed as 15 kN', { quantity: 'member_force', member: 2, component: 'Vz', at: 'end', combination: 'P', value: 15 }],
];

async function run(server) {
  const child = spawn(process.execPath, [server], { env: { ...process.env, STABILEO_MCP_DIR: mkdtempSync(join(tmpdir(), 'cmp-')) }, stdio: ['pipe', 'pipe', 'ignore'] });
  let buf = ''; const wait = new Map(); let seq = 0;
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (!l.trim()) continue; const m = JSON.parse(l); wait.get(m.id)?.(m); } });
  const request = (method, params) => new Promise((r) => { const id = ++seq; wait.set(id, r); child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); });
  const init = await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'cmp', version: '0' } });
  const call = async (name, args) => JSON.parse((await request('tools/call', { name, arguments: args })).result.content[0].text);
  await call('create_model', { ...lopsided, load_cases: undefined });
  await call('set_combinations', { combinations: [{ name: 'P', factors: { D: 1 } }] });
  const s = await call('solve', { self_weight: false });
  const v = await call('verify_result', { claims: claims.map(([, c]) => c) });
  child.kill();
  return {
    version: init.result.serverInfo.version,
    verdicts: v.checks.map((c) => c.verdict ?? (c.agrees ? (c.agrees_with_opposite_sign ? 'agrees(opposite)' : 'agrees') : c.agrees_with_opposite_sign ? 'opposite_sign' : 'disagrees')),
    evidence: v.checks.map((c) => c.evidence?.certificate ?? (c.verification ? `${c.verification.status} (displacement bound of the whole result)` : '—')),
    allowed: v.checks.map((c) => c.allowed?.total ?? null),
    summary_reaction_evidence: s.combinations[0].reactions_sum_evidence?.fz?.certificate ?? 'none: one verification per result',
  };
}

const [a, b] = process.argv.slice(2);
for (const server of [a, b]) {
  const r = await run(server);
  console.log(`\n## ${r.version}`);
  claims.forEach(([label], i) => console.log(`- ${label}: ${r.verdicts[i]}; evidence ${r.evidence[i]}${r.allowed[i] !== null ? `; allowed ${r.allowed[i]}` : ''}`));
  console.log(`- solve, sum of reactions: evidence ${r.summary_reaction_evidence}`);
}
