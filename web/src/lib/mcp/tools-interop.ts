/** Models in and out: the link that opens a model in the app, Stabileo project files and model code, and the server's folder. */
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { codeShareUrl } from '../model/code/share';
import { modelToCode } from '../model/code/format';
import { applyCode } from '../model/code/apply';
import { serializeProject, deserializeProjectOrThrow } from '../store/file';
import { asStated, setupNote } from './project-reading';
import type { ProjectSetup } from '../model/project-setup';
import { ToolRefusal } from './refusal';
import { built } from './answers';
import { listRoot, readInRoot, writeInRoot } from './files';
import { modelView } from './view';
import { READ_EXTENSIONS, WRITTEN, findingsAnswer, installOther, programOfText, readOther, writeOther } from './other-programs';
import { openSeesScript } from './opensees';
import { compareWithResults, RESULT_EXTENSIONS } from './program-results';
import { dropRuleOfBasicProject, standUpPlaneProject } from './solve-mode';
import { MODEL_ARG, type McpTool } from './tool';

export const appUrl = () => (typeof process !== 'undefined' && process.env?.STABILEO_APP_URL) || 'https://stabileo.com/app/pro';

/** The link that opens the loaded model in the app: the whole model rides in the link's fragment. */
export function linkFor(m: { setup?: ProjectSetup }): { url: string; length: number } {
  return codeShareUrl(modelStore.snapshot(), appUrl(), m.setup);
}

const openInStabileo: McpTool = {
  name: 'open_in_stabileo',
  title: 'Open the model in Stabileo',
  description: 'A link that opens a model in the Stabileo web app, for the engineer to review, solve, edit and save. The whole model (geometry, sections, supports, loads, combinations) is written into the link itself, after the #, which browsers do not send to the server; anyone the link is given to can read the model. Make it only when the engineer wants to open or share the model.',
  inputSchema: { type: 'object', properties: { model: MODEL_ARG } },
  ui: true,
  annotations: { readOnlyHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    const { url, length } = linkFor(m);
    return {
      data: {
        model: m.id, revision: m.revision, url, length,
        privacy: 'The model is inside the link (after #). Opening it loads the model in the browser; whoever has the link can read the model.',
        account: 'The app asks for a free Stabileo account (sign-in with Google) to edit and solve the model; the link opens it without one.',
        ...(length > 8000 ? { note: 'The link is long and some chat apps cut it: export_model with format "ded" writes a file the engineer can open from the app instead.' } : {}),
      },
      view: { ...modelView(m.id, m.name), link: url },
    };
  },
};

const FORMATS = ['ded', 'stabileo_code', ...WRITTEN, 'opensees'] as const;

