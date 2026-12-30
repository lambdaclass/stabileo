import { t } from '../../i18n';
import { proPhoneStage } from '../../pro/phone-stage.svelte';
import { uiStore } from '../../store';
import { combinationsHold } from '../../store/combination-gaps.svelte';
import { currentWorkspace, type Workspace } from '../../store/workspace-switch';
import { SWITCH_WORKSPACE_EVENT } from '../../tool-keys';
import type { AppCall, AppCommandDoc, AppStep } from '../capabilities/app-tool';
import { oneOf } from '../capabilities/changes/kinds';
import { basicCommands, openBasicPanel } from './basic';
import { commonCommands, draftCommands } from './common';
import { editCommands } from './edit-ops';
import { shellCommands } from './shell-ops';
import { proCommands } from './pro';
import type { AppCommand, ChatHost, CommandEnd } from './types';

export type { ChatHost } from './types';

const WORKSPACES: readonly Workspace[] = ['plane', 'space', 'pro'];

const workspace = (): AppCommand => ({
  id: 'workspace', label: t('appShell.workspace'), says: `Basic 2D (plane), Basic 3D (space) or PRO (pro: codes, steel and concrete design, slabs, foundations, reports); now ${currentWorkspace()}`,
  takes: { to: oneOf(...WORKSPACES) }, needs: ['to'],
  run: ({ to }) => {
    window.dispatchEvent(new CustomEvent(SWITCH_WORKSPACE_EVENT, { detail: to }));
    return currentWorkspace() === to ? { ok: true } : { ok: false, error: t('ai.app.asks') };
  },
});

/** Everything the assistant can run where the person is now. */
export function appCommands(): AppCommand[] {
  const here = uiStore.analysisMode === 'pro' ? proCommands() : basicCommands();
  return [...commonCommands(), ...draftCommands(), ...(uiStore.is3DWorkspace ? [...editCommands(), ...shellCommands()] : []), ...here, workspace()];
}

export const commandDocs = (): AppCommandDoc[] =>
  appCommands().map(({ id, says, takes, needs }) => ({ id, says, ...(takes ? { takes } : {}), ...(needs ? { needs } : {}) }));

export interface StepDone { command: string; label: string; ok: boolean; error?: string; data?: Record<string, unknown> }
export interface AppReport { done: StepDone[]; stays: boolean; /** A step gave a reading the person is to be told. */ read?: boolean }

/** The chat back on screen, where a command took its place to run. */
export function showChat(): void {
  if (uiStore.analysisMode !== 'pro') { openBasicPanel('ai'); return; }
  uiStore.proActiveTab = 'ai';
  if (uiStore.isMobile) proPhoneStage.settle();
  uiStore.rightDrawerOpen = true;
  uiStore.proPanelVisible = true;
}

async function runOne(c: AppCommand, step: AppStep, host: ChatHost, signal?: AbortSignal): Promise<CommandEnd> {
  if (host.draft && c.id === 'undo') {
    const more = Number(step.settings.times ?? 1) - 1;
    host.discard();
    return more > 0 ? c.run({ times: more }, host) : { ok: true };
  }
  if (host.draft && c.onModel) {
    const applied = await host.apply();
    if (!applied.ok || c.id === 'solve' || signal?.aborted) return applied;
  }
  return c.run(step.settings, host);
}

const untilStopped = (signal?: AbortSignal): Promise<null> => new Promise((resolve) => {
  if (signal?.aborted) resolve(null);
  else signal?.addEventListener('abort', () => resolve(null), { once: true });
});

const UNPROVEN = 'Until that is settled nothing in this model can be said to verify: say so, and what is missing.';

/** A sheet's counts as the assistant is told them: none verifies while the combinations are not known to be the code's. */
function provenCounts(data: Record<string, unknown>): Record<string, unknown> {
  const why = 'verify' in data || 'combinations' in data ? combinationsHold() : null;
  if (!why) return data;
  const held = (e: unknown) => (e && typeof e === 'object' && ['ok', 'nearLimit', 'warn'].includes((e as { status?: string }).status ?? '') ? { ...e, status: 'provisional' } : e);
  const { verify, ...rest } = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Array.isArray(v) ? v.map(held) : v]));
  return { ...rest, ...('verify' in data ? { verify: 0, provisional: verify } : {}), notConfirmed: `${why} ${UNPROVEN}` };
}

/** Runs the steps in order and stops at the first that fails, or lets go of a long one when the person stops it; `still`: they are still where they asked it. */
export async function runApp(call: AppCall, host: ChatHost, still: () => boolean, signal?: AbortSignal): Promise<AppReport> {
  const stopped = untilStopped(signal);
  const done: StepDone[] = [];
  let stays = false, read = false;
  for (const step of call.steps) {
    // Read again at each step: what one opens or solves changes what the next may do.
    const c = appCommands().find((x) => x.id === step.command);
    if (!c) { done.push({ command: step.command, label: step.command, ok: false, error: t('ai.app.notHere') }); break; }
    let end: CommandEnd | null;
    try { end = await Promise.race([runOne(c, step, host, signal), stopped]); } catch (e) { end = { ok: false, error: e instanceof Error ? e.message : String(e) }; }
    if (!end) break;
    done.push({ command: c.id, label: c.label, ok: end.ok, ...(end.error ? { error: end.error } : {}), ...(end.data ? { data: provenCounts(end.data) } : {}) });
    stays = !!end.stays;
    read ||= end.ok && !!c.reads;
    if (!end.ok || !still() || signal?.aborted) break;
  }
  if (still() && (call.then !== null || read || !stays)) showChat();
  return { done, stays, read };
}

/** What the assistant is told once its steps ran, to go on from there. */
export function appFollowUp(call: AppCall, report: AppReport): string {
  const lines = report.done.map((d) => `- ${d.command}: ${d.ok ? 'done' : `FAILED, the app said: ${d.error}`}${d.data ? ` ${JSON.stringify(d.data)}` : ''}`);
  const left = call.steps.length - report.done.length, why = report.done.some((d) => d.data) ? combinationsHold() : null;
  return `The app ran the steps you asked for:\n${lines.join('\n')}${left ? `\n${left} more not run.` : ''}${why ? `\n\n${why} ${UNPROVEN}` : ''}\n\nGo on with what you meant to do: ${call.then ?? 'tell the person what came out'}. Where a step failed, fix what caused it with your tools, or say plainly what the app could not do and why.`;
}
