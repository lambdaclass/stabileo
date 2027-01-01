/**
 * Every tool of the server, and the one place a call goes through: quantities with units read,
 * the call run on the stores alone, and the answer given its provenance (engine build and model
 * fingerprint) and the MCP result shape.
 */
import { downloadOf, keptFor } from './hosting';
import { buildIdentity } from '../provenance/build-identity';
import { fingerprintOf } from './fingerprint';
import { differencesField } from './fidelity';
import { errorText } from '../utils/error-text';
import { withUnits } from './units';
import { setViewBudget } from './view';
import { ToolRefusal } from './refusal';
import { exclusive, type Workspace } from './workspace';
import { persistSession, stateDir, takeRecovery } from './persist';
import { takeCallFiles, clearJournal, publications, type Publication } from './files';
import { modelToolset } from './tools-model';
import { plateToolset } from './tools-plates';
import { analysisToolset } from './tools-analysis';
import { interopToolset } from './tools-interop';
import { trustToolset } from './tools-trust';
import { reportToolset } from './tools-report';
import { figureToolset } from './tools-figure';
import { eduToolset } from './tools-edu';
import { checked, normalised } from './schema-check';
import { viewData } from './view-store';
import type { ModelView } from './view';
import type { McpTool, ToolContext } from './tool';

export { SERVER_VERSION, VIEWER_URI } from './tool';
import { SERVER_VERSION } from './tool';

let tools: McpTool[] | null = null;
let extra: Array<() => McpTool[]> = [];

/** Another set of tools, added before the first call lists them. */
export function addToolset(make: () => McpTool[]): void {
  extra.push(make);
  tools = null;
}

export function mcpTools(): McpTool[] {
  tools ??= [...modelToolset(), ...plateToolset(), ...analysisToolset(), ...interopToolset(), ...trustToolset(), ...reportToolset(), ...figureToolset(), ...eduToolset(), viewData, ...extra.flatMap((make) => make())];
  return tools;
}

export function provenanceOf(ws: Workspace, id: unknown) {
  const m = typeof id === 'string' ? ws.models.get(id) : undefined;
  const engine = buildIdentity();
  return {
    stabileo_mcp: SERVER_VERSION,
    engine: { version: engine.engineVersion, commit: engine.engineCommit, wasm_sha256: engine.wasmHash },
    ...(m ? { model_revision: m.revision, model_sha256: fingerprintOf(m.snapshot) } : {}),
  };
}

export interface CallResult {
  content: Array<{ type: 'text'; text: string }>;
  data?: Record<string, unknown>;
  view?: ModelView;
  isError?: boolean;
}

/** One tool call, as the MCP server answers it. `nested`: a call a tool makes inside its own, already exclusive. */
export function callTool(ws: Workspace, name: string, rawArgs: unknown, opts: ToolContext & { nested?: boolean; requestId?: string | number; view?: 'full' | 'none' } = {}): Promise<CallResult> {
  const run = async (): Promise<CallResult> => {
    const tool = mcpTools().find((t) => t.name === name);
    if (!tool) return { isError: true, content: [{ type: 'text', text: `Unknown tool "${name}". tools/list gives the tools there are.` }] };
    try {
      if (rawArgs !== undefined && rawArgs !== null && (typeof rawArgs !== 'object' || Array.isArray(rawArgs))) throw new ToolRefusal('The arguments must be an object.');
      if (JSON.stringify(rawArgs ?? {}).length > MAX_ARGS) throw new ToolRefusal(`The arguments are larger than ${MAX_ARGS / 1e6} MB: write large models as a file and import_model it.`);
      const args = checked(withUnits(normalised(rawArgs ?? {}, tool.inputSchema)), tool.inputSchema, 'The call') as Record<string, unknown>;
      if (opts.signal?.aborted) throw new ToolRefusal('The call was cancelled.');
      if (!opts.nested) setViewBudget(opts.view ?? 'full');
      const out = await tool.run(args, ws, { signal: opts.signal, progress: opts.progress });
      const answered = out.data && typeof out.data === 'object' && !Array.isArray(out.data) ? out.data as Record<string, unknown> : { result: out.data };
      const download = typeof answered.saved === 'string' ? downloadOf(answered.saved) : null;
      const data = download ? { ...answered, download } : answered;
      const owner = typeof data.model === 'string' ? ws.models.get(data.model) : undefined;
      const withProvenance = 'model' in data ? { ...data, ...(owner ? differencesField(owner) : {}), provenance: provenanceOf(ws, data.model) } : data;
      const flagged = owner?.differences?.filter((x) => x.kind !== 'kept') ?? [];
      const view = out.view && flagged.length
        ? { ...out.view, note: [`Not the project as Stabileo PRO solves it: ${flagged.map((x) => x.feature.replace(/_/g, ' ')).join(', ')}.`, (out.view as { note?: string }).note].filter(Boolean).join(' ') }
        : out.view;
      return {
        content: [{ type: 'text', text: JSON.stringify(withProvenance) }],
        data: withProvenance as Record<string, unknown>,
        ...(view ? { view } : {}),
      };
    } catch (e) {
      const text = e instanceof ToolRefusal ? (e.hint ? `${e.message} ${e.hint}` : e.message) : `${name} failed: ${errorText(e, 'unknown error')}. The session's models are as they were before this call.`;
      return { isError: true, content: [{ type: 'text', text }] };
    }
  };
  return opts.nested ? run() : exclusive(async () => {
    const before = stateDir() ? ws.capture() : null;
    takeCallFiles();
    await clearJournal();
    const out = await run();
    const files = takeCallFiles();
    const published = publications();
    try { await persistSession(ws, opts.requestId, files); } catch (e) {
      if (before) ws.restoreCapture(before);
      const { removed, kept } = await removeOwnCreations(published);
      await clearJournal();
      const said = [
        removed.length ? `the files it created were removed (${removed.join(', ')})` : '',
        kept.length ? `these files it created were not removed because they changed since it wrote them (${kept.join(', ')})` : '',
        files.replaced.length ? `files it replaced keep their new content (${files.replaced.join(', ')})` : '',
      ].filter(Boolean).join('; ');
      return { isError: true, content: [{ type: 'text', text: `${name} was not kept: the session could not be saved for a restart (${errorText(e, 'unknown error')}). The session's models are as they were before this call, with their undo history${said ? `; ${said}` : ''}. Free disk space or check the permissions of the system's temporary folder, then call again.` }] };
    }
    await clearJournal();
    const recovery = takeRecovery();
    if (recovery && out.content[0]) {
      let data: Record<string, unknown> | null = null;
      try { data = JSON.parse(out.content[0].text) as Record<string, unknown>; } catch { data = null; }
      if (out.data) out.data = { session_recovered: recovery, ...out.data };
      out.content[0].text = data ? JSON.stringify({ session_recovered: recovery, ...data }) : `${out.content[0].text}\n\nThe server was restarted: ${JSON.stringify({ session_recovered: recovery })}`;
    }
    return out;
  });
}

