import { ensureResults } from '../../actions/solve';
import { solveRunning } from '../../store/solve-progress.svelte';
import { t } from '../../i18n';
import { paletteActions } from '../../pro/palette-actions';
import { paletteEntries } from '../../pro/command-search';
import { proPhoneStage } from '../../pro/phone-stage.svelte';
import { runProCommand } from '../../pro/run-command';
import { buildProStages, proCmds } from '../../pro/stages';
import { steelCoverage, UNDERUSED } from '../../review/senior-review';
import { designStageOffered } from '../../features';
import { modelStore, uiStore } from '../../store';
import { announceDesignOn } from '../../store/design-presence';
import { PRO_ANALYSES } from '../../store/pro-analyses.svelte';
import { canOpenRebar3D, openRebar3DView, rebar3DMissingSteps } from '../../store/rebar-open';
import { resultsStore } from '../../store/results.svelte';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { CATEGORY_STATES, VIEW_CATEGORIES, viewCategories, type CategoryState, type ViewCategory } from '../../store/view-categories.svelte';
import type { FixRun } from '../../steel-sheets/fix';
import type { SteelSheet } from '../../steel-sheets/sheet';
import { oneOf } from '../capabilities/changes/kinds';
import { correctionSaid, correctSteelRun, type SheetOutcome, verifySteelRun } from '../steel-run';
import { useCodes } from './codes';
import { sheetCommands } from './sheets';
import { studyCommands } from './studies';
import type { AppCommand, CommandEnd } from './types';

const onThisProject = () => { const epoch = modelStore.loadEpoch; return () => modelStore.loadEpoch === epoch; };
const ended = (r: Exclude<SheetOutcome<unknown>, { kind: 'done' }>): CommandEnd =>
  ({ ok: false, error: t(r.kind === 'failed' ? r.error : r.kind === 'busy' ? 'ai.steel.busy' : 'ai.steel.cancelled') });

function sheetFacts(sheet: SteelSheet): Record<string, unknown> {
  const { ok, fail, pending, total } = steelCoverage(sheet);
  const worst = sheet.groups.flatMap((g) => g.members.map((m) => ({ member: m.elementId, profile: g.sectionName, ratio: m.ratio ?? 0 }))).filter((m) => m.ratio > 0).sort((a, b) => b.ratio - a.ratio).slice(0, 8);
  return { code: sheet.code, verify: ok, fail, notVerified: pending, members: total, worst, testing: t('rcSheets.testingNotice') };
}

async function checkSteel(): Promise<CommandEnd> {
  const r = await verifySteelRun(steelSheets, onThisProject());
  return r.kind === 'done' ? { ok: true, data: sheetFacts(r.value) } : ended(r);
}

const changed = (run: FixRun): CommandEnd => {
  const held = run.sheet ? steelCoverage(run.sheet).pending : 0;
  return {
    ok: true,
    data: {
      ended: correctionSaid(run.stopped, held).key, rounds: run.rounds, stuck: run.stuck,
      changes: run.changes.map((c) => ({ from: c.from, to: c.to, members: c.elementIds.length })), ...(run.sheet ? sheetFacts(run.sheet) : {}),
    },
  };
};

async function sizeSteel(): Promise<CommandEnd> {
  const r = await correctSteelRun(steelSheets, onThisProject());
  return r.kind === 'done' ? changed(r.value) : ended(r);
}

async function lightenSteel(): Promise<CommandEnd> {
  const still = onThisProject();
  if (!steelSheets.sheet || steelSheets.outOfDate) { const read = await verifySteelRun(steelSheets, still); if (read.kind !== 'done') return ended(read); }
  const sheet = steelSheets.sheet!, light = sheet.groups.filter((g) => g.verdict === 'ok' && g.ratio !== null && g.ratio < UNDERUSED).map((g) => g.key);
  if (!light.length) return { ok: true, data: { changes: [], ...sheetFacts(sheet) } };
  const r = await correctSteelRun(steelSheets, still, () => steelSheets.lighten(light));
  return r.kind === 'done' ? changed(r.value) : ended(r);
}

/** The Design stage is off until it is asked for, and says its limits as it comes on: asking the assistant for it is asking. */
function designOn(): void {
  if (uiStore.designInPro) return;
  uiStore.designInPro = true;
  announceDesignOn();
}

