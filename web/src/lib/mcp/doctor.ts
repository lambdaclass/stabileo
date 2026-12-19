/** `stabileo-mcp --doctor`: whether this installation can run, each check with what to do when it fails. Node only. */
import { initSolver } from '../engine/wasm-solver';
import { buildIdentity } from '../provenance/build-identity';
import { setLocale } from '../i18n';
import { Workspace } from './workspace';
import { callTool } from './registry';
import { filesRoot } from './files';
import { SERVER_VERSION } from './tool';

interface Check { name: string; ok: boolean; detail: string; fix?: string }

export async function doctor(): Promise<number> {
  const checks: Check[] = [];
  const major = Number(process.versions.node.split('.')[0]);
  checks.push({ name: 'Node.js', ok: major >= 20, detail: process.versions.node, fix: 'Install Node.js 20 or later from https://nodejs.org.' });
  checks.push({ name: 'Platform', ok: true, detail: `${process.platform} ${process.arch}` });
  let engine = false;
  try {
    await initSolver();
    const id = buildIdentity();
    engine = /^[0-9a-f]{64}$/.test(id.wasmHash);
    checks.push({ name: 'Engine', ok: engine, detail: `${id.engineVersion} (${id.engineCommit.slice(0, 12)}), WASM SHA-256 ${id.wasmHash.slice(0, 16)}…`, fix: 'Reinstall the package: the engine file is missing or damaged.' });
  } catch (e) {
    checks.push({ name: 'Engine', ok: false, detail: e instanceof Error ? e.message : String(e), fix: 'Reinstall the package: the engine file is missing or damaged.' });
  }
  try {
    const root = await filesRoot();
    const { accessSync, constants } = await import('node:fs');
    accessSync(root, constants.R_OK | constants.W_OK);
    checks.push({ name: 'Folder', ok: true, detail: root });
  } catch (e) {
    checks.push({ name: 'Folder', ok: false, detail: e instanceof Error ? e.message : String(e), fix: 'Set STABILEO_MCP_DIR to a folder you can write to.' });
  }
  if (engine) {
    setLocale('en');
    const ws = new Workspace();
    const t0 = Date.now();
    const made = await callTool(ws, 'create_model', {
      nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 4, y: 0, z: 0 }],
      elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }],
      materials: [{ id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5 }], sections: [{ id: 1, name: 'HEB 200' }],
      supports: [{ nodeId: 1, type: 'fixed3d' }], loads: [{ type: 'nodal3d', data: { nodeId: 2, fz: -20, caseId: 1 } }],
    });
    const solved = made.isError ? made : await callTool(ws, 'solve', { self_weight: false });
    let detail = solved.content[0]!.text.slice(0, 200);
    let ok = false;
    if (!solved.isError) {
      const r = JSON.parse(solved.content[0]!.text) as { cases: Array<{ reactions_sum_kN: { fz: number }; verification: { status: string } }> };
      ok = Math.abs(r.cases[0]!.reactions_sum_kN.fz - 20) < 1e-6;
      detail = `cantilever solved in ${Date.now() - t0} ms, reaction ${r.cases[0]!.reactions_sum_kN.fz} kN (expected 20), verification ${r.cases[0]!.verification.status}`;
    }
    checks.push({ name: 'Solve', ok, detail, fix: 'Report this at https://github.com/lambdaclass/stabileo/issues with the output of --doctor.' });
  }
  const width = Math.max(...checks.map((c) => c.name.length));
  console.error(`Stabileo MCP Local ${SERVER_VERSION}: installation check`);
  for (const c of checks) console.error(`${c.ok ? 'ok  ' : 'FAIL'} ${c.name.padEnd(width)}  ${c.detail}${!c.ok && c.fix ? `\n     ${' '.repeat(width)}  ${c.fix}` : ''}`);
  const failed = checks.filter((c) => !c.ok).length;
  console.error(failed ? `${failed} check(s) failed.` : 'Everything needed is in place.');
  return failed ? 1 : 0;
}