const exportModel: McpTool = {
  name: 'export_model',
  title: 'Export a model',
  description: 'A model as a file in the server\'s folder: "ded" (a Stabileo project, opened from the app), "stabileo_code" (plain-text model code, .txt), a file for another program: "sap2000" (.s2k), "etabs" (.e2k), "staad" (.std), "saf" (.xlsx, read by RFEM, SCIA Engineer, FEM-Design and others) or "ifc" (.ifc, Structural Analysis View), or "opensees" (.py: a script that solves the model again with OpenSees and prints the difference with Stabileo\'s results). The answer lists what the format could not carry: tell the engineer. An existing file is not replaced unless overwrite is true.',
  inputSchema: {
    type: 'object',
    properties: { model: MODEL_ARG, format: { type: 'string', enum: [...FORMATS] }, file: { type: 'string', description: 'File name in the server\'s folder' }, overwrite: { type: 'boolean' } },
    required: ['format'],
  },
  annotations: { destructiveHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    switch (args.format) {
      case 'ded': {
        if (!args.file) throw new ToolRefusal('A .ded file needs a file name.');
        const out = await writeInRoot(args.file, ['.ded'], asStated(m, serializeProject), args.overwrite);
        return { data: { model: m.id, revision: m.revision, saved: out.saved, bytes: out.bytes, open: 'In Stabileo: File → Open, and pick this file.' } };
      }
      case 'stabileo_code': {
        const code = modelToCode(modelStore.snapshot());
        if (!args.file) {
          if (code.length > 100_000) throw new ToolRefusal('The model code is long: give a file name to write it to.');
          return { data: { model: m.id, revision: m.revision, code } };
        }
        const out = await writeInRoot(args.file, ['.txt'], code, args.overwrite);
        return { data: { model: m.id, revision: m.revision, saved: out.saved, bytes: out.bytes } };
      }
      case 'opensees': {
        if (!args.file) throw new ToolRefusal('A script needs a file name, ending in .py.');
        await ws.solved(m);
        const { script, compared, notes } = openSeesScript(m);
        const out = await writeInRoot(args.file, ['.py'], script, args.overwrite);
        return { data: { model: m.id, revision: m.revision, saved: out.saved, bytes: out.bytes, compares: compared, ...(notes.length ? { notes } : {}), run: 'pip install openseespy, then python with this file: it prints the largest difference of each case with Stabileo\'s displacements and reactions. This server does not run it.' } };
      }
      case 'sap2000': case 'etabs': case 'staad': case 'saf': case 'ifc': {
        if (!args.file) throw new ToolRefusal('This format needs a file name.');
        const w = await writeOther(args.format, m.selfWeight);
        const out = await writeInRoot(args.file, [w.extension], w.data, args.overwrite);
        return { data: { model: m.id, revision: m.revision, saved: out.saved, bytes: out.bytes, program: w.label, not_carried: findingsAnswer(w.findings) } };
      }
      default: throw new ToolRefusal(`Unknown format "${String(args.format)}".`, `Use one of ${FORMATS.join(', ')}.`);
    }
  },
};

const MAX_TEXT = 2_000_000;

