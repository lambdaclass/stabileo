import { ensureResults } from '../../actions/solve';
import { solveRunning } from '../../store/solve-progress.svelte';
import { t } from '../../i18n';
import { te } from '../../i18n/engine-text';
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
import type { SheetMember } from '../../steel-sheets/checkers';
import type { SteelSheet } from '../../steel-sheets/sheet';
import { oneOf } from '../capabilities/changes/kinds';
import { correctSteelRun, type SheetOutcome, verifySteelRun } from '../steel-run';
import { useCodes } from './codes';
import { onThisProject, readOn, sheetCommands } from './sheets';
import { studyCommands } from './studies';
import type { AppCommand, CommandEnd } from './types';

const ended = (r: Exclude<SheetOutcome<unknown>, { kind: 'done' }>): CommandEnd =>
  ({ ok: false, error: t(r.kind === 'failed' ? r.error : r.kind === 'busy' ? 'ai.steel.busy' : 'ai.steel.cancelled') });

const HELD = {
  secondOrder: 'need second-order moments: set the project\'s analysis perCombination to pdelta with edit_model, solve, and check again', data: 'need data the steel sheet asks for: steelSheets shows which',
  scope: 'are outside what the checks cover', excluded: 'are left out of the sheet', other: 'are held for another reason: steelSheets shows which',
} as const;

const COUNTS = new Set(['ok', 'fail', 'total', 'pending']);
/** Each reason the sheet holds members back, with how many: one it gains later is told by its name, never left out of the count's reasons. */
export function heldSaid(coverage: Readonly<Record<string, number>>): string[] {
  return Object.entries(coverage).filter(([k, n]) => !COUNTS.has(k) && n > 0).map(([k, n]) => `${n} ${(HELD as Record<string, string>)[k] ?? `are held (${k}): steelSheets shows why`}`);
}

function sheetFacts(sheet: SteelSheet): Record<string, unknown> {
  const c = steelCoverage(sheet), all = sheet.groups.flatMap((g) => g.members.map((m) => ({ m, profile: g.sectionName })));
  const worst = all.filter(({ m }) => (m.ratio ?? 0) > 0).sort((a, b) => b.m.ratio! - a.m.ratio!).slice(0, 8).map(({ m, profile }) => {
    const g = m.governing;
    return { member: m.elementId, profile, ratio: m.ratio, ...(g ? { governs: `${g.titleKey ? t(g.titleKey) : g.title}, ${g.code} ${g.clause}` } : {}) };
  });
  const why = heldSaid(c);
  const unread = (m: SheetMember) => m.rows.filter((r) => r.status === 'unsupported' || r.status === 'notVerified');
  const reasons = [...new Set(all.filter(({ m }) => m.verdict !== 'ok' && m.verdict !== 'fail').flatMap(({ m }) => [...m.reasons.map((r) => te(r)), ...unread(m).flatMap((r) => (r.derivationMessages ?? []).map((d) => te(d))), ...unread(m).map((r) => (r.titleKey ? t(r.titleKey) : r.title))]))].slice(0, 6);
  return {
    code: sheet.code, ...readOn(), verify: c.ok, fail: c.fail, notVerified: c.pending, ...(c.pending ? { notVerifiedWhy: why, ...(reasons.length ? { reasons } : {}) } : {}),
    members: c.total, worst, testing: t('rcSheets.testingNotice'),
  };
}

async function checkSteel(): Promise<CommandEnd> {
  const r = await verifySteelRun(steelSheets, onThisProject());
  return r.kind === 'done' ? { ok: true, data: sheetFacts(r.value) } : ended(r);
}

const ENDED: Readonly<Record<FixRun['stopped'], string>> = {
  verified: 'no profile fails', noCandidate: 'some group has no profile of its family that passes', maxRounds: 'the rounds ran out with members still to check',
  solveFailed: 'the solve failed after profiles changed', nothingChecked: 'no member could be checked',
};

const changed = (run: FixRun): CommandEnd => {
  const held = run.sheet ? steelCoverage(run.sheet).pending : 0;
  return {
    ok: true,
    data: {
      ended: `${ENDED[run.stopped]}${held && run.stopped === 'verified' ? `, but ${held} members are not verified` : ''}`, rounds: run.rounds, stuck: run.stuck,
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
  return { ok: true, data: { ...concreteFacts(rows), ...readOn(), findings, notice: t('rcSheets.testingNotice') } };
}

const viewLayer = (): AppCommand => ({
  id: 'view_layer', label: t('view.title'), says: 'draw a kind of thing, draw it faint, or hide it',
  takes: { what: oneOf(...VIEW_CATEGORIES), as: oneOf(...CATEGORY_STATES) }, needs: ['what', 'as'],
  run: ({ what, as }) => { viewCategories.set(what as ViewCategory, as as CategoryState); return { ok: true }; },
});

const own = (): AppCommand[] => [
  viewLayer(),
  { id: 'check_steel', label: t('steelSheet.cmd'), says: 'verify every steel member with the project\'s code: utilisation, what fails and why', onModel: true, run: checkSteel, reads: true },
  { id: 'size_steel', label: t('proRibbon.cmdSteelProfiles'), says: 'change the steel profiles that fail, round after round, until they verify', onModel: true, run: sizeSteel, reads: true },
  { id: 'lighten_steel', label: t('proRibbon.cmdSteelProfiles'), says: 'give lighter profiles to the groups far under their capacity, and keep them verifying', onModel: true, run: lightenSteel, reads: true },
  ...(__PUBLIC_FEATURES__.proRcSheets ? [{ id: 'design_concrete', label: t('rcSheets.design'), says: 'design the reinforcement of every concrete beam, column, slab, wall and footing in the concrete sheets, with the project\'s code: how many verify, what fails and the size that would verify; rcSheets shows the bars', onModel: true, run: designConcrete, reads: true }] : []),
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