async function designConcrete(): Promise<CommandEnd> {
  const still = onThisProject(), unchecked: CommandEnd = { ok: false, error: t('review.unread.concrete') };
  const { inConcrete } = await import('../../store/rc-sheets.svelte');
  const { elements, quads, plates } = modelStore;
  if (![...elements.values(), ...quads.values(), ...plates.values()].some((x) => inConcrete(x.materialId))) return { ok: false, error: t('ai.app.nothingThere') };
  const solved = await ensureResults();
  if (!solved.ok) return solved;
  const [{ currentSheetRows, designSheets, sheetsRun }, { concreteFacts, concreteReviewSteps }, { sliced }] = await Promise.all([import('../../store/rc-sheets-view.svelte'), import('../../review/concrete-review'), import('../flow/review-run')]);
  if (!still()) return unchecked;
  await designSheets();
  const rows = sheetsRun.rows;
  if (!still() || !rows || !currentSheetRows(rows)) return unchecked;
  const items = await sliced(concreteReviewSteps(rows), () => {}, new AbortController().signal);
  const findings = (items ?? []).filter((i) => i.status === 'fail' || i.status === 'warn' || i.status === 'pending').map((i) => [i.title, i.detail].filter(Boolean).join('. '));
  return { ok: true, data: { ...concreteFacts(rows), findings, notice: t('rcSheets.testingNotice') } };
}

const viewLayer = (): AppCommand => ({
  id: 'view_layer', label: t('view.title'), says: 'draw a kind of thing, draw it faint, or hide it',
  takes: { what: oneOf(...VIEW_CATEGORIES), as: oneOf(...CATEGORY_STATES) }, needs: ['what', 'as'],
  run: ({ what, as }) => { viewCategories.set(what as ViewCategory, as as CategoryState); return { ok: true }; },
});

const own = (): AppCommand[] => [
  viewLayer(),
  { id: 'check_steel', label: t('steelSheet.cmd'), says: 'verify every steel member with the project\'s code: utilisation, what fails and why', onModel: true, run: checkSteel },
  { id: 'size_steel', label: t('proRibbon.cmdSteelProfiles'), says: 'change the steel profiles that fail, round after round, until they verify', onModel: true, run: sizeSteel },
  { id: 'lighten_steel', label: t('proRibbon.cmdSteelProfiles'), says: 'give lighter profiles to the groups far under their capacity, and keep them verifying', onModel: true, run: lightenSteel },
  ...(__PUBLIC_FEATURES__.proRcSheets ? [{ id: 'design_concrete', label: t('rcSheets.design'), says: 'design the reinforcement of every concrete beam, column, slab, wall and footing in the concrete sheets, with the project\'s code: how many verify, what fails and the size that would verify; rcSheets shows the bars', onModel: true, run: designConcrete }] : []),
  useCodes(),
];

/** Commands of the ribbon and the command search that another one here does, and does more. */
export const DONE_BY: Readonly<Record<string, string>> = {
  solve: 'solve', ...Object.fromEntries(PRO_ANALYSES.map((a) => [a, a])),
  ...Object.fromEntries(['none', 'deformed', 'axial', 'momentY', 'shearZ', 'momentZ', 'shearY', 'torsion', 'stress'].map((d) => [d, 'show_results'])),
  'act-report': 'report', 'act-results': 'exportData', 'act-drawings': 'exportDrawings', 'act-zoom-all': 'fit_view',
};

function fromRibbon(): AppCommand[] {
  const stages = buildProStages({
    solved: resultsStore.results3D !== null || resultsStore.results !== null,
    canSolve: modelStore.nodes.size > 0 && !solveRunning(), canReport: !solveRunning(),
    onSolve: () => {}, onReport: () => window.dispatchEvent(new Event('stabileo-open-report')),
    onRebar3D: () => { openRebar3DView(); }, canRebar3D: canOpenRebar3D, rebar3DMissingSteps, design: designStageOffered(),
  });
  const ofDesign = new Set(proCmds(stages.filter((s) => s.id === 'design')).map((c) => c.id));
  return paletteEntries(stages, t, paletteActions()).filter((e) => !Object.hasOwn(DONE_BY, e.cmd.id)).map((e) => ({
    id: e.cmd.id, label: e.label, says: `${e.path} › ${e.label}`,
    run: () => {
      uiStore.rightDrawerOpen = true;
      proPhoneStage.settle();
      if (ofDesign.has(e.cmd.id)) designOn();
      if (runProCommand(e.cmd)) return { ok: true, stays: true };
      const missing = e.cmd.blockedKeys?.().map((k) => t(k)) ?? [];
      return { ok: false, error: missing.length ? missing.join(' · ') : t('ai.app.needsResults') };
    },
  }));
}

export const proCommands = (): AppCommand[] => [...studyCommands(), ...own(), ...sheetCommands(), ...fromRibbon()];
