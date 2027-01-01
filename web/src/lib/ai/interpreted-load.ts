import { signedModelName } from '../axes/display';
import { i18n, tp } from '../i18n';
import { modelStore } from '../store/model.svelte';
import { resultsStore } from '../store/results.svelte';
import { uiStore } from '../store/ui.svelte';
import { type ActionName, numericParams, parseAction } from './capabilities/actions';
import type { ToolCall } from './conversation';

/** The load the tool was told, kN and kN·m, not the request as written: a request misread into these values is not seen here. `down` is the resultant; `opposed`, its two parts when some of it pushes down and some up. */
export interface InterpretedLoad { down: number; across: number | null; rootMoment: number | null; opposed?: { down: number; up: number } }

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** The numbers of each tool the totals below are worked out from. A tool that gains another says nothing until it is read here: a load left out would be told as a model that differs. */
export const READ: Partial<Record<ActionName, readonly string[]>> = {
  create_beam: ['span', 'q', 'p_tip', 'p_mid', 'p', 'p_at'],
  create_cantilever: ['length', 'p_tip', 'q', 'p', 'p_at'],
  create_continuous_beam: ['spans', 'q'],
  create_portal_frame: ['width', 'height', 'q_beam', 'h_lateral'],
  create_multi_story_frame: ['n_bays', 'n_floors', 'bay_width', 'floor_height', 'q_beam', 'h_lateral'],
};

function vertical(...up: number[]): Pick<InterpretedLoad, 'down' | 'opposed'> {
  const pushesDown = up.reduce((s, v) => (v < 0 ? s - v : s), 0), pushesUp = up.reduce((s, v) => (v > 0 ? s + v : s), 0);
  return { down: 0 - up.reduce((s, v) => s + v, 0), ...(pushesDown > 0 && pushesUp > 0 ? { opposed: { down: pushesDown, up: pushesUp } } : {}) };
}

export function interpretedLoad(call: ToolCall | null | undefined): InterpretedLoad | null {
  if (!call) return null;
  const { interpretation: _said, ...params } = call.input as Record<string, unknown>;
  let action;
  try { action = parseAction(call.name, params); } catch { return null; }
  if (!action) return null;
  const read = READ[action.action];
  if (!read || numericParams(action.action).some((field) => !read.includes(field))) return null;
  switch (action.action) {
    case 'create_beam': return { ...vertical(num(action.params.q) * action.params.span, num(action.params.p_tip), num(action.params.p_mid), num(action.params.p)), across: 0, rootMoment: null };
    case 'create_cantilever': {
      const L = action.params.length, q = num(action.params.q), tip = num(action.params.p_tip), p = num(action.params.p);
      return { ...vertical(q * L, tip, p), across: 0, rootMoment: Math.abs(q * L * L / 2 + tip * L + p * num(action.params.p_at)) };
    }
    case 'create_continuous_beam': return { down: 0 - num(action.params.q) * action.params.spans.reduce((s, x) => s + x, 0), across: 0, rootMoment: null };
    case 'create_portal_frame': return { down: 0 - num(action.params.q_beam) * action.params.width, across: num(action.params.h_lateral), rootMoment: null };
    case 'create_multi_story_frame': return { down: 0 - num(action.params.q_beam) * action.params.n_bays * action.params.bay_width * action.params.n_floors, across: num(action.params.h_lateral) * action.params.n_floors, rootMoment: null };
    default: return null;
  }
}

/**
 * Solved without the members' own weight, which no tool is told; null when the model does not solve.
 * `ownWeight`, kN, when the calculation on screen counts it: what its vertical reactions carry past these.
 */
export interface SolvedLoad { up: number; across: number; rootMoment: number | null; ownWeight?: number }

export function solvedLoad(): SolvedLoad | null {
  if (uiStore.is3DWorkspace || uiStore.analysisPlane2D === undefined) return null;
  let r;
  try { r = modelStore.solve(false, uiStore.drawPlane2D); } catch { return null; }
  if (!r || typeof r === 'string') return null;
  const reactions = r.reactions as Array<{ rx: number; rz: number; my: number }>;
  const up = reactions.reduce((s, x) => s + x.rz, 0);
  const onScreen = uiStore.includeSelfWeight ? resultsStore.results : null;
  return {
    up,
    across: reactions.reduce((s, x) => s + x.rx, 0),
    rootMoment: reactions.length === 1 ? Math.abs(reactions[0]!.my) : null,
    ...(onScreen ? { ownWeight: onScreen.reactions.reduce((s, x) => s + x.rz, 0) - up } : {}),
  };
}

/** Half a unit of the last digit shown: two totals read the same on screen past it, and a load under it reads as none. */
const ABS = 0.005, REL = 0.01;
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(ABS, REL * Math.abs(b));
const nil = (v: number) => Math.abs(v) < ABS;

export interface LoadCheck { agrees: boolean; text: string }

const shown = (v: number) => (Math.round(v * 100) / 100 + 0).toLocaleString(i18n.locale, { maximumFractionDigits: 2, useGrouping: false });

/** A vertical load in words, never by its sign; one that shows as zero takes the sense of `like`, the one it is read against. */
const vertically = (down: number, like = down) => tp((nil(down) ? like : down) < 0 ? 'ai.load.up' : 'ai.load.down', { v: shown(Math.abs(down)) });
const sideways = (across: number, like = across) => tp('ai.load.sideways', { v: shown(Math.abs(across)), axis: signedModelName(0, (nil(across) ? like : across) < 0 ? -1 : 1) });

/** Null with no load told. The weight the calculation on screen counts is said apart: no tool is told it and the comparison leaves it out. */
export function checkedLoad(asked: InterpretedLoad | null, solved: SolvedLoad | null): LoadCheck | null {
  if (!asked || !solved) return null;
  const noDown = nil(asked.down), noAcross = nil(asked.across ?? 0);
  if (noDown && noAcross && !asked.opposed) return null;
  const apart = solved.ownWeight !== undefined && !nil(solved.ownWeight) ? ` ${tp('ai.load.ownWeight', { v: shown(solved.ownWeight) })}` : '';
  const differs: string[] = [];
  if (!near(solved.up, asked.down)) differs.push(tp('ai.load.vertical', { solved: vertically(solved.up, asked.down), asked: vertically(asked.down, solved.up) }));
  if (asked.across !== null && !near(-solved.across, asked.across)) differs.push(tp('ai.load.across', { solved: sideways(-solved.across, asked.across), asked: sideways(asked.across, -solved.across) }));
  if (asked.rootMoment !== null && solved.rootMoment !== null && !near(solved.rootMoment, asked.rootMoment)) differs.push(tp('ai.load.moment', { solved: shown(solved.rootMoment), asked: shown(asked.rootMoment) }));
  if (differs.length) return { agrees: false, text: tp('ai.load.differs', { what: differs.join('; ') }) + apart };
  const parts = asked.opposed ? { down: vertically(asked.opposed.down), up: vertically(-asked.opposed.up) } : null;
  if (noDown && noAcross) return { agrees: true, text: tp('ai.load.cancels', parts!) + apart };
  const what = [...(noDown ? [] : [parts ? tp('ai.load.net', { net: vertically(asked.down), ...parts }) : vertically(asked.down)]), ...(noAcross ? [] : [sideways(asked.across!)])];
  return { agrees: true, text: tp('ai.load.agrees', { what: what.join(', ') }) + apart };
}
