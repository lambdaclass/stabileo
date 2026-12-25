import { hasCurrentResults, solveNow } from '../../actions/solve';
import { i18n, setLocale, t, tp } from '../../i18n';
import { OFFERED_LOCALES } from '../../i18n/offered';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { showDiagram } from '../../store/view-mode';
import { showStressMap } from '../../store/result-view';
import { bool, int, num, oneOf, text } from '../capabilities/changes/kinds';
import { pickMembers, pickNodes, pickShells, type Where } from '../capabilities/changes/select';
import { snapshotNow, WHERE } from './where';
import type { AppCommand, CommandEnd } from './types';

const DONE: CommandEnd = { ok: true };

function step(kind: 'undo' | 'redo'): AppCommand {
  return {
    id: kind, label: t(`toolbar.${kind}`), says: kind === 'undo' ? 'take back the last changes' : 'put back what was undone', takes: { times: int('how many', 1) },
    run: ({ times = 1 }) => {
      const can = () => (kind === 'undo' ? historyStore.canUndo : historyStore.canRedo);
      if (!can()) return { ok: false, error: t('ai.app.nothingToUndo') };
      let n = 0;
      for (; n < (times as number) && can(); n++) historyStore[kind]();
      return { ok: true, data: { [kind === 'undo' ? 'undone' : 'redone']: n } };
    },
  };
}

const PLANE = { N: 'axial', My: 'moment', Vz: 'shear' } as const, SPACE = { N: 'axial', My: 'momentY', Vz: 'shearZ', Mz: 'momentZ', Vy: 'shearY', T: 'torsion' } as const;
export const DIAGRAMS = ['none', 'deformed', 'N', 'My', 'Vz', 'Mz', 'Vy', 'T', 'stress'] as const;

/** The case, the combination or the envelope on screen, by its name or its id. */
function viewLoads(asked: string): string | null {
  if (asked === 'envelope') { resultsStore.activeView = 'envelope'; return null; }
  const same = (x: { id: number; name: string }) => x.name.toLowerCase() === asked.toLowerCase() || String(x.id) === asked;
  const combo = modelStore.combinations.find(same), kase = modelStore.loadCases.find(same);
  if (combo) { resultsStore.activeComboId = combo.id; resultsStore.activeView = 'combo'; return null; }
  if (kase) { resultsStore.activeCaseId = kase.id; return null; }
  return tp('ai.app.choices', { list: ['envelope', ...modelStore.combinations.map((c) => c.name), ...modelStore.loadCases.map((c) => c.name)].join(', ') });
}

function showResults({ diagram, loads, scale }: Readonly<Record<string, unknown>>): CommandEnd {
  if (!hasCurrentResults()) return { ok: false, error: t('ai.app.needsResults') };
  if (loads !== undefined) { const wrong = viewLoads(loads as string); if (wrong) return { ok: false, error: wrong }; }
  if (scale !== undefined) resultsStore.deformedScale = scale as number;
  if (diagram === 'stress') showStressMap();
  else if (diagram !== undefined) {
    const known: Record<string, string> = { none: 'none', deformed: 'deformed', ...(uiStore.is3DWorkspace ? SPACE : PLANE) };
    if (!known[diagram as string]) return { ok: false, error: tp('ai.app.choices', { list: Object.keys(known).join(', ') }) };
    showDiagram(known[diagram as string] as never);
  }
  return DONE;
}

function select({ where }: Readonly<Record<string, unknown>>): CommandEnd {
  const w = where as Where, snap = snapshotNow(), space = uiStore.is3DWorkspace;
  const byNode = w.nodes !== undefined || w.supported !== undefined;
  const members = byNode ? [] : pickMembers(snap, w, space), nodes = byNode ? pickNodes(snap, w) : [];
  const shells = byNode || !space || w.part !== undefined || w.section !== undefined || w.ids !== undefined ? [] : pickShells(snap, w).map((s) => `${s.key === 'plates' ? 'p' : 'q'}${s.id}`);
  if (!members.length && !nodes.length && !shells.length) return { ok: false, error: t('ai.app.nothingThere') };
  uiStore.currentTool = 'select';
  uiStore.setSelection(new Set(nodes), new Set(members), true, new Set(shells));
  return { ok: true, data: { members: members.length, nodes: nodes.length, shells: shells.length, ...(members.length <= 40 ? { memberIds: members } : {}) } };
}

const FLAGS = { loads: 'showLoads', grid: 'showGrid', axes: 'showAxes', nodeLabels: 'showNodeLabels', memberLabels: 'showElementLabels', lengths: 'showLengths' } as const;
/** What the 2D and the 3D views each keep on its own. */
function showInView({ what, on }: Readonly<Record<string, unknown>>): CommandEnd {
  const flag = FLAGS[what as keyof typeof FLAGS];
  if (uiStore.is3DWorkspace) uiStore[`${flag}3D`] = on as boolean;
  else uiStore[flag] = on as boolean;
  return DONE;
}

export const commonCommands = (): AppCommand[] => [
  {
    id: 'solve', label: t('pro.solve'), says: 'calculate the model', onModel: true,
    run: async () => { const r = await solveNow(); return r.ok ? DONE : { ok: false, error: r.error }; },
  },
  step('undo'), step('redo'),
  {
    id: 'show_results', label: t('ribbon.results'), says: 'draw a result on the model', onModel: true, run: showResults,
    takes: { diagram: oneOf(...DIAGRAMS), loads: text('a load case or combination by name, or envelope'), scale: num('of the deformed shape', { above: 0 }) },
  },
  { id: 'select', label: t('ribbon.selection'), says: 'select on the canvas what where picks, as in edit_model', takes: { where: WHERE }, needs: ['where'], run: select },
  { id: 'show_on_canvas', label: t('view.title'), says: 'show or hide on the canvas', takes: { what: oneOf(...Object.keys(FLAGS) as Array<keyof typeof FLAGS>), on: bool() }, needs: ['what', 'on'], run: showInView },
  { id: 'fit_view', label: t('view.zoomAll'), says: 'frame the whole model', run: () => { window.dispatchEvent(new CustomEvent('stabileo-zoom-to-fit')); return DONE; } },
  {
    id: 'language', label: t('app.language'), says: 'the language of the app', takes: { code: oneOf(...OFFERED_LOCALES) }, needs: ['code'],
    run: async ({ code }) => { await setLocale(code as typeof i18n.locale); return DONE; },
  },
];

const NO_DRAFT = (): CommandEnd => ({ ok: false, error: t('ai.app.noDraft') });
export const draftCommands = (): AppCommand[] => [
  { id: 'apply_draft', label: t('pro.apply'), says: 'keep the draft on the canvas and calculate it, when the person accepts it', run: (_s, host) => (host.draft ? host.apply() : NO_DRAFT()) },
  { id: 'discard_draft', label: t('ai.draft.discard'), says: 'drop the draft on the canvas, when the person does not want it', run: (_s, host) => { if (!host.draft) return NO_DRAFT(); host.discard(); return DONE; } },
];
