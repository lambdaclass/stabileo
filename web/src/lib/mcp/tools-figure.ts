/** Figures as files, for clients that show no viewer in the chat: the app's drawings as SVG, or the whole viewer as a page. */
import { modelStore } from '../store/model.svelte';
import { figureSvg, figureViewOf, viewShowing, casesOfCombination, RESULT_FIGURES, PLATE_MAPS, plateMapFor, type PlateMap } from './figures';
import { modelView, withFullView } from './view';
import { viewerPage } from './viewer-source';
import { resultsFor } from './results';
import { scopeOf, scopeLabel, caseIdOf, loadedCases } from './scope';
import { writeInRoot } from './files';
import { hasPlates } from './plates';
import { ToolRefusal } from './refusal';
import { MODEL_ARG, type McpTool } from './tool';
import type { FigureView } from '../export/view-figure';

const VIEWS = ['auto', 'front', 'side', 'top', 'iso'] as const;

const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40) || 'model';

const figure: McpTool = {
  name: 'figure',
  title: 'Draw a figure (file)',
  description: 'For clients that show no viewer in the chat (a terminal, an editor): writes in the server\'s folder one of the app\'s figures as an SVG drawing, or with format "html" a page holding the whole viewer (every figure of every case and combination, and the model in 3D) that opens in a browser with no connection. Figures: "model" (the structure with the loads of the case given, or of every case), and for one case or combination "reactions", "moment", "shear", "axial" (each member\'s diagram with its largest value) and "deformed". Answers the file\'s name; say where it is so the engineer can open it.',
  inputSchema: {
    type: 'object',
    properties: {
      model: MODEL_ARG,
      content: { type: 'string', enum: [...RESULT_FIGURES], description: 'Which figure (format svg). Default model' },
      plate_map: { type: 'string', enum: Object.keys(PLATE_MAPS), description: 'What content "plates" paints: largest or smallest principal moment, largest shear, or Von Mises stress' },
      case: { type: 'string', description: 'Load case by id, name or type' },
      combination: { type: 'string', description: 'Combination by id or name (instead of case)' },
      view: { type: 'string', enum: [...VIEWS], description: 'Where it is looked at from. Default auto: the model\'s plane for a plane model, else in perspective' },
      format: { type: 'string', enum: ['svg', 'html'], description: 'Default svg' },
      file: { type: 'string', description: 'File name in the server\'s folder. Default from the model, the figure and the case' },
      overwrite: { type: 'boolean', description: 'Replace a file of the same name. Default false' },
    },
  },
  annotations: { destructiveHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    const format = args.format === 'html' ? 'html' : 'svg';
    if (format === 'html') {
      const page = viewerPage();
      if (!page) throw new ToolRefusal('This server has no built viewer to write.', 'Ask for format "svg".');
      let solved = true;
      try { await ws.solved(m); } catch { solved = false; }
      const view = withFullView(() => modelView(m.id, m.name, { results: solved }));
      const data = JSON.stringify(view).replace(/</g, '\\u003c');
      const html = page.replace('</body>', () => `<script>window.__stabileoViewer.takeResult({_meta:{"stabileo/view":${data}}})</script></body>`);
      const out = await writeInRoot(args.file ?? `${slug(m.name)}-viewer.html`, ['.html'], html, args.overwrite);
      return { data: { model: m.id, revision: m.revision, saved: out.saved, bytes: out.bytes, opens: 'in any browser, with no connection', ...(solved ? {} : { note: 'The model could not be solved, so the page shows the model only.' }) } };
    }
    const content = (RESULT_FIGURES as readonly string[]).includes(String(args.content ?? 'model')) ? String(args.content ?? 'model') as (typeof RESULT_FIGURES)[number] : null;
    if (!content) throw new ToolRefusal(`"${String(args.content)}" is not a figure.`, `Use one of ${RESULT_FIGURES.join(', ')}.`);
    const asked = VIEWS.includes(args.view as never) && args.view !== 'auto' ? args.view as FigureView : null;
    let svg: string | null;
    let label = 'all-cases';
    if (content === 'model') {
      const cases = args.case !== undefined && args.case !== '' ? [caseIdOf(args.case)] : args.combination !== undefined && args.combination !== '' ? null : undefined;
      if (cases === null) throw new ToolRefusal('The model figure takes a load case, not a combination.');
      if (cases) label = scopeLabel({ kind: 'case', id: cases[0]! });
      svg = figureSvg('model', { view: asked ?? figureViewOf(), loadCases: cases ?? modelStore.model.loadCases.map((c) => c.id) });
    } else {
      await ws.solved(m);
      const scope = scopeOf(args, m.selfWeight);
      const r = resultsFor(scope);
      if (!r || (scope.kind === 'case' && !loadedCases(m.selfWeight).includes(scope.id))) throw new ToolRefusal(`${scopeLabel(scope)} carries no load: there is nothing to draw for it.`);
      if ((content === 'moment' || content === 'shear') && modelStore.elements.size > 0 && ![...modelStore.elements.values()].some((e) => e.type !== 'truss')) throw new ToolRefusal(`The model has truss members only: they carry no ${content === 'moment' ? 'bending moment' : 'shear'}.`, 'Draw "axial" instead.');
      label = scopeLabel(scope);
      const map = typeof args.plate_map === 'string' && Object.hasOwn(PLATE_MAPS, args.plate_map) ? args.plate_map as PlateMap : plateMapFor(r);
      if (content === 'plates' && !hasPlates()) throw new ToolRefusal('The model has no plates.', 'Draw content "moment", "axial" or "deformed".');
      svg = figureSvg(content === 'plates' ? 'shellMap' : content, { ...(content === 'plates' ? { shellComponent: PLATE_MAPS[map] } : {}), view: asked ?? viewShowing(figureViewOf(), r.displacements), results: r, resultsName: label, loadCases: scope.kind === 'combo' ? casesOfCombination(scope.id) : [scope.id] });
    }
    if (!svg) throw new ToolRefusal('The figure could not be drawn.');
    const out = await writeInRoot(args.file ?? `${slug(m.name)}-${content}-${slug(label)}.svg`, ['.svg'], svg, args.overwrite);
    return { data: { model: m.id, revision: m.revision, figure: content, of: label, saved: out.saved, bytes: out.bytes } };
  },
};

export function figureToolset(): McpTool[] {
  return [figure];
}
