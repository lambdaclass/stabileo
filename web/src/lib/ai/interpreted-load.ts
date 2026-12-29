import { i18n, tp } from '../i18n';
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { type ActionName, numericParams, parseAction } from './capabilities/actions';
import type { ToolCall } from './conversation';

/** The load the tool was told, kN and kN·m, not the request as written: a request misread into these values is not seen here. */
export interface InterpretedLoad { down: number; across: number | null; rootMoment: number | null }

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** The numbers of each tool the totals below are worked out from. A tool that gains another says nothing until it is read here: a load left out would be told as a model that differs. */
export const READ: Partial<Record<ActionName, readonly string[]>> = {
  create_beam: ['span', 'q', 'p_tip'],
  create_cantilever: ['length', 'p_tip', 'q'],
  create_continuous_beam: ['spans', 'q'],
  create_portal_frame: ['width', 'height', 'q_beam', 'h_lateral'],
  create_multi_story_frame: ['n_bays', 'n_floors', 'bay_width', 'floor_height', 'q_beam', 'h_lateral'],
};

export function interpretedLoad(call: ToolCall | null | undefined): InterpretedLoad | null {
  if (!call) return null;
  const { interpretation: _said, ...params } = call.input as Record<string, unknown>;
  let action;
  try { action = parseAction(call.name, params); } catch { return null; }
  if (!action) return null;
  const read = READ[action.action];
  if (!read || numericParams(action.action).some((field) => !read.includes(field))) return null;
  switch (action.action) {
    case 'create_beam': return { down: 0 - (num(action.params.q) * action.params.span + num(action.params.p_tip)), across: 0, rootMoment: null };
    case 'create_cantilever': {
      const L = action.params.length, q = num(action.params.q), p = num(action.params.p_tip);
      return { down: 0 - (q * L + p), across: 0, rootMoment: Math.abs(q * L * L / 2 + p * L) };
    }
    case 'create_continuous_beam': return { down: 0 - num(action.params.q) * action.params.spans.reduce((s, x) => s + x, 0), across: 0, rootMoment: null };
    case 'create_portal_frame': return { down: 0 - num(action.params.q_beam) * action.params.width, across: num(action.params.h_lateral), rootMoment: null };
    case 'create_multi_story_frame': return { down: 0 - num(action.params.q_beam) * action.params.n_bays * action.params.bay_width * action.params.n_floors, across: num(action.params.h_lateral) * action.params.n_floors, rootMoment: null };
    default: return null;
  }
}

/** Solved without the members' own weight, which no tool is told; null when the model does not solve. */
export interface SolvedLoad { up: number; across: number; rootMoment: number | null }

export function solvedLoad(): SolvedLoad | null {
  if (uiStore.is3DWorkspace || uiStore.analysisPlane2D === undefined) return null;
  let r;
  try { r = modelStore.solve(false, uiStore.drawPlane2D); } catch { return null; }
  if (!r || typeof r === 'string') return null;
  const reactions = r.reactions as Array<{ rx: number; rz: number; my: number }>;
  return {
    up: reactions.reduce((s, x) => s + x.rz, 0),
    across: reactions.reduce((s, x) => s + x.rx, 0),
    rootMoment: reactions.length === 1 ? Math.abs(reactions[0]!.my) : null,
  };
}

const ABS = 0.05, REL = 0.01;
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(ABS, REL * Math.abs(b));

export interface LoadCheck { agrees: boolean; text: string }

const shown = (v: number) => (Math.round(v * 100) / 100 + 0).toLocaleString(i18n.locale, { maximumFractionDigits: 2, useGrouping: false });

/** Null with no load told: two forces that cancel would read the same as none. */
export function checkedLoad(asked: InterpretedLoad | null, solved: SolvedLoad | null): LoadCheck | null {
  if (!asked || !solved) return null;
  if (Math.abs(asked.down) < ABS && Math.abs(asked.across ?? 0) < ABS) return null;
  const differs: string[] = [];
  if (!near(solved.up, asked.down)) differs.push(tp('ai.load.vertical', { solved: shown(solved.up), asked: shown(asked.down) }));
  if (asked.across !== null && !near(-solved.across, asked.across)) differs.push(tp('ai.load.across', { solved: shown(-solved.across), asked: shown(asked.across) }));
  if (asked.rootMoment !== null && solved.rootMoment !== null && !near(solved.rootMoment, asked.rootMoment)) differs.push(tp('ai.load.moment', { solved: shown(solved.rootMoment), asked: shown(asked.rootMoment) }));
  if (differs.length) return { agrees: false, text: tp('ai.load.differs', { what: differs.join('; ') }) };
  const parts = [...(Math.abs(asked.down) >= ABS ? [tp('ai.load.down', { v: shown(asked.down) })] : []), ...(Math.abs(asked.across ?? 0) >= ABS ? [tp('ai.load.sideways', { v: shown(asked.across!) })] : [])];
  return { agrees: true, text: tp('ai.load.agrees', { what: parts.join(', ') }) };
}