/** The files this call created, removed only while each still is the very file it wrote (same device and inode). */
async function removeOwnCreations(published: Publication[]): Promise<{ removed: string[]; kept: string[] }> {
  const { lstatSync, unlinkSync } = await import('node:fs');
  const removed: string[] = [];
  const kept: string[] = [];
  for (const p of published.filter((x) => x.kind === 'created')) {
    let st: import('node:fs').BigIntStats | undefined;
    try { st = lstatSync(p.path, { bigint: true }); } catch { continue; }
    if (st.isFile() && String(st.ino) === p.ino && String(st.dev) === p.dev && p.birth !== '0' && String(st.birthtimeNs) === p.birth) { try { unlinkSync(p.path); removed.push(p.path); } catch { kept.push(p.path); } } else kept.push(p.path);
  }
  return { removed, kept };
}

const MAX_ARGS = 8_000_000;

/** What the server tells the assistant on connecting. */
const instructions = (where: string, files: string, life: string) => `Stabileo is open-source structural analysis software (https://stabileo.com). ${where}
Units: m, kN, kN·m, MPa; z up, gravity negative z. Self-weight goes into the first dead-load (D) case (else the first case), as in the app: keep one D case for permanent loads. Quantities may also be written with their unit ("6 m", "12 kN/m", "250 MPa").
Work like this: build a model with generate_structure, create_model or import_model (it reads SAP2000, ETABS, STAAD.Pro, SAF and IFC too: tell the engineer what not_carried lists); change parts of it with edit_model (loads included: generators place none; give floor, roof and wall loads in kN/m² to add_area_loads instead of working out loads per metre); add combinations with set_combinations (none are made for you); then solve. Name the load case or combination when asking for member or node results, buckling or pdelta: buckling and second order are run under the loads of one named case or combination, never all cases at once. check_model lists what the app's Diagnostics would. A session keeps several models (list_models, copy_model, compare_models); tools act on the current one unless given another's id.
Report results with their verification: "certified" means the engine proved a bound on that result's error; not_certified, pending or not_computed mean it did not, and say so. verify_result compares numbers with the model; agreeing is not certification. Results belong to the model revision they name; after a change, solve again. Design code checks (member resistance, connections, foundations) and code-generated wind and earthquake loads are not offered: say so when asked and do not present your own estimates as Stabileo's.
Model one member per span: answers give deflections between nodes, and modal and buckling divide members themselves. Hosts that show apps draw the model and its results under the answer with the app's own figures; where nothing is drawn in the chat (a terminal or an editor), figure writes them as an SVG, or the whole viewer as a page that opens in a browser. ${files} open_in_stabileo makes a link that carries the whole model; make it when the engineer wants to open the model in the app.
${life}`;

export const MCP_INSTRUCTIONS = instructions(
  `This server (Stabileo MCP Local, beta) builds and analyses 3D frame and truss models with Stabileo's engine, on this machine; nothing is sent anywhere by the server.`,
  `Files are read and written only in the server's folder (list_files).`,
  `The session's models last only while this server runs: when the assistant closes, or the server is restarted, updated or removed, they are gone. Before that, offer to save each model the engineer wants to keep with export_model (format ded); a file written that way stays. If the calculation process stops, the session comes back on its own with what was confirmed; if the whole server stops abruptly, nothing comes back in the next session and its state folder may stay in the system's temporary folder (see the privacy policy).`,
);

/** What an assistant is told when the server is one it reaches over the network. */
export const remoteInstructions = () => instructions(
  'This server (beta) builds and analyses 3D frame and truss models with Stabileo\'s engine. It runs on a computer of whoever hosts it, so the models and files of a session are kept there while the session lasts; whoever has a file\'s download link can read that file.',
  'Files (reports, project files, figures) are written to a folder of this session: give the engineer the download link each answer carries. That folder cannot reach the engineer\'s own files: import_model takes the content of a text format (.ded, model code, .s2k, .e2k, .std, .ifc) as text.',
  `A session and its files are deleted ${keptFor()} after its last use, and an assistant that opens a new conversation gets a new session. Before that, offer to save each model the engineer wants to keep with export_model (format ded) and its download link, or open_in_stabileo.`,
);