const importModel: McpTool = {
  name: 'import_model',
  title: 'Import a model',
  description: 'A model from a file, as a new model of the session: a Stabileo project (.ded) or model code (.txt), or a model of another program: SAP2000 (.s2k), ETABS (.e2k), STAAD.Pro (.std), SAF (.xlsx: RFEM, SCIA Engineer, FEM-Design and others), IFC 4 Structural Analysis View (.ifc), or Revit and Tekla through Stabileo\'s add-ins (.json). Files are read from the server\'s folder only (list_files shows it); text formats can also be given as text. For another program\'s file the answer lists what was skipped or approximated: tell the engineer before giving results. Its shells become plates (edit_plates).',
  inputSchema: {
    type: 'object',
    properties: {
      file: { type: 'string', description: 'File name in the server\'s folder, with its extension' },
      text: { type: 'string', description: 'The content of a text format (.ded, model code, .s2k, .e2k, .std, .ifc), instead of a file' },
      name: { type: 'string' },
      accept_simplifications: { type: 'boolean', description: 'Accept analysing a project whose assumptions this server changes (response-spectrum cases on a seismic code\'s spectrum, left out). Default false: such a project is imported, but not analysed. The answer lists the differences first.' },
    },
  },
  ui: true,
  run: async (args, ws) => {
    const text = typeof args.text === 'string' ? args.text : undefined;
    if (!args.file && !text) throw new ToolRefusal('Give a file name or the model code as text.');
    if (text && text.length > MAX_TEXT) throw new ToolRefusal('The text is too long for a model this server takes.');
    const read = !text ? await readInRoot(args.file, ['.ded', '.txt', ...READ_EXTENSIONS]) : null;
    const program = text ? programOfText(text) : null;
    const other = program
      ? await readOther(`given as text${program.extensions[0]}`, new TextEncoder().encode(text), program)
      : read && !/\.(ded|txt)$/i.test(read.shown) ? await readOther(read.shown.split(/[\\/]/).at(-1)!, read.bytes) : null;
    const content = other ? '' : text ?? new TextDecoder().decode(read!.bytes);
    const isDed = text ? /^\s*\{/.test(text) : read!.shown.toLowerCase().endsWith('.ded');
    const fallback = read?.shown.split(/[\\/]/).at(-1)?.replace(/\.[^.]+$/, '') ?? 'Imported model';
    const name = typeof args.name === 'string' && args.name ? args.name : fallback;
    const origin = { tool: 'import_model', args: { file: read?.shown ?? null, format: other ? other.format.id : isDed ? 'ded' : 'stabileo_code' } };
    let notCarried: ReturnType<typeof findingsAnswer> | null = null;
    const m = ws.create(name, origin, () => {
      const refusePlane = () => {
        if (!uiStore.is3DWorkspace) throw new ToolRefusal('That is a plane (2D) project: this server works with 3D models.', 'Open it in the Stabileo app, or rebuild it in 3D with create_model.');
      };
      if (other) {
        notCarried = findingsAnswer(installOther(other.format, other.out, read?.shown ?? other.out.model.name));
        if (!uiStore.is3DWorkspace) uiStore.analysisMode = '3d';
      } else if (isDed) {
        let ok = false;
        try { ok = !!deserializeProjectOrThrow(content); } catch (e) { throw new ToolRefusal(`The file does not open as a Stabileo project: ${e instanceof Error ? e.message : String(e)}`); }
        if (!ok) throw new ToolRefusal('The file does not open as a Stabileo project.');
        refusePlane();
        dropRuleOfBasicProject();
        standUpPlaneProject();
      } else {
        const r = applyCode(content);
        if (!r.applied) throw new ToolRefusal(`The model code could not be read: ${r.errors.slice(0, 8).map((e) => `line ${e.line}: ${e.message}`).join('; ')}`);
        refusePlane();
        standUpPlaneProject();
      }
    });
    m.acceptedSimplifications = args.accept_simplifications === true ? (m.differences ?? []).filter((x) => x.kind === 'simplified').map((x) => x.feature) : [];
    const d = m.differences ?? [];
    const refused = d.filter((x) => x.kind === 'refused');
    const simplified = d.filter((x) => x.kind === 'simplified');
    const analysable = refused.length ? 'no: it cannot be analysed here (see differences)'
      : simplified.length && !(m.acceptedSimplifications ?? []).length ? 'not yet: its assumptions would change; import it again with accept_simplifications: true to analyse it with the simplifications listed'
        : simplified.length ? 'yes, with the simplifications listed, which every answer repeats' : 'yes, as the project';
    return built(m, { ...(other ? { read_from: other.format.label, not_carried: notCarried } : {}), ...(m.setup ? { project_setup: setupNote(m.setup) } : {}), analysable });
  },
};

const compareResults: McpTool = {
  name: 'compare_results',
  title: 'Compare with another program\'s results',
  description: 'A second opinion: a model imported from SAP2000 or ETABS solved by Stabileo and set beside the results that program exported, name by name: base reactions, joint reactions and displacements, frame forces along each member, periods and story drifts. Each family gets a verdict (agree within 2 %, close within 5 %, differ) and its largest differences. Import the model with import_model first; the results are the tables the program exports to Excel (.xlsx) or text (.s2k, .txt). It solves the whole model as the file states it, shells and diaphragms included.',
  inputSchema: {
    type: 'object',
    properties: { model: MODEL_ARG, results: { type: 'string', description: 'File with the exported result tables, in the server\'s folder' }, limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Differences listed of each family (default 5)' } },
    required: ['results'],
  },
  annotations: { readOnlyHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    const file = await readInRoot(args.results, RESULT_EXTENSIONS);
    return { data: { model: m.id, revision: m.revision, ...(await compareWithResults(file.shown, file.bytes, typeof args.limit === 'number' ? args.limit : 5)) } };
  },
};

const listFiles: McpTool = {
  name: 'list_files',
  title: 'Files in the server\'s folder',
  description: 'The folder this server reads and writes (set by STABILEO_MCP_DIR; by default "Stabileo MCP" in Documents), and the files in it. Every file tool works inside this folder only.',
  inputSchema: { type: 'object', properties: {} },
  annotations: { readOnlyHint: true },
  run: async () => ({ data: await listRoot() }),
};

export function interopToolset(): McpTool[] {
  return [openInStabileo, exportModel, importModel, compareResults, listFiles];
}
